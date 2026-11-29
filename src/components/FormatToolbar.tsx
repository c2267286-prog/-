import React, { useEffect, useRef, useState } from 'react';
import { Editor } from '@tiptap/react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  CheckSquare,
  ChevronDown,
  Code,
  Eraser,
  FilePlus,
  Highlighter,
  ImagePlus,
  Indent,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Pilcrow,
  Redo2,
  Search,
  Sparkles,
  Strikethrough,
  Subscript,
  Superscript,
  Table2,
  Trash2,
  Type,
  Underline,
  Undo2,
  Upload,
  ZoomIn,
} from 'lucide-react';
import { FONT_CATEGORY_LABELS, FONT_SIZE_PRESETS } from '../constants/fonts';
import { FontCategory, FontOption, PageLayoutSettings } from '../types/editor';

interface FormatToolbarProps {
  editor: Editor | null;
  fonts: FontOption[];
  layout: PageLayoutSettings;
  zoom: number;
  onZoomChange: (z: number) => void;
  onToggleFindReplace: () => void;
  onUploadFontFile: (file: File) => Promise<void>;
}

const TEXT_COLORS = [
  '#18181B',
  '#3F3F46',
  '#64748B',
  '#1D4ED8',
  '#0F766E',
  '#15803D',
  '#B45309',
  '#BE123C',
  '#7E22CE',
];

const HIGHLIGHT_COLORS = [
  { label: '無標記', value: '' },
  { label: '暖黃螢光', value: '#FEF08A' },
  { label: '薄荷青', value: '#CCFBF1' },
  { label: '淺天藍', value: '#DBEAFE' },
  { label: '櫻花粉', value: '#FCE7F3' },
  { label: '柔薰紫', value: '#F3E8FF' },
];

