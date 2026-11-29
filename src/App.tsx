import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import TextStyle from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import FontFamily from '@tiptap/extension-font-family';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import CharacterCount from '@tiptap/extension-character-count';
import Typography from '@tiptap/extension-typography';

import { BUILTIN_FONTS } from './constants/fonts';
import { DEFAULT_PRESENTATION_DATA, DEFAULT_SPREADSHEET_DATA } from './constants/suiteSeeds';
import { DEFAULT_LAYOUT, DOCUMENT_TEMPLATES, DocumentTemplate } from './constants/templates';
import {
  CalloutNode,
  DropCapExtension,
  FontSizeExtension,
  LineHeightExtension,
  PageBreakNode,
  TextIndentExtension,
} from './extensions/CustomExtensions';
import {
  deleteCustomFont,
  loadAllCustomFonts,
  saveUploadedFontFile,
  toFontOption,
} from './utils/customFontStore';
import { importFileIntoWorkspace } from './utils/fileImporter';
import {
  AITaskAction,
  AuthUser,
  CollaboratorUser,
  DocComment,
  DocSnapshot,
  DocumentListItem,
  DocumentMode,
  DocumentState,
  OutlineHeading,
  PageLayoutSettings,
  PresentationData,
  PrintSettings,
  SpreadsheetData,
  StoredCustomFont,
} from './types/editor';

import { TopHeader, RightPanelTab } from './components/TopHeader';
import { FormatToolbar } from './components/FormatToolbar';
import { RulerBar } from './components/RulerBar';
import { FindReplaceBar } from './components/FindReplaceBar';
import { PageCanvas } from './components/PageCanvas';
import { PresentationStudio } from './components/PresentationStudio';
import { SpreadsheetStudio } from './components/SpreadsheetStudio';
import { LeftOutlineSidebar } from './components/LeftOutlineSidebar';
import { LayoutInspector } from './components/LayoutInspector';
import { AICopilotPanel } from './components/AICopilotPanel';
import { CollaborationPanel } from './components/CollaborationPanel';
import { ExportModal } from './components/ExportModal';
import { TemplatesModal } from './components/TemplatesModal';
import { AuthModal } from './components/AuthModal';
import { FileManagerModal } from './components/FileManagerModal';
import { PrintModal } from './components/PrintModal';
import { PrintSurface } from './components/PrintSurface';

function getInitialDocId(): string {
  const params = new URLSearchParams(window.location.search);
  return params.get('doc') || 'doc-welcome';
}

