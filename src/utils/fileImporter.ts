import JSZip from 'jszip';
import { DEFAULT_LAYOUT } from '../constants/templates';
import { PRESENTATION_THEMES } from '../constants/suiteSeeds';
import { makeCellKey } from './formulaEngine';
import {
  DocumentMode,
  PageLayoutSettings,
  PresentationData,
  SlideItem,
  SpreadsheetCell,
  SpreadsheetData,
} from '../types/editor';

export interface ImportedFileResult {
  docType: DocumentMode;
  detectedReason: string;
  title: string;
  content: string;
  layout: PageLayoutSettings;
  presentationData?: PresentationData;
  spreadsheetData?: SpreadsheetData;
  fileSource: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripExtension(filename: string): string {
  return filename.replace(/\.(scripta|slides|sheet)?\.[^.]+$/i, '').replace(/\.[^.]+$/, '') || '未命名匯入檔案';
}

function sanitizeUntrustedHtml(rawHtml: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');

  const blockedTags = ['script', 'style', 'iframe', 'object', 'embed', 'form', 'link', 'meta', 'base'];
  blockedTags.forEach((tag) => {
    doc.querySelectorAll(tag).forEach((el) => el.remove());
  });

  doc.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
      } else if (
        (name === 'href' || name === 'src' || name === 'xlink:href') &&
        (val.startsWith('javascript:') ||
          val.startsWith('vbscript:') ||
          val.startsWith('data:text/html'))
      ) {
        el.removeAttribute(attr.name);
      }
    }
  });

  return doc.body.innerHTML;
}

function parseDelimitedText(text: string, delimiter: ',' | '\t'): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function buildSpreadsheetFromMatrix(matrix: string[][]): SpreadsheetData {
  const maxRows = Math.max(20, matrix.length + 5);
  const maxCols = Math.max(
    10,
    matrix.reduce((m, r) => Math.max(m, r.length), 0) + 2
  );
  const cells: Record<string, SpreadsheetCell> = {};

  matrix.forEach((row, r) => {
    row.forEach((val, c) => {
      const trimmed = val.trim();
      if (trimmed !== '') {
        cells[makeCellKey(r, c)] = {
          raw: trimmed,
          style:
            r === 0
              ? { bold: true, bgColor: '#18181B', color: '#FFFFFF' }
              : undefined,
        };
      }
    });
  });

  return {
    rows: maxRows,
    cols: maxCols,
    colWidths: { 0: 170 },
    freezeHeader: true,
    cells,
    defaultFontFamily: '"Noto Sans TC", "Plus Jakarta Sans", sans-serif',
    defaultFontSizePt: 11,
  };
}

function columnLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

