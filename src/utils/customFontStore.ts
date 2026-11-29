import { FontOption, StoredCustomFont } from '../types/editor';

const DB_NAME = 'scripta_custom_fonts_db';
const STORE_NAME = 'fonts';
const DB_VERSION = 1;
const STYLE_TAG_ID = 'scripta-custom-fonts-css';

const activeBlobUrls = new Map<string, string>();

function openFontDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function getFontMimeAndCssFormat(ext: string): { mime: string; cssFormat: string } {
  switch (ext.toLowerCase()) {
    case 'woff2':
      return { mime: 'font/woff2', cssFormat: 'woff2' };
    case 'woff':
      return { mime: 'font/woff', cssFormat: 'woff' };
    case 'otf':
      return { mime: 'font/otf', cssFormat: 'opentype' };
    case 'ttc':
      return { mime: 'font/collection', cssFormat: 'truetype' };
    case 'ttf':
    default:
      return { mime: 'font/ttf', cssFormat: 'truetype' };
  }
}

export function sanitizeFontName(raw: string): string {
  return raw
    .replace(/\.(ttf|otf|woff2?|ttc)$/i, '')
    .replace(/["'\\<>`]/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function syncFontFaceStylesheet(fonts: StoredCustomFont[]): void {
  let styleEl = document.getElementById(STYLE_TAG_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_TAG_ID;
    document.head.appendChild(styleEl);
  }

  const rules: string[] = [];
  for (const font of fonts) {
    let url = activeBlobUrls.get(font.id);
    if (!url) {
      const { mime } = getFontMimeAndCssFormat(font.format);
      const blob =
        font.fontBlob || (font.dataBase64 ? base64ToBlob(font.dataBase64, mime) : null);
      if (!blob) continue;
      url = URL.createObjectURL(blob);
      activeBlobUrls.set(font.id, url);
    }

    const { cssFormat } = getFontMimeAndCssFormat(font.format);
    const escapedName = font.name.replace(/"/g, '');
    rules.push(`
@font-face {
  font-family: "${escapedName}";
  src: url("${url}") format("${cssFormat}");
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
}
@font-face {
  font-family: "${escapedName}";
  src: url("${url}") format("${cssFormat}");
  font-weight: 100 900;
  font-style: italic;
  font-display: swap;
}`);
  }

  styleEl.textContent = rules.join('\n');
}

export async function registerFontInBrowser(font: StoredCustomFont): Promise<void> {
  const { mime } = getFontMimeAndCssFormat(font.format);
  const blob =
    font.fontBlob || (font.dataBase64 ? base64ToBlob(font.dataBase64, mime) : null);
  if (!blob) {
    throw new Error('字型檔案內容為空');
  }
  const buffer = await blob.arrayBuffer();

  // Register normal and bold faces via FontFace API for immediate availability
  const normalFace = new FontFace(font.name, buffer, { weight: '400', style: 'normal' });
  const loadedNormal = await normalFace.load();
  document.fonts.add(loadedNormal);

  try {
    const boldFace = new FontFace(font.name, buffer, { weight: '700', style: 'normal' });
    const loadedBold = await boldFace.load();
    document.fonts.add(loadedBold);
  } catch {
    // Variable or strict single-weight fonts still work via @font-face CSS range
  }
}

export async function loadAllCustomFonts(): Promise<{
  stored: StoredCustomFont[];
  options: FontOption[];
}> {
  try {
    const db = await openFontDB();
    const stored: StoredCustomFont[] = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result as StoredCustomFont[]);
      req.onerror = () => reject(req.error);
    });

    const validFonts: StoredCustomFont[] = [];
    for (const font of stored) {
      try {
        await registerFontInBrowser(font);
        validFonts.push(font);
      } catch {
        // Keep in list if blob exists so CSS @font-face can attempt load
        if (font.fontBlob || font.dataBase64) validFonts.push(font);
      }
    }

    const sorted = validFonts.sort((a, b) => b.addedAt - a.addedAt);
    syncFontFaceStylesheet(sorted);

    return {
      stored: sorted,
      options: sorted.map(toFontOption),
    };
  } catch {
    return { stored: [], options: [] };
  }
}

export async function saveUploadedFontFile(file: File): Promise<StoredCustomFont> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!['ttf', 'otf', 'woff', 'woff2', 'ttc'].includes(ext)) {
    throw new Error(
      `「${file.name}」格式不支援，請上傳 .ttf、.otf、.woff、.woff2 或 .ttc 字型檔`
    );
  }

  const safeName = sanitizeFontName(file.name) || `CustomFont ${Date.now()}`;
  const { mime } = getFontMimeAndCssFormat(ext);
  const fontBlob = new Blob([await file.arrayBuffer()], { type: mime });

  const fontRecord: StoredCustomFont = {
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: safeName,
    cssFamily: `"${safeName}", "Noto Sans TC", sans-serif`,
    fileName: file.name,
    format: ext.toUpperCase(),
    fileSize: file.size,
    fontBlob,
    addedAt: Date.now(),
  };

  try {
    await registerFontInBrowser(fontRecord);
  } catch (err) {
    throw new Error(
      `字型「${file.name}」無法由瀏覽器解析（${err instanceof Error ? err.message : '格式異常'}）`
    );
  }

  const db = await openFontDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(fontRecord);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  // Refresh stylesheet with all current fonts
  const all = await new Promise<StoredCustomFont[]>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve(req.result as StoredCustomFont[]);
    req.onerror = () => resolve([fontRecord]);
  });
  syncFontFaceStylesheet(all);

  return fontRecord;
}

export async function deleteCustomFont(id: string): Promise<void> {
  const url = activeBlobUrls.get(id);
  if (url) {
    URL.revokeObjectURL(url);
    activeBlobUrls.delete(id);
  }

  const db = await openFontDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  const all = await new Promise<StoredCustomFont[]>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve(req.result as StoredCustomFont[]);
    req.onerror = () => resolve([]);
  });
  syncFontFaceStylesheet(all);
}

export async function getFontBase64ForExport(font: StoredCustomFont): Promise<string> {
  if (font.dataBase64) return font.dataBase64;
  if (font.fontBlob) return blobToBase64(font.fontBlob);
  return '';
}

export function toFontOption(font: StoredCustomFont): FontOption {
  return {
    id: font.id,
    name: font.name,
    label: `${font.name} (${font.format})`,
    cssFamily: font.cssFamily,
    category: 'custom',
    sample: '自訂字型預覽 Custom Preview 123',
    isCustom: true,
    format: font.format,
  };
}
