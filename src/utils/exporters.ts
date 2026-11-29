import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { PAPER_DIMENSIONS_MM } from '../constants/fonts';
import { getFontBase64ForExport } from './customFontStore';
import { evaluateCellValue, formatCellDisplay, makeCellKey } from './formulaEngine';
import {
  PageLayoutSettings,
  PresentationData,
  SpreadsheetData,
  StoredCustomFont,
} from '../types/editor';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizeFileName(title: string): string {
  return (title || 'document').replace(/[\\/:*?"<>|]/g, '_').trim() || 'document';
}

function mmToTwip(mm: number): number {
  return Math.round((mm / 25.4) * 1440);
}

function parseColorHex(colorStr: string | undefined | null): string | undefined {
  if (!colorStr) return undefined;
  const hexMatch = colorStr.match(/^#([0-9a-fA-F]{6})$/);
  if (hexMatch) return hexMatch[1].toUpperCase();
  const rgbMatch = colorStr.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
  if (rgbMatch) {
    const r = Number(rgbMatch[1]).toString(16).padStart(2, '0');
    const g = Number(rgbMatch[2]).toString(16).padStart(2, '0');
    const b = Number(rgbMatch[3]).toString(16).padStart(2, '0');
    return `${r}${g}${b}`.toUpperCase();
  }
  return undefined;
}

function extractInlineRuns(
  node: Node,
  inherited: {
    bold?: boolean;
    italics?: boolean;
    underline?: boolean;
    strike?: boolean;
    color?: string;
    font?: string;
    sizeHalfPt?: number;
    code?: boolean;
    subScript?: boolean;
    superScript?: boolean;
  } = {}
): TextRun[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent ?? '';
    if (!text) return [];
    return [
      new TextRun({
        text,
        bold: inherited.bold,
        italics: inherited.italics,
        underline: inherited.underline ? {} : undefined,
        strike: inherited.strike,
        color: inherited.color,
        font: inherited.code ? 'JetBrains Mono' : inherited.font,
        size: inherited.sizeHalfPt,
        subScript: inherited.subScript,
        superScript: inherited.superScript,
      }),
    ];
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return [];
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (tag === 'br') {
    return [new TextRun({ break: 1 })];
  }

  const next = { ...inherited };
  if (tag === 'strong' || tag === 'b') next.bold = true;
  if (tag === 'em' || tag === 'i') next.italics = true;
  if (tag === 'u') next.underline = true;
  if (tag === 's' || tag === 'del' || tag === 'strike') next.strike = true;
  if (tag === 'code') next.code = true;
  if (tag === 'sub') next.subScript = true;
  if (tag === 'sup') next.superScript = true;

  if (el.style.color) {
    const parsed = parseColorHex(el.style.color);
    if (parsed) next.color = parsed;
  }
  if (el.style.fontFamily) {
    next.font = el.style.fontFamily.replace(/["']/g, '').split(',')[0].trim();
  }
  if (el.style.fontSize) {
    const ptMatch = el.style.fontSize.match(/([\d.]+)\s*pt/i);
    const pxMatch = el.style.fontSize.match(/([\d.]+)\s*px/i);
    if (ptMatch) next.sizeHalfPt = Math.round(parseFloat(ptMatch[1]) * 2);
    else if (pxMatch) next.sizeHalfPt = Math.round(parseFloat(pxMatch[1]) * 0.75 * 2);
  }

  const runs: TextRun[] = [];
  el.childNodes.forEach((child) => {
    runs.push(...extractInlineRuns(child, next));
  });
  return runs;
}

function mapAlignment(align: string | undefined | null) {
  switch (align) {
    case 'center':
      return AlignmentType.CENTER;
    case 'right':
      return AlignmentType.RIGHT;
    case 'justify':
      return AlignmentType.BOTH;
    default:
      return AlignmentType.LEFT;
  }
}

export async function exportAsDocx(
  title: string,
  htmlContent: string,
  layout: PageLayoutSettings
): Promise<void> {
  const parser = new DOMParser();
  const docDom = parser.parseFromString(htmlContent, 'text/html');
  const defaultFontName = layout.defaultFontFamily.replace(/["']/g, '').split(',')[0].trim();
  const baseSizeHalfPt = Math.round(layout.defaultFontSizePt * 2);

  const children: Array<Paragraph | Table> = [];

  const processBlock = (el: HTMLElement): void => {
    const tag = el.tagName.toLowerCase();

    if (el.getAttribute('data-page-break') === 'true') {
      children.push(new Paragraph({ children: [new PageBreak()] }));
      return;
    }

    if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
      const headingMap = {
        h1: HeadingLevel.HEADING_1,
        h2: HeadingLevel.HEADING_2,
        h3: HeadingLevel.HEADING_3,
      } as const;
      const runs = extractInlineRuns(el, {
        bold: true,
        font: layout.headingFontFamily.replace(/["']/g, '').split(',')[0].trim(),
        sizeHalfPt: tag === 'h1' ? 40 : tag === 'h2' ? 30 : 24,
      });
      children.push(
        new Paragraph({
          heading: headingMap[tag],
          alignment: mapAlignment(el.style.textAlign || layout.textAlign),
          spacing: { before: tag === 'h1' ? 240 : 200, after: 120 },
          children: runs,
        })
      );
      return;
    }

    if (tag === 'blockquote') {
      const runs = extractInlineRuns(el, {
        italics: true,
        color: '475569',
        font: defaultFontName,
        sizeHalfPt: baseSizeHalfPt,
      });
      children.push(
        new Paragraph({
          indent: { left: 480 },
          border: {
            left: { style: BorderStyle.SINGLE, size: 12, color: 'CBD5E1', space: 12 },
          },
          spacing: { before: 140, after: 140 },
          children: runs,
        })
      );
      return;
    }

    if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(el.children).filter((c) => c.tagName.toLowerCase() === 'li');
      items.forEach((li, index) => {
        const prefix = tag === 'ol' ? `${index + 1}. ` : '• ';
        const runs = [
          new TextRun({ text: prefix, bold: true, font: defaultFontName, size: baseSizeHalfPt }),
          ...extractInlineRuns(li, { font: defaultFontName, sizeHalfPt: baseSizeHalfPt }),
        ];
        children.push(
          new Paragraph({
            indent: { left: 420 },
            spacing: { after: 80 },
            children: runs,
          })
        );
      });
      return;
    }

    if (tag === 'table') {
      const rows = Array.from(el.querySelectorAll('tr'));
      if (rows.length > 0) {
        const docxRows = rows.map((tr, rIdx) => {
          const cells = Array.from(tr.children).filter(
            (c) => c.tagName.toLowerCase() === 'td' || c.tagName.toLowerCase() === 'th'
          );
          return new TableRow({
            children: cells.map((cell) => {
              const isHeader = cell.tagName.toLowerCase() === 'th' || rIdx === 0;
              return new TableCell({
                width: { size: Math.floor(100 / Math.max(cells.length, 1)), type: WidthType.PERCENTAGE },
                shading: isHeader ? { fill: 'F1F5F9' } : undefined,
                children: [
                  new Paragraph({
                    children: extractInlineRuns(cell, {
                      bold: isHeader,
                      font: defaultFontName,
                      sizeHalfPt: baseSizeHalfPt - 2,
                    }),
                  }),
                ],
              });
            }),
          });
        });
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: docxRows,
          })
        );
      }
      return;
    }

    if (tag === 'div' && el.getAttribute('data-callout') === 'true') {
      const runs = extractInlineRuns(el, {
        font: defaultFontName,
        sizeHalfPt: baseSizeHalfPt,
      });
      children.push(
        new Paragraph({
          shading: { fill: 'EFF6FF' },
          spacing: { before: 120, after: 120 },
          indent: { left: 240, right: 240 },
          children: runs,
        })
      );
      return;
    }

    if (tag === 'pre') {
      children.push(
        new Paragraph({
          shading: { fill: 'F8FAFC' },
          spacing: { before: 120, after: 120 },
          children: [
            new TextRun({
              text: el.textContent || '',
              font: 'JetBrains Mono',
              size: 19,
            }),
          ],
        })
      );
      return;
    }

    const runs = extractInlineRuns(el, {
      font: defaultFontName,
      sizeHalfPt: baseSizeHalfPt,
    });
    if (runs.length > 0) {
      children.push(
        new Paragraph({
          alignment: mapAlignment(el.style.textAlign || layout.textAlign),
          indent:
            layout.firstLineIndentEm > 0
              ? { firstLine: Math.round(layout.firstLineIndentEm * layout.defaultFontSizePt * 20) }
              : undefined,
          spacing: {
            after: Math.round(layout.paragraphSpacingPt * 20),
            line: Math.round(layout.lineHeight * 240),
          },
          children: runs,
        })
      );
    }
  };

  Array.from(docDom.body.children).forEach((child) => {
    if (child instanceof HTMLElement) {
      processBlock(child);
    }
  });

  if (children.length === 0) {
    children.push(new Paragraph({ children: [new TextRun('')] }));
  }

  const dim = PAPER_DIMENSIONS_MM[layout.paperSize];
  const pageWidthMm = layout.orientation === 'portrait' ? dim.widthMm : dim.heightMm;
  const pageHeightMm = layout.orientation === 'portrait' ? dim.heightMm : dim.widthMm;

  const doc = new Document({
    title,
    creator: '墨稿 Scripta',
    sections: [
      {
        properties: {
          page: {
            size: {
              width: mmToTwip(pageWidthMm),
              height: mmToTwip(pageHeightMm),
            },
            margin: {
              top: mmToTwip(layout.margins.top),
              right: mmToTwip(layout.margins.right),
              bottom: mmToTwip(layout.margins.bottom),
              left: mmToTwip(layout.margins.left),
            },
          },
          column:
            layout.columns > 1
              ? {
                  count: layout.columns,
                  space: mmToTwip(layout.columnGapMm),
                  separate: layout.columnRule,
                }
              : undefined,
        },
        headers: layout.headerText
          ? {
              default: new Header({
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    children: [
                      new TextRun({
                        text: layout.headerText,
                        size: 18,
                        color: '64748B',
                        font: defaultFontName,
                      }),
                    ],
                  }),
                ],
              }),
            }
          : undefined,
        footers:
          layout.footerText || layout.showPageNumbers
            ? {
                default: new Footer({
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        ...(layout.footerText
                          ? [
                              new TextRun({
                                text: `${layout.footerText}   `,
                                size: 18,
                                color: '64748B',
                                font: defaultFontName,
                              }),
                            ]
                          : []),
                        ...(layout.showPageNumbers
                          ? [
                              new TextRun({
                                children: ['第 ', PageNumber.CURRENT, ' 頁 / 共 ', PageNumber.TOTAL_PAGES, ' 頁'],
                                size: 18,
                                color: '64748B',
                                font: defaultFontName,
                              }),
                            ]
                          : []),
                      ],
                    }),
                  ],
                }),
              }
            : undefined,
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, `${sanitizeFileName(title)}.docx`);
}