async function parseXlsxFile(buffer: ArrayBuffer, title: string, fileName: string): Promise<ImportedFileResult> {
  const zip = await JSZip.loadAsync(buffer);
  const sharedStrings: string[] = [];

  const sharedFile = zip.file('xl/sharedStrings.xml');
  if (sharedFile) {
    const xmlText = await sharedFile.async('text');
    const xml = new DOMParser().parseFromString(xmlText, 'application/xml');
    xml.querySelectorAll('si').forEach((si) => {
      const parts = Array.from(si.querySelectorAll('t')).map((t) => t.textContent || '');
      sharedStrings.push(parts.join(''));
    });
  }

  const sheetPaths = Object.keys(zip.files)
    .filter((p) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(p))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const firstSheetPath = sheetPaths[0];
  if (!firstSheetPath) {
    throw new Error('此 XLSX 檔案內找不到任何工作表資料。');
  }

  const sheetXmlText = await zip.file(firstSheetPath)!.async('text');
  const sheetXml = new DOMParser().parseFromString(sheetXmlText, 'application/xml');

  const cells: Record<string, SpreadsheetCell> = {};
  let maxRow = 0;
  let maxCol = 0;

  sheetXml.querySelectorAll('sheetData row').forEach((rowEl) => {
    const rowIdxAttr = Number(rowEl.getAttribute('r') || '1') - 1;
    rowEl.querySelectorAll('c').forEach((cEl) => {
      const ref = cEl.getAttribute('r') || '';
      const match = ref.match(/^([A-Z]+)(\d+)$/i);
      const colIdx = match ? columnLettersToIndex(match[1].toUpperCase()) : 0;
      const rowIdx = match ? Number(match[2]) - 1 : rowIdxAttr;

      maxRow = Math.max(maxRow, rowIdx);
      maxCol = Math.max(maxCol, colIdx);

      const typeAttr = cEl.getAttribute('t');
      const formulaEl = cEl.querySelector('f');
      const valueEl = cEl.querySelector('v');
      const inlineEl = cEl.querySelector('is t');

      let raw = '';
      if (formulaEl && formulaEl.textContent) {
        raw = `=${formulaEl.textContent}`;
      } else if (typeAttr === 's' && valueEl?.textContent) {
        const idx = Number(valueEl.textContent);
        raw = sharedStrings[idx] ?? '';
      } else if (typeAttr === 'inlineStr' && inlineEl) {
        raw = inlineEl.textContent || '';
      } else if (valueEl?.textContent !== undefined && valueEl?.textContent !== null) {
        raw = valueEl.textContent;
      }

      if (raw !== '') {
        cells[makeCellKey(rowIdx, colIdx)] = {
          raw,
          style:
            rowIdx === 0
              ? { bold: true, bgColor: '#18181B', color: '#FFFFFF' }
              : undefined,
        };
      }
    });
  });

  return {
    docType: 'spreadsheet',
    detectedReason: '偵測到 Excel 工作表 (.xlsx) 結構，已自動以試算表模式開啟',
    title,
    content: '',
    layout: { ...DEFAULT_LAYOUT },
    spreadsheetData: {
      rows: Math.max(25, maxRow + 6),
      cols: Math.max(12, maxCol + 3),
      colWidths: { 0: 165 },
      freezeHeader: true,
      cells,
      defaultFontFamily: '"Noto Sans TC", "Plus Jakarta Sans", sans-serif',
      defaultFontSizePt: 11,
    },
    fileSource: fileName,
  };
}

async function parsePptxFile(buffer: ArrayBuffer, title: string, fileName: string): Promise<ImportedFileResult> {
  const zip = await JSZip.loadAsync(buffer);
  const slidePaths = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] || 0);
      const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] || 0);
      return na - nb;
    });

  if (slidePaths.length === 0) {
    throw new Error('此 PPTX 檔案內找不到投影片內容。');
  }

  const theme = PRESENTATION_THEMES['editorial-light'];
  const slides: SlideItem[] = [];

  for (let i = 0; i < slidePaths.length; i++) {
    const slidePath = slidePaths[i];
    const slideNum = slidePath.match(/slide(\d+)\.xml/i)?.[1] || String(i + 1);
    const xmlText = await zip.file(slidePath)!.async('text');
    const xml = new DOMParser().parseFromString(xmlText, 'application/xml');

    const paragraphs: string[] = [];
    xml.querySelectorAll('p').forEach((p) => {
      const texts = Array.from(p.querySelectorAll('t'))
        .map((t) => t.textContent || '')
        .join('')
        .trim();
      if (texts) paragraphs.push(texts);
    });

    let notes = '';
    const notesPath = `ppt/notesSlides/notesSlide${slideNum}.xml`;
    if (zip.file(notesPath)) {
      const notesText = await zip.file(notesPath)!.async('text');
      const notesXml = new DOMParser().parseFromString(notesText, 'application/xml');
      const noteLines: string[] = [];
      notesXml.querySelectorAll('p').forEach((p) => {
        const t = Array.from(p.querySelectorAll('t'))
          .map((n) => n.textContent || '')
          .join('')
          .trim();
        if (t && t !== slideNum) noteLines.push(t);
      });
      notes = noteLines.join('\n');
    }

    const slideTitle = paragraphs[0] || `投影片 ${i + 1}`;
    const rest = paragraphs.slice(1);
    const isCover = i === 0;

    slides.push({
      id: `slide-imp-${i + 1}-${Date.now().toString(36)}`,
      layout: isCover ? 'cover' : 'title-body',
      title: slideTitle,
      subtitle: isCover && rest[0] ? rest[0] : '',
      body: isCover ? rest.slice(1).join('\n') : rest.join('\n'),
      rightBody: '',
      notes,
      bgColor: theme.bgColor,
      textColor: theme.textColor,
      accentColor: theme.accentColor,
      headingFont: '"Noto Serif TC", "Playfair Display", serif',
      bodyFont: '"Noto Sans TC", "Plus Jakarta Sans", sans-serif',
      titleSizePt: isCover ? 34 : 26,
      bodySizePt: 15,
      align: 'left',
    });
  }

  return {
    docType: 'presentation',
    detectedReason: `偵測到 PowerPoint 簡報 (.pptx · 共 ${slides.length} 頁)，已自動以簡報工作室開啟`,
    title,
    content: '',
    layout: { ...DEFAULT_LAYOUT },
    presentationData: {
      aspectRatio: '16:9',
      themeId: 'editorial-light',
      slides,
    },
    fileSource: fileName,
  };
}

