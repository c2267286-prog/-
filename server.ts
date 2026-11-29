import 'dotenv/config';
import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { DOCUMENT_TEMPLATES, DEFAULT_LAYOUT } from './src/constants/templates.ts';
import { DEFAULT_PRESENTATION_DATA, DEFAULT_SPREADSHEET_DATA } from './src/constants/suiteSeeds.ts';
import type {
  AITaskAction,
  AuthUser,
  CollaboratorUser,
  DocComment,
  DocSnapshot,
  DocumentMode,
  DocumentState,
  PageLayoutSettings,
  PresentationData,
  SpreadsheetData,
} from './src/types/editor.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const DATA_DIR = path.resolve(__dirname, '.data');
const DATA_FILE = path.join(DATA_DIR, 'documents.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

interface StoredUserRecord extends AuthUser {
  salt: string;
  passwordHash: string;
}

const usersById = new Map<string, StoredUserRecord>();
const usersByEmail = new Map<string, StoredUserRecord>();
const revokedTokenIds = new Set<string>();

function sanitizeUser(u: StoredUserRecord): AuthUser {
  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    avatarColor: u.avatarColor,
    role: u.role,
    createdAt: u.createdAt,
  };
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function signAuthToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      uid: userId,
      jti: crypto.randomBytes(12).toString('hex'),
      exp: Date.now() + TOKEN_TTL_MS,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAuthToken(token: string): { user: StoredUserRecord; jti: string } | null {
  try {
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(payload)
      .digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      uid: string;
      jti: string;
      exp: number;
    };
    if (!decoded.uid || !decoded.jti || decoded.exp < Date.now()) return null;
    if (revokedTokenIds.has(decoded.jti)) return null;
    const user = usersById.get(decoded.uid);
    if (!user) return null;
    return { user, jti: decoded.jti };
  } catch {
    return null;
  }
}

function extractBearerToken(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7).trim() || null;
}

function getAuthenticatedUser(req: express.Request): { user: StoredUserRecord; jti: string } | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  return verifyAuthToken(token);
}

function loadPersistedUsers(): void {
  try {
    if (fs.existsSync(USERS_FILE)) {
      const raw = fs.readFileSync(USERS_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as StoredUserRecord[];
      if (Array.isArray(parsed)) {
        for (const u of parsed) {
          if (u && u.id && u.email && u.passwordHash && u.salt) {
            usersById.set(u.id, u);
            usersByEmail.set(u.email.toLowerCase(), u);
          }
        }
      }
    }
  } catch {
    // Fallback cleanly if file unreadable
  }
}

function persistUsersNow(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(USERS_FILE, JSON.stringify(Array.from(usersById.values()), null, 2), 'utf-8');
  } catch {
    // Ignore transient disk write issues
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('尚未設定 GEMINI_API_KEY，請於 Settings > Secrets 面板確認金鑰設定。');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function stripHtmlText(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function countWordsSimple(html: string): number {
  const text = stripHtmlText(html);
  if (!text) return 0;
  const cjk = (text.match(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g) || []).length;
  const latin = (text.replace(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g, ' ').match(/[a-zA-Z0-9_-]+/g) || []).length;
  return cjk + latin;
}

const documents = new Map<string, DocumentState>();
const roomClients = new Map<string, Map<WebSocket, CollaboratorUser>>();

function seedDefaultDocuments(): void {
  const showcase = DOCUMENT_TEMPLATES[0];
  const now = Date.now();
  if (!documents.has('doc-welcome')) {
    const initialDoc: DocumentState = {
      id: 'doc-welcome',
      docType: 'document',
      title: showcase.title,
      content: showcase.content,
      layout: showcase.layout,
      comments: [
        {
          id: 'cmt-initial-1',
          authorName: '總編輯林若涵',
          authorColor: '#1D4ED8',
          quote: '繁體中文與西文混排時，建議將行高維持在 1.65 至 1.85 倍之間',
          text: '這段的微排版數值寫得非常精確，建議保留並可在右側「版面編排」直接示範調整效果。',
          resolved: false,
          createdAt: now - 1000 * 60 * 18,
          replies: [],
        },
      ],
      versions: [
        {
          id: 'snap-initial-1',
          label: '初稿定版 v1.0',
          authorName: '總編輯林若涵',
          createdAt: now - 1000 * 60 * 45,
          title: showcase.title,
          content: showcase.content,
          layout: showcase.layout,
          wordCount: countWordsSimple(showcase.content),
        },
      ],
      revision: 1,
      updatedAt: now,
    };
    documents.set(initialDoc.id, initialDoc);
  }

  if (!documents.has('deck-welcome')) {
    documents.set('deck-welcome', {
      id: 'deck-welcome',
      docType: 'presentation',
      title: '2026 亞太數位出版與 AI 寫作平台年度策略簡報',
      content: '',
      layout: { ...DEFAULT_LAYOUT },
      presentationData: JSON.parse(JSON.stringify(DEFAULT_PRESENTATION_DATA)) as PresentationData,
      comments: [],
      versions: [],
      revision: 1,
      updatedAt: now - 1000 * 60 * 5,
    });
  }

  if (!documents.has('sheet-welcome')) {
    documents.set('sheet-welcome', {
      id: 'sheet-welcome',
      docType: 'spreadsheet',
      title: '2026 年度各產品線營收與毛利試算表',
      content: '',
      layout: { ...DEFAULT_LAYOUT },
      spreadsheetData: JSON.parse(JSON.stringify(DEFAULT_SPREADSHEET_DATA)) as SpreadsheetData,
      comments: [],
      versions: [],
      revision: 1,
      updatedAt: now - 1000 * 60 * 10,
    });
  }
}

function loadPersistedDocuments(): void {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as DocumentState[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        for (const doc of parsed) {
          if (doc && doc.id) {
            if (!doc.docType) doc.docType = 'document';
            documents.set(doc.id, doc);
          }
        }
      }
    }
  } catch {
    // Fallback to clean seed
  }
  seedDefaultDocuments();
}

function persistDocumentsNow(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const list = Array.from(documents.values());
    fs.writeFileSync(DATA_FILE, JSON.stringify(list, null, 2), 'utf-8');
  } catch {
    // Ignore disk persistence transient issues
  }
}

