import React from 'react';
import { FileText, Presentation, Printer, Table2, X } from 'lucide-react';
import { PAPER_DIMENSIONS_MM } from '../constants/fonts';
import {
  DocumentMode,
  PageLayoutSettings,
  PaperSizeKey,
  PresentationData,
  PrintSettings,
  SpreadsheetData,
} from '../types/editor';

interface PrintModalProps {
  open: boolean;
  onClose: () => void;
  docType: DocumentMode;
  title: string;
  layout: PageLayoutSettings;
  presentationData: PresentationData;
  spreadsheetData: SpreadsheetData;
  printSettings: PrintSettings;
  onChangePrintSettings: (patch: Partial<PrintSettings>) => void;
  onUpdateDocumentLayout: (patch: Partial<PageLayoutSettings>) => void;
}

const MARGIN_PRESETS_MM: Record<PrintSettings['marginsPreset'], number> = {
  narrow: 12,
  normal: 20,
  wide: 30,
};

export const PrintModal: React.FC<PrintModalProps> = ({
  open,
  onClose,
  docType,
  title,
  layout,
  presentationData,
  spreadsheetData,
  printSettings,
  onChangePrintSettings,
  onUpdateDocumentLayout,
}) => {
  if (!open) return null;

  const handlePrintNow = () => {
    const marginMm = MARGIN_PRESETS_MM[printSettings.marginsPreset];
    const styleId = 'scripta-dynamic-print-page';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }

    const docMargins =
      docType === 'document'
        ? `${layout.margins.top}mm ${layout.margins.right}mm ${layout.margins.bottom}mm ${layout.margins.left}mm`
        : `${marginMm}mm`;

    styleEl.textContent = `
      @page {
        size: ${printSettings.paperSize} ${printSettings.orientation};
        margin: ${docMargins};
      }
    `;

    onClose();
    window.setTimeout(() => {
      window.print();
    }, 180);
  };

  const filledCellCount = Object.values(spreadsheetData.cells).filter(
    (c) => c.raw !== '' || Boolean(c.imageUrl)
  ).length;

  return (
    <div className="no-print fixed inset-0 z-50 bg-zinc-950/45 flex items-center justify-center p-4">
      <div className="bg-[#FAF9F6] border border-zinc-200 rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden">
        <div className="px-5 py-4 bg-white border-b border-zinc-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Printer className="w-4 h-4 text-blue-700" />
            <div>
              <h2 className="text-sm font-bold text-zinc-900">線上列印與 PDF 版面設定</h2>
              <p className="text-[11px] text-zinc-500">
                「{title || '未命名檔案'}」· 支援直接連線印表機或於系統對話框「另存為 PDF」
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
          {/* Left: Print Options */}
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="block font-semibold text-zinc-700">紙張尺寸</label>
              <select
                value={printSettings.paperSize}
                onChange={(e) => {
                  const sz = e.target.value as PaperSizeKey;
                  onChangePrintSettings({ paperSize: sz });
                  if (docType === 'document') onUpdateDocumentLayout({ paperSize: sz });
                }}
                className="w-full h-9 px-2.5 bg-white border border-zinc-200 rounded-md text-xs text-zinc-800"
              >
                {Object.entries(PAPER_DIMENSIONS_MM).map(([key, info]) => (
                  <option key={key} value={key}>
                    {info.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block font-semibold text-zinc-700">列印方向</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onChangePrintSettings({ orientation: 'portrait' });
                    if (docType === 'document') onUpdateDocumentLayout({ orientation: 'portrait' });
                  }}
                  className={`py-2 rounded-md border font-medium transition-colors ${
                    printSettings.orientation === 'portrait'
                      ? 'bg-zinc-900 text-white border-zinc-900'
                      : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                  }`}
                >
                  直式 (Portrait)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangePrintSettings({ orientation: 'landscape' });
                    if (docType === 'document') onUpdateDocumentLayout({ orientation: 'landscape' });
                  }}
                  className={`py-2 rounded-md border font-medium transition-colors ${
                    printSettings.orientation === 'landscape'
                      ? 'bg-zinc-900 text-white border-zinc-900'
                      : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                  }`}
                >
                  橫式 (Landscape)
                </button>
              </div>
            </div>

            {docType !== 'document' && (
              <div className="space-y-1.5">
                <label className="block font-semibold text-zinc-700">頁邊界預設</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['narrow', '窄 (12mm)'],
                      ['normal', '標準 (20mm)'],
                      ['wide', '寬 (30mm)'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onChangePrintSettings({ marginsPreset: key })}
                      className={`py-1.5 rounded-md border text-[11px] font-medium ${
                        printSettings.marginsPreset === key
                          ? 'bg-blue-50 text-blue-700 border-blue-600'
                          : 'bg-white text-zinc-600 border-zinc-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {docType === 'document' && (
              <div className="space-y-2 pt-1">
                <label className="flex items-center justify-between p-2.5 bg-white border border-zinc-200 rounded-md cursor-pointer">
                  <span className="font-medium text-zinc-800">列印頁碼標示</span>
                  <input
                    type="checkbox"
                    checked={layout.showPageNumbers}
                    onChange={(e) => onUpdateDocumentLayout({ showPageNumbers: e.target.checked })}
                    className="accent-blue-700"
                  />
                </label>
              </div>
            )}

            {docType === 'presentation' && (
              <div className="space-y-2 pt-1">
                <label className="flex items-center justify-between p-2.5 bg-white border border-zinc-200 rounded-md cursor-pointer">
                  <span className="font-medium text-zinc-800">於每頁下方印出講者備忘稿</span>
                  <input
                    type="checkbox"
                    checked={printSettings.includeSpeakerNotes}
                    onChange={(e) =>
                      onChangePrintSettings({ includeSpeakerNotes: e.target.checked })
                    }
                    className="accent-blue-700"
                  />
                </label>
              </div>
            )}

            {docType === 'spreadsheet' && (
              <div className="space-y-2 pt-1">
                <label className="flex items-center justify-between p-2.5 bg-white border border-zinc-200 rounded-md cursor-pointer">
                  <span className="font-medium text-zinc-800">顯示儲存格格線</span>
                  <input
                    type="checkbox"
                    checked={printSettings.sheetShowGridlines}
                    onChange={(e) =>
                      onChangePrintSettings({ sheetShowGridlines: e.target.checked })
                    }
                    className="accent-blue-700"
                  />
                </label>
                <label className="flex items-center justify-between p-2.5 bg-white border border-zinc-200 rounded-md cursor-pointer">
                  <span className="font-medium text-zinc-800">顯示欄列編號 (A, B, C / 1, 2, 3)</span>
                  <input
                    type="checkbox"
                    checked={printSettings.sheetShowHeaders}
                    onChange={(e) =>
                      onChangePrintSettings({ sheetShowHeaders: e.target.checked })
                    }
                    className="accent-blue-700"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Right: Visual Print Preview Summary */}
          <div className="bg-zinc-200/60 border border-zinc-200 rounded-lg p-4 flex flex-col items-center justify-center gap-3">
            <div
              className={`bg-white border border-zinc-300 shadow-md rounded-sm p-4 flex flex-col justify-between transition-all ${
                printSettings.orientation === 'landscape' ? 'w-56 h-40' : 'w-40 h-56'
              }`}
            >
              <div className="flex items-center justify-between text-[9px] text-zinc-400 border-b border-zinc-100 pb-1">
                <span className="truncate max-w-[110px]">{title || '未命名'}</span>
                <span>{printSettings.paperSize}</span>
              </div>

              <div className="my-auto flex flex-col items-center justify-center text-center gap-1.5">
                {docType === 'presentation' ? (
                  <>
                    <Presentation className="w-6 h-6 text-amber-600" />
                    <div className="text-[11px] font-bold text-zinc-800">
                      共 {presentationData.slides.length} 張投影片
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      每頁 1 張全彩投影片{printSettings.includeSpeakerNotes ? ' + 講稿' : ''}
                    </div>
                  </>
                ) : docType === 'spreadsheet' ? (
                  <>
                    <Table2 className="w-6 h-6 text-emerald-600" />
                    <div className="text-[11px] font-bold text-zinc-800">
                      {filledCellCount} 筆儲存格資料
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      公式自動求值 · {printSettings.sheetShowGridlines ? '含格線' : '極簡線'}
                    </div>
                  </>
                ) : (
                  <>
                    <FileText className="w-6 h-6 text-blue-700" />
                    <div className="text-[11px] font-bold text-zinc-800">
                      {layout.columns} 欄出版版面
                    </div>
                    <div className="text-[10px] text-zinc-500 tabular-nums">
                      邊界 {layout.margins.top}/{layout.margins.left} mm
                    </div>
                  </>
                )}
              </div>

              <div className="text-[8px] text-zinc-400 text-center">
                向量字型 · 高解析輸出
              </div>
            </div>
            <div className="text-[11px] text-zinc-500 text-center">
              所有已上傳的自訂字型與高對比色彩將同步送出至列印引擎
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-white border-t border-zinc-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-md text-xs text-zinc-600 hover:bg-zinc-100"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handlePrintNow}
            className="px-4 py-2 rounded-md bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>立即線上列印</span>
          </button>
        </div>
      </div>
    </div>
  );
};