async function parseDocxFile(buffer: ArrayBuffer, title: string, fileName: string): Promise<ImportedFileResult> {
  const zip = await JSZip.loadAsync(buffer);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('此 DOCX 檔案結構不完整，找不到 document.xml。');
  }

  const xmlText = await docFile.async('text');
  const xml = new DOMParser().parseFromString(xmlText, 'application/xml');
  const bodyEl = xml.querySelector('body') || xml.documentElement;

  const extractRunHtml = (pEl: Element): string => {
    const runs = Array.from(pEl.children).filter((c) => c.localName === 'r' || c.localName === 'hyperlink');
    if (runs.length === 0) {
      return escapeHtml(pEl.textContent || '');
    }
    const parts: string[] = [];
    const renderRun = (r: Element): string => {
      const text = Array.from(r.querySelectorAll('t'))
        .map((t) => t.textContent || '')
        .join('');
      if (!text) return '';
      let html = escapeHtml(text);
      const rPr = Array.from(r.children).find((c) => c.localName === 'rPr');
      if (rPr) {
        if (rPr.querySelector('b')) html = `<strong>${html}</strong>`;
        if (rPr.querySelector('i')) html = `<em>${html}</em>`;
        if (rPr.querySelector('u')) html = `<u>${html}</u>`;
        if (rPr.querySelector('strike')) html = `<s>${html}</s>`;
      }
      return html;
    };

    runs.forEach((child) => {
      if (child.localName === 'hyperlink') {
        const inner = Array.from(child.children)
          .filter((c) => c.localName === 'r')
          .map(renderRun)
          .join('');
        parts.push(inner);
      } else {
        parts.push(renderRun(child));
      }
    });
    return parts.join('');
  };

  const blocks: string[] = [];
  let inList = false;

  const flushList = () => {
    if (inList) {
      blocks.push('</ul>');
      inList = false;
    }
  };

  Array.from(bodyEl.children).forEach((child) => {
    if (child.localName === 'p') {
      const pPr = Array.from(child.children).find((c) => c.localName === 'pPr');
      const styleVal =
        pPr?.querySelector('pStyle')?.getAttribute('w:val') ||
        pPr?.querySelector('pStyle')?.getAttribute('val') ||
        '';
      const hasNum = Boolean(pPr?.querySelector('numPr'));
      const inlineHtml = extractRunHtml(child).trim();
      if (!inlineHtml) return;

      if (hasNum) {
        if (!inList) {
          blocks.push('<ul>');
          inList = true;
        }
        blocks.push(`<li>${inlineHtml}</li>`);
        return;
      }

      flushList();
      if (/Heading1|Title|^1$/i.test(styleVal)) {
        blocks.push(`<h1>${inlineHtml}</h1>`);
      } else if (/Heading2|^2$/i.test(styleVal)) {
        blocks.push(`<h2>${inlineHtml}</h2>`);
      } else if (/Heading3|^3$/i.test(styleVal)) {
        blocks.push(`<h3>${inlineHtml}</h3>`);
      } else {
        blocks.push(`<p>${inlineHtml}</p>`);
      }
    } else if (child.localName === 'tbl') {
      flushList();
      const rowsHtml: string[] = [];
      const trs = Array.from(child.children).filter((c) => c.localName === 'tr');
      trs.forEach((tr, rIdx) => {
        const tcs = Array.from(tr.children).filter((c) => c.localName === 'tc');
        const cellsHtml = tcs
          .map((tc) => {
            const cellText = Array.from(tc.querySelectorAll('p'))
              .map((p) => extractRunHtml(p))
              .filter(Boolean)
              .join('<br/>');
            return rIdx === 0 ? `<th>${cellText || '&nbsp;'}</th>` : `<td>${cellText || '&nbsp;'}</td>`;
          })
          .join('');
        rowsHtml.push(`<tr>${cellsHtml}</tr>`);
      });
      if (rowsHtml.length > 0) {
        blocks.push(`<table><tbody>${rowsHtml.join('')}</tbody></table>`);
      }
    }
  });
  flushList();

  return {
    docType: 'document',
    detectedReason: '偵測到 Word 文件 (.docx)，已保留標題階層、樣式與表格並開啟文書編輯器',
    title,
    content: blocks.join('\n') || `<h1>${escapeHtml(title)}</h1><p></p>`,
    layout: { ...DEFAULT_LAYOUT },
    fileSource: fileName,
  };
}