export const FormatToolbar: React.FC<FormatToolbarProps> = ({
  editor,
  fonts,
  layout,
  zoom,
  onZoomChange,
  onToggleFindReplace,
  onUploadFontFile,
}) => {
  const [fontMenuOpen, setFontMenuOpen] = useState(false);
  const [fontSearch, setFontSearch] = useState('');
  const [fontCatFilter, setFontCatFilter] = useState<'all' | FontCategory>('all');
  const [fontUploadErr, setFontUploadErr] = useState<string | null>(null);
  const [sizeMenuOpen, setSizeMenuOpen] = useState(false);
  const [colorMenuOpen, setColorMenuOpen] = useState<'text' | 'highlight' | null>(null);
  const [tableMenuOpen, setTableMenuOpen] = useState(false);
  const [hoverGrid, setHoverGrid] = useState<{ rows: number; cols: number }>({ rows: 3, cols: 3 });
  const [linkPopoverOpen, setLinkPopoverOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [imageMenuOpen, setImageMenuOpen] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [lineHeightMenuOpen, setLineHeightMenuOpen] = useState(false);

  const fontInputRef = useRef<HTMLInputElement>(null);
  const imageFileInputRef = useRef<HTMLInputElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setFontMenuOpen(false);
        setSizeMenuOpen(false);
        setColorMenuOpen(null);
        setTableMenuOpen(false);
        setLinkPopoverOpen(false);
        setImageMenuOpen(false);
        setLineHeightMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!editor) return null;

  const activeFontFamily =
    (editor.getAttributes('textStyle').fontFamily as string | undefined) ||
    layout.defaultFontFamily;
  const activeFontLabel =
    fonts.find((f) => f.cssFamily === activeFontFamily || activeFontFamily.includes(f.name))
      ?.label || activeFontFamily.replace(/["']/g, '').split(',')[0];

  const activeFontSizeRaw =
    (editor.getAttributes('textStyle').fontSize as string | undefined) ||
    `${layout.defaultFontSizePt}pt`;
  const activeFontSizeNum = parseFloat(activeFontSizeRaw) || layout.defaultFontSizePt;

  const currentHeadingLabel = editor.isActive('heading', { level: 1 })
    ? '標題 1'
    : editor.isActive('heading', { level: 2 })
      ? '標題 2'
      : editor.isActive('heading', { level: 3 })
        ? '標題 3'
        : editor.isActive('blockquote')
          ? '引言區塊'
          : editor.isActive('callout')
            ? '重點提示'
            : editor.isActive('codeBlock')
              ? '程式碼'
              : '內文';

  const isInsideTable = editor.isActive('table');
  const isFirstIndentActive = editor.getAttributes('paragraph').textIndent === '2em';
  const isDropCapActive = Boolean(editor.getAttributes('paragraph').dropCap);

  const filteredFonts = fonts.filter((f) => {
    if (fontCatFilter !== 'all' && f.category !== fontCatFilter) return false;
    const q = fontSearch.trim().toLowerCase();
    if (!q) return true;
    return f.label.toLowerCase().includes(q) || f.name.toLowerCase().includes(q);
  });

  const groupedFonts = (Object.keys(FONT_CATEGORY_LABELS) as FontCategory[])
    .map((cat) => ({
      category: cat,
      title: FONT_CATEGORY_LABELS[cat],
      items: filteredFonts.filter((f) => f.category === cat),
    }))
    .filter((g) => g.items.length > 0);

  const handleStepFontSize = (delta: number) => {
    const next = Math.max(8, Math.min(96, Math.round((activeFontSizeNum + delta) * 2) / 2));
    editor.chain().focus().setFontSize(`${next}pt`).run();
  };

  const [imagePasteError, setImagePasteError] = useState<string | null>(null);

  const insertImageFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        editor.chain().focus().setImage({ src: reader.result, alt: file.name || 'image' }).run();
        setImageMenuOpen(false);
        setImagePasteError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePasteClipboardImage = async () => {
    setImagePasteError(null);
    try {
      if (!navigator.clipboard || !navigator.clipboard.read) {
        setImagePasteError('請直接點擊下方貼上區並按 Ctrl+V (或 Cmd+V) 貼上圖片。');
        return;
      }
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imgType = item.types.find((t) => t.startsWith('image/'));
        if (imgType) {
          const blob = await item.getType(imgType);
          insertImageFile(new File([blob], `clipboard-${Date.now()}.png`, { type: imgType }));
          return;
        }
      }
      setImagePasteError('剪貼簿中目前沒有圖片，您也可直接在編輯區按 Ctrl+V 貼上。');
    } catch {
      setImagePasteError('瀏覽器限制剪貼簿讀取權限，請點擊下方貼上框按 Ctrl+V 貼上。');
    }
  };

  const btnClass = (active = false) =>
    `p-1.5 rounded transition-colors shrink-0 ${
      active
        ? 'bg-blue-50 text-blue-700'
        : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/70'
    }`;

  return (
    <div
      ref={toolbarRef}
      className="no-print bg-[#FAF9F6] border-b border-zinc-200 px-3 py-1.5 flex items-center gap-1 flex-wrap select-none relative z-30 shrink-0"
    >
      {/* Hidden File Inputs */}
      <input
        ref={fontInputRef}
        type="file"
        multiple
        accept=".ttf,.otf,.woff,.woff2,.ttc"
        className="hidden"
        onChange={async (e) => {
          const files = e.target.files;
          if (files && files.length > 0) {
            setFontUploadErr(null);
            for (const file of Array.from(files)) {
              try {
                await onUploadFontFile(file);
              } catch (err) {
                setFontUploadErr(err instanceof Error ? err.message : '字型載入失敗');
              }
            }
            e.target.value = '';
          }
        }}
      />
      <input
        ref={imageFileInputRef}
        type="file"
        multiple
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const files = e.target.files;
          if (files && files.length > 0) {
            Array.from(files).forEach((f) => insertImageFile(f));
            e.target.value = '';
          }
        }}
      />

      {/* Undo / Redo */}
      <div className="flex items-center gap-0.5 pr-1.5 border-r border-zinc-200">
        <button
          type="button"
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
          title="復原 (Ctrl+Z)"
          className={`${btnClass()} disabled:opacity-30`}
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
          title="重做 (Ctrl+Y)"
          className={`${btnClass()} disabled:opacity-30`}
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Block Style Selector */}
      <div className="relative pr-1.5 border-r border-zinc-200">
        <select
          aria-label="段落樣式"
          value={currentHeadingLabel}
          onChange={(e) => {
            const v = e.target.value;
            if (v === '內文') editor.chain().focus().setParagraph().run();
            else if (v === '標題 1') editor.chain().focus().toggleHeading({ level: 1 }).run();
            else if (v === '標題 2') editor.chain().focus().toggleHeading({ level: 2 }).run();
            else if (v === '標題 3') editor.chain().focus().toggleHeading({ level: 3 }).run();
            else if (v === '引言區塊') editor.chain().focus().toggleBlockquote().run();
            else if (v === '重點提示') editor.chain().focus().toggleCallout('info').run();
            else if (v === '程式碼') editor.chain().focus().toggleCodeBlock().run();
          }}
          className="h-7 px-2 text-xs font-medium bg-white border border-zinc-200 rounded text-zinc-800 focus:outline-none focus:border-blue-600 cursor-pointer"
        >
          <option value="內文">內文段落</option>
          <option value="標題 1">主標題 H1</option>
          <option value="標題 2">章節標題 H2</option>
          <option value="標題 3">小節標題 H3</option>
          <option value="引言區塊">引言區塊</option>
          <option value="重點提示">重點提示框</option>
          <option value="程式碼">程式碼區塊</option>
        </select>
      </div>

      {/* Rich Font Family Picker + Custom Font Upload */}
      <div className="relative pr-1.5 border-r border-zinc-200">
        <button
          type="button"
          onClick={() => {
            setFontMenuOpen((v) => !v);
            setSizeMenuOpen(false);
            setColorMenuOpen(null);
            setTableMenuOpen(false);
          }}
          className="h-7 px-2.5 bg-white border border-zinc-200 hover:border-zinc-300 rounded flex items-center gap-1.5 text-xs text-zinc-800 max-w-[175px]"
          title="選擇字型或上傳自訂字型"
        >
          <Type className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
          <span className="truncate">{activeFontLabel}</span>
          <ChevronDown className="w-3 h-3 text-zinc-400 shrink-0" />
        </button>

        {fontMenuOpen && (
          <div className="absolute left-0 top-9 w-96 bg-white border border-zinc-200 rounded-lg shadow-xl z-50 overflow-hidden">
            <div className="p-2 border-b border-zinc-100 flex items-center gap-2">
              <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <input
                type="text"
                value={fontSearch}
                onChange={(e) => setFontSearch(e.target.value)}
                placeholder={`搜尋 ${fonts.length} 款內建或已上傳字型...`}
                className="w-full text-xs focus:outline-none text-zinc-800"
                autoFocus
              />
            </div>

            {/* Category filter strip */}
            <div className="px-2 py-1.5 border-b border-zinc-100 flex items-center gap-1 overflow-x-auto bg-zinc-50/70">
              {(
                [
                  ['all', '全部'],
                  ['custom', '已上傳'],
                  ['cjk-serif', '繁中明體'],
                  ['cjk-sans', '繁中黑體'],
                  ['cjk-calligraphy', '楷書書法'],
                  ['western-serif', '西文襯線'],
                  ['western-sans', '幾何無襯線'],
                  ['display', '標題手寫'],
                  ['monospace', '等寬'],
                ] as const
              ).map(([cat, label]) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFontCatFilter(cat)}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                    fontCatFilter === cat
                      ? 'bg-zinc-900 text-white'
                      : 'text-zinc-600 hover:bg-zinc-200/70'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="p-1.5 bg-zinc-50 border-b border-zinc-100 space-y-1">
              <button
                type="button"
                onClick={() => fontInputRef.current?.click()}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50/80 hover:bg-blue-100 rounded border border-blue-200/80 transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>上傳本地字型（支援 TTF / OTF / WOFF / WOFF2 / TTC）</span>
              </button>
              {fontUploadErr && (
                <div className="text-[11px] text-rose-600 px-1">{fontUploadErr}</div>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto py-1">
              {groupedFonts.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-zinc-400">
                  此分類尚無符合字型，您可點擊上方按鈕上傳本地字型檔案。
                </div>
              ) : (
                groupedFonts.map((group) => (
                  <div key={group.category} className="mb-1">
                    <div className="px-3 py-1 text-[10px] font-semibold text-zinc-400 bg-zinc-50/70">
                      {group.title}（{group.items.length}）
                    </div>
                  {group.items.map((font) => {
                    const isSelected = activeFontFamily.includes(font.name);
                    return (
                      <button
                        key={font.id}
                        type="button"
                        onClick={() => {
                          editor.chain().focus().setFontFamily(font.cssFamily).run();
                          setFontMenuOpen(false);
                        }}
                        className={`w-full px-3 py-1.5 text-left flex items-center justify-between gap-2 hover:bg-zinc-100 transition-colors ${
                          isSelected ? 'bg-blue-50/80 text-blue-800' : 'text-zinc-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <div
                            className="text-sm truncate"
                            style={{ fontFamily: font.cssFamily }}
                          >
                            {font.label}
                          </div>
                          <div
                            className="text-[11px] text-zinc-400 truncate"
                            style={{ fontFamily: font.cssFamily }}
                          >
                            {font.sample}
                          </div>
                        </div>
                        {font.isCustom && (
                          <span className="text-[10px] text-blue-700 font-medium shrink-0">
                            自訂
                          </span>
                        )}
                      </button>
                    );
                  })}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Font Size Stepper + Presets */}
      <div className="relative flex items-center gap-0.5 pr-1.5 border-r border-zinc-200">
        <button
          type="button"
          onClick={() => handleStepFontSize(-1)}
          title="縮小字級"
          className="w-6 h-7 flex items-center justify-center rounded text-xs text-zinc-600 hover:bg-zinc-200/70"
        >
          -
        </button>
        <button
          type="button"
          onClick={() => setSizeMenuOpen((v) => !v)}
          className="h-7 px-1.5 bg-white border border-zinc-200 rounded text-xs font-medium text-zinc-800 tabular-nums min-w-[46px] text-center hover:border-zinc-300"
          title="字體大小 (pt)"
        >
          {activeFontSizeNum} pt
        </button>
        <button
          type="button"
          onClick={() => handleStepFontSize(1)}
          title="放大字級"
          className="w-6 h-7 flex items-center justify-center rounded text-xs text-zinc-600 hover:bg-zinc-200/70"
        >
          +
        </button>

        {sizeMenuOpen && (
          <div className="absolute left-0 top-9 w-28 max-h-64 overflow-y-auto bg-white border border-zinc-200 rounded-lg shadow-lg z-50 py-1">
            {FONT_SIZE_PRESETS.map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => {
                  editor.chain().focus().setFontSize(`${sz}pt`).run();
                  setSizeMenuOpen(false);
                }}
                className={`w-full px-3 py-1 text-left text-xs tabular-nums hover:bg-zinc-100 ${
                  activeFontSizeNum === sz ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-zinc-700'
                }`}
              >
                {sz} pt
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Character Formatting */}
      <div className="flex items-center gap-0.5 pr-1.5 border-r border-zinc-200">
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBold().run()}
          title="粗體 (Ctrl+B)"
          className={btnClass(editor.isActive('bold'))}
        >
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleItalic().run()}
          title="斜體 (Ctrl+I)"
          className={btnClass(editor.isActive('italic'))}
        >
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          title="底線 (Ctrl+U)"
          className={btnClass(editor.isActive('underline'))}
        >
          <Underline className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleStrike().run()}
          title="刪除線"
          className={btnClass(editor.isActive('strike'))}
        >
          <Strikethrough className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleCode().run()}
          title="行內程式碼"
          className={btnClass(editor.isActive('code'))}
        >
          <Code className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleSubscript().run()}
          title="下標"
          className={btnClass(editor.isActive('subscript'))}
        >
          <Subscript className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleSuperscript().run()}
          title="上標"
          className={btnClass(editor.isActive('superscript'))}
        >
          <Superscript className="w-3.5 h-3.5" />
        </button>

        {/* Text Color */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setColorMenuOpen(colorMenuOpen === 'text' ? null : 'text')}
            title="文字色彩"
            className="p-1.5 rounded hover:bg-zinc-200/70 flex flex-col items-center justify-center"
          >
            <span className="text-[11px] font-bold leading-none text-zinc-800">A</span>
            <span
              className="w-3.5 h-0.5 mt-0.5 rounded-full"
              style={{
                backgroundColor:
                  (editor.getAttributes('textStyle').color as string | undefined) || '#18181B',
              }}
            />
          </button>
          {colorMenuOpen === 'text' && (
            <div className="absolute left-0 top-9 p-2.5 bg-white border border-zinc-200 rounded-lg shadow-lg z-50 w-44">
              <div className="text-[11px] font-medium text-zinc-500 mb-2">文字色彩</div>
              <div className="grid grid-cols-5 gap-1.5 mb-2">
                {TEXT_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => {
                      editor.chain().focus().setColor(hex).run();
                      setColorMenuOpen(null);
                    }}
                    className="w-6 h-6 rounded border border-zinc-200 hover:scale-105 transition-transform"
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <button
                  type="button"
                  onClick={() => {
                    editor.chain().focus().unsetColor().run();
                    setColorMenuOpen(null);
                  }}
                  title="重設預設色"
                  className="w-6 h-6 rounded border border-zinc-200 text-[10px] text-zinc-500 flex items-center justify-center hover:bg-zinc-100"
                >
                  ↺
                </button>
              </div>
              <input
                type="color"
                aria-label="自訂文字顏色"
                onChange={(e) => editor.chain().focus().setColor(e.target.value).run()}
                className="w-full h-6 cursor-pointer rounded border border-zinc-200"
              />
            </div>
          )}
        </div>

        {/* Highlight Color */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setColorMenuOpen(colorMenuOpen === 'highlight' ? null : 'highlight')}
            title="螢光標記"
            className={btnClass(editor.isActive('highlight'))}
          >
            <Highlighter className="w-3.5 h-3.5" />
          </button>
          {colorMenuOpen === 'highlight' && (
            <div className="absolute left-0 top-9 p-2 bg-white border border-zinc-200 rounded-lg shadow-lg z-50 w-36">
              <div className="text-[11px] font-medium text-zinc-500 mb-1.5">螢光標記</div>
              {HIGHLIGHT_COLORS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    if (!item.value) editor.chain().focus().unsetHighlight().run();
                    else editor.chain().focus().setHighlight({ color: item.value }).run();
                    setColorMenuOpen(null);
                  }}
                  className="w-full px-2 py-1 text-left text-xs rounded hover:bg-zinc-100 flex items-center gap-2 text-zinc-700"
                >
                  <span
                    className="w-3.5 h-3.5 rounded border border-zinc-300 shrink-0"
                    style={{ backgroundColor: item.value || '#FFFFFF' }}
                  />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => editor.chain().focus().unsetAllMarks().run()}
          title="清除字元格式"
          className={btnClass()}
        >
          <Eraser className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Alignment & Micro-Paragraph */}
      <div className="flex items-center gap-0.5 pr-1.5 border-r border-zinc-200">
        <button
          type="button"
          onClick={() => editor.chain().focus().setTextAlign('left').run()}
          title="靠左對齊"
          className={btnClass(editor.isActive({ textAlign: 'left' }))}
        >
          <AlignLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().setTextAlign('center').run()}
          title="置中對齊"
          className={btnClass(editor.isActive({ textAlign: 'center' }))}
        >
          <AlignCenter className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().setTextAlign('right').run()}
          title="靠右對齊"
          className={btnClass(editor.isActive({ textAlign: 'right' }))}
        >
          <AlignRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().setTextAlign('justify').run()}
          title="左右兩端對齊"
          className={btnClass(editor.isActive({ textAlign: 'justify' }))}
        >
          <AlignJustify className="w-3.5 h-3.5" />
        </button>

        {/* Paragraph Line Height */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setLineHeightMenuOpen((v) => !v)}
            title="段落行距"
            className="px-1.5 h-7 rounded text-[11px] font-medium text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/70 tabular-nums"
          >
            行距
          </button>
          {lineHeightMenuOpen && (
            <div className="absolute left-0 top-9 w-28 bg-white border border-zinc-200 rounded-lg shadow-lg z-50 py-1">
              {['1.2', '1.45', '1.65', '1.8', '2.0', '2.4'].map((lh) => (
                <button
                  key={lh}
                  type="button"
                  onClick={() => {
                    editor.chain().focus().setLineHeight(lh).run();
                    setLineHeightMenuOpen(false);
                  }}
                  className="w-full px-3 py-1 text-left text-xs text-zinc-700 hover:bg-zinc-100 tabular-nums"
                >
                  {lh} 倍行高
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  editor.chain().focus().unsetLineHeight().run();
                  setLineHeightMenuOpen(false);
                }}
                className="w-full px-3 py-1 text-left text-xs text-zinc-500 border-t border-zinc-100 hover:bg-zinc-100"
              >
                跟隨全篇設定
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            if (isFirstIndentActive) editor.chain().focus().unsetTextIndent().run();
            else editor.chain().focus().setTextIndent('2em').run();
          }}
          title="中文首行縮排兩字元 (2em)"
          className={btnClass(isFirstIndentActive)}
        >
          <Indent className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => editor.chain().focus().toggleDropCap().run()}
          title="首字下沉 (Drop Cap)"
          className={`px-1.5 h-7 rounded text-[11px] font-semibold transition-colors ${
            isDropCapActive
              ? 'bg-blue-50 text-blue-700'
              : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/70'
          }`}
        >
          首字下沉
        </button>
      </div>

      {/* Lists */}
      <div className="flex items-center gap-0.5 pr-1.5 border-r border-zinc-200">
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          title="項目符號清單"
          className={btnClass(editor.isActive('bulletList'))}
        >
          <List className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          title="編號清單"
          className={btnClass(editor.isActive('orderedList'))}
        >
          <ListOrdered className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleTaskList().run()}
          title="待辦核取清單"
          className={btnClass(editor.isActive('taskList'))}
        >
          <CheckSquare className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Insert Objects: Table, Image, Link, Divider, Page Break */}
      <div className="flex items-center gap-0.5 pr-1.5 border-r border-zinc-200">
        {/* Table Picker */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setTableMenuOpen((v) => !v)}
            title="插入與編輯表格"
            className={btnClass(isInsideTable)}
          >
            <Table2 className="w-3.5 h-3.5" />
          </button>
          {tableMenuOpen && (
            <div className="absolute left-0 top-9 p-3 bg-white border border-zinc-200 rounded-lg shadow-lg z-50 w-52">
              {!isInsideTable ? (
                <>
                  <div className="text-xs font-medium text-zinc-700 mb-2 flex justify-between">
                    <span>插入表格</span>
                    <span className="tabular-nums text-zinc-500">
                      {hoverGrid.rows} × {hoverGrid.cols}
                    </span>
                  </div>
                  <div className="grid grid-cols-6 gap-1">
                    {Array.from({ length: 36 }).map((_, idx) => {
                      const r = Math.floor(idx / 6) + 1;
                      const c = (idx % 6) + 1;
                      const active = r <= hoverGrid.rows && c <= hoverGrid.cols;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onMouseEnter={() => setHoverGrid({ rows: r, cols: c })}
                          onClick={() => {
                            editor
                              .chain()
                              .focus()
                              .insertTable({ rows: r, cols: c, withHeaderRow: true })
                              .run();
                            setTableMenuOpen(false);
                          }}
                          className={`w-6 h-6 rounded-xs border transition-colors ${
                            active
                              ? 'bg-blue-100 border-blue-500'
                              : 'bg-zinc-50 border-zinc-200'
                          }`}
                        />
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="space-y-1 text-xs">
                  <div className="font-semibold text-zinc-500 pb-1 border-b border-zinc-100">
                    表格編輯工具
                  </div>
                  <button
                    type="button"
                    onClick={() => editor.chain().focus().addRowAfter().run()}
                    className="w-full text-left px-2 py-1 rounded hover:bg-zinc-100"
                  >
                    下方新增一列
                  </button>
                  <button
                    type="button"
                    onClick={() => editor.chain().focus().addColumnAfter().run()}
                    className="w-full text-left px-2 py-1 rounded hover:bg-zinc-100"
                  >
                    右側新增一欄
                  </button>
                  <button
                    type="button"
                    onClick={() => editor.chain().focus().deleteRow().run()}
                    className="w-full text-left px-2 py-1 rounded hover:bg-zinc-100"
                  >
                    刪除目前列
                  </button>
                  <button
                    type="button"
                    onClick={() => editor.chain().focus().deleteColumn().run()}
                    className="w-full text-left px-2 py-1 rounded hover:bg-zinc-100"
                  >
                    刪除目前欄
                  </button>
                  <button
                    type="button"
                    onClick={() => editor.chain().focus().mergeCells().run()}
                    className="w-full text-left px-2 py-1 rounded hover:bg-zinc-100"
                  >
                    合併選取儲存格
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      editor.chain().focus().deleteTable().run();
                      setTableMenuOpen(false);
                    }}
                    className="w-full text-left px-2 py-1 rounded text-rose-600 hover:bg-rose-50 flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>刪除整張表格</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Image Upload & Paste */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setImagePasteError(null);
              setImageMenuOpen((v) => !v);
            }}
            title="上傳或貼上圖片（亦支援編輯區直接 Ctrl+V / 拖曳圖片）"
            className={btnClass()}
          >
            <ImagePlus className="w-3.5 h-3.5" />
          </button>
          {imageMenuOpen && (
            <div className="absolute left-0 top-9 p-3 bg-white border border-zinc-200 rounded-lg shadow-lg z-50 w-72 space-y-2.5">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => imageFileInputRef.current?.click()}
                  className="px-2.5 py-1.5 text-xs font-medium bg-zinc-900 text-white rounded hover:bg-zinc-800 flex items-center justify-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>上傳圖片</span>
                </button>
                <button
                  type="button"
                  onClick={handlePasteClipboardImage}
                  className="px-2.5 py-1.5 text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 rounded hover:bg-blue-100 flex items-center justify-center gap-1"
                >
                  <span>貼上剪貼簿</span>
                </button>
              </div>

              {/* Paste-capture zone for Ctrl+V / Cmd+V */}
              <div
                tabIndex={0}
                onPaste={(e) => {
                  const files = e.clipboardData?.files;
                  if (files && files.length > 0) {
                    const imgFile = Array.from(files).find((f) => f.type.startsWith('image/'));
                    if (imgFile) {
                      e.preventDefault();
                      insertImageFile(imgFile);
                      return;
                    }
                  }
                  const pastedText = e.clipboardData?.getData('text/plain')?.trim();
                  if (pastedText && /^https?:\/\//i.test(pastedText)) {
                    e.preventDefault();
                    editor.chain().focus().setImage({ src: pastedText }).run();
                    setImageMenuOpen(false);
                  }
                }}
                className="p-2.5 border border-dashed border-zinc-300 rounded text-center text-[11px] text-zinc-500 hover:border-blue-500 focus:outline-none focus:border-blue-600 focus:bg-blue-50/40 cursor-text"
              >
                點擊此框並按 Ctrl+V / Cmd+V 直接貼上截圖或圖片
              </div>

              {imagePasteError && (
                <div className="text-[11px] text-rose-600 leading-snug">{imagePasteError}</div>
              )}

              <div className="border-t border-zinc-100 pt-2">
                <div className="text-[11px] text-zinc-500 mb-1">或貼上圖片網址：</div>
                <div className="flex gap-1">
                  <input
                    type="url"
                    value={imageUrlInput}
                    onChange={(e) => setImageUrlInput(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 text-xs border border-zinc-200 rounded px-2 py-1 focus:outline-none focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = imageUrlInput.trim();
                      if (/^https?:\/\//i.test(trimmed)) {
                        editor.chain().focus().setImage({ src: trimmed }).run();
                        setImageUrlInput('');
                        setImageMenuOpen(false);
                        setImagePasteError(null);
                      } else {
                        setImagePasteError('請輸入 http:// 或 https:// 開頭的圖片網址');
                      }
                    }}
                    className="px-2.5 py-1 text-xs font-medium bg-blue-700 text-white rounded hover:bg-blue-800"
                  >
                    插入
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Link */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              const prevHref = (editor.getAttributes('link').href as string) || '';
              setLinkUrl(prevHref);
              setLinkPopoverOpen((v) => !v);
            }}
            title="超連結"
            className={btnClass(editor.isActive('link'))}
          >
            <Link2 className="w-3.5 h-3.5" />
          </button>
          {linkPopoverOpen && (
            <div className="absolute left-0 top-9 p-2.5 bg-white border border-zinc-200 rounded-lg shadow-lg z-50 w-64 space-y-2">
              <input
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://example.com"
                className="w-full text-xs border border-zinc-200 rounded px-2 py-1.5 focus:outline-none focus:border-blue-600"
                autoFocus
              />
              <div className="flex justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    editor.chain().focus().unsetLink().run();
                    setLinkPopoverOpen(false);
                  }}
                  className="px-2 py-1 text-xs text-zinc-600 hover:bg-zinc-100 rounded"
                >
                  移除連結
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (linkUrl.trim()) {
                      editor.chain().focus().setLink({ href: linkUrl.trim() }).run();
                    }
                    setLinkPopoverOpen(false);
                  }}
                  className="px-3 py-1 text-xs font-medium bg-blue-700 text-white rounded hover:bg-blue-800"
                >
                  套用
                </button>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
          title="水平分隔線"
          className={btnClass()}
        >
          <Minus className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => editor.chain().focus().setPageBreak().run()}
          title="插入分頁符號 (Page Break)"
          className="px-2 h-7 rounded text-[11px] font-medium text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/70 flex items-center gap-1"
        >
          <FilePlus className="w-3.5 h-3.5" />
          <span>分頁</span>
        </button>
      </div>

      {/* Find & Replace + Zoom */}
      <div className="flex items-center gap-1 ml-auto">
        <button
          type="button"
          onClick={onToggleFindReplace}
          title="尋找與取代 (Ctrl+F)"
          className="inline-flex items-center gap-1 px-2 h-7 rounded text-xs text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/70"
        >
          <Search className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">尋找取代</span>
        </button>

        <div className="flex items-center gap-1 pl-1.5 border-l border-zinc-200">
          <ZoomIn className="w-3.5 h-3.5 text-zinc-400" />
          <select
            aria-label="檢視縮放比例"
            value={zoom}
            onChange={(e) => onZoomChange(Number(e.target.value))}
            className="h-7 px-1.5 text-xs bg-white border border-zinc-200 rounded text-zinc-700 tabular-nums focus:outline-none cursor-pointer"
          >
            <option value={75}>75%</option>
            <option value={90}>90%</option>
            <option value={100}>100%</option>
            <option value={115}>115%</option>
            <option value={130}>130%</option>
          </select>
        </div>
      </div>
    </div>
  );
};
