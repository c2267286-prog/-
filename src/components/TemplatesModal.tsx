import React, { useState } from 'react';
import { FilePlus2, FileText, X } from 'lucide-react';
import { DOCUMENT_TEMPLATES, DocumentTemplate } from '../constants/templates';

interface TemplatesModalProps {
  open: boolean;
  onClose: () => void;
  onApplyToCurrent: (tpl: DocumentTemplate) => void;
  onCreateNewFromTemplate: (tpl: DocumentTemplate) => void;
}

export const TemplatesModal: React.FC<TemplatesModalProps> = ({
  open,
  onClose,
  onApplyToCurrent,
  onCreateNewFromTemplate,
}) => {
  const [selected, setSelected] = useState<DocumentTemplate>(DOCUMENT_TEMPLATES[0]);

  if (!open) return null;

  return (
    <div className="no-print fixed inset-0 z-50 bg-zinc-950/45 flex items-center justify-center p-4">
      <div className="bg-[#FAF9F6] border border-zinc-200 rounded-xl shadow-2xl w-full max-w-3xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between bg-white">
          <div>
            <h2 className="text-base font-bold text-zinc-900">專業出版範本庫</h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              選擇預設出版規格與排版架構，可直接建立新協作文件或套用至目前畫布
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

        <div className="grid grid-cols-1 md:grid-cols-12 min-h-[380px]">
          {/* Left Template List */}
          <div className="md:col-span-5 border-r border-zinc-200 p-3 space-y-1.5 overflow-y-auto max-h-[65vh]">
            {DOCUMENT_TEMPLATES.map((tpl) => {
              const active = selected.id === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setSelected(tpl)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    active
                      ? 'bg-white border-blue-600 shadow-xs'
                      : 'bg-transparent border-transparent hover:bg-zinc-200/50'
                  }`}
                >
                  <div className="text-[11px] text-zinc-500 mb-0.5">{tpl.category}</div>
                  <div className="text-xs font-semibold text-zinc-900">{tpl.name}</div>
                  <div className="text-[11px] text-zinc-500 mt-1 line-clamp-2">{tpl.subtitle}</div>
                </button>
              );
            })}
          </div>

          {/* Right Preview & Actions */}
          <div className="md:col-span-7 p-5 flex flex-col justify-between bg-white">
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs text-zinc-500">
                <FileText className="w-4 h-4 text-blue-700" />
                <span>{selected.category}</span>
                <span aria-hidden="true">·</span>
                <span>{selected.layout.paperSize}</span>
                <span aria-hidden="true">·</span>
                <span>{selected.layout.columns} 欄編排</span>
              </div>

              <div>
                <h3 className="text-lg font-bold text-zinc-900">{selected.name}</h3>
                <p className="text-xs text-zinc-600 mt-1 leading-relaxed">{selected.subtitle}</p>
              </div>

              <div className="p-3.5 bg-[#F8F7F4] border border-zinc-200 rounded-lg text-xs space-y-1.5 text-zinc-600 tabular-nums">
                <div>
                  預設內文字型：{selected.layout.defaultFontFamily.replace(/["']/g, '').split(',')[0]}（{selected.layout.defaultFontSizePt} pt）
                </div>
                <div>
                  預設標題字型：{selected.layout.headingFontFamily.replace(/["']/g, '').split(',')[0]}
                </div>
                <div>
                  版心邊界：上 {selected.layout.margins.top}mm / 下 {selected.layout.margins.bottom}mm / 左 {selected.layout.margins.left}mm / 右 {selected.layout.margins.right}mm
                </div>
                <div>
                  行高：{selected.layout.lineHeight} · 首行縮排：{selected.layout.firstLineIndentEm}em
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-6 border-t border-zinc-100">
              <button
                type="button"
                onClick={() => {
                  onApplyToCurrent(selected);
                  onClose();
                }}
                className="px-3.5 py-2 rounded-md border border-zinc-300 text-xs font-medium text-zinc-800 hover:bg-zinc-100 transition-colors"
              >
                覆寫套用至目前文件
              </button>
              <button
                type="button"
                onClick={() => {
                  onCreateNewFromTemplate(selected);
                  onClose();
                }}
                className="px-4 py-2 rounded-md bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>以此範本建立新文件</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