function markdownToHtml(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let inCode = false;
  let codeLines: string[] = [];
  let listType: 'ul' | 'ol' | null = null;
  let tableBuffer: string[] = [];

  const formatInline = (text: string): string => {
    let s = escapeHtml(text);
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    s = s.replace(/~~([^~]+)~~/g, '<s>$1</s>');
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2">$1</a>');
    return s;
  };

  const closeList = () => {
    if (listType) {
      out.push(`</${listType}>`);
      listType = null;
    }
  };

  const flushTable = () => {
    if (tableBuffer.length === 0) return;
    const rows = tableBuffer
      .filter((l) => !/^\|?[\s:-]+\|/.test(l))
      .map((l) =>
        l
          .replace(/^\||\|$/g, '')
          .split('|')
          .map((c) => c.trim())
      );
    if (rows.length > 0) {
      const trs = rows
        .map(
          (cols, rIdx) =>
            `<tr>${cols
              .map((c) => (rIdx === 0 ? `<th>${formatInline(c)}</th>` : `<td>${formatInline(c)}</td>`))
              .join('')}</tr>`
        )
        .join('');
      out.push(`<table><tbody>${trs}</tbody></table>`);
    }
    tableBuffer = [];
  };

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      closeList();
      flushTable();
      if (!inCode) {
        inCode = true;
        codeLines = [];
      } else {
        out.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      codeLines.push(line);
      continue;
    }

    if (/^\|.*\|$/.test(line.trim())) {
      closeList();
      tableBuffer.push(line.trim());
      continue;
    }
    flushTable();

    const trimmed = line.trim();
    if (!trimmed) {
      closeList();
      continue;
    }
    if (/^---+$/.test(trimmed)) {
      closeList();
      out.push('<hr/>');
      continue;
    }
    if (trimmed.startsWith('### ')) {
      closeList();
      out.push(`<h3>${formatInline(trimmed.slice(4))}</h3>`);
    } else if (trimmed.startsWith('## ')) {
      closeList();
      out.push(`<h2>${formatInline(trimmed.slice(3))}</h2>`);
    } else if (trimmed.startsWith('# ')) {
      closeList();
      out.push(`<h1>${formatInline(trimmed.slice(2))}</h1>`);
    } else if (trimmed.startsWith('> ')) {
      closeList();
      out.push(`<blockquote><p>${formatInline(trimmed.slice(2))}</p></blockquote>`);
    } else if (/^[-*+]\s+/.test(trimmed)) {
      if (listType !== 'ul') {
        closeList();
        out.push('<ul>');
        listType = 'ul';
      }
      out.push(`<li>${formatInline(trimmed.replace(/^[-*+]\s+/, ''))}</li>`);
    } else if (/^\d+\.\s+/.test(trimmed)) {
      if (listType !== 'ol') {
        closeList();
        out.push('<ol>');
        listType = 'ol';
      }
      out.push(`<li>${formatInline(trimmed.replace(/^\d+\.\s+/, ''))}</li>`);
    } else {
      closeList();
      out.push(`<p>${formatInline(trimmed)}</p>`);
    }
  }

  closeList();
  flushTable();
  return out.join('\n');
}

