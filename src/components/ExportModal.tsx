import React, { useState } from 'react';
import {
  Braces,
  Code2,
  Download,
  FileCode,
  FileSpreadsheet,
  FileText,
  Globe,
  Presentation,
  Printer,
  X,
} from 'lucide-react';
import {
  exportAsDocx,
  exportAsHtml,
  exportAsJsonBackup,
  exportAsLatex,
  exportAsMarkdown,
  exportAsPlainText,
  exportAsRtf,
  exportPresentationAsHtml,
  exportPresentationAsJson,
  exportPresentationAsMarkdown,
  exportPrintVectorPdf,
  exportSpreadsheetAsCsv,
  exportSpreadsheetAsExcelHtml,
  exportSpreadsheetAsJson,
} from '../utils/exporters';
import {
  DocumentMode,
  PageLayoutSettings,
  PresentationData,
  SpreadsheetData,
  StoredCustomFont,
} from '../types/editor';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  onOpenPrint?: () => void;
  docType: DocumentMode;
  title: string;
  htmlContent: string;
  layout: PageLayoutSettings;
  presentationData?: PresentationData;
  spreadsheetData?: SpreadsheetData;
  customFonts: StoredCustomFont[];
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  onOpenPrint,
  docType,
  title,
  htmlContent,
  layout,
  presentationData,
  spreadsheetData,
  customFonts,
}) => {
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const docFormats = [
    {
      id: 'docx',
      ext: '.DOCX',
      name: 'Microsoft Word 文件',
      desc: '完整保留標題階層、表格、頁首頁尾、邊界與字型樣式',
      icon: FileText,
      action: async () => exportAsDocx(title, htmlContent, layout),
    },
    {
      id: 'pdf',
      ext: '.PDF',
      name: '線上列印 / 印刷級向量 PDF',
      desc: '支援列印版面設定、頁碼與直接連線列印或另存 PDF',
      icon: Printer,
      action: async () => {
        onClose();
        if (onOpenPrint) {
          onOpenPrint();
        } else {
          setTimeout(() => exportPrintVectorPdf(layout), 180);
        }
      },
    },
    {
      id: 'html',
      ext: '.HTML',
      name: '獨立網頁出版檔 (HTML5)',
      desc: '內嵌所有自訂上傳字型 Base64 與印刷級樣式表，單檔即可瀏覽',
      icon: Globe,
      action: async () => exportAsHtml(title, htmlContent, layout, customFonts),
    },
    {
      id: 'md',
      ext: '.MD',
      name: 'Markdown 結構化純文字',
      desc: '轉換標題、引言、清單、程式碼與表格為標準 Markdown 語法',
      icon: FileCode,
      action: async () => exportAsMarkdown(title, htmlContent),
    },
    {
      id: 'rtf',
      ext: '.RTF',
      name: 'Rich Text Format 跨平台文稿',
      desc: '支援 Word、Apple Pages 與經典文書軟體開啟繁體中文格式',
      icon: FileSpreadsheet,
      action: async () => exportAsRtf(title, htmlContent, layout),
    },
    {
      id: 'tex',
      ext: '.TEX',
      name: 'LaTeX (xeCJK) 學術排版原始碼',
      desc: '自動生成支援繁體中文排印的 LaTeX 文稿結構',
      icon: Code2,
      action: async () => exportAsLatex(title, htmlContent),
    },
    {
      id: 'txt',
      ext: '.TXT',
      name: 'UTF-8 純文字檔',
      desc: '去除所有排版標籤，僅保留乾淨段落文本',
      icon: FileText,
      action: async () => exportAsPlainText(title, htmlContent),
    },
    {
      id: 'json',
      ext: '.JSON',
      name: '墨稿完整專案封存檔',
      desc: '完整備份文件內文與所有毫米級版面編排設定',
      icon: Braces,
      action: async () => exportAsJsonBackup(title, htmlContent, layout),
    },
  ];

  const presentationFormats = [
    {
      id: 'slides-html',
      ext: '.HTML',
      name: '互動式網頁簡報 (HTML5 Slides)',
      desc: '內嵌所有自訂上傳字型與鍵盤翻頁切換，無需簡報軟體即可放映',
      icon: Presentation,
      action: async () => {
        if (presentationData) {
          await exportPresentationAsHtml(title, presentationData, customFonts);
        }
      },
    },
    {
      id: 'slides-md',
      ext: '.MD',
      name: 'Markdown 簡報大綱與講稿',
      desc: '匯出每頁標題、要點與講者逐字備忘稿',
      icon: FileCode,
      action: async () => {
        if (presentationData) exportPresentationAsMarkdown(title, presentationData);
      },
    },
    {
      id: 'slides-pdf',
      ext: '.PDF',
      name: '線上列印簡報 / 另存 PDF 講義',
      desc: '列印所有投影片（可含講者備忘稿）或另存為 PDF',
      icon: Printer,
      action: async () => {
        onClose();
        if (onOpenPrint) {
          onOpenPrint();
        } else {
          setTimeout(
            () => exportPrintVectorPdf({ ...layout, orientation: 'landscape' }),
            180
          );
        }
      },
    },
    {
      id: 'slides-json',
      ext: '.JSON',
      name: '簡報專案結構備份檔',
      desc: '完整保存投影片版型、字型與講者筆記設定',
      icon: Braces,
      action: async () => {
        if (presentationData) exportPresentationAsJson(title, presentationData);
      },
    },
  ];

  const sheetFormats = [
    {
      id: 'csv',
      ext: '.CSV',
      name: 'CSV 試算表檔案 (UTF-8 BOM)',
      desc: '含公式計算後數值與 UTF-8 BOM，Excel 開啟繁體中文不亂碼',
      icon: FileSpreadsheet,
      action: async () => {
        if (spreadsheetData) exportSpreadsheetAsCsv(title, spreadsheetData);
      },
    },
    {
      id: 'xls',
      ext: '.XLS',
      name: 'Microsoft Excel 格式表格 (.XLS)',
      desc: '保留儲存格粗體、底色、對齊與格式樣式',
      icon: FileSpreadsheet,
      action: async () => {
        if (spreadsheetData) exportSpreadsheetAsExcelHtml(title, spreadsheetData);
      },
    },
    {
      id: 'sheet-pdf',
      ext: '.PDF',
      name: '線上列印報表 / PDF',
      desc: '自訂橫向、格線與欄列編號列印試算表報表',
      icon: Printer,
      action: async () => {
        onClose();
        if (onOpenPrint) {
          onOpenPrint();
        } else {
          setTimeout(
            () => exportPrintVectorPdf({ ...layout, orientation: 'landscape' }),
            180
          );
        }
      },
    },
    {
      id: 'sheet-json',
      ext: '.JSON',
      name: '試算表完整公式與樣式備份',
      desc: '完整保留所有儲存格原始公式 (=SUM, =IF) 與格式',
      icon: Braces,
      action: async () => {
        if (spreadsheetData) exportSpreadsheetAsJson(title, spreadsheetData);
      },
    },
  ];

  const formats =
    docType === 'presentation'
      ? presentationFormats
      : docType === 'spreadsheet'
        ? sheetFormats
        : docFormats;

  const handleRunExport = async (item: (typeof formats)[number]) => {
    setErrorMsg(null);
    setExportingId(item.id);
    try {
      await item.action();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '匯出失敗');
    } finally {
      setExportingId(null);
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 bg-zinc-950/45 flex items-center justify-center p-4">
      <div className="bg-[#FAF9F6] border border-zinc-200 rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between bg-white">
          <div>
            <h2 className="text-base font-bold text-zinc-900">
              {docType === 'presentation'
                ? '匯出簡報檔案'
                : docType === 'spreadsheet'
                  ? '匯出試算表報表'
                  : '匯出與出版格式下載'}
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              將「{title || '未命名檔案'}」轉換為專業檔案格式
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[70vh] overflow-y-auto">
          {formats.map((item) => {
            const Icon = item.icon;
            const busy = exportingId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={busy}
                onClick={() => handleRunExport(item)}
                className="p-3.5 bg-white border border-zinc-200 hover:border-blue-600 rounded-lg text-left transition-colors flex items-start gap-3 group"
              >
                <div className="w-9 h-9 rounded-md bg-zinc-100 group-hover:bg-blue-50 flex items-center justify-center shrink-0 text-zinc-700 group-hover:text-blue-700 transition-colors">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-900 truncate">
                      {item.name}
                    </span>
                    <span className="text-[10px] font-mono font-semibold text-zinc-500 shrink-0">
                      {busy ? '處理中...' : item.ext}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 mt-1 leading-relaxed">{item.desc}</p>
                </div>
                <Download className="w-3.5 h-3.5 text-zinc-300 group-hover:text-blue-700 shrink-0 mt-0.5" />
              </button>
            );
          })}
        </div>

        {errorMsg && (
          <div className="px-5 py-2.5 bg-rose-50 border-t border-rose-200 text-xs text-rose-700">
            {errorMsg}
          </div>
        )}
      </div>
    </div>
  );
};
