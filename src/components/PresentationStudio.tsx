import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Copy,
  ImagePlus,
  Loader2,
  Maximize,
  MonitorPlay,
  Plus,
  Sparkles,
  StickyNote,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PRESENTATION_THEMES } from '../constants/suiteSeeds';
import { FontOption, PresentationData, SlideItem, SlideLayoutKind } from '../types/editor';

interface PresentationStudioProps {
  data: PresentationData;
  onChange: (next: PresentationData) => void;
  fonts: FontOption[];
  onUploadFontFile: (file: File) => Promise<void>;
}

const SLIDE_LAYOUT_LABELS: Record<SlideLayoutKind, string> = {
  cover: '封面主標',
  'title-body': '標題內文',
  'two-column': '雙欄對比',
  'quote-kpi': '數據引言',
  'media-split': '圖文雙欄',
};

export const PresentationStudio: React.FC<PresentationStudioProps> = ({
  data,
  onChange,
  fonts,
  onUploadFontFile,
}) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const [notesOpen, setNotesOpen] = useState(true);
  const [presenting, setPresenting] = useState(false);
  const [showPresenterNotes, setShowPresenterNotes] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [imageMenuOpen, setImageMenuOpen] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [imageErr, setImageErr] = useState<string | null>(null);
  const [slideDragOver, setSlideDragOver] = useState(false);

  const fontUploadRef = useRef<HTMLInputElement>(null);
  const imageUploadRef = useRef<HTMLInputElement>(null);

  const slides = data.slides || [];
  const safeIdx = Math.min(activeIdx, Math.max(0, slides.length - 1));
  const currentSlide = slides[safeIdx];

  useEffect(() => {
    if (!presenting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPresenting(false);
      else if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setActiveIdx((i) => Math.min(slides.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [presenting, slides.length]);

  const updateSlide = (patch: Partial<SlideItem>) => {
    const nextSlides = slides.map((s, idx) => (idx === safeIdx ? { ...s, ...patch } : s));
    onChange({ ...data, slides: nextSlides });
  };

  const handleAddSlide = (layoutKind: SlideLayoutKind = 'title-body') => {
    const theme = PRESENTATION_THEMES[data.themeId];
    const newSlide: SlideItem = {
      id: `slide-${Date.now().toString(36)}`,
      layout: layoutKind,
      title: layoutKind === 'cover' ? '簡報章節封面' : '新增投影片標題',
      subtitle: '副標題或核心論點摘要',
      body:
        layoutKind === 'quote-kpi'
          ? '「輸入關鍵洞察引言或核心結論。」'
          : '• 重點論述一\n• 重點論述二\n• 重點論述三',
      rightBody: layoutKind === 'two-column' ? '• 對比方案／補充數據\n• 執行步驟建議' : '',
      kpiValue: layoutKind === 'quote-kpi' ? '+48%' : undefined,
      kpiLabel: layoutKind === 'quote-kpi' ? '關鍵績效指標成長幅度' : undefined,
      notes: '',
      bgColor: theme.bgColor,
      textColor: theme.textColor,
      accentColor: theme.accentColor,
      headingFont: currentSlide?.headingFont || '"Noto Sans TC", sans-serif',
      bodyFont: currentSlide?.bodyFont || '"Noto Sans TC", sans-serif',
      titleSizePt: layoutKind === 'cover' ? 34 : 26,
      bodySizePt: 15,
      align: layoutKind === 'quote-kpi' ? 'center' : 'left',
    };
    const nextSlides = [...slides.slice(0, safeIdx + 1), newSlide, ...slides.slice(safeIdx + 1)];
    onChange({ ...data, slides: nextSlides });
    setActiveIdx(safeIdx + 1);
  };

  const handleDuplicateSlide = () => {
    if (!currentSlide) return;
    const copy: SlideItem = { ...currentSlide, id: `slide-${Date.now().toString(36)}` };
    const nextSlides = [...slides.slice(0, safeIdx + 1), copy, ...slides.slice(safeIdx + 1)];
    onChange({ ...data, slides: nextSlides });
    setActiveIdx(safeIdx + 1);
  };

  const handleMoveSlide = (dir: -1 | 1) => {
    const target = safeIdx + dir;
    if (target < 0 || target >= slides.length) return;
    const nextSlides = [...slides];
    const [moved] = nextSlides.splice(safeIdx, 1);
    nextSlides.splice(target, 0, moved);
    onChange({ ...data, slides: nextSlides });
    setActiveIdx(target);
  };

  const handleDeleteSlide = () => {
    if (slides.length <= 1) return;
    const nextSlides = slides.filter((_, idx) => idx !== safeIdx);
    onChange({ ...data, slides: nextSlides });
    setActiveIdx(Math.max(0, safeIdx - 1));
  };

  const handleApplyThemeAll = (themeId: PresentationData['themeId']) => {
    const theme = PRESENTATION_THEMES[themeId];
    onChange({
      ...data,
      themeId,
      slides: slides.map((s) => ({
        ...s,
        bgColor: theme.bgColor,
        textColor: theme.textColor,
        accentColor: theme.accentColor,
      })),
    });
  };

  const handleGenerateAIDeck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/suite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'generate_slides', prompt: aiPrompt }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'AI 生成簡報失敗');
      const theme = PRESENTATION_THEMES[data.themeId];
      const generated = (json.slides || []).map((s: Partial<SlideItem>, i: number) => ({
        id: `slide-ai-${Date.now().toString(36)}-${i}`,
        layout: (s.layout as SlideLayoutKind) || (i === 0 ? 'cover' : 'title-body'),
        title: s.title || '簡報頁面',
        subtitle: s.subtitle || '',
        body: s.body || '',
        rightBody: s.rightBody || '',
        kpiValue: s.kpiValue,
        kpiLabel: s.kpiLabel,
        notes: s.notes || '',
        bgColor: theme.bgColor,
        textColor: theme.textColor,
        accentColor: theme.accentColor,
        headingFont: currentSlide?.headingFont || '"Noto Serif TC", serif',
        bodyFont: currentSlide?.bodyFont || '"Noto Sans TC", sans-serif',
        titleSizePt: i === 0 ? 34 : 26,
        bodySizePt: 15,
        align: s.layout === 'quote-kpi' ? 'center' : 'left',
      })) as SlideItem[];

      if (generated.length > 0) {
        onChange({ ...data, slides: generated });
        setActiveIdx(0);
        setAiModalOpen(false);
        setAiPrompt('');
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : '生成失敗');
    } finally {
      setAiLoading(false);
    }
  };

  const applyImageFileToSlide = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateSlide({ imageUrl: reader.result, layout: 'media-split' });
        setImageMenuOpen(false);
        setImageErr(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePasteClipboardImage = async () => {
    setImageErr(null);
    try {
      if (!navigator.clipboard || !navigator.clipboard.read) {
        setImageErr('請直接在此投影片畫面或貼上區按 Ctrl+V (或 Cmd+V) 貼上圖片。');
        return;
      }
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imgType = item.types.find((t) => t.startsWith('image/'));
        if (imgType) {
          const blob = await item.getType(imgType);
          applyImageFileToSlide(new File([blob], `slide-paste-${Date.now()}.png`, { type: imgType }));
          return;
        }
      }
      setImageErr('剪貼簿中目前沒有圖片。');
    } catch {
      setImageErr('瀏覽器限制剪貼簿讀取，請直接點擊下方貼上框按 Ctrl+V。');
    }
  };

  if (!currentSlide) return null;

  const aspectClass =
    data.aspectRatio === '4:3'
      ? 'aspect-[4/3] max-w-[820px]'
      : data.aspectRatio === '16:10'
        ? 'aspect-[16/10] max-w-[920px]'
        : 'aspect-video max-w-[960px]';

  return (
    <div
      className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#ECEAE4] print:hidden"
      onPaste={(e) => {
        const files = e.clipboardData?.files;
        if (files && files.length > 0) {
          const imgFile = Array.from(files).find((f) => f.type.startsWith('image/'));
          if (imgFile) {
            e.preventDefault();
            applyImageFileToSlide(imgFile);
          }
        }
      }}
    >
      <input
        ref={fontUploadRef}
        type="file"
        multiple
        accept=".ttf,.otf,.woff,.woff2,.ttc"
        className="hidden"
        onChange={async (e) => {
          const files = e.target.files;
          if (!files) return;
          for (const f of Array.from(files)) {
            await onUploadFontFile(f);
          }
          e.target.value = '';
        }}
      />
      <input
        ref={imageUploadRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) applyImageFileToSlide(file);
          e.target.value = '';
        }}
      />

      {/* Presentation Ribbon */}
      <div className="no-print bg-[#FAF9F6] border-b border-zinc-200 px-3 py-1.5 flex items-center gap-2 flex-wrap text-xs shrink-0">
        <div className="flex items-center gap-1 pr-2 border-r border-zinc-200">
          <button
            type="button"
            onClick={() => handleAddSlide('title-body')}
            className="inline-flex items-center gap-1 px-2.5 py-1 bg-zinc-900 hover:bg-zinc-800 text-white rounded font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>新增投影片</span>
          </button>
          <button
            type="button"
            onClick={handleDuplicateSlide}
            title="複製目前投影片"
            className="p-1.5 rounded text-zinc-600 hover:bg-zinc-200/70"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleMoveSlide(-1)}
            disabled={safeIdx === 0}
            title="上移一頁"
            className="p-1.5 rounded text-zinc-600 hover:bg-zinc-200/70 disabled:opacity-30"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleMoveSlide(1)}
            disabled={safeIdx === slides.length - 1}
            title="下移一頁"
            className="p-1.5 rounded text-zinc-600 hover:bg-zinc-200/70 disabled:opacity-30"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDeleteSlide}
            disabled={slides.length <= 1}
            title="刪除投影片"
            className="p-1.5 rounded text-zinc-500 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Slide Layout */}
        <select
          aria-label="版面配置"
          value={currentSlide.layout}
          onChange={(e) => updateSlide({ layout: e.target.value as SlideLayoutKind })}
          className="h-7 px-2 bg-white border border-zinc-200 rounded text-xs text-zinc-800"
        >
          {(Object.keys(SLIDE_LAYOUT_LABELS) as SlideLayoutKind[]).map((k) => (
            <option key={k} value={k}>
              版型：{SLIDE_LAYOUT_LABELS[k]}
            </option>
          ))}
        </select>

        {/* Aspect Ratio */}
        <select
          aria-label="簡報比例"
          value={data.aspectRatio}
          onChange={(e) =>
            onChange({ ...data, aspectRatio: e.target.value as PresentationData['aspectRatio'] })
          }
          className="h-7 px-2 bg-white border border-zinc-200 rounded text-xs text-zinc-800"
        >
          <option value="16:9">16:9 寬螢幕</option>
          <option value="16:10">16:10 工作站</option>
          <option value="4:3">4:3 標準</option>
        </select>

        {/* Theme */}
        <select
          aria-label="全域佈景主題"
          value={data.themeId}
          onChange={(e) => handleApplyThemeAll(e.target.value as PresentationData['themeId'])}
          className="h-7 px-2 bg-white border border-zinc-200 rounded text-xs text-zinc-800"
        >
          {Object.entries(PRESENTATION_THEMES).map(([id, t]) => (
            <option key={id} value={id}>
              主題：{t.label}
            </option>
          ))}
        </select>

        {/* Heading Font & Body Font (including all uploaded fonts) */}
        <select
          aria-label="投影片標題字型"
          value={currentSlide.headingFont}
          onChange={(e) => updateSlide({ headingFont: e.target.value })}
          className="h-7 px-2 bg-white border border-zinc-200 rounded text-xs text-zinc-800 max-w-[140px]"
        >
          {fonts.map((f) => (
            <option key={`sh-${f.id}`} value={f.cssFamily}>
              標題：{f.label}
            </option>
          ))}
        </select>

        <select
          aria-label="投影片內文字型"
          value={currentSlide.bodyFont}
          onChange={(e) => updateSlide({ bodyFont: e.target.value })}
          className="h-7 px-2 bg-white border border-zinc-200 rounded text-xs text-zinc-800 max-w-[140px]"
        >
          {fonts.map((f) => (
            <option key={`sb-${f.id}`} value={f.cssFamily}>
              內文：{f.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => fontUploadRef.current?.click()}
          className="px-2 h-7 bg-white border border-zinc-200 hover:border-blue-500 rounded text-[11px] font-medium text-blue-700 inline-flex items-center gap-1"
          title="上傳自訂字型"
        >
          <Upload className="w-3 h-3" />
          <span>字型</span>
        </button>

        {/* Alignment */}
        <div className="flex items-center gap-0.5 border-l border-zinc-200 pl-2">
          <button
            type="button"
            onClick={() => updateSlide({ align: 'left' })}
            className={`p-1.5 rounded ${currentSlide.align === 'left' ? 'bg-blue-50 text-blue-700' : 'text-zinc-600 hover:bg-zinc-200/60'}`}
          >
            <AlignLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => updateSlide({ align: 'center' })}
            className={`p-1.5 rounded ${currentSlide.align === 'center' ? 'bg-blue-50 text-blue-700' : 'text-zinc-600 hover:bg-zinc-200/60'}`}
          >
            <AlignCenter className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => updateSlide({ align: 'right' })}
            className={`p-1.5 rounded ${currentSlide.align === 'right' ? 'bg-blue-50 text-blue-700' : 'text-zinc-600 hover:bg-zinc-200/60'}`}
          >
            <AlignRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setImageErr(null);
              setImageMenuOpen((v) => !v);
            }}
            className="px-2 h-7 bg-white border border-zinc-200 hover:bg-zinc-100 rounded text-[11px] text-zinc-700 inline-flex items-center gap-1"
          >
            <ImagePlus className="w-3.5 h-3.5" />
            <span>上傳 / 貼上圖片</span>
          </button>
          {imageMenuOpen && (
            <div className="absolute left-0 top-8 p-3 bg-white border border-zinc-200 rounded-lg shadow-xl z-50 w-72 space-y-2.5">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => imageUploadRef.current?.click()}
                  className="px-2.5 py-1.5 text-xs font-medium bg-zinc-900 text-white rounded hover:bg-zinc-800 inline-flex items-center justify-center gap-1"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>上傳圖片</span>
                </button>
                <button
                  type="button"
                  onClick={handlePasteClipboardImage}
                  className="px-2.5 py-1.5 text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 rounded hover:bg-blue-100 inline-flex items-center justify-center gap-1"
                >
                  <span>貼上剪貼簿</span>
                </button>
              </div>
              <div
                tabIndex={0}
                onPaste={(e) => {
                  const files = e.clipboardData?.files;
                  if (files && files.length > 0) {
                    const imgFile = Array.from(files).find((f) => f.type.startsWith('image/'));
                    if (imgFile) {
                      e.preventDefault();
                      applyImageFileToSlide(imgFile);
                    }
                  }
                }}
                className="p-2 border border-dashed border-zinc-300 rounded text-center text-[11px] text-zinc-500 hover:border-blue-500 focus:outline-none focus:border-blue-600 cursor-text"
              >
                點擊此框或直接在投影片按 Ctrl+V 貼上圖片
              </div>
              {imageErr && <div className="text-[11px] text-rose-600">{imageErr}</div>}
              <div className="flex gap-1 pt-1 border-t border-zinc-100">
                <input
                  type="url"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  placeholder="https:// 圖片網址..."
                  className="flex-1 text-xs border border-zinc-200 rounded px-2 py-1 focus:outline-none focus:border-blue-600"
                />
                <button
                  type="button"
                  onClick={() => {
                    const trimmed = imageUrlInput.trim();
                    if (/^https?:\/\//i.test(trimmed)) {
                      updateSlide({ imageUrl: trimmed, layout: 'media-split' });
                      setImageUrlInput('');
                      setImageMenuOpen(false);
                      setImageErr(null);
                    } else {
                      setImageErr('請輸入有效的 http:// 或 https:// 網址');
                    }
                  }}
                  className="px-2.5 py-1 text-xs font-medium bg-blue-700 text-white rounded"
                >
                  套用
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAiModalOpen(true)}
            className="px-2.5 h-7 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded font-medium inline-flex items-center gap-1"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI 生成簡報</span>
          </button>

          <button
            type="button"
            onClick={() => setNotesOpen((v) => !v)}
            className={`px-2.5 h-7 rounded border font-medium inline-flex items-center gap-1 ${
              notesOpen ? 'bg-zinc-900 text-white border-zinc-900' : 'bg-white text-zinc-700 border-zinc-200'
            }`}
          >
            <StickyNote className="w-3.5 h-3.5" />
            <span>備忘稿</span>
          </button>

          <button
            type="button"
            onClick={() => setPresenting(true)}
            className="px-3 h-7 bg-blue-700 hover:bg-blue-800 text-white rounded font-semibold inline-flex items-center gap-1.5"
          >
            <MonitorPlay className="w-3.5 h-3.5" />
            <span>開始放映</span>
          </button>
        </div>
      </div>

      {/* Main Slide Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Filmstrip */}
        <aside className="no-print w-52 bg-[#FAF9F6] border-r border-zinc-200 overflow-y-auto p-3 space-y-2.5 shrink-0">
          {slides.map((s, idx) => {
            const active = idx === safeIdx;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`w-full text-left group flex items-start gap-2`}
              >
                <span className="text-[11px] font-mono text-zinc-400 tabular-nums w-4 pt-1 shrink-0">
                  {idx + 1}
                </span>
                <div
                  className={`flex-1 aspect-video rounded-md border p-2 overflow-hidden transition-all ${
                    active
                      ? 'border-blue-600 ring-2 ring-blue-600/20 shadow-sm'
                      : 'border-zinc-200 hover:border-zinc-400'
                  }`}
                  style={{ backgroundColor: s.bgColor, color: s.textColor }}
                >
                  <div
                    className="text-[9px] font-bold truncate"
                    style={{ fontFamily: s.headingFont }}
                  >
                    {s.title || '無標題'}
                  </div>
                  <div
                    className="text-[7px] opacity-70 mt-1 line-clamp-3 leading-tight"
                    style={{ fontFamily: s.bodyFont }}
                  >
                    {s.body}
                  </div>
                </div>
              </button>
            );
          })}
        </aside>

        {/* Center Slide Canvas + Speaker Notes */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <div className="flex-1 overflow-auto p-6 flex items-center justify-center">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setSlideDragOver(true);
              }}
              onDragLeave={() => setSlideDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setSlideDragOver(false);
                const imgFile = Array.from(e.dataTransfer.files || []).find((f) =>
                  f.type.startsWith('image/')
                );
                if (imgFile) applyImageFileToSlide(imgFile);
              }}
              className={`w-full ${aspectClass} rounded-lg border shadow-[0_12px_40px_rgba(15,23,42,0.1)] p-10 md:p-14 flex flex-col justify-between transition-all ${
                slideDragOver ? 'border-blue-600 ring-2 ring-blue-500/30' : 'border-zinc-300/80'
              }`}
              style={{
                backgroundColor: currentSlide.bgColor,
                color: currentSlide.textColor,
                fontFamily: currentSlide.bodyFont,
                textAlign: currentSlide.align || 'left',
              }}
            >
              <div className="flex items-center justify-between text-[11px] font-semibold tracking-widest opacity-70">
                <span style={{ color: currentSlide.accentColor }}>
                  SLIDE {safeIdx + 1} / {slides.length}
                </span>
                <span>{SLIDE_LAYOUT_LABELS[currentSlide.layout]}</span>
              </div>

              <div className="my-auto space-y-4">
                <input
                  type="text"
                  value={currentSlide.title}
                  onChange={(e) => updateSlide({ title: e.target.value })}
                  placeholder="輸入投影片主標題..."
                  className="w-full bg-transparent font-bold leading-tight focus:outline-none focus:ring-1 focus:ring-blue-500/40 rounded px-1"
                  style={{
                    fontFamily: currentSlide.headingFont,
                    fontSize: `${currentSlide.titleSizePt || 28}pt`,
                    textAlign: currentSlide.align || 'left',
                  }}
                />

                <input
                  type="text"
                  value={currentSlide.subtitle}
                  onChange={(e) => updateSlide({ subtitle: e.target.value })}
                  placeholder="輸入副標題或引導句（選填）..."
                  className="w-full bg-transparent opacity-75 text-base focus:outline-none focus:ring-1 focus:ring-blue-500/40 rounded px-1"
                  style={{ textAlign: currentSlide.align || 'left' }}
                />

                {currentSlide.layout === 'quote-kpi' && (
                  <div className="py-3 flex flex-col items-center gap-1">
                    <input
                      type="text"
                      value={currentSlide.kpiValue || ''}
                      onChange={(e) => updateSlide({ kpiValue: e.target.value })}
                      placeholder="+48%"
                      className="bg-transparent text-5xl font-extrabold text-center focus:outline-none w-56 tabular-nums"
                      style={{ color: currentSlide.accentColor }}
                    />
                    <input
                      type="text"
                      value={currentSlide.kpiLabel || ''}
                      onChange={(e) => updateSlide({ kpiLabel: e.target.value })}
                      placeholder="關鍵數據說明..."
                      className="bg-transparent text-sm opacity-75 text-center focus:outline-none w-full max-w-md"
                    />
                  </div>
                )}

                <div
                  className={`grid gap-6 pt-2 ${
                    currentSlide.layout === 'two-column' || currentSlide.layout === 'media-split'
                      ? 'grid-cols-2'
                      : 'grid-cols-1'
                  }`}
                >
                  <textarea
                    rows={currentSlide.layout === 'cover' ? 2 : 6}
                    value={currentSlide.body}
                    onChange={(e) => updateSlide({ body: e.target.value })}
                    placeholder="輸入投影片內文或重點條列..."
                    className="w-full bg-transparent resize-none leading-relaxed focus:outline-none focus:ring-1 focus:ring-blue-500/40 rounded p-1"
                    style={{
                      fontSize: `${currentSlide.bodySizePt || 15}pt`,
                      textAlign: currentSlide.align || 'left',
                    }}
                  />

                  {currentSlide.layout === 'two-column' && (
                    <textarea
                      rows={6}
                      value={currentSlide.rightBody}
                      onChange={(e) => updateSlide({ rightBody: e.target.value })}
                      placeholder="輸入右側欄位內容..."
                      className="w-full bg-transparent resize-none leading-relaxed focus:outline-none focus:ring-1 focus:ring-blue-500/40 rounded p-1 border-l border-current/15 pl-4"
                      style={{
                        fontSize: `${currentSlide.bodySizePt || 15}pt`,
                        textAlign: currentSlide.align || 'left',
                      }}
                    />
                  )}

                  {currentSlide.layout === 'media-split' && (
                    <div className="border border-dashed border-current/25 rounded-lg flex items-center justify-center overflow-hidden min-h-[180px] relative">
                      {currentSlide.imageUrl ? (
                        <>
                          <img
                            src={currentSlide.imageUrl}
                            alt="Slide visual"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover max-h-60"
                          />
                          <button
                            type="button"
                            onClick={() => updateSlide({ imageUrl: '' })}
                            className="absolute top-2 right-2 p-1 bg-black/60 text-white rounded text-[10px]"
                          >
                            移除
                          </button>
                        </>
                      ) : (
                        <div className="flex flex-col items-center gap-2 p-4 text-center">
                          <button
                            type="button"
                            onClick={() => imageUploadRef.current?.click()}
                            className="text-xs opacity-75 hover:opacity-100 flex flex-col items-center gap-1.5"
                          >
                            <ImagePlus className="w-5 h-5" />
                            <span>點擊上傳圖片，或直接拖曳 / Ctrl+V 貼上</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between text-[10px] opacity-50 pt-2 border-t border-current/10">
                <span>墨稿 Scripta · 簡報製作工作室</span>
                <span className="tabular-nums">頁碼 {safeIdx + 1}</span>
              </div>
            </div>
          </div>

          {notesOpen && (
            <div className="no-print h-28 bg-[#FAF9F6] border-t border-zinc-200 px-5 py-2.5 flex flex-col gap-1 shrink-0">
              <div className="text-[11px] font-semibold text-zinc-500">講者備忘稿 (Speaker Notes)</div>
              <textarea
                value={currentSlide.notes}
                onChange={(e) => updateSlide({ notes: e.target.value })}
                placeholder="輸入此頁投影片的演講提示、轉場語句或補充數據..."
                className="flex-1 w-full bg-white border border-zinc-200 rounded p-2 text-xs text-zinc-800 resize-none focus:outline-none focus:border-blue-600"
              />
            </div>
          )}
        </div>
      </div>

      {/* AI Slide Deck Generator Modal */}
      {aiModalOpen && (
        <div className="no-print fixed inset-0 z-50 bg-zinc-950/45 flex items-center justify-center p-4">
          <form
            onSubmit={handleGenerateAIDeck}
            className="bg-white border border-zinc-200 rounded-xl shadow-2xl w-full max-w-lg overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm text-zinc-900">
                <Sparkles className="w-4 h-4 text-blue-700" />
                <span>AI 一鍵生成多頁簡報架構</span>
              </div>
              <button
                type="button"
                onClick={() => setAiModalOpen(false)}
                className="p-1 text-zinc-400 hover:text-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <textarea
                rows={4}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="輸入簡報主題、目標受眾與想涵蓋的核心重點（例如：向董事會提案導入 AI 知識庫系統，包含痛點、技術架構、預期 ROI 與半年時程）..."
                className="w-full p-3 border border-zinc-200 rounded-lg text-xs text-zinc-900 focus:outline-none focus:border-blue-600 resize-none"
                autoFocus
              />
              {aiError && <div className="text-xs text-rose-600">{aiError}</div>}
            </div>
            <div className="px-5 py-3 bg-zinc-50 border-t border-zinc-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAiModalOpen(false)}
                className="px-3.5 py-1.5 rounded text-xs text-zinc-600 hover:bg-zinc-200/70"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={aiLoading || !aiPrompt.trim()}
                className="px-4 py-1.5 rounded bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {aiLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{aiLoading ? 'AI 規劃中...' : '生成簡報內容'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Fullscreen Presenter Mode */}
      {presenting && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-between p-12 md:p-20 select-none"
          style={{
            backgroundColor: currentSlide.bgColor,
            color: currentSlide.textColor,
            fontFamily: currentSlide.bodyFont,
            textAlign: currentSlide.align || 'left',
          }}
        >
          <div className="flex items-center justify-between text-xs opacity-60">
            <span style={{ color: currentSlide.accentColor }}>
              SLIDE {safeIdx + 1} / {slides.length}
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowPresenterNotes((v) => !v)}
                className="px-2.5 py-1 rounded border border-current/25 hover:bg-current/10"
              >
                {showPresenterNotes ? '隱藏講者筆記' : '顯示講者筆記'}
              </button>
              <button
                type="button"
                onClick={() => setPresenting(false)}
                className="px-2.5 py-1 rounded border border-current/25 hover:bg-current/10"
              >
                退出放映 (Esc)
              </button>
            </div>
          </div>

          <div className="my-auto max-w-5xl w-full mx-auto space-y-6">
            <h1
              className="font-bold leading-tight"
              style={{
                fontFamily: currentSlide.headingFont,
                fontSize: `${(currentSlide.titleSizePt || 28) * 1.45}pt`,
              }}
            >
              {currentSlide.title}
            </h1>
            {currentSlide.subtitle && (
              <p className="text-2xl opacity-75">{currentSlide.subtitle}</p>
            )}
            {currentSlide.kpiValue && (
              <div className="py-4">
                <div className="text-7xl font-extrabold" style={{ color: currentSlide.accentColor }}>
                  {currentSlide.kpiValue}
                </div>
                <div className="text-lg opacity-75 mt-1">{currentSlide.kpiLabel}</div>
              </div>
            )}
            <div
              className={`grid gap-10 text-xl leading-relaxed whitespace-pre-line ${
                currentSlide.layout === 'two-column' || currentSlide.layout === 'media-split'
                  ? 'grid-cols-2'
                  : 'grid-cols-1'
              }`}
            >
              <div>{currentSlide.body}</div>
              {currentSlide.layout === 'two-column' && (
                <div className="border-l border-current/20 pl-8">{currentSlide.rightBody}</div>
              )}
              {currentSlide.layout === 'media-split' && currentSlide.imageUrl && (
                <img
                  src={currentSlide.imageUrl}
                  alt="Slide media"
                  referrerPolicy="no-referrer"
                  className="rounded-lg max-h-[45vh] object-cover w-full"
                />
              )}
            </div>
          </div>

          <div className="flex items-end justify-between gap-6">
            {showPresenterNotes && currentSlide.notes ? (
              <div className="max-w-2xl p-3 rounded-lg bg-black/10 text-sm">
                講者備忘：{currentSlide.notes}
              </div>
            ) : (
              <div />
            )}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={safeIdx === 0}
                onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
                className="px-3 py-1.5 rounded border border-current/25 text-xs disabled:opacity-30"
              >
                上一頁
              </button>
              <button
                type="button"
                disabled={safeIdx === slides.length - 1}
                onClick={() => setActiveIdx((i) => Math.min(slides.length - 1, i + 1))}
                className="px-3 py-1.5 rounded border border-current/25 text-xs disabled:opacity-30"
              >
                下一頁
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