let saveTimer: NodeJS.Timeout | null = null;
function schedulePersist(): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    persistDocumentsNow();
  }, 400);
}

function getOrCreateDocument(docId: string): DocumentState {
  const existing = documents.get(docId);
  if (existing) return existing;

  const tpl = DOCUMENT_TEMPLATES[0];
  const isDeck = docId.startsWith('deck-');
  const isSheet = docId.startsWith('sheet-');
  const docType: DocumentMode = isDeck ? 'presentation' : isSheet ? 'spreadsheet' : 'document';

  const created: DocumentState = {
    id: docId,
    docType,
    title:
      docType === 'presentation'
        ? '未命名協作簡報'
        : docType === 'spreadsheet'
          ? '未命名協作試算表'
          : docId === 'doc-welcome'
            ? tpl.title
            : '未命名協作文件',
    content:
      docType === 'document'
        ? docId === 'doc-welcome'
          ? tpl.content
          : '<h1>未命名協作文件</h1><p>開始撰寫，或與團隊成員即時協作編輯。</p>'
        : '',
    layout: { ...DEFAULT_LAYOUT },
    presentationData:
      docType === 'presentation'
        ? (JSON.parse(JSON.stringify(DEFAULT_PRESENTATION_DATA)) as PresentationData)
        : undefined,
    spreadsheetData:
      docType === 'spreadsheet'
        ? (JSON.parse(JSON.stringify(DEFAULT_SPREADSHEET_DATA)) as SpreadsheetData)
        : undefined,
    comments: [],
    versions: [],
    revision: 1,
    updatedAt: Date.now(),
  };
  documents.set(docId, created);
  schedulePersist();
  return created;
}

function getRoomUsers(docId: string): CollaboratorUser[] {
  const map = roomClients.get(docId);
  if (!map) return [];
  return Array.from(map.values());
}

function broadcastToRoom(docId: string, payload: unknown, excludeSocket?: WebSocket): void {
  const clients = roomClients.get(docId);
  if (!clients) return;
  const serialized = JSON.stringify(payload);
  for (const [ws] of clients.entries()) {
    if (ws !== excludeSocket && ws.readyState === WebSocket.OPEN) {
      ws.send(serialized);
    }
  }
}