function getCssFontFormatInfo(fmt: string): { mime: string; format: string } {
  switch (fmt.toLowerCase()) {
    case 'woff2':
      return { mime: 'font/woff2', format: 'woff2' };
    case 'woff':
      return { mime: 'font/woff', format: 'woff' };
    case 'otf':
      return { mime: 'font/otf', format: 'opentype' };
    case 'ttc':
      return { mime: 'font/collection', format: 'truetype' };
    default:
      return { mime: 'font/ttf', format: 'truetype' };
  }
}

export async function exportAsHtml(
  title: string,
  htmlContent: string,
  layout: PageLayoutSettings,
  customFonts: StoredCustomFont[]
): Promise<void> {
  const fontRules = await Promise.all(
    customFonts.map(async (f) => {
      const b64 = await getFontBase64ForExport(f);
      if (!b64) return '';
      const { mime, format } = getCssFontFormatInfo(f.format);
      return `
    @font-face {
      font-family: "${f.name}";
      src: url("data:${mime};base64,${b64}") format("${format}");
      font-weight: 100 900;
      font-display: swap;
    }`;
    })
  );
  const customFontCss = fontRules.filter(Boolean).join('\n');

  const dim = PAPER_DIMENSIONS_MM[layout.paperSize];
  const widthMm = layout.orientation === 'portrait' ? dim.widthMm : dim.heightMm;

  const fullHtml = `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title.replace(/</g, '&lt;')}</title>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;700&family=Noto+Serif+TC:wght@400;600;700&family=Playfair+Display:wght@400;700&family=Plus+Jakarta+Sans:wght@400;600;700&family=JetBrains+Mono&display=swap" rel="stylesheet" />
  <style>
    ${customFontCss}
    @page {
      size: ${layout.paperSize} ${layout.orientation};
      margin: ${layout.margins.top}mm ${layout.margins.right}mm ${layout.margins.bottom}mm ${layout.margins.left}mm;
    }
    body {
      margin: 0;
      padding: 40px 20px;
      background: #f3f2ee;
      color: #141413;
      font-family: ${layout.defaultFontFamily};
      font-size: ${layout.defaultFontSizePt}pt;
      line-height: ${layout.lineHeight};
      letter-spacing: ${layout.letterSpacingEm}em;
    }
    .sheet {
      max-width: ${widthMm}mm;
      margin: 0 auto;
      background: #ffffff;
      padding: ${layout.margins.top}mm ${layout.margins.right}mm ${layout.margins.bottom}mm ${layout.margins.left}mm;
      box-sizing: border-box;
      border: 1px solid #e4e2dc;
      column-count: ${layout.columns};
      column-gap: ${layout.columnGapMm}mm;
      column-rule: ${layout.columnRule ? '1px solid #d4d4d8' : 'none'};
    }
    h1, h2, h3 { font-family: ${layout.headingFontFamily}; column-span: ${layout.columns > 1 ? 'all' : 'none'}; }
    p { margin-bottom: ${layout.paragraphSpacingPt}pt; text-indent: ${layout.firstLineIndentEm}em; text-align: ${layout.textAlign}; }
    table { width: 100%; border-collapse: collapse; margin: 16px 0; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
    th { background: #f8fafc; font-weight: 600; }
    blockquote { border-left: 2px solid #94a3b8; margin: 16px 0; padding-left: 16px; color: #475569; font-style: italic; }
    .editorial-callout { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px 16px; margin: 14px 0; }
    .editorial-drop-cap::first-letter { float: left; font-size: 3.2em; line-height: 0.9; padding-right: 8px; font-weight: 700; }
    @media print {
      body { background: #ffffff; padding: 0; }
      .sheet { border: none; max-width: none; padding: 0; }
    }
  </style>
</head>
<body>
  <article class="sheet">
    ${htmlContent}
  </article>
</body>
</html>`;

  triggerDownload(
    new Blob([fullHtml], { type: 'text/html;charset=utf-8' }),
    `${sanitizeFileName(title)}.html`
  );
}

