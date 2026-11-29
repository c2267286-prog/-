import React from 'react';
import { colIndexToLetter, evaluateCellValue, formatCellDisplay, makeCellKey } from '../utils/formulaEngine';
import {
  DocumentMode,
  PageLayoutSettings,
  PresentationData,
  PrintSettings,
  SpreadsheetData,
} from '../types/editor';

interface PrintSurfaceProps {
  docType: DocumentMode;
  title: string;
  layout: PageLayoutSettings;
  presentationData: PresentationData;
  spreadsheetData: SpreadsheetData;
  printSettings: PrintSettings;
}

export const PrintSurface: React.FC<PrintSurfaceProps> = ({
  docType,
  title,
  presentationData,
  spreadsheetData,
  printSettings,
}) => {
  if (docType === 'document') {
    // Document mode prints directly from PageCanvas's live WYSIWYG sheet
    return null;
  }

  if (docType === 'presentation') {
    const slides = presentationData.slides || [];
    return (
      <div className="hidden print:block w-full bg-white text-zinc-900">
        {slides.map((slide, idx) => (
          <section
            key={slide.id}
            style={{
              backgroundColor: slide.bgColor,
              color: slide.textColor,
              fontFamily: slide.bodyFont,
              textAlign: slide.align || 'left',
              WebkitPrintColorAdjust: 'exact',
              printColorAdjust: 'exact',
              pageBreakAfter: idx < slides.length - 1 ? 'always' : 'auto',
              breakAfter: idx < slides.length - 1 ? 'page' : 'auto',
            }}
            className="w-full min-h-[175mm] p-12 flex flex-col justify-between border border-zinc-200 rounded-sm box-border mb-4"
          >
            <div className="flex items-center justify-between text-xs opacity-70">
              <span style={{ color: slide.accentColor, fontWeight: 700 }}>
                {title || '簡報'} · SLIDE {idx + 1} / {slides.length}
              </span>
              <span>墨稿 Scripta</span>
            </div>

            <div className="my-auto space-y-4">
              <h1
                className="font-bold leading-tight"
                style={{
                  fontFamily: slide.headingFont,
                  fontSize: `${slide.titleSizePt || 28}pt`,
                }}
              >
                {slide.title}
              </h1>
              {slide.subtitle && <p className="text-lg opacity-80">{slide.subtitle}</p>}
              {slide.kpiValue && (
                <div className="py-3">
                  <div className="text-5xl font-extrabold" style={{ color: slide.accentColor }}>
                    {slide.kpiValue}
                  </div>
                  {slide.kpiLabel && <div className="text-sm opacity-75 mt-1">{slide.kpiLabel}</div>}
                </div>
              )}
              <div
                className={`grid gap-8 pt-2 ${
                  slide.layout === 'two-column' || slide.layout === 'media-split'
                    ? 'grid-cols-2'
                    : 'grid-cols-1'
                }`}
              >
                <div
                  className="whitespace-pre-line leading-relaxed"
                  style={{ fontSize: `${slide.bodySizePt || 15}pt` }}
                >
                  {slide.body}
                </div>
                {slide.layout === 'two-column' && (
                  <div
                    className="whitespace-pre-line leading-relaxed border-l border-current/20 pl-6"
                    style={{ fontSize: `${slide.bodySizePt || 15}pt` }}
                  >
                    {slide.rightBody}
                  </div>
                )}
                {slide.layout === 'media-split' && slide.imageUrl && (
                  <img
                    src={slide.imageUrl}
                    alt="Slide visual"
                    className="max-h-72 w-full object-contain rounded"
                  />
                )}
              </div>
            </div>

            {printSettings.includeSpeakerNotes && slide.notes ? (
              <div className="pt-3 mt-4 border-t border-current/20 text-xs opacity-80">
                <strong>講者備忘稿：</strong>
                {slide.notes}
              </div>
            ) : (
              <div className="pt-2 border-t border-current/10 text-[10px] opacity-50 flex justify-between">
                <span>{title}</span>
                <span>第 {idx + 1} 頁</span>
              </div>
            )}
          </section>
        ))}
      </div>
    );
  }

  // Spreadsheet print surface: compute used bounds
  let maxRow = 0;
  let maxCol = 0;
  Object.keys(spreadsheetData.cells).forEach((key) => {
    const m = key.match(/^([A-Z]+)(\d+)$/);
    if (!m) return;
    const r = parseInt(m[2], 10) - 1;
    let c = 0;
    for (let i = 0; i < m[1].length; i++) c = c * 26 + (m[1].charCodeAt(i) - 64);
    c -= 1;
    if (spreadsheetData.cells[key]?.raw !== '' || spreadsheetData.cells[key]?.imageUrl) {
      maxRow = Math.max(maxRow, r);
      maxCol = Math.max(maxCol, c);
    }
  });
  maxRow = Math.max(maxRow, 5);
  maxCol = Math.max(maxCol, 4);

  return (
    <div
      className="hidden print:block w-full bg-white text-zinc-900"
      style={{
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
        fontFamily: spreadsheetData.defaultFontFamily,
      }}
    >
      <div className="mb-4 pb-2 border-b border-zinc-300 flex items-baseline justify-between">
        <h1 className="text-lg font-bold">{title || '試算表報表'}</h1>
        <span className="text-xs text-zinc-500">
          墨稿 Scripta · 列印日期 {new Date().toLocaleDateString('zh-TW')}
        </span>
      </div>

      <table className="w-full border-collapse text-xs">
        {printSettings.sheetShowHeaders && (
          <thead>
            <tr>
              <th className="w-10 border border-zinc-300 bg-zinc-100 py-1 text-center font-mono text-[10px] text-zinc-500" />
              {Array.from({ length: maxCol + 1 }).map((_, c) => (
                <th
                  key={c}
                  className="border border-zinc-300 bg-zinc-100 py-1 px-2 text-center font-mono text-[10px] text-zinc-600"
                >
                  {colIndexToLetter(c)}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {Array.from({ length: maxRow + 1 }).map((_, r) => (
            <tr key={r}>
              {printSettings.sheetShowHeaders && (
                <td className="border border-zinc-300 bg-zinc-100 py-1 text-center font-mono text-[10px] text-zinc-500">
                  {r + 1}
                </td>
              )}
              {Array.from({ length: maxCol + 1 }).map((__, c) => {
                const key = makeCellKey(r, c);
                const cell = spreadsheetData.cells[key];
                const evalVal = evaluateCellValue(key, spreadsheetData.cells);
                const display = formatCellDisplay(evalVal, cell?.style?.numberFormat);
                return (
                  <td
                    key={key}
                    className={`px-2 py-1.5 tabular-nums ${
                      printSettings.sheetShowGridlines ? 'border border-zinc-300' : 'border-b border-zinc-200'
                    }`}
                    style={{
                      fontFamily: cell?.style?.fontFamily || spreadsheetData.defaultFontFamily,
                      fontSize: `${cell?.style?.fontSizePt || spreadsheetData.defaultFontSizePt}pt`,
                      fontWeight: cell?.style?.bold ? 700 : 400,
                      fontStyle: cell?.style?.italic ? 'italic' : 'normal',
                      textDecoration: cell?.style?.underline ? 'underline' : 'none',
                      color: cell?.style?.color || '#18181B',
                      backgroundColor: cell?.style?.bgColor || undefined,
                      textAlign:
                        cell?.style?.align || (typeof evalVal === 'number' ? 'right' : 'left'),
                    }}
                  >
                    {cell?.imageUrl ? (
                      <div className="flex items-center gap-1.5">
                        <img src={cell.imageUrl} alt="" className="max-h-10 max-w-16 object-contain" />
                        {display && <span>{display}</span>}
                      </div>
                    ) : (
                      display
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