function parseRtfText(rtf: string): string {
  // Decode RTF Unicode sequences \uN? and strip control words
  let text = rtf.replace(/\\par\b/g, '\n');
  text = text.replace(/\\u(-?\d+)\??/g, (_m, codeStr) => {
    const code = Number(codeStr);
    const charCode = code < 0 ? code + 65536 : code;
    return String.fromCharCode(charCode);
  });
  text = text
    .replace(/\{\\\*[^}]*\}/g, '')
    .replace(/\{\\fonttbl[^}]*\}/g, '')
    .replace(/\{\\colortbl[^}]*\}/g, '')
    .replace(/\\[a-z]+-?\d*\s?/gi, '')
    .replace(/[{}]/g, '');

  const paragraphs = text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  return paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n');
}

function parseLatexText(tex: string): string {
  const lines = tex.replace(/\r\n/g, '\n').split('\n');
  const html: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('\\documentclass') || line.startsWith('\\usepackage') || line === '\\begin{document}' || line === '\\end{document}' || line === '\\maketitle') {
      continue;
    }
    const sec = line.match(/^\\section\*?\{(.+)\}$/);
    if (sec) {
      html.push(`<h1>${escapeHtml(sec[1])}</h1>`);
      continue;
    }
    const sub = line.match(/^\\subsection\*?\{(.+)\}$/);
    if (sub) {
      html.push(`<h2>${escapeHtml(sub[1])}</h2>`);
      continue;
    }
    const subsub = line.match(/^\\subsubsection\*?\{(.+)\}$/);
    if (subsub) {
      html.push(`<h3>${escapeHtml(subsub[1])}</h3>`);
      continue;
    }
    const item = line.match(/^\\item\s+(.+)$/);
    if (item) {
      html.push(`<p>• ${escapeHtml(item[1])}</p>`);
      continue;
    }
    if (!line.startsWith('\\begin{') && !line.startsWith('\\end{') && !line.startsWith('\\title{') && !line.startsWith('\\setCJK')) {
      html.push(`<p>${escapeHtml(line)}</p>`);
    }
  }
  return html.join('\n');
}

export function detectFileModeHint(fileName: string): DocumentMode {
  const lower = fileName.toLowerCase();
  if (
    lower.endsWith('.xlsx') ||
    lower.endsWith('.xls') ||
    lower.endsWith('.csv') ||
    lower.endsWith('.tsv') ||
    lower.endsWith('.sheet.json')
  ) {
    return 'spreadsheet';
  }
  if (
    lower.endsWith('.pptx') ||
    lower.endsWith('.ppt') ||
    lower.endsWith('.slides.html') ||
    lower.endsWith('.slides.json')
  ) {
    return 'presentation';
  }
  return 'document';
}