function buildAIPrompt(action: AITaskAction, text: string, customPrompt?: string, fullContext?: string): {
  systemInstruction: string;
  userPrompt: string;
} {
  const baseRole =
    '你是「墨稿 Scripta」的資深主編與出版寫作顧問，精通繁體中文（台灣出版規範）、學術寫作、商業策略報告與多語翻譯。請直接輸出高水準的改寫或生成文字，不要加上多餘的寒暄或解釋前綴（除非要求生成大綱或分析）。使用 HTML 標籤（如 <p>、<h2>、<h3>、<ul>、<li>、<strong>、<blockquote>）來保持良好段落結構；若為單純一段句子的潤飾或翻譯，則直接回傳純淨流暢的段落文字或 HTML <p> 即可。';

  const contextHint = fullContext
    ? `\n\n【整份文件前文脈絡參考（僅供理解語境，勿重複輸出）】\n${fullContext.slice(0, 2000)}`
    : '';

  switch (action) {
    case 'polish':
      return {
        systemInstruction: baseRole,
        userPrompt: `請潤飾並提升以下文字的表達精準度、流暢度與出版質感，保留原意與關鍵術語：\n\n${text}${contextHint}`,
      };
    case 'tone_academic':
      return {
        systemInstruction: baseRole,
        userPrompt: `請將以下文字改寫為嚴謹、客觀、符合學術期刊水準的繁體中文論述風格：\n\n${text}`,
      };
    case 'tone_executive':
      return {
        systemInstruction: baseRole,
        userPrompt: `請將以下文字改寫為精煉、具決策說服力的高階商業簡報與董事會報告語氣：\n\n${text}`,
      };
    case 'tone_literary':
      return {
        systemInstruction: baseRole,
        userPrompt: `請將以下文字改寫為富有畫面感、修辭優美且具文學雜誌質感的敘事散文風格：\n\n${text}`,
      };
    case 'tone_concise':
      return {
        systemInstruction: baseRole,
        userPrompt: `請將以下文字去蕪存菁，大幅精簡冗詞並強化句構力道，保留核心資訊：\n\n${text}`,
      };
    case 'expand':
      return {
        systemInstruction: baseRole,
        userPrompt: `請深度擴寫以下內容，補充具體論證、細節描繪或實務案例，使其更加豐厚完整：\n\n${text}${contextHint}`,
      };
    case 'summarize':
      return {
        systemInstruction: baseRole,
        userPrompt: `請為以下內容撰寫結構清晰的重點摘要（可含條列重點與一句核心結論）：\n\n${text}`,
      };
    case 'proofread':
      return {
        systemInstruction: baseRole,
        userPrompt: `請仔細校對以下繁體中文與標點符號，修正錯別字、語病、贅字與中英文混排空格問題，並直接輸出修正後的完整內容：\n\n${text}`,
      };
    case 'translate_en':
      return {
        systemInstruction: baseRole,
        userPrompt: `Please translate the following text into natural, publication-grade English preserving tone and terminology:\n\n${text}`,
      };
    case 'translate_ja':
      return {
        systemInstruction: baseRole,
        userPrompt: `以下のテキストを自然で洗練された出版品質の日本語に翻訳してください：\n\n${text}`,
      };
    case 'translate_zh':
      return {
        systemInstruction: baseRole,
        userPrompt: `請將以下內容翻譯為流暢、精準且符合台灣出版習慣的繁體中文：\n\n${text}`,
      };
    case 'continue':
      return {
        systemInstruction: baseRole,
        userPrompt: `請承接以下文件脈絡與文風，自然續寫接下來兩至三個具實質內容的段落：\n\n${text || fullContext || '開始撰寫一篇關於現代數位閱讀體驗的深度文章。'}`,
      };
    case 'outline':
      return {
        systemInstruction: baseRole,
        userPrompt: `請根據以下主題或指令，規劃一份層次分明、可作為專業出版物的結構化文章大綱（使用 <h2>、<h3> 與 <ul><li> 輸出）：\n\n${customPrompt || text}`,
      };
    case 'draft':
    default:
      return {
        systemInstruction: baseRole,
        userPrompt: `請根據以下需求撰寫高品質、結構完整的內容（使用 <h2>、<h3>、<p>、<ul> 等 HTML 標籤排版）：\n\n指令：${customPrompt || text}${contextHint}`,
      };
  }
}