export function exportAsMarkdown(title: string, htmlContent: string): void {
  const parser = new DOMParser();
  const dom = parser.parseFromString(htmlContent, 'text/html');

  const inlineMd = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent || '';
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const inner = Array.from(el.childNodes).map(inlineMd).join('');
    if (tag === 'strong' || tag === 'b') return `**${inner}**`;
    if (tag === 'em' || tag === 'i') return `*${inner}*`;
    if (tag === 's' || tag === 'del') return `~~${inner}~~`;
    if (tag === 'code') return `\`${inner}\``;
    if (tag === 'a') return `[${inner}](${el.getAttribute('href') || ''})`;
    if (tag === 'br') return '\n';
    return inner;
  };

  const lines: string[] = [];
  Array.from(dom.body.children).forEach((child) => {
    if (!(child instanceof HTMLElement)) return;
    const tag = child.tagName.toLowerCase();
    if (child.getAttribute('data-page-break') === 'true') {
      lines.push('\n---\n');
      return;
    }
    if (tag === 'h1') lines.push(`# ${inlineMd(child)}\n`);
    else if (tag === 'h2') lines.push(`## ${inlineMd(child)}\n`);
    else if (tag === 'h3') lines.push(`### ${inlineMd(child)}\n`);
    else if (tag === 'blockquote') lines.push(`> ${inlineMd(child).trim()}\n`);
    else if (tag === 'pre') lines.push(`\`\`\`\n${child.textContent || ''}\n\`\`\`\n`);
    else if (tag === 'ul') {
      Array.from(child.children).forEach((li) => lines.push(`- ${inlineMd(li)}`));
      lines.push('');
    } else if (tag === 'ol') {
      Array.from(child.children).forEach((li, idx) => lines.push(`${idx + 1}. ${inlineMd(li)}`));
      lines.push('');
    } else if (tag === 'table') {
      const rows = Array.from(child.querySelectorAll('tr'));
      rows.forEach((tr, rIdx) => {
        const cols = Array.from(tr.children).map((c) => inlineMd(c).replace(/\n/g, ' ').trim());
        lines.push(`| ${cols.join(' | ')} |`);
        if (rIdx === 0) {
          lines.push(`| ${cols.map(() => '---').join(' | ')} |`);
        }
      });
      lines.push('');
    } else {
      const txt = inlineMd(child).trim();
      if (txt) lines.push(`${txt}\n`);
    }
  });

  triggerDownload(
    new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' }),
    `${sanitizeFileName(title)}.md`
  );
}