function getOrCreateClientId(): string {
  const key = 'scripta_client_id';
  let id = sessionStorage.getItem(key);
  if (!id) {
    id = `usr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    sessionStorage.setItem(key, id);
  }
  return id;
}

function getInitialProfile(): { name: string; color: string } {
  const savedName = localStorage.getItem('scripta_user_name');
  const savedColor = localStorage.getItem('scripta_user_color');
  const names = ['編輯者阿澄', '審稿人子軒', '主編映彤', '撰稿人宇辰'];
  const colors = ['#1D4ED8', '#0F766E', '#B45309', '#BE123C'];
  const idx = Math.floor(Math.random() * names.length);
  return {
    name: savedName || names[idx],
    color: savedColor || colors[idx],
  };
}

export default function App() {
  const [docId, setDocId] = useState<string>(getInitialDocId);
  const [docType, setDocType] = useState<DocumentMode>(() =>
    docId.startsWith('deck-')
      ? 'presentation'
      : docId.startsWith('sheet-')
        ? 'spreadsheet'
        : 'document'
  );
  const [title, setTitle] = useState<string>(DOCUMENT_TEMPLATES[0].title);
  const [layout, setLayout] = useState<PageLayoutSettings>(DEFAULT_LAYOUT);
  const [presentationData, setPresentationData] = useState<PresentationData>(
    () => JSON.parse(JSON.stringify(DEFAULT_PRESENTATION_DATA)) as PresentationData
  );
  const [spreadsheetData, setSpreadsheetData] = useState<SpreadsheetData>(
    () => JSON.parse(JSON.stringify(DEFAULT_SPREADSHEET_DATA)) as SpreadsheetData
  );
  const [revision, setRevision] = useState<number>(1);
  const [comments, setComments] = useState<DocComment[]>([]);
  const [versions, setVersions] = useState<DocSnapshot[]>([]);
  const [users, setUsers] = useState<CollaboratorUser[]>([]);
  const [documentsList, setDocumentsList] = useState<DocumentListItem[]>([]);

  const [clientId] = useState<string>(getOrCreateClientId);
  const [profile, setProfile] = useState(getInitialProfile);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);

  const [customFonts, setCustomFonts] = useState<StoredCustomFont[]>([]);
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(true);
  const [rightTab, setRightTab] = useState<RightPanelTab>('layout');
  const [focusMode, setFocusMode] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [findOpen, setFindOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [fileManagerOpen, setFileManagerOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [printSettings, setPrintSettings] = useState<PrintSettings>({
    paperSize: 'A4',
    orientation: 'portrait',
    marginsPreset: 'normal',
    showHeaderFooter: true,
    presentationLayout: 'full',
    includeSpeakerNotes: true,
    sheetShowGridlines: true,
    sheetShowHeaders: true,
    scalePercent: 100,
  });
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [externalAITask, setExternalAITask] = useState<{
    action: AITaskAction;
    text: string;
    nonce: number;
  } | null>(null);
  const [pendingCommentQuote, setPendingCommentQuote] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const isRemoteUpdateRef = useRef(false);
  const syncTimerRef = useRef<number | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const authHeaders = useCallback(
    (extra: Record<string, string> = {}): Record<string, string> => {
      if (authToken) {
        return { ...extra, Authorization: `Bearer ${authToken}` };
      }
      return extra;
    },
    [authToken]
  );

  // Load user-uploaded custom fonts from IndexedDB
  useEffect(() => {
    loadAllCustomFonts().then(({ stored }) => {
      setCustomFonts(stored);
    });
  }, []);

  const allFonts = useMemo(() => {
    return [...customFonts.map(toFontOption), ...BUILTIN_FONTS];
  }, [customFonts]);

  // Fetch accessible room list
  const fetchDocumentsList = useCallback(async () => {
    try {
      const res = await fetch('/api/documents', {
        headers: authHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setDocumentsList(data.documents || []);
      }
    } catch {
      // Ignore transient network errors
    }
  }, [authHeaders]);

  useEffect(() => {
    fetchDocumentsList();
  }, [fetchDocumentsList]);

  const sendWsMessage = useCallback((payload: unknown) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      FontFamily,
      FontSizeExtension,
      LineHeightExtension,
      TextIndentExtension,
      DropCapExtension,
      CalloutNode,
      PageBreakNode,
      Table.configure({ resizable: true }),
      TableRow,
      TableCell,
      TableHeader,
      Image.configure({ allowBase64: true }),
      Link.configure({
        openOnClick: false,
        autolink: true,
      }),
      Placeholder.configure({
        placeholder: '開始撰寫您的內容，或直接貼上 (Ctrl+V) 截圖／拖曳圖片進入畫布...',
      }),
      Subscript,
      Superscript,
      TaskList,
      TaskItem.configure({ nested: true }),
      CharacterCount,
      Typography,
    ],
    content: DOCUMENT_TEMPLATES[0].content,
    editorProps: {
      handlePaste: (view, event) => {
        const items = event.clipboardData?.items;
        const files = event.clipboardData?.files;
        let imageFile: File | null = null;

        if (files && files.length > 0) {
          imageFile = Array.from(files).find((f) => f.type.startsWith('image/')) || null;
        }
        if (!imageFile && items) {
          for (const item of Array.from(items)) {
            if (item.type.startsWith('image/')) {
              imageFile = item.getAsFile();
              break;
            }
          }
        }

        if (imageFile) {
          event.preventDefault();
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              const { schema } = view.state;
              const node = schema.nodes.image?.create({ src: reader.result, alt: imageFile?.name || 'pasted-image' });
              if (node) {
                const tr = view.state.tr.replaceSelectionWith(node);
                view.dispatch(tr);
                showToast('已從剪貼簿貼上圖片');
              }
            }
          };
          reader.readAsDataURL(imageFile);
          return true;
        }
        return false;
      },
      handleDrop: (view, event, _slice, moved) => {
        if (moved || !event.dataTransfer?.files?.length) return false;
        const imgFiles = Array.from(event.dataTransfer.files).filter((f) =>
          f.type.startsWith('image/')
        );
        if (imgFiles.length === 0) return false;

        event.preventDefault();
        const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
        imgFiles.forEach((file) => {
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              const { schema } = view.state;
              const node = schema.nodes.image?.create({ src: reader.result, alt: file.name });
              if (node) {
                const insertPos = coords?.pos ?? view.state.selection.from;
                const tr = view.state.tr.insert(insertPos, node);
                view.dispatch(tr);
                showToast(`已插入拖曳圖片「${file.name}」`);
              }
            }
          };
          reader.readAsDataURL(file);
        });
        return true;
      },
    },
    onUpdate: ({ editor: ed }) => {
      if (isRemoteUpdateRef.current) return;
      const html = ed.getHTML();

      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = window.setTimeout(() => {
        sendWsMessage({
          type: 'doc:update',
          clientId,
          content: html,
        });
      }, 140);

      sendWsMessage({
        type: 'presence:cursor',
        isTyping: true,
      });
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = window.setTimeout(() => {
        sendWsMessage({
          type: 'presence:cursor',
          isTyping: false,
        });
      }, 1200);
    },
    onSelectionUpdate: ({ editor: ed }) => {
      const pos = ed.state.selection.from;
      let nearestHeading = '內文';
      ed.state.doc.descendants((node, nodePos) => {
        if (nodePos <= pos && node.type.name === 'heading' && node.textContent.trim()) {
          nearestHeading = node.textContent.trim().slice(0, 14);
        }
      });
      sendWsMessage({
        type: 'presence:cursor',
        activeSection: nearestHeading,
        isTyping: false,
      });
    },
  });

  const handleSelectDoc = useCallback(
    (nextId: string) => {
      if (nextId === docId) return;
      const url = new URL(window.location.href);
      url.searchParams.set('doc', nextId);
      window.history.pushState({}, '', url.toString());
      setDocId(nextId);
    },
    [docId]
  );

  // Connect WebSocket Room
  useEffect(() => {
    if (!editor) return;

    let disposed = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) return;
        setWsConnected(true);
        ws.send(
          JSON.stringify({
            type: 'join',
            docId,
            clientId,
            userName: profile.name,
            userColor: profile.color,
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'sync:init') {
            const doc = msg.document as DocumentState;
            const mode: DocumentMode = doc.docType || 'document';
            setDocType(mode);
            setTitle(doc.title);
            setLayout(doc.layout || DEFAULT_LAYOUT);
            if (doc.presentationData) setPresentationData(doc.presentationData);
            if (doc.spreadsheetData) setSpreadsheetData(doc.spreadsheetData);
            setComments(doc.comments || []);
            setVersions(doc.versions || []);
            setRevision(doc.revision || 1);
            setUsers(msg.users || []);

            if (mode !== 'document') {
              setRightTab((prev) => (prev === 'layout' || prev === 'ai' ? null : prev));
              setFocusMode(false);
              setPrintSettings((prev) => ({
                ...prev,
                paperSize: doc.layout?.paperSize || 'A4',
                orientation: 'landscape',
              }));
            } else {
              setPrintSettings((prev) => ({
                ...prev,
                paperSize: doc.layout?.paperSize || 'A4',
                orientation: doc.layout?.orientation || 'portrait',
              }));
            }

            if (mode === 'document' && editor.getHTML() !== doc.content) {
              isRemoteUpdateRef.current = true;
              editor.commands.setContent(doc.content, false);
              isRemoteUpdateRef.current = false;
            }
            fetchDocumentsList();
          } else if (msg.type === 'doc:remote_update') {
            if (msg.senderId === clientId) return;
            if (typeof msg.title === 'string') setTitle(msg.title);
            if (msg.layout) setLayout(msg.layout);
            if (msg.presentationData) setPresentationData(msg.presentationData);
            if (msg.spreadsheetData) setSpreadsheetData(msg.spreadsheetData);
            if (typeof msg.revision === 'number') setRevision(msg.revision);
            if (typeof msg.content === 'string' && editor.getHTML() !== msg.content) {
              const { from, to } = editor.state.selection;
              isRemoteUpdateRef.current = true;
              editor.commands.setContent(msg.content, false);
              const maxPos = editor.state.doc.content.size;
              editor.commands.setTextSelection({
                from: Math.min(from, maxPos),
                to: Math.min(to, maxPos),
              });
              isRemoteUpdateRef.current = false;
            }
          } else if (msg.type === 'doc:deleted') {
            fetchDocumentsList();
            if (msg.docId === docId) {
              showToast('目前檔案已被刪除，已切換至預設文件');
              handleSelectDoc('doc-welcome');
            }
          } else if (msg.type === 'presence:update') {
            setUsers(msg.users || []);
          } else if (msg.type === 'comments:update') {
            setComments(msg.comments || []);
          } else if (msg.type === 'versions:update') {
            setVersions(msg.versions || []);
          }
        } catch {
          // Ignore invalid socket frames
        }
      };

      ws.onclose = () => {
        if (disposed) return;
        setWsConnected(false);
        reconnectTimer = window.setTimeout(connect, 1800);
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId, editor]);

  // Keyboard shortcuts: Ctrl/Cmd+F for Find, Ctrl/Cmd+P for Online Print, Esc for Focus Mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        if (docType === 'document') {
          e.preventDefault();
          setFindOpen(true);
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setPrintOpen(true);
      } else if (e.key === 'Escape' && focusMode) {
        setFocusMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusMode, docType]);

  // Live Document Statistics & Headings Outline
  const { headings, stats } = useMemo(() => {
    if (!editor) {
      return {
        headings: [] as OutlineHeading[],
        stats: { cjkChars: 0, latinWords: 0, totalChars: 0, paragraphs: 0, readMinutes: 1 },
      };
    }
    const foundHeadings: OutlineHeading[] = [];
    let paragraphs = 0;

    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'heading') {
        foundHeadings.push({
          id: `h-${pos}`,
          level: node.attrs.level as 1 | 2 | 3,
          text: node.textContent.trim(),
          pos,
        });
      } else if (node.type.name === 'paragraph' && node.textContent.trim().length > 0) {
        paragraphs += 1;
      }
    });

    const plainText = editor.getText();
    const cjkChars = (plainText.match(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g) || []).length;
    const latinWords = (
      plainText
        .replace(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g, ' ')
        .match(/[a-zA-Z0-9_-]+/g) || []
    ).length;
    const totalWords = cjkChars + latinWords;
    const readMinutes = Math.max(1, Math.ceil(totalWords / 380));

    return {
      headings: foundHeadings,
      stats: {
        cjkChars,
        latinWords,
        totalChars: plainText.replace(/\s/g, '').length,
        paragraphs,
        readMinutes,
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor?.state.doc, revision]);

  const sheetCellCount = useMemo(() => {
    return Object.values(spreadsheetData.cells || {}).filter(
      (c) => c.raw !== '' || Boolean(c.imageUrl)
    ).length;
  }, [spreadsheetData.cells]);

  const handleTitleChange = (nextTitle: string) => {
    setTitle(nextTitle);
    sendWsMessage({ type: 'doc:update', clientId, title: nextTitle });
  };

  const handleLayoutChange = (patch: Partial<PageLayoutSettings>) => {
    setLayout((prev) => {
      const updated = { ...prev, ...patch };
      sendWsMessage({ type: 'doc:update', clientId, layout: updated });
      return updated;
    });
  };

  const handlePresentationChange = (next: PresentationData) => {
    setPresentationData(next);
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      sendWsMessage({ type: 'doc:update', clientId, presentationData: next });
    }, 150);
  };

  const handleSpreadsheetChange = (next: SpreadsheetData) => {
    setSpreadsheetData(next);
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      sendWsMessage({ type: 'doc:update', clientId, spreadsheetData: next });
    }, 150);
  };

  const handleCreateNewDoc = async (mode: DocumentMode = 'document', tpl?: DocumentTemplate) => {
    try {
      const res = await fetch('/api/documents', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          title: tpl?.title,
          templateId: tpl?.id || 'blank-clean',
          docType: mode,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const created = data.document as DocumentState;
        await fetchDocumentsList();
        handleSelectDoc(created.id);
        const modeName =
          mode === 'presentation' ? '簡報' : mode === 'spreadsheet' ? '試算表' : '文件';
        showToast(`已建立新${modeName}「${created.title}」`);
      }
    } catch {
      showToast('建立檔案失敗，請稍後再試');
    }
  };

  const handleSwitchMode = async (targetMode: DocumentMode) => {
    if (targetMode === docType) return;
    const match = documentsList.find((d) => d.docType === targetMode);
    if (match) {
      handleSelectDoc(match.id);
      return;
    }
    const defaultId =
      targetMode === 'presentation'
        ? 'deck-welcome'
        : targetMode === 'spreadsheet'
          ? 'sheet-welcome'
          : 'doc-welcome';
    handleSelectDoc(defaultId);
  };

  // File Upload with Auto-Detection (Document / Presentation / Spreadsheet)
  const handleUploadWorkspaceFiles = async (files: FileList | File[]) => {
    const fileArr = Array.from(files);
    let lastCreated: DocumentState | null = null;
    let lastReason = '';

    for (const file of fileArr) {
      try {
        const imported = await importFileIntoWorkspace(file);
        const res = await fetch('/api/documents', {
          method: 'POST',
          headers: authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            docType: imported.docType,
            title: imported.title,
            content: imported.content,
            layout: imported.layout,
            presentationData: imported.presentationData,
            spreadsheetData: imported.spreadsheetData,
            fileSource: imported.fileSource,
          }),
        });
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || '匯入失敗');
        }
        const data = await res.json();
        lastCreated = data.document as DocumentState;
        lastReason = imported.detectedReason;
      } catch (err) {
        showToast(
          `匯入「${file.name}」失敗：${err instanceof Error ? err.message : '格式不支援'}`
        );
      }
    }

    if (lastCreated) {
      await fetchDocumentsList();
      handleSelectDoc(lastCreated.id);
      showToast(lastReason || `已成功匯入「${lastCreated.title}」`);
    }
  };

  const handleRenameDoc = async (id: string, nextTitle: string) => {
    try {
      const res = await fetch(`/api/documents/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ title: nextTitle }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '重新命名失敗');
      if (id === docId) setTitle(nextTitle);
      await fetchDocumentsList();
      showToast(`已重新命名為「${nextTitle}」`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '重新命名失敗');
    }
  };

  const handleToggleStarDoc = async (id: string, starred: boolean) => {
    try {
      const res = await fetch(`/api/documents/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ starred }),
      });
      if (!res.ok) {
        const json = await res.json();
        throw new Error(json.error || '更新釘選狀態失敗');
      }
      await fetchDocumentsList();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '更新失敗');
    }
  };

  const handleToggleVisibilityDoc = async (id: string, visibility: 'workspace' | 'private') => {
    try {
      const res = await fetch(`/api/documents/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ visibility }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '更新權限失敗');
      await fetchDocumentsList();
      showToast(visibility === 'private' ? '已設為個人私人檔案' : '已設為工作區協作檔案');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '更新權限失敗');
    }
  };

  const handleDuplicateDoc = async (id: string) => {
    try {
      const res = await fetch(`/api/documents/${encodeURIComponent(id)}/duplicate`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '建立副本失敗');
      await fetchDocumentsList();
      handleSelectDoc(json.document.id);
      showToast(`已建立副本「${json.document.title}」`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '建立副本失敗');
    }
  };

  const handleDeleteDoc = async (id: string) => {
    try {
      const res = await fetch(`/api/documents/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '刪除檔案失敗');
      const remaining = documentsList.filter((d) => d.id !== id);
      await fetchDocumentsList();
      if (id === docId) {
        if (remaining.length > 0) {
          handleSelectDoc(remaining[0].id);
        } else {
          await handleCreateNewDoc('document');
        }
      }
      showToast('已永久刪除該檔案');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '刪除失敗');
    }
  };

  const handleApplyTemplateToCurrent = (tpl: DocumentTemplate) => {
    if (!editor) return;
    setTitle(tpl.title);
    setLayout(tpl.layout);
    isRemoteUpdateRef.current = true;
    editor.commands.setContent(tpl.content, false);
    isRemoteUpdateRef.current = false;
    sendWsMessage({
      type: 'doc:update',
      clientId,
      title: tpl.title,
      layout: tpl.layout,
      content: tpl.content,
    });
    showToast(`已套用「${tpl.name}」版面與架構`);
  };

  const handleUploadFontFile = async (file: File) => {
    const saved = await saveUploadedFontFile(file);
    setCustomFonts((prev) => [saved, ...prev]);
    if (docType === 'document' && editor) {
      editor.chain().focus().setFontFamily(saved.cssFamily).run();
    }
    showToast(`已載入自訂字型「${saved.name}」，可於文件、簡報與試算表套用`);
  };

  const handleDeleteCustomFont = async (id: string) => {
    await deleteCustomFont(id);
    setCustomFonts((prev) => prev.filter((f) => f.id !== id));
    showToast('已移除自訂字型');
  };

  const handleUpdateProfile = (name: string, color: string) => {
    setProfile({ name, color });
    localStorage.setItem('scripta_user_name', name);
    localStorage.setItem('scripta_user_color', color);
    sendWsMessage({ type: 'presence:cursor', userName: name, userColor: color });
  };

  const handleAuthSuccess = (user: AuthUser, token: string) => {
    setCurrentUser(user);
    setAuthToken(token);
    handleUpdateProfile(user.displayName, user.avatarColor);
    showToast(`歡迎回來，${user.displayName}`);
  };

  const handleLogout = async () => {
    try {
      if (authToken) {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: authHeaders(),
        });
      }
    } finally {
      setCurrentUser(null);
      setAuthToken(null);
      showToast('您已安全登出墨稿帳號');
    }
  };

  const handleAddComment = (text: string, quote?: string) => {
    const comment: DocComment = {
      id: `cmt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      authorName: profile.name,
      authorColor: profile.color,
      quote,
      text,
      resolved: false,
      createdAt: Date.now(),
      replies: [],
    };
    sendWsMessage({ type: 'comment:add', comment });
  };

  const handleCreateSnapshot = (label: string) => {
    const snap: DocSnapshot = {
      id: `snap-${Date.now().toString(36)}`,
      label,
      authorName: profile.name,
      createdAt: Date.now(),
      title,
      content: editor?.getHTML() || '',
      layout,
      wordCount: stats.cjkChars + stats.latinWords,
    };
    sendWsMessage({ type: 'snapshot:create', snapshot: snap });
    showToast(`已儲存版本快照「${label}」`);
  };

  const handleRestoreSnapshot = (snapshotId: string) => {
    sendWsMessage({ type: 'snapshot:restore', snapshotId });
    showToast('已還原至指定版本並同步所有協作者');
  };

  return (
    <div className="print-root-shell h-screen w-screen flex flex-col overflow-hidden bg-[#ECEAE4] text-zinc-900">
      {/* Top Workspace Header */}
      {!focusMode && (
        <TopHeader
          docType={docType}
          onSwitchMode={handleSwitchMode}
          title={title}
          onTitleChange={handleTitleChange}
          wordCount={stats.cjkChars + stats.latinWords}
          revision={revision}
          wsConnected={wsConnected}
          users={users}
          docId={docId}
          currentUser={currentUser}
          onOpenAuth={() => setAuthModalOpen(true)}
          onOpenFileManager={() => setFileManagerOpen(true)}
          onOpenPrint={() => setPrintOpen(true)}
          leftSidebarOpen={leftSidebarOpen}
          onToggleLeftSidebar={() => setLeftSidebarOpen((v) => !v)}
          rightTab={rightTab}
          onChangeRightTab={setRightTab}
          focusMode={focusMode}
          onToggleFocusMode={() => setFocusMode((v) => !v)}
          onOpenTemplates={() => setTemplatesOpen(true)}
          onOpenExport={() => setExportOpen(true)}
        />
      )}

      {/* Document-mode Formatting & Publishing Ribbon */}
      {docType === 'document' && (
        <FormatToolbar
          editor={editor}
          fonts={allFonts}
          layout={layout}
          zoom={zoom}
          onZoomChange={setZoom}
          onToggleFindReplace={() => setFindOpen((v) => !v)}
          onUploadFontFile={handleUploadFontFile}
        />
      )}

      {/* Find & Replace Bar */}
      {docType === 'document' && findOpen && (
        <FindReplaceBar editor={editor} onClose={() => setFindOpen(false)} />
      )}

      {/* Main 3-Pane Studio Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden print:block print:overflow-visible">
        {/* Left Outline & Room Switcher */}
        {!focusMode && leftSidebarOpen && (
          <LeftOutlineSidebar
            docType={docType}
            editor={editor}
            headings={headings}
            stats={stats}
            slideCount={presentationData.slides.length}
            sheetCellCount={sheetCellCount}
            documents={documentsList}
            activeDocId={docId}
            currentUser={currentUser}
            onSelectDoc={handleSelectDoc}
            onCreateNewDoc={(mode) => handleCreateNewDoc(mode)}
            onUploadFiles={handleUploadWorkspaceFiles}
            onDeleteDoc={handleDeleteDoc}
            onOpenFileManager={() => setFileManagerOpen(true)}
            onRefreshDocs={fetchDocumentsList}
          />
        )}

        {/* Center Studio Surface (Document / Presentation / Spreadsheet) */}
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative print:block print:overflow-visible">
          {docType === 'document' && (
            <>
              {!focusMode && <RulerBar layout={layout} zoom={zoom} />}
              <PageCanvas
                editor={editor}
                layout={layout}
                zoom={zoom}
                onLayoutChange={handleLayoutChange}
                onTriggerSelectionAI={(action, selectedText) => {
                  setRightTab('ai');
                  setExternalAITask({ action, text: selectedText, nonce: Date.now() });
                }}
                onTriggerSelectionComment={(selectedText) => {
                  setRightTab('collab');
                  setPendingCommentQuote(selectedText);
                }}
              />
            </>
          )}

          {docType === 'presentation' && (
            <PresentationStudio
              data={presentationData}
              onChange={handlePresentationChange}
              fonts={allFonts}
              onUploadFontFile={handleUploadFontFile}
            />
          )}

          {docType === 'spreadsheet' && (
            <SpreadsheetStudio
              data={spreadsheetData}
              onChange={handleSpreadsheetChange}
              fonts={allFonts}
              onUploadFontFile={handleUploadFontFile}
            />
          )}

          {/* Print-only multi-slide & full-sheet surface */}
          <PrintSurface
            docType={docType}
            title={title}
            layout={layout}
            presentationData={presentationData}
            spreadsheetData={spreadsheetData}
            printSettings={printSettings}
          />

          {focusMode && docType === 'document' && (
            <button
              type="button"
              onClick={() => setFocusMode(false)}
              className="no-print fixed top-4 right-5 z-40 px-3 py-1.5 bg-zinc-900/90 hover:bg-zinc-900 text-white text-xs font-medium rounded-md shadow-lg"
            >
              退出專注模式 (Esc)
            </button>
          )}
        </main>

        {/* Right Contextual Studio Drawer (Layout / AI / Collaboration) */}
        {!focusMode && rightTab && (
          <aside className="no-print w-80 lg:w-[340px] bg-[#FAF9F6] border-l border-zinc-200 flex flex-col shrink-0 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-zinc-200/80 bg-white flex items-center justify-between shrink-0">
              <span className="text-xs font-bold text-zinc-900">
                {rightTab === 'layout'
                  ? '出版版面與字型管理'
                  : rightTab === 'ai'
                    ? 'Gemini AI 寫作助手'
                    : '即時協作、評論與版本'}
              </span>
              <button
                type="button"
                onClick={() => setRightTab(null)}
                className="text-[11px] text-zinc-400 hover:text-zinc-800"
              >
                收合
              </button>
            </div>

            {rightTab === 'layout' && docType === 'document' && (
              <LayoutInspector
                layout={layout}
                onLayoutChange={handleLayoutChange}
                fonts={allFonts}
                customFonts={customFonts}
                onUploadFontFile={handleUploadFontFile}
                onDeleteCustomFont={handleDeleteCustomFont}
              />
            )}

            {rightTab === 'ai' && docType === 'document' && (
              <AICopilotPanel
                editor={editor}
                documentTitle={title}
                externalTask={externalAITask}
              />
            )}

            {rightTab === 'collab' && (
              <CollaborationPanel
                clientId={clientId}
                userName={profile.name}
                userColor={profile.color}
                onUpdateProfile={handleUpdateProfile}
                users={users}
                comments={comments}
                pendingQuote={pendingCommentQuote}
                onClearPendingQuote={() => setPendingCommentQuote('')}
                onAddComment={handleAddComment}
                onToggleResolveComment={(commentId) =>
                  sendWsMessage({ type: 'comment:resolve', commentId })
                }
                onReplyComment={(commentId, text) =>
                  sendWsMessage({
                    type: 'comment:reply',
                    commentId,
                    reply: {
                      id: `rep-${Date.now().toString(36)}`,
                      authorName: profile.name,
                      authorColor: profile.color,
                      text,
                      createdAt: Date.now(),
                    },
                  })
                }
                onDeleteComment={(commentId) =>
                  sendWsMessage({ type: 'comment:delete', commentId })
                }
                versions={versions}
                onCreateSnapshot={handleCreateSnapshot}
                onRestoreSnapshot={handleRestoreSnapshot}
              />
            )}
          </aside>
        )}
      </div>

      {/* Modals */}
      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        onOpenPrint={() => setPrintOpen(true)}
        docType={docType}
        title={title}
        htmlContent={editor?.getHTML() || ''}
        layout={layout}
        presentationData={presentationData}
        spreadsheetData={spreadsheetData}
        customFonts={customFonts}
      />

      <TemplatesModal
        open={templatesOpen}
        onClose={() => setTemplatesOpen(false)}
        onApplyToCurrent={handleApplyTemplateToCurrent}
        onCreateNewFromTemplate={(tpl) => handleCreateNewDoc('document', tpl)}
      />

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        currentUser={currentUser}
        authToken={authToken}
        onAuthSuccess={handleAuthSuccess}
        onProfileUpdated={(updated) => {
          setCurrentUser(updated);
          handleUpdateProfile(updated.displayName, updated.avatarColor);
          fetchDocumentsList();
        }}
        onLogout={handleLogout}
      />

      <FileManagerModal
        open={fileManagerOpen}
        onClose={() => setFileManagerOpen(false)}
        documents={documentsList}
        activeDocId={docId}
        currentUser={currentUser}
        onSelectDoc={handleSelectDoc}
        onCreateNewDoc={(mode) => handleCreateNewDoc(mode)}
        onUploadFiles={handleUploadWorkspaceFiles}
        onRenameDoc={handleRenameDoc}
        onToggleStarDoc={handleToggleStarDoc}
        onToggleVisibilityDoc={handleToggleVisibilityDoc}
        onDuplicateDoc={handleDuplicateDoc}
        onDeleteDoc={handleDeleteDoc}
      />

      <PrintModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        docType={docType}
        title={title}
        layout={layout}
        presentationData={presentationData}
        spreadsheetData={spreadsheetData}
        printSettings={printSettings}
        onChangePrintSettings={(patch) => setPrintSettings((prev) => ({ ...prev, ...patch }))}
        onUpdateDocumentLayout={handleLayoutChange}
      />

      {/* Non-blocking Toast */}
      {toastMsg && (
        <div className="no-print fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-zinc-900 text-white text-xs font-medium rounded-lg shadow-lg max-w-md text-center">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
