import React, { useRef, useState } from 'react';
import { Columns3, FileType, Grid, Layers, Trash2, Upload } from 'lucide-react';
import { PAPER_DIMENSIONS_MM } from '../constants/fonts';
import { FontOption, PageLayoutSettings, PaperSizeKey, StoredCustomFont } from '../types/editor';

interface LayoutInspectorProps {
  layout: PageLayoutSettings;
  onLayoutChange: (patch: Partial<PageLayoutSettings>) => void;
  fonts: FontOption[];
  customFonts: StoredCustomFont[];
  onUploadFontFile: (file: File) => Promise<void>;
  onDeleteCustomFont: (id: string) => Promise<void>;
}

const MARGIN_PRESETS = [
  { label: '標準 (24mm)', margins: { top: 24, right: 24, bottom: 24, left: 24 } },
  { label: '窄邊 (12mm)', margins: { top: 12, right: 12, bottom: 12, left: 12 } },
  { label: '寬邊 (32mm)', margins: { top: 30, right: 32, bottom: 30, left: 32 } },
  { label: '書籍裝訂', margins: { top: 24, right: 20, bottom: 26, left: 30 } },
];

export const LayoutInspector: React.FC<LayoutInspectorProps> = ({
  layout,
  onLayoutChange,
  fonts,
  customFonts,
  onUploadFontFile,
  onDeleteCustomFont,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadError(null);
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        await onUploadFontFile(file);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : '字型載入失敗');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-6 text-xs">
      {/* 1. Paper Size & Orientation */}
      <section className="space-y-3 pb-5 border-b border-zinc-200/80">
        <div className="flex items-center gap-1.5 font-semibold text-zinc-900">
          <Layers className="w-3.5 h-3.5 text-zinc-500" />
          <span>紙張規格與方向</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] text-zinc-500 mb-1">紙張尺寸</label>
            <select
              value={layout.paperSize}
              onChange={(e) => onLayoutChange({ paperSize: e.target.value as PaperSizeKey })}
              className="w-full h-8 px-2 bg-white border border-zinc-200 rounded text-xs text-zinc-800 focus:outline-none focus:border-blue-600"
            >
              {(Object.keys(PAPER_DIMENSIONS_MM) as PaperSizeKey[]).map((key) => (
                <option key={key} value={key}>
                  {PAPER_DIMENSIONS_MM[key].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-zinc-500 mb-1">版面方向</label>
            <div className="grid grid-cols-2 gap-1 p-0.5 bg-zinc-200/70 rounded h-8">
              <button
                type="button"
                onClick={() => onLayoutChange({ orientation: 'portrait' })}
                className={`rounded text-xs font-medium transition-colors ${
                  layout.orientation === 'portrait'
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600'
                }`}
              >
                直向
              </button>
              <button
                type="button"
                onClick={() => onLayoutChange({ orientation: 'landscape' })}
                className={`rounded text-xs font-medium transition-colors ${
                  layout.orientation === 'landscape'
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600'
                }`}
              >
                橫向
              </button>
            </div>
          </div>
        </div>
        <div className="text-[11px] text-zinc-400 tabular-nums">
          {PAPER_DIMENSIONS_MM[layout.paperSize].desc}
        </div>
      </section>

      {/* 2. Page Margins */}
      <section className="space-y-3 pb-5 border-b border-zinc-200/80">
        <div className="font-semibold text-zinc-900">版心邊界 (mm)</div>
        <div className="grid grid-cols-2 gap-1.5">
          {MARGIN_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => onLayoutChange({ margins: { ...preset.margins } })}
              className="px-2 py-1.5 bg-white border border-zinc-200 hover:border-zinc-300 rounded text-[11px] text-zinc-700 text-left transition-colors"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          {(
            [
              ['top', '上邊界'],
              ['bottom', '下邊界'],
              ['left', '左邊界'],
              ['right', '右邊界'],
            ] as const
          ).map(([side, label]) => (
            <div key={side}>
              <label className="block text-[11px] text-zinc-500 mb-1">{label}</label>
              <input
                type="number"
                min={5}
                max={60}
                value={layout.margins[side]}
                onChange={(e) =>
                  onLayoutChange({
                    margins: {
                      ...layout.margins,
                      [side]: Math.max(5, Math.min(60, Number(e.target.value) || 0)),
                    },
                  })
                }
                className="w-full h-7 px-2 bg-white border border-zinc-200 rounded text-xs tabular-nums focus:outline-none focus:border-blue-600"
              />
            </div>
          ))}
        </div>
      </section>

      {/* 3. Multi-Column Publishing Grid */}
      <section className="space-y-3 pb-5 border-b border-zinc-200/80">
        <div className="flex items-center gap-1.5 font-semibold text-zinc-900">
          <Columns3 className="w-3.5 h-3.5 text-zinc-500" />
          <span>多欄雜誌編排</span>
        </div>

        <div className="grid grid-cols-3 gap-1 p-0.5 bg-zinc-200/70 rounded">
          {([1, 2, 3] as const).map((col) => (
            <button
              key={col}
              type="button"
              onClick={() => onLayoutChange({ columns: col })}
              className={`py-1.5 rounded text-xs font-medium transition-colors ${
                layout.columns === col ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
              }`}
            >
              {col} 欄
            </button>
          ))}
        </div>

        {layout.columns > 1 && (
          <div className="space-y-2.5 pt-1">
            <div>
              <div className="flex justify-between text-[11px] text-zinc-500 mb-1">
                <span>欄間距</span>
                <span className="tabular-nums">{layout.columnGapMm} mm</span>
              </div>
              <input
                type="range"
                min={4}
                max={20}
                step={1}
                value={layout.columnGapMm}
                onChange={(e) => onLayoutChange({ columnGapMm: Number(e.target.value) })}
                className="w-full accent-blue-700"
              />
            </div>
            <label className="flex items-center justify-between cursor-pointer text-zinc-700">
              <span>顯示欄間分隔線</span>
              <input
                type="checkbox"
                checked={layout.columnRule}
                onChange={(e) => onLayoutChange({ columnRule: e.target.checked })}
                className="accent-blue-700"
              />
            </label>
          </div>
        )}
      </section>

      {/* 4. Global Micro-Typography */}
      <section className="space-y-3 pb-5 border-b border-zinc-200/80">
        <div className="font-semibold text-zinc-900">全篇微排版參數</div>

        <div>
          <label className="block text-[11px] text-zinc-500 mb-1">全篇預設內文字型</label>
          <select
            value={layout.defaultFontFamily}
            onChange={(e) => onLayoutChange({ defaultFontFamily: e.target.value })}
            className="w-full h-8 px-2 bg-white border border-zinc-200 rounded text-xs text-zinc-800 focus:outline-none focus:border-blue-600"
          >
            {fonts.map((f) => (
              <option key={f.id} value={f.cssFamily}>
                {f.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] text-zinc-500 mb-1">全篇標題字型 (H1–H3)</label>
          <select
            value={layout.headingFontFamily}
            onChange={(e) => onLayoutChange({ headingFontFamily: e.target.value })}
            className="w-full h-8 px-2 bg-white border border-zinc-200 rounded text-xs text-zinc-800 focus:outline-none focus:border-blue-600"
          >
            {fonts.map((f) => (
              <option key={f.id} value={f.cssFamily}>
                {f.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="flex justify-between text-[11px] text-zinc-500 mb-1">
            <span>預設內文級數</span>
            <span className="tabular-nums">{layout.defaultFontSizePt} pt</span>
          </div>
          <input
            type="range"
            min={9}
            max={16}
            step={0.5}
            value={layout.defaultFontSizePt}
            onChange={(e) => onLayoutChange({ defaultFontSizePt: Number(e.target.value) })}
            className="w-full accent-blue-700"
          />
        </div>

        <div>
          <div className="flex justify-between text-[11px] text-zinc-500 mb-1">
            <span>全域行高</span>
            <span className="tabular-nums">{layout.lineHeight.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={1.2}
            max={2.4}
            step={0.05}
            value={layout.lineHeight}
            onChange={(e) => onLayoutChange({ lineHeight: Number(e.target.value) })}
            className="w-full accent-blue-700"
          />
        </div>

        <div>
          <div className="flex justify-between text-[11px] text-zinc-500 mb-1">
            <span>字元追蹤間距 (Tracking)</span>
            <span className="tabular-nums">{layout.letterSpacingEm.toFixed(3)} em</span>
          </div>
          <input
            type="range"
            min={-0.02}
            max={0.12}
            step={0.005}
            value={layout.letterSpacingEm}
            onChange={(e) => onLayoutChange({ letterSpacingEm: Number(e.target.value) })}
            className="w-full accent-blue-700"
          />
        </div>

        <div>
          <div className="flex justify-between text-[11px] text-zinc-500 mb-1">
            <span>段落間距</span>
            <span className="tabular-nums">{layout.paragraphSpacingPt} pt</span>
          </div>
          <input
            type="range"
            min={0}
            max={24}
            step={1}
            value={layout.paragraphSpacingPt}
            onChange={(e) => onLayoutChange({ paragraphSpacingPt: Number(e.target.value) })}
            className="w-full accent-blue-700"
          />
        </div>

        <label className="flex items-center justify-between cursor-pointer text-zinc-700">
          <span>全篇段落首行縮排 2 字元</span>
          <input
            type="checkbox"
            checked={layout.firstLineIndentEm === 2}
            onChange={(e) => onLayoutChange({ firstLineIndentEm: e.target.checked ? 2 : 0 })}
            className="accent-blue-700"
          />
        </label>

        <label className="flex items-center justify-between cursor-pointer text-zinc-700">
          <span>全篇預設左右兩端對齊</span>
          <input
            type="checkbox"
            checked={layout.textAlign === 'justify'}
            onChange={(e) => onLayoutChange({ textAlign: e.target.checked ? 'justify' : 'left' })}
            className="accent-blue-700"
          />
        </label>
      </section>

      {/* 5. Custom Font Upload & Studio */}
      <section className="space-y-3 pb-5 border-b border-zinc-200/80">
        <div className="flex items-center gap-1.5 font-semibold text-zinc-900">
          <FileType className="w-3.5 h-3.5 text-zinc-500" />
          <span>自訂字型管理中心</span>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".ttf,.otf,.woff,.woff2,.ttc"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`border border-dashed rounded-lg p-3 text-center cursor-pointer transition-colors ${
            isDragging
              ? 'border-blue-600 bg-blue-50/70'
              : 'border-zinc-300 bg-white hover:border-zinc-400'
          }`}
        >
          <Upload className="w-4 h-4 mx-auto text-zinc-500 mb-1" />
          <div className="font-medium text-zinc-800">
            {uploading ? '正在載入字型...' : '拖曳或點擊上傳本地字型（支援多檔批次）'}
          </div>
          <div className="text-[11px] text-zinc-400 mt-0.5">
            支援 .TTF · .OTF · .WOFF · .WOFF2 · .TTC（支援繁中大字型檔）
          </div>
        </div>

        {uploadError && <div className="text-[11px] text-rose-600">{uploadError}</div>}

        {customFonts.length > 0 && (
          <div className="space-y-2">
            {customFonts.map((cf) => (
              <div
                key={cf.id}
                className="p-2.5 bg-white border border-zinc-200 rounded-md space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div
                      className="text-sm font-medium text-zinc-900 truncate"
                      style={{ fontFamily: cf.cssFamily }}
                    >
                      {cf.name}
                    </div>
                    <div className="text-[10px] text-zinc-400 tabular-nums">
                      {cf.format}
                      {cf.fileSize ? ` · ${(cf.fileSize / 1024 / 1024 >= 1 ? `${(cf.fileSize / 1024 / 1024).toFixed(1)} MB` : `${Math.round(cf.fileSize / 1024)} KB`)}` : ''}
                      {' · '}
                      {cf.fileName}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteCustomFont(cf.id)}
                    className="p-1 text-zinc-400 hover:text-rose-600 shrink-0"
                    title="移除自訂字型"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div
                  className="px-2 py-1.5 bg-zinc-50 rounded text-xs text-zinc-700 truncate border border-zinc-100"
                  style={{ fontFamily: cf.cssFamily }}
                >
                  繁體中文排印預覽 · Typography Preview 0123
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onLayoutChange({ defaultFontFamily: cf.cssFamily })}
                    className="flex-1 py-1 text-[11px] font-medium bg-zinc-100 hover:bg-zinc-200 rounded text-zinc-800"
                  >
                    設為全篇內文
                  </button>
                  <button
                    type="button"
                    onClick={() => onLayoutChange({ headingFontFamily: cf.cssFamily })}
                    className="flex-1 py-1 text-[11px] font-medium bg-zinc-100 hover:bg-zinc-200 rounded text-zinc-800"
                  >
                    設為全篇標題
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 6. Guides, Paper Tone & Header/Footer */}
      <section className="space-y-3">
        <div className="flex items-center gap-1.5 font-semibold text-zinc-900">
          <Grid className="w-3.5 h-3.5 text-zinc-500" />
          <span>格線輔助與紙張色調</span>
        </div>

        <label className="flex items-center justify-between cursor-pointer text-zinc-700">
          <span>顯示版心邊界參考線</span>
          <input
            type="checkbox"
            checked={layout.showMarginGuides}
            onChange={(e) => onLayoutChange({ showMarginGuides: e.target.checked })}
            className="accent-blue-700"
          />
        </label>

        <label className="flex items-center justify-between cursor-pointer text-zinc-700">
          <span>顯示排印基線格線 (Baseline Grid)</span>
          <input
            type="checkbox"
            checked={layout.showBaselineGrid}
            onChange={(e) => onLayoutChange({ showBaselineGrid: e.target.checked })}
            className="accent-blue-700"
          />
        </label>

        <label className="flex items-center justify-between cursor-pointer text-zinc-700">
          <span>頁尾顯示頁碼</span>
          <input
            type="checkbox"
            checked={layout.showPageNumbers}
            onChange={(e) => onLayoutChange({ showPageNumbers: e.target.checked })}
            className="accent-blue-700"
          />
        </label>

        <div>
          <label className="block text-[11px] text-zinc-500 mb-1">紙面視覺色調</label>
          <div className="grid grid-cols-3 gap-1 p-0.5 bg-zinc-200/70 rounded">
            {(
              [
                ['crisp', '純白銅版'],
                ['warm', '暖白道林'],
                ['ivory', '象牙典藏'],
              ] as const
            ).map(([tone, label]) => (
              <button
                key={tone}
                type="button"
                onClick={() => onLayoutChange({ paperTone: tone })}
                className={`py-1 rounded text-[11px] font-medium transition-colors ${
                  layout.paperTone === tone ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