function encodeRtfUnicode(str: string): string {
  let out = '';
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code === 10) {
      out += '\\par\n';
    } else if (code === 92 || code === 123 || code === 125) {
      out += `\\${str[i]}`;
    } else if (code < 128) {
      out += str[i];
    } else {
      const signed = code > 32767 ? code - 65536 : code;
      out += `\\u${signed}?`;
    }
  }
  return out;
}

export function exportAsRtf(
  title: string,
  htmlContent: string,
  layout: PageLayoutSettings
): void {
  const parser = new DOMParser();
  const dom = parser.parseFromString(htmlContent, 'text/html');
  const fontName = layout.defaultFontFamily.replace(/["']/g, '').split(',')[0].trim();

  const bodyParts: string[] = [];
  Array.from(dom.body.children).forEach((child) => {
    if (!(child instanceof HTMLElement)) return;
    const tag = child.tagName.toLowerCase();
    const txt = (child.textContent || '').trim();
    if (!txt) return;
    if (tag === 'h1') {
      bodyParts.push(`{\\pard\\sa240\\b\\fs36 ${encodeRtfUnicode(txt)}\\par}`);
    } else if (tag === 'h2') {
      bodyParts.push(`{\\pard\\sb180\\sa160\\b\\fs28 ${encodeRtfUnicode(txt)}\\par}`);
    } else if (tag === 'h3') {
      bodyParts.push(`{\\pard\\sb140\\sa120\\b\\fs24 ${encodeRtfUnicode(txt)}\\par}`);
    } else {
      bodyParts.push(`{\\pard\\sa180\\fs${Math.round(layout.defaultFontSizePt * 2)} ${encodeRtfUnicode(txt)}\\par}`);
    }
  });

  const rtf = `{\\rtf1\\ansi\\deff0
{\\fonttbl{\\f0\\fnil\\fcharset136 ${fontName};}}
\\viewkind4\\uc1\\pard\\f0
${bodyParts.join('\n')}
}`;

  triggerDownload(
    new Blob([rtf], { type: 'application/rtf;charset=utf-8' }),
    `${sanitizeFileName(title)}.rtf`
  );
}

export function exportAsLatex(title: string, htmlContent: string): void {
  const parser = new DOMParser();
  const dom = parser.parseFromString(htmlContent, 'text/html');
  const escapeTex = (s: string) =>
    s.replace(/\\/g, '\\textbackslash{}').replace(/([&%$#_{}])/g, '\\$1');

  const blocks: string[] = [];
  Array.from(dom.body.children).forEach((child) => {
    if (!(child instanceof HTMLElement)) return;
    const tag = child.tagName.toLowerCase();
    const txt = (child.textContent || '').trim();
    if (!txt) return;
    if (tag === 'h1') blocks.push(`\\section*{${escapeTex(txt)}}`);
    else if (tag === 'h2') blocks.push(`\\subsection{${escapeTex(txt)}}`);
    else if (tag === 'h3') blocks.push(`\\subsubsection{${escapeTex(txt)}}`);
    else if (tag === 'blockquote') blocks.push(`\\begin{quote}\n${escapeTex(txt)}\n\\end{quote}`);
    else if (tag === 'ul') {
      const items = Array.from(child.children)
        .map((li) => `  \\item ${escapeTex(li.textContent || '')}`)
        .join('\n');
      blocks.push(`\\begin{itemize}\n${items}\n\\end{itemize}`);
    } else if (tag === 'ol') {
      const items = Array.from(child.children)
        .map((li) => `  \\item ${escapeTex(li.textContent || '')}`)
        .join('\n');
      blocks.push(`\\begin{enumerate}\n${items}\n\\end{enumerate}`);
    } else {
      blocks.push(`${escapeTex(txt)}\n`);
    }
  });

  const tex = `\\documentclass[12pt,a4paper]{article}
\\usepackage{xeCJK}
\\setCJKmainfont{Noto Serif TC}
\\usepackage[margin=2.4cm]{geometry}
\\title{${escapeTex(title)}}
\\date{}

\\begin{document}
\\maketitle

${blocks.join('\n\n')}

\\end{document}
`;

  triggerDownload(
    new Blob([tex], { type: 'application/x-tex;charset=utf-8' }),
    `${sanitizeFileName(title)}.tex`
  );
}

export function exportAsPlainText(title: string, htmlContent: string): void {
  const parser = new DOMParser();
  const dom = parser.parseFromString(htmlContent, 'text/html');
  const lines: string[] = [];
  Array.from(dom.body.children).forEach((child) => {
    const txt = (child.textContent || '').trim();
    if (txt) lines.push(txt);
  });
  triggerDownload(
    new Blob([lines.join('\n\n')], { type: 'text/plain;charset=utf-8' }),
    `${sanitizeFileName(title)}.txt`
  );
}

export function exportAsJsonBackup(
  title: string,
  htmlContent: string,
  layout: PageLayoutSettings
): void {
  const payload = {
    schema: 'scripta-document-v1',
    exportedAt: new Date().toISOString(),
    title,
    layout,
    content: htmlContent,
  };
  triggerDownload(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }),
    `${sanitizeFileName(title)}.scripta.json`
  );
}

export function exportPrintVectorPdf(layout: PageLayoutSettings): void {
  const styleId = 'scripta-dynamic-print-page';
  let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = styleId;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = `
    @page {
      size: ${layout.paperSize} ${layout.orientation};
      margin: ${layout.margins.top}mm ${layout.margins.right}mm ${layout.margins.bottom}mm ${layout.margins.left}mm;
    }
  `;
  window.print();
}

// ---------- Presentation Exporters ----------

export async function exportPresentationAsHtml(
  title: string,
  presentation: PresentationData,
  customFonts: StoredCustomFont[]
): Promise<void> {
  const fontRules = await Promise.all(
    customFonts.map(async (f) => {
      const b64 = await getFontBase64ForExport(f);
      if (!b64) return '';
      const { mime, format } = getCssFontFormatInfo(f.format);
      return `@font-face { font-family: "${f.name}"; src: url("data:${mime};base64,${b64}") format("${format}"); font-weight: 100 900; }`;
    })
  );

  const slidesHtml = presentation.slides
    .map(
      (s, i) => `
    <section class="slide ${i === 0 ? 'active' : ''}" style="background:${s.bgColor};color:${s.textColor};font-family:${s.bodyFont};text-align:${s.align || 'left'}">
      <div class="slide-inner">
        <div class="slide-kicker" style="color:${s.accentColor}">SLIDE ${i + 1} / ${presentation.slides.length}</div>
        <h1 style="font-family:${s.headingFont};font-size:${s.titleSizePt || 28}pt">${s.title.replace(/</g, '&lt;')}</h1>
        ${s.subtitle ? `<p class="subtitle">${s.subtitle.replace(/</g, '&lt;')}</p>` : ''}
        ${s.kpiValue ? `<div class="kpi"><span class="kpi-val" style="color:${s.accentColor}">${s.kpiValue}</span><span class="kpi-lbl">${s.kpiLabel || ''}</span></div>` : ''}
        <div class="cols ${s.layout === 'two-column' ? 'two' : ''}">
          <div class="body">${s.body.replace(/</g, '&lt;').replace(/\n/g, '<br/>')}</div>
          ${s.layout === 'two-column' ? `<div class="body">${s.rightBody.replace(/</g, '&lt;').replace(/\n/g, '<br/>')}</div>` : ''}
        </div>
      </div>
    </section>`
    )
    .join('\n');

  const html = `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8" />
  <title>${title.replace(/</g, '&lt;')}</title>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;600;700&family=Noto+Serif+TC:wght@400;700&family=Playfair+Display:wght@600;700&display=swap" rel="stylesheet" />
  <style>
    ${fontRules.join('\n')}
    * { box-sizing: border-box; }
    body { margin: 0; background: #0f172a; font-family: "Noto Sans TC", sans-serif; overflow: hidden; }
    .deck { width: 100vw; height: 100vh; position: relative; }
    .slide { position: absolute; inset: 0; display: none; padding: 8vh 8vw; flex-direction: column; justify-content: center; }
    .slide.active { display: flex; }
    .slide-kicker { font-size: 12px; letter-spacing: 0.12em; font-weight: 700; margin-bottom: 16px; }
    h1 { margin: 0 0 12px; line-height: 1.25; }
    .subtitle { font-size: 16pt; opacity: 0.78; margin: 0 0 28px; }
    .cols { display: grid; gap: 36px; font-size: 15pt; line-height: 1.75; }
    .cols.two { grid-template-columns: 1fr 1fr; }
    .kpi { margin: 18px 0 24px; }
    .kpi-val { font-size: 54pt; font-weight: 800; display: block; line-height: 1.1; }
    .kpi-lbl { font-size: 13pt; opacity: 0.75; }
    .nav { position: fixed; bottom: 20px; right: 24px; display: flex; gap: 8px; z-index: 20; }
    .nav button { padding: 8px 14px; border-radius: 6px; border: 1px solid rgba(255,255,255,0.25); background: rgba(15,23,42,0.75); color: #fff; cursor: pointer; }
  </style>
</head>
<body>
  <div class="deck">${slidesHtml}</div>
  <div class="nav">
    <button onclick="go(-1)">上一頁</button>
    <button onclick="go(1)">下一頁</button>
  </div>
  <script>
    let idx = 0;
    const slides = document.querySelectorAll('.slide');
    function go(d) {
      slides[idx].classList.remove('active');
      idx = (idx + d + slides.length) % slides.length;
      slides[idx].classList.add('active');
    }
    window.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === ' ') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    });
  </script>
</body>
</html>`;

  triggerDownload(
    new Blob([html], { type: 'text/html;charset=utf-8' }),
    `${sanitizeFileName(title)}.slides.html`
  );
}

export function exportPresentationAsMarkdown(title: string, presentation: PresentationData): void {
  const md = presentation.slides
    .map((s, idx) => {
      const parts = [`## Slide ${idx + 1}: ${s.title}`];
      if (s.subtitle) parts.push(`*${s.subtitle}*`);
      if (s.kpiValue) parts.push(`**${s.kpiValue}** — ${s.kpiLabel || ''}`);
      if (s.body) parts.push(s.body);
      if (s.rightBody) parts.push(s.rightBody);
      if (s.notes) parts.push(`> 講者備忘：${s.notes}`);
      return parts.join('\n\n');
    })
    .join('\n\n---\n\n');
  triggerDownload(
    new Blob([`# ${title}\n\n${md}`], { type: 'text/markdown;charset=utf-8' }),
    `${sanitizeFileName(title)}.md`
  );
}

export function exportPresentationAsJson(title: string, presentation: PresentationData): void {
  triggerDownload(
    new Blob([JSON.stringify({ schema: 'scripta-presentation-v1', title, presentation }, null, 2)], {
      type: 'application/json;charset=utf-8',
    }),
    `${sanitizeFileName(title)}.slides.json`
  );
}

// ---------- Spreadsheet Exporters ----------

export function exportSpreadsheetAsCsv(title: string, sheet: SpreadsheetData): void {
  let maxRow = 0;
  let maxCol = 0;
  Object.keys(sheet.cells).forEach((key) => {
    const m = key.match(/^([A-Z]+)(\d+)$/);
    if (!m) return;
    const r = parseInt(m[2], 10) - 1;
    let c = 0;
    for (let i = 0; i < m[1].length; i++) c = c * 26 + (m[1].charCodeAt(i) - 64);
    c -= 1;
    if (sheet.cells[key]?.raw !== '') {
      maxRow = Math.max(maxRow, r);
      maxCol = Math.max(maxCol, c);
    }
  });

  const rows: string[] = [];
  for (let r = 0; r <= maxRow; r++) {
    const cols: string[] = [];
    for (let c = 0; c <= maxCol; c++) {
      const key = makeCellKey(r, c);
      const cell = sheet.cells[key];
      const evaluated = evaluateCellValue(key, sheet.cells);
      const formatted = formatCellDisplay(evaluated, cell?.style?.numberFormat);
      const escaped = `"${String(formatted).replace(/"/g, '""')}"`;
      cols.push(escaped);
    }
    rows.push(cols.join(','));
  }

  // UTF-8 BOM for seamless Excel Traditional Chinese support
  const bom = '\uFEFF';
  triggerDownload(
    new Blob([bom + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' }),
    `${sanitizeFileName(title)}.csv`
  );
}

export function exportSpreadsheetAsExcelHtml(title: string, sheet: SpreadsheetData): void {
  let maxRow = 0;
  let maxCol = 0;
  Object.keys(sheet.cells).forEach((key) => {
    const m = key.match(/^([A-Z]+)(\d+)$/);
    if (!m) return;
    const r = parseInt(m[2], 10) - 1;
    let c = 0;
    for (let i = 0; i < m[1].length; i++) c = c * 26 + (m[1].charCodeAt(i) - 64);
    c -= 1;
    if (sheet.cells[key]?.raw !== '') {
      maxRow = Math.max(maxRow, r);
      maxCol = Math.max(maxCol, c);
    }
  });

  const trs: string[] = [];
  for (let r = 0; r <= maxRow; r++) {
    const tds: string[] = [];
    for (let c = 0; c <= maxCol; c++) {
      const key = makeCellKey(r, c);
      const cell = sheet.cells[key];
      const val = formatCellDisplay(
        evaluateCellValue(key, sheet.cells),
        cell?.style?.numberFormat
      );
      const st = cell?.style;
      const css = [
        st?.bold ? 'font-weight:bold' : '',
        st?.italic ? 'font-style:italic' : '',
        st?.color ? `color:${st.color}` : '',
        st?.bgColor ? `background:${st.bgColor}` : '',
        st?.align ? `text-align:${st.align}` : '',
        st?.fontFamily ? `font-family:${st.fontFamily}` : '',
      ]
        .filter(Boolean)
        .join(';');
      tds.push(`<td style="${css}">${String(val).replace(/</g, '&lt;')}</td>`);
    }
    trs.push(`<tr>${tds.join('')}</tr>`);
  }

  const xlsHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="UTF-8"/></head><body><table border="1">${trs.join('')}</table></body></html>`;
  triggerDownload(
    new Blob([xlsHtml], { type: 'application/vnd.ms-excel;charset=utf-8' }),
    `${sanitizeFileName(title)}.xls`
  );
}

export function exportSpreadsheetAsJson(title: string, sheet: SpreadsheetData): void {
  triggerDownload(
    new Blob([JSON.stringify({ schema: 'scripta-spreadsheet-v1', title, sheet }, null, 2)], {
      type: 'application/json;charset=utf-8',
    }),
    `${sanitizeFileName(title)}.sheet.json`
  );
}