async function startServer(): Promise<void> {
  loadPersistedUsers();
  loadPersistedDocuments();

  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // ---------- Authentication Routes ----------
  app.post('/api/auth/register', (req, res) => {
    const { email, password, displayName, avatarColor } = req.body as {
      email?: string;
      password?: string;
      displayName?: string;
      avatarColor?: string;
    };

    const normalizedEmail = String(email || '').trim().toLowerCase();
    const cleanName = String(displayName || '').trim();
    const rawPassword = String(password || '');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      res.status(400).json({ error: '請輸入有效的電子郵件格式。' });
      return;
    }
    if (cleanName.length < 1 || cleanName.length > 40) {
      res.status(400).json({ error: '顯示名稱需為 1 至 40 個字元。' });
      return;
    }
    if (rawPassword.length < 6) {
      res.status(400).json({ error: '密碼長度至少需要 6 個字元。' });
      return;
    }
    if (usersByEmail.has(normalizedEmail)) {
      res.status(409).json({ error: '此電子郵件已經註冊過帳號，請直接登入。' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(rawPassword, salt);
    const safeColor =
      typeof avatarColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(avatarColor)
        ? avatarColor
        : '#1D4ED8';

    const newUser: StoredUserRecord = {
      id: `u-${crypto.randomBytes(8).toString('hex')}`,
      email: normalizedEmail,
      displayName: cleanName,
      avatarColor: safeColor,
      role: usersById.size === 0 ? 'admin' : 'member',
      createdAt: Date.now(),
      salt,
      passwordHash,
    };

    usersById.set(newUser.id, newUser);
    usersByEmail.set(normalizedEmail, newUser);
    persistUsersNow();

    const token = signAuthToken(newUser.id);
    res.status(201).json({ token, user: sanitizeUser(newUser) });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body as { email?: string; password?: string };
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const rawPassword = String(password || '');

    const user = usersByEmail.get(normalizedEmail);
    if (!user || !verifyPassword(rawPassword, user.salt, user.passwordHash)) {
      res.status(401).json({ error: '電子郵件或密碼不正確。' });
      return;
    }

    const token = signAuthToken(user.id);
    res.json({ token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const auth = getAuthenticatedUser(req);
    if (auth) {
      revokedTokenIds.add(auth.jti);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req, res) => {
    const auth = getAuthenticatedUser(req);
    if (!auth) {
      res.status(401).json({ error: '尚未登入或工作階段已過期。' });
      return;
    }
    res.json({ user: sanitizeUser(auth.user) });
  });

  app.patch('/api/auth/profile', (req, res) => {
    const auth = getAuthenticatedUser(req);
    if (!auth) {
      res.status(401).json({ error: '請先登入帳號後再修改設定。' });
      return;
    }
    const { displayName, avatarColor, currentPassword, newPassword } = req.body as {
      displayName?: string;
      avatarColor?: string;
      currentPassword?: string;
      newPassword?: string;
    };

    const user = auth.user;
    if (typeof displayName === 'string') {
      const cleanName = displayName.trim();
      if (cleanName.length < 1 || cleanName.length > 40) {
        res.status(400).json({ error: '顯示名稱需為 1 至 40 個字元。' });
        return;
      }
      user.displayName = cleanName;
    }
    if (typeof avatarColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(avatarColor)) {
      user.avatarColor = avatarColor;
    }
    if (typeof newPassword === 'string' && newPassword.length > 0) {
      if (newPassword.length < 6) {
        res.status(400).json({ error: '新密碼長度至少需要 6 個字元。' });
        return;
      }
      if (!currentPassword || !verifyPassword(currentPassword, user.salt, user.passwordHash)) {
        res.status(403).json({ error: '原密碼驗證失敗，無法更新密碼。' });
        return;
      }
      const nextSalt = crypto.randomBytes(16).toString('hex');
      user.salt = nextSalt;
      user.passwordHash = hashPassword(newPassword, nextSalt);
    }

    persistUsersNow();
    res.json({ user: sanitizeUser(user) });
  });

  // ---------- Document & File Management Routes ----------
  function canAccessDocument(doc: DocumentState, authUser: StoredUserRecord | null): boolean {
    if (doc.visibility !== 'private' || !doc.ownerId) return true;
    return Boolean(authUser && (authUser.id === doc.ownerId || authUser.role === 'admin'));
  }

  function canMutateDocument(doc: DocumentState, authUser: StoredUserRecord | null): boolean {
    if (!doc.ownerId) return true;
    return Boolean(authUser && (authUser.id === doc.ownerId || authUser.role === 'admin'));
  }

  // List all accessible documents
  app.get('/api/documents', (req, res) => {
    const auth = getAuthenticatedUser(req);
    const authUser = auth?.user || null;

    const items = Array.from(documents.values())
      .filter((doc) => canAccessDocument(doc, authUser))
      .map((doc) => ({
        id: doc.id,
        docType: doc.docType || 'document',
        title: doc.title,
        updatedAt: doc.updatedAt,
        activeUsers: getRoomUsers(doc.id).length,
        revision: doc.revision,
        ownerId: doc.ownerId || null,
        ownerName: doc.ownerName || null,
        visibility: doc.visibility || 'workspace',
        starred: Boolean(doc.starred),
        fileSource: doc.fileSource,
      }))
      .sort((a, b) => {
        if (a.starred !== b.starred) return a.starred ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      });
    res.json({ documents: items });
  });

  // Create or import a document, presentation, or spreadsheet
  app.post('/api/documents', (req, res) => {
    const auth = getAuthenticatedUser(req);
    const authUser = auth?.user || null;

    const {
      title,
      templateId,
      docType = 'document',
      content,
      layout,
      presentationData,
      spreadsheetData,
      fileSource,
      visibility,
    } = req.body as {
      title?: string;
      templateId?: string;
      docType?: DocumentMode;
      content?: string;
      layout?: PageLayoutSettings;
      presentationData?: PresentationData;
      spreadsheetData?: SpreadsheetData;
      fileSource?: string;
      visibility?: 'workspace' | 'private';
    };
    const prefix = docType === 'presentation' ? 'deck' : docType === 'spreadsheet' ? 'sheet' : 'doc';
    const id = `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

    let doc: DocumentState;
    if (docType === 'presentation') {
      doc = {
        id,
        docType: 'presentation',
        title: (title && title.trim()) || '未命名簡報簡案',
        content: '',
        layout: layout ? { ...DEFAULT_LAYOUT, ...layout } : { ...DEFAULT_LAYOUT },
        presentationData:
          presentationData ||
          (JSON.parse(JSON.stringify(DEFAULT_PRESENTATION_DATA)) as PresentationData),
        comments: [],
        versions: [],
        revision: 1,
        updatedAt: Date.now(),
        ownerId: authUser ? authUser.id : null,
        ownerName: authUser ? authUser.displayName : null,
        visibility: authUser && visibility === 'private' ? 'private' : 'workspace',
        fileSource,
      };
    } else if (docType === 'spreadsheet') {
      doc = {
        id,
        docType: 'spreadsheet',
        title: (title && title.trim()) || '未命名試算表',
        content: '',
        layout: layout ? { ...DEFAULT_LAYOUT, ...layout } : { ...DEFAULT_LAYOUT },
        spreadsheetData:
          spreadsheetData ||
          (JSON.parse(JSON.stringify(DEFAULT_SPREADSHEET_DATA)) as SpreadsheetData),
        comments: [],
        versions: [],
        revision: 1,
        updatedAt: Date.now(),
        ownerId: authUser ? authUser.id : null,
        ownerName: authUser ? authUser.displayName : null,
        visibility: authUser && visibility === 'private' ? 'private' : 'workspace',
        fileSource,
      };
    } else {
      const tpl = DOCUMENT_TEMPLATES.find((t) => t.id === templateId) || DOCUMENT_TEMPLATES[4];
      doc = {
        id,
        docType: 'document',
        title: (title && title.trim()) || tpl.title,
        content: typeof content === 'string' ? content : tpl.content,
        layout: layout
          ? ({ ...DEFAULT_LAYOUT, ...layout } as PageLayoutSettings)
          : (JSON.parse(JSON.stringify(tpl.layout)) as PageLayoutSettings),
        comments: [],
        versions: [],
        revision: 1,
        updatedAt: Date.now(),
        ownerId: authUser ? authUser.id : null,
        ownerName: authUser ? authUser.displayName : null,
        visibility: authUser && visibility === 'private' ? 'private' : 'workspace',
        fileSource,
      };
    }

    documents.set(id, doc);
    persistDocumentsNow();
    res.status(201).json({ document: doc });
  });

  // Get specific document
  app.get('/api/documents/:id', (req, res) => {
    const auth = getAuthenticatedUser(req);
    const doc = getOrCreateDocument(req.params.id);
    if (!canAccessDocument(doc, auth?.user || null)) {
      res.status(403).json({ error: '此檔案為私人文件，請以擁有者帳號登入後開啟。' });
      return;
    }
    res.json({ document: doc });
  });

  // Rename, star, or toggle visibility of a document
  app.patch('/api/documents/:id', (req, res) => {
    const auth = getAuthenticatedUser(req);
    const doc = documents.get(req.params.id);
    if (!doc) {
      res.status(404).json({ error: '找不到指定的檔案。' });
      return;
    }
    if (!canMutateDocument(doc, auth?.user || null)) {
      res.status(403).json({ error: '僅檔案擁有者可變更此檔案設定。' });
      return;
    }

    const { title, starred, visibility } = req.body as {
      title?: string;
      starred?: boolean;
      visibility?: 'workspace' | 'private';
    };

    if (typeof title === 'string' && title.trim()) {
      doc.title = title.trim();
      doc.revision += 1;
      doc.updatedAt = Date.now();
      broadcastToRoom(doc.id, {
        type: 'doc:remote_update',
        senderId: '__server_rename__',
        title: doc.title,
        revision: doc.revision,
        updatedAt: doc.updatedAt,
      });
    }
    if (typeof starred === 'boolean') {
      doc.starred = starred;
    }
    if (visibility === 'workspace' || visibility === 'private') {
      if (visibility === 'private' && !doc.ownerId && auth?.user) {
        doc.ownerId = auth.user.id;
        doc.ownerName = auth.user.displayName;
      }
      if (doc.ownerId) {
        doc.visibility = visibility;
      }
    }

    persistDocumentsNow();
    res.json({ document: doc });
  });

  // Duplicate a document
  app.post('/api/documents/:id/duplicate', (req, res) => {
    const auth = getAuthenticatedUser(req);
    const source = documents.get(req.params.id);
    if (!source) {
      res.status(404).json({ error: '找不到要複製的檔案。' });
      return;
    }
    if (!canAccessDocument(source, auth?.user || null)) {
      res.status(403).json({ error: '無權限複製此私人檔案。' });
      return;
    }

    const prefix =
      source.docType === 'presentation'
        ? 'deck'
        : source.docType === 'spreadsheet'
          ? 'sheet'
          : 'doc';
    const id = `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const copy: DocumentState = {
      ...(JSON.parse(JSON.stringify(source)) as DocumentState),
      id,
      title: `${source.title} (副本)`,
      revision: 1,
      updatedAt: Date.now(),
      starred: false,
      ownerId: auth?.user ? auth.user.id : null,
      ownerName: auth?.user ? auth.user.displayName : null,
      visibility: source.visibility === 'private' && auth?.user ? 'private' : 'workspace',
      comments: [],
    };
    documents.set(id, copy);
    persistDocumentsNow();
    res.status(201).json({ document: copy });
  });

  // Delete a document
  app.delete('/api/documents/:id', (req, res) => {
    const auth = getAuthenticatedUser(req);
    const doc = documents.get(req.params.id);
    if (!doc) {
      res.status(404).json({ error: '找不到要刪除的檔案。' });
      return;
    }
    if (!canMutateDocument(doc, auth?.user || null)) {
      res.status(403).json({ error: '僅檔案擁有者可刪除此檔案。' });
      return;
    }

    documents.delete(req.params.id);
    persistDocumentsNow();
    broadcastToRoom(req.params.id, {
      type: 'doc:deleted',
      docId: req.params.id,
    });
    res.json({ deleted: true, id: req.params.id });
  });

  // Streaming AI writing assistant endpoint
  app.post('/api/ai/assist', async (req, res) => {
    try {
      const { action, text, customPrompt, fullContext } = req.body as {
        action: AITaskAction;
        text?: string;
        customPrompt?: string;
        fullContext?: string;
      };

      const ai = getGeminiClient();
      const { systemInstruction, userPrompt } = buildAIPrompt(
        action,
        text || '',
        customPrompt,
        fullContext
      );

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

      const stream = await ai.models.generateContentStream({
        model: 'gemini-4-hydrogen',
        contents: userPrompt,
        config: {
          systemInstruction,
        },
      });

      for await (const chunk of stream) {
        const chunkText = chunk.text ?? '';
        if (chunkText) {
          res.write(`data: ${JSON.stringify({ chunk: chunkText })}\n\n`);
        }
      }

      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AI 寫作服務發生未知錯誤';
      if (!res.headersSent) {
        res.status(500).json({ error: message });
      } else {
        res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
        res.end();
      }
    }
  });

  // Structured AI editorial audit endpoint
  app.post('/api/ai/audit', async (req, res) => {
    try {
      const { title, contentText } = req.body as { title?: string; contentText?: string };
      if (!contentText || contentText.trim().length < 20) {
        res.status(400).json({ error: '文件內文字數過少，請至少輸入 20 字以上再進行出版審稿診斷。' });
        return;
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `請以資深出版總編輯的角度審閱以下文件，指出結構、語氣一致性、邏輯流暢度或可讀性上的具體改善建議：\n\n文件標題：${title || '未命名'}\n\n內文：\n${contentText.slice(0, 8000)}`,
        config: {
          systemInstruction:
            '請以繁體中文回覆，提供具體、可執行、專業出版等級的審稿診斷意見。',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING, description: '整體文章品質總評（2-3句）' },
              toneAssessment: { type: Type.STRING, description: '語氣與文風一致性評估' },
              structureNotes: { type: Type.STRING, description: '段落架構與節奏評估' },
              suggestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: { type: Type.STRING, description: '問題類別（如：結構、用詞、邏輯、排版）' },
                    severity: { type: Type.STRING, description: 'high, medium, 或 low' },
                    observation: { type: Type.STRING, description: '具體觀察到的問題' },
                    recommendation: { type: Type.STRING, description: '具體修改方向建議' },
                    rewriteExample: { type: Type.STRING, description: '示範改寫句（選填）' },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({ report: parsed });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AI 審稿診斷失敗';
      res.status(500).json({ error: message });
    }
  });

  // Specialized AI Suite endpoint for Presentations & Spreadsheets
  app.post('/api/ai/suite', async (req, res) => {
    try {
      const { mode, prompt, context } = req.body as {
        mode: 'generate_slides' | 'nl_to_formula' | 'sheet_insights' | 'generate_sheet_rows';
        prompt: string;
        context?: string;
      };

      const ai = getGeminiClient();

      if (mode === 'generate_slides') {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `請為以下簡報主題規劃並撰寫一份 5 至 6 頁結構清晰、可直接演講的高水準繁體中文簡報內容：\n\n主題與需求：${prompt}`,
          config: {
            systemInstruction:
              '你是頂級管理顧問與簡報設計師，請輸出繁體中文簡報結構 JSON，包含封面、雙欄分析、數據亮點與行動建議。',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                slides: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      layout: {
                        type: Type.STRING,
                        description: 'cover, title-body, two-column, 或 quote-kpi',
                      },
                      title: { type: Type.STRING },
                      subtitle: { type: Type.STRING },
                      body: { type: Type.STRING, description: '主要條列內容，多行以 \\n 分隔' },
                      rightBody: { type: Type.STRING, description: '雙欄右側內容（若非 two-column 則空字串）' },
                      kpiValue: { type: Type.STRING, description: '若為 quote-kpi 則填入關鍵數字（如 +45%）' },
                      kpiLabel: { type: Type.STRING, description: '關鍵數字說明' },
                      notes: { type: Type.STRING, description: '講者逐字備忘稿' },
                    },
                  },
                },
              },
            },
          },
        });
        res.json(JSON.parse((response.text ?? '{}').trim()));
        return;
      }

      if (mode === 'nl_to_formula') {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `目前試算表欄位參考：\n${context || ''}\n\n使用者需求：${prompt}\n\n請只回傳單一可用的試算表公式（必須以 = 開頭，可使用 SUM, AVERAGE, MIN, MAX, COUNT, MEDIAN, ROUND, IF, AND, OR, CONCAT, LEN, UPPER, LOWER），不要加上任何多餘文字或 Markdown 標記。`,
        });
        res.json({ formula: (response.text ?? '').trim().replace(/^```|```$/g, '').trim() });
        return;
      }

      if (mode === 'sheet_insights') {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `請以資深財務與數據分析師角度，分析以下試算表資料，指出關鍵趨勢、最高/最低項目與具體營運建議：\n\n${context || prompt}`,
          config: {
            systemInstruction: '請使用條理分明的繁體中文簡短分析（3-5點）。',
          },
        });
        res.json({ insights: (response.text ?? '').trim() });
        return;
      }

      if (mode === 'generate_sheet_rows') {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `請根據以下需求生成試算表二維陣列資料（含第一列標題列，數字請以純數字或 =SUM(...) 公式表示）：\n\n${prompt}`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                rows: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
              },
            },
          },
        });
        res.json(JSON.parse((response.text ?? '{}').trim()));
        return;
      }

      res.status(400).json({ error: '未知的 AI 套件指令' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AI 套件服務失敗';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws: WebSocket) => {
    let activeDocId: string | null = null;

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        switch (msg.type) {
          case 'join': {
            const docId = String(msg.docId || 'doc-welcome');
            if (activeDocId && activeDocId !== docId) {
              const prevMap = roomClients.get(activeDocId);
              prevMap?.delete(ws);
              broadcastToRoom(activeDocId, {
                type: 'presence:update',
                users: getRoomUsers(activeDocId),
              });
            }

            activeDocId = docId;
            const doc = getOrCreateDocument(docId);

            if (!roomClients.has(docId)) {
              roomClients.set(docId, new Map());
            }
            const user: CollaboratorUser = {
              clientId: String(msg.clientId || `user-${Math.random().toString(36).slice(2, 8)}`),
              name: String(msg.userName || '協作編輯者'),
              color: String(msg.userColor || '#1D4ED8'),
              activeSection: msg.activeSection ? String(msg.activeSection) : undefined,
              isTyping: false,
              joinedAt: Date.now(),
            };
            roomClients.get(docId)!.set(ws, user);

            ws.send(
              JSON.stringify({
                type: 'sync:init',
                document: doc,
                users: getRoomUsers(docId),
              })
            );

            broadcastToRoom(
              docId,
              {
                type: 'presence:update',
                users: getRoomUsers(docId),
              },
              ws
            );
            break;
          }

          case 'doc:update': {
            if (!activeDocId) return;
            const doc = getOrCreateDocument(activeDocId);
            if (typeof msg.title === 'string') doc.title = msg.title;
            if (typeof msg.content === 'string') doc.content = msg.content;
            if (msg.layout && typeof msg.layout === 'object') {
              doc.layout = { ...doc.layout, ...msg.layout };
            }
            if (msg.presentationData && typeof msg.presentationData === 'object') {
              doc.presentationData = msg.presentationData as PresentationData;
            }
            if (msg.spreadsheetData && typeof msg.spreadsheetData === 'object') {
              doc.spreadsheetData = msg.spreadsheetData as SpreadsheetData;
            }
            doc.revision += 1;
            doc.updatedAt = Date.now();
            schedulePersist();

            broadcastToRoom(
              activeDocId,
              {
                type: 'doc:remote_update',
                senderId: msg.clientId,
                title: doc.title,
                content: doc.content,
                layout: doc.layout,
                presentationData: doc.presentationData,
                spreadsheetData: doc.spreadsheetData,
                revision: doc.revision,
                updatedAt: doc.updatedAt,
              },
              ws
            );
            break;
          }

          case 'presence:cursor': {
            if (!activeDocId) return;
            const map = roomClients.get(activeDocId);
            const user = map?.get(ws);
            if (user) {
              if (typeof msg.userName === 'string') user.name = msg.userName;
              if (typeof msg.userColor === 'string') user.color = msg.userColor;
              user.activeSection = msg.activeSection;
              user.isTyping = Boolean(msg.isTyping);
              broadcastToRoom(activeDocId, {
                type: 'presence:update',
                users: getRoomUsers(activeDocId),
              });
            }
            break;
          }

          case 'comment:add': {
            if (!activeDocId) return;
            const doc = getOrCreateDocument(activeDocId);
            const comment: DocComment = msg.comment;
            if (!comment?.id || doc.comments.some((c) => c.id === comment.id)) return;
            doc.comments.unshift(comment);
            doc.updatedAt = Date.now();
            schedulePersist();
            broadcastToRoom(activeDocId, {
              type: 'comments:update',
              comments: doc.comments,
            });
            break;
          }

          case 'comment:resolve': {
            if (!activeDocId) return;
            const doc = getOrCreateDocument(activeDocId);
            doc.comments = doc.comments.map((c) =>
              c.id === msg.commentId ? { ...c, resolved: !c.resolved } : c
            );
            schedulePersist();
            broadcastToRoom(activeDocId, {
              type: 'comments:update',
              comments: doc.comments,
            });
            break;
          }

          case 'comment:reply': {
            if (!activeDocId) return;
            const doc = getOrCreateDocument(activeDocId);
            doc.comments = doc.comments.map((c) => {
              if (c.id !== msg.commentId) return c;
              if (c.replies.some((r) => r.id === msg.reply?.id)) return c;
              return { ...c, replies: [...c.replies, msg.reply] };
            });
            schedulePersist();
            broadcastToRoom(activeDocId, {
              type: 'comments:update',
              comments: doc.comments,
            });
            break;
          }

          case 'comment:delete': {
            if (!activeDocId) return;
            const doc = getOrCreateDocument(activeDocId);
            doc.comments = doc.comments.filter((c) => c.id !== msg.commentId);
            schedulePersist();
            broadcastToRoom(activeDocId, {
              type: 'comments:update',
              comments: doc.comments,
            });
            break;
          }

          case 'snapshot:create': {
            if (!activeDocId) return;
            const doc = getOrCreateDocument(activeDocId);
            const snap: DocSnapshot = msg.snapshot;
            if (!snap?.id || doc.versions.some((v) => v.id === snap.id)) return;
            doc.versions.unshift(snap);
            if (doc.versions.length > 30) {
              doc.versions = doc.versions.slice(0, 30);
            }
            schedulePersist();
            broadcastToRoom(activeDocId, {
              type: 'versions:update',
              versions: doc.versions,
            });
            break;
          }

          case 'snapshot:restore': {
            if (!activeDocId) return;
            const doc = getOrCreateDocument(activeDocId);
            const target = doc.versions.find((v) => v.id === msg.snapshotId);
            if (!target) return;
            doc.title = target.title;
            doc.content = target.content;
            doc.layout = target.layout;
            doc.revision += 1;
            doc.updatedAt = Date.now();
            schedulePersist();
            broadcastToRoom(activeDocId, {
              type: 'doc:remote_update',
              senderId: '__server_restore__',
              title: doc.title,
              content: doc.content,
              layout: doc.layout,
              revision: doc.revision,
              updatedAt: doc.updatedAt,
            });
            break;
          }
        }
      } catch {
        // Ignore malformed socket frames
      }
    });

    ws.on('close', () => {
      if (activeDocId) {
        const map = roomClients.get(activeDocId);
        map?.delete(ws);
        broadcastToRoom(activeDocId, {
          type: 'presence:update',
          users: getRoomUsers(activeDocId),
        });
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Scripta server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