export async function importFileIntoWorkspace(file: File): Promise<ImportedFileResult> {
  const fileName = file.name;
  const lower = fileName.toLowerCase();
  const baseTitle = stripExtension(fileName);

  // 1. Excel .xlsx
  if (lower.endsWith('.xlsx')) {
    const buffer = await file.arrayBuffer();
    return parseXlsxFile(buffer, baseTitle, fileName);
  }

  // 2. PowerPoint .pptx
  if (lower.endsWith('.pptx')) {
    const buffer = await file.arrayBuffer();
    return parsePptxFile(buffer, baseTitle, fileName);
  }

  // 3. Word .docx
  if (lower.endsWith('.docx')) {
    const buffer = await file.arrayBuffer();
    return parseDocxFile(buffer, baseTitle, fileName);
  }

  // Read text-based formats
  const text = await file.text();

  // 4. CSV / TSV
  if (lower.endsWith('.csv') || lower.endsWith('.tsv')) {
    const delimiter = lower.endsWith('.tsv') ? '\t' : ',';
    const matrix = parseDelimitedText(text, delimiter);
    return {
      docType: 'spreadsheet',
      detectedReason: `偵測到${lower.endsWith('.tsv') ? 'TSV 定位分隔' : 'CSV 逗號分隔'}表格資料（${matrix.length} 列），已自動以試算表模式開啟`,
      title: baseTitle,
      content: '',
      layout: { ...DEFAULT_LAYOUT },
      spreadsheetData: buildSpreadsheetFromMatrix(matrix),
      fileSource: fileName,
    };
  }

  // 5. JSON formats (auto-detect Scripta Document / Presentation / Spreadsheet / Array)
  if (lower.endsWith('.json')) {
    const parsed = JSON.parse(text);
    if (
      parsed &&
      (parsed.schema === 'scripta-presentation-v1' ||
        Array.isArray(parsed.slides) ||
        Array.isArray(parsed.presentation?.slides))
    ) {
      const pres: PresentationData = parsed.presentation || parsed;
      return {
        docType: 'presentation',
        detectedReason: '偵測到 JSON 簡報結構（含投影片陣列），已自動識別為簡報模式',
        title: parsed.title || baseTitle,
        content: '',
        layout: { ...DEFAULT_LAYOUT },
        presentationData: pres,
        fileSource: fileName,
      };
    }

    if (
      parsed &&
      (parsed.schema === 'scripta-spreadsheet-v1' ||
        parsed.sheet?.cells ||
        parsed.cells ||
        (Array.isArray(parsed) && Array.isArray(parsed[0])))
    ) {
      let sheet: SpreadsheetData;
      if (Array.isArray(parsed)) {
        const matrix = parsed.map((row) =>
          Array.isArray(row) ? row.map((v) => String(v ?? '')) : [String(row ?? '')]
        );
        sheet = buildSpreadsheetFromMatrix(matrix);
      } else {
        sheet = parsed.sheet || parsed;
      }
      return {
        docType: 'spreadsheet',
        detectedReason: '偵測到 JSON 試算表結構，已自動識別為試算表模式',
        title: parsed.title || baseTitle,
        content: '',
        layout: { ...DEFAULT_LAYOUT },
        spreadsheetData: sheet,
        fileSource: fileName,
      };
    }

    if (parsed && Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === 'object') {
      const keys = Object.keys(parsed[0] as Record<string, unknown>);
      const matrix = [
        keys,
        ...parsed.map((item) =>
          keys.map((k) => String((item as Record<string, unknown>)[k] ?? ''))
        ),
      ];
      return {
        docType: 'spreadsheet',
        detectedReason: `偵測到 JSON 資料集（${parsed.length} 筆紀錄），已自動轉換為試算表`,
        title: baseTitle,
        content: '',
        layout: { ...DEFAULT_LAYOUT },
        spreadsheetData: buildSpreadsheetFromMatrix(matrix),
        fileSource: fileName,
      };
    }

    if (parsed && (parsed.schema === 'scripta-document-v1' || typeof parsed.content === 'string')) {
      return {
        docType: 'document',
        detectedReason: '偵測到文件 JSON 結構，已自動識別為文件模式',
        title: parsed.title || baseTitle,
        content: sanitizeUntrustedHtml(parsed.content || ''),
        layout: parsed.layout ? { ...DEFAULT_LAYOUT, ...parsed.layout } : { ...DEFAULT_LAYOUT },
        fileSource: fileName,
      };
    }

    return {
      docType: 'document',
      detectedReason: '已匯入 JSON 純文字內容至文件編輯器',
      title: baseTitle,
      content: `<h1>${escapeHtml(baseTitle)}</h1><pre><code>${escapeHtml(JSON.stringify(parsed, null, 2))}</code></pre>`,
      layout: { ...DEFAULT_LAYOUT },
      fileSource: fileName,
    };
  }

  // 6. HTML / XLS (Excel HTML) / Slides HTML
  if (lower.endsWith('.html') || lower.endsWith('.htm') || lower.endsWith('.xls')) {
    const dom = new DOMParser().parseFromString(text, 'text/html');
    const extractedTitle = dom.title?.trim() || baseTitle;

    // Check if presentation HTML (contains multiple .slide elements)
    const slideEls = Array.from(dom.querySelectorAll('section.slide, .slide'));
    if (slideEls.length >= 2 || lower.endsWith('.slides.html')) {
      const theme = PRESENTATION_THEMES['editorial-light'];
      const slides: SlideItem[] = slideEls.map((el, idx) => {
        const h1 = el.querySelector('h1, h2')?.textContent?.trim() || `投影片 ${idx + 1}`;
        const sub = el.querySelector('.subtitle')?.textContent?.trim() || '';
        const bodyCols = Array.from(el.querySelectorAll('.body')).map((b) =>
          (b.textContent || '').trim()
        );
        const bodyText =
          bodyCols[0] ||
          Array.from(el.querySelectorAll('p, li'))
            .map((p) => p.textContent?.trim() || '')
            .filter((t) => t && t !== sub)
            .join('\n');
        return {
          id: `slide-html-${idx + 1}-${Date.now().toString(36)}`,
          layout: idx === 0 ? 'cover' : bodyCols.length > 1 ? 'two-column' : 'title-body',
          title: h1,
          subtitle: sub,
          body: bodyText,
          rightBody: bodyCols[1] || '',
          notes: '',
          bgColor: theme.bgColor,
          textColor: theme.textColor,
          accentColor: theme.accentColor,
          headingFont: '"Noto Serif TC", "Playfair Display", serif',
          bodyFont: '"Noto Sans TC", "Plus Jakarta Sans", sans-serif',
          titleSizePt: idx === 0 ? 34 : 26,
          bodySizePt: 15,
          align: 'left',
        };
      });
      return {
        docType: 'presentation',
        detectedReason: `偵測到網頁簡報檔（共 ${slides.length} 頁投影片），已自動以簡報模式開啟`,
        title: extractedTitle,
        content: '',
        layout: { ...DEFAULT_LAYOUT },
        presentationData: {
          aspectRatio: '16:9',
          themeId: 'editorial-light',
          slides,
        },
        fileSource: fileName,
      };
    }

    // Check if Excel HTML or pure tabular HTML
    const tables = dom.querySelectorAll('table');
    const isExcelXml = text.includes('urn:schemas-microsoft-com:office:excel') || lower.endsWith('.xls');
    const bodyTextWithoutTable = Array.from(dom.body.children)
      .filter((el) => el.tagName.toLowerCase() !== 'table')
      .map((el) => el.textContent?.trim() || '')
      .join('');

    if (tables.length >= 1 && (isExcelXml || bodyTextWithoutTable.length < 40)) {
      const matrix: string[][] = [];
      tables[0].querySelectorAll('tr').forEach((tr) => {
        const row = Array.from(tr.children).map((td) => (td.textContent || '').trim());
        if (row.some((v) => v !== '')) matrix.push(row);
      });
      if (matrix.length >= 1) {
        return {
          docType: 'spreadsheet',
          detectedReason: `偵測到${lower.endsWith('.xls') ? 'Excel (.xls)' : '網頁表格'}結構（${matrix.length} 列），已自動以試算表模式開啟`,
          title: extractedTitle,
          content: '',
          layout: { ...DEFAULT_LAYOUT },
          spreadsheetData: buildSpreadsheetFromMatrix(matrix),
          fileSource: fileName,
        };
      }
    }

    // Standard HTML Document
    const article = dom.querySelector('article.sheet, article, main') || dom.body;
    const cleanHtml = sanitizeUntrustedHtml(article.innerHTML);
    return {
      docType: 'document',
      detectedReason: '偵測到 HTML 圖文文件結構，已自動以文件模式開啟',
      title: extractedTitle,
      content: cleanHtml || `<h1>${escapeHtml(extractedTitle)}</h1><p></p>`,
      layout: { ...DEFAULT_LAYOUT },
      fileSource: fileName,
    };
  }

  // 7. Markdown (.md / .markdown)
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) {
    const hasExplicitSlides = /^##\s+Slide\s+\d+/im.test(text);
    const sections = text.split(/\n---+\n/).map((s) => s.trim()).filter(Boolean);
    if (hasExplicitSlides || (sections.length >= 3 && sections.every((s) => s.startsWith('#') && s.length < 1200))) {
      const theme = PRESENTATION_THEMES['editorial-light'];
      const slides: SlideItem[] = sections.map((sec, idx) => {
        const lines = sec.split('\n').map((l) => l.trim()).filter(Boolean);
        const headingLine = lines.find((l) => l.startsWith('#')) || lines[0] || `投影片 ${idx + 1}`;
        const cleanTitle = headingLine.replace(/^#+\s*(Slide\s+\d+:\s*)?/i, '');
        const bodyLines = lines
          .filter((l) => l !== headingLine && !l.startsWith('> 講者備忘：'))
          .join('\n');
        const notesLine = lines
          .filter((l) => l.startsWith('> 講者備忘：'))
          .map((l) => l.replace(/^>\s*講者備忘：/, ''))
          .join('\n');
        return {
          id: `slide-md-${idx + 1}-${Date.now().toString(36)}`,
          layout: idx === 0 ? 'cover' : 'title-body',
          title: cleanTitle,
          subtitle: '',
          body: bodyLines,
          rightBody: '',
          notes: notesLine,
          bgColor: theme.bgColor,
          textColor: theme.textColor,
          accentColor: theme.accentColor,
          headingFont: '"Noto Serif TC", "Playfair Display", serif',
          bodyFont: '"Noto Sans TC", "Plus Jakarta Sans", sans-serif',
          titleSizePt: idx === 0 ? 34 : 26,
          bodySizePt: 15,
          align: 'left',
        };
      });
      return {
        docType: 'presentation',
        detectedReason: `偵測到 Markdown 投影片分頁標記（共 ${slides.length} 頁），已自動識別為簡報模式`,
        title: baseTitle,
        content: '',
        layout: { ...DEFAULT_LAYOUT },
        presentationData: {
          aspectRatio: '16:9',
          themeId: 'editorial-light',
          slides,
        },
        fileSource: fileName,
      };
    }

    return {
      docType: 'document',
      detectedReason: '偵測到 Markdown 結構化文稿，已自動轉換標題、清單與表格並以文件模式開啟',
      title: baseTitle,
      content: markdownToHtml(text) || `<h1>${escapeHtml(baseTitle)}</h1><p></p>`,
      layout: { ...DEFAULT_LAYOUT },
      fileSource: fileName,
    };
  }

  // 8. RTF
  if (lower.endsWith('.rtf')) {
    return {
      docType: 'document',
      detectedReason: '偵測到 RTF 富文本檔案，已自動以文件模式開啟',
      title: baseTitle,
      content: parseRtfText(text) || `<h1>${escapeHtml(baseTitle)}</h1><p></p>`,
      layout: { ...DEFAULT_LAYOUT },
      fileSource: fileName,
    };
  }

  // 9. LaTeX
  if (lower.endsWith('.tex')) {
    return {
      docType: 'document',
      detectedReason: '偵測到 LaTeX 學術排版檔案，已自動轉換章節並以文件模式開啟',
      title: baseTitle,
      content: parseLatexText(text) || `<h1>${escapeHtml(baseTitle)}</h1><p></p>`,
      layout: { ...DEFAULT_LAYOUT },
      fileSource: fileName,
    };
  }

  // 10. Plain Text (.txt) — check if uniform TSV/CSV tabular data
  const nonEmptyLines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (nonEmptyLines.length >= 2) {
    const tabCounts = nonEmptyLines.map((l) => (l.match(/\t/g) || []).length);
    if (tabCounts[0] >= 2 && tabCounts.every((c) => c === tabCounts[0])) {
      const matrix = parseDelimitedText(text, '\t');
      return {
        docType: 'spreadsheet',
        detectedReason: `偵測到純文字分欄資料（${matrix.length} 列 × ${tabCounts[0] + 1} 欄），已自動識別為試算表`,
        title: baseTitle,
        content: '',
        layout: { ...DEFAULT_LAYOUT },
        spreadsheetData: buildSpreadsheetFromMatrix(matrix),
        fileSource: fileName,
      };
    }
  }

  const txtHtml = nonEmptyLines.map((line) => `<p>${escapeHtml(line)}</p>`).join('\n');
  return {
    docType: 'document',
    detectedReason: '偵測到純文字檔案，已自動轉換為文件模式編輯',
    title: baseTitle,
    content: txtHtml || `<h1>${escapeHtml(baseTitle)}</h1><p></p>`,
    layout: { ...DEFAULT_LAYOUT },
    fileSource: fileName,
  };
}
