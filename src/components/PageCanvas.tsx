import React from 'react';
import { BubbleMenu, Editor, EditorContent } from '@tiptap/react';
import { Bold, Highlighter, Italic, MessageSquarePlus, Sparkles, Underline } from 'lucide-react';
import { PAPER_DIMENSIONS_MM } from '../constants/fonts';
import { AITaskAction, PageLayoutSettings } from '../types/editor';

interface PageCanvasProps {
  editor: Editor | null;
  layout: PageLayoutSettings;
  zoom: number;
  onLayoutChange: (patch: Partial<PageLayoutSettings>) => void;
  onTriggerSelectionAI: (action: AITaskAction, selectedText: string) => void;
  onTriggerSelectionComment: (selectedText: string) => void;
}

const PAPER_TONE_BG: Record<PageLayoutSettings['paperTone'], string> = {
  crisp: '#FFFFFF',
  warm: '#FCFBF7',
  ivory: '#F7F3E9',
};

export const PageCanvas: React.FC<PageCanvasProps> = ({
  editor,
  layout,
  zoom,
  onLayoutChange,
  onTriggerSelectionAI,
  onTriggerSelectionComment,
}) => {
  const dim = PAPER_DIMENSIONS_MM[layout.paperSize];
  const widthMm = layout.orientation === 'portrait' ? dim.widthMm : dim.heightMm;
  const heightMm = layout.orientation === 'portrait' ? dim.heightMm : dim.widthMm;
  const scale = zoom / 100;

  const getSelectedText = (): string => {
    if (!editor) return '';
    const { from, to } = editor.state.selection;
    return editor.state.doc.textBetween(from, to, '\n').trim();
  };

  return (
    <div className="flex-1 overflow-auto bg-[#ECEAE4] py-8 px-6 flex justify-center items-start print-only-container">
      {/* Scale wrapper so scroll area matches scaled sheet size */}
      <div
        style={{
          width: `${widthMm * scale}mm`,
          minHeight: `${heightMm * scale}mm`,
          transition: 'width 150ms ease',
        }}
        className="relative shrink-0"
      >
        <div
          className="scripta-paper-sheet relative border border-zinc-300/80 shadow-[0_6px_28px_rgba(15,23,42,0.08)] transition-colors duration-200"
          style={{
            width: `${widthMm}mm`,
            minHeight: `${heightMm}mm`,
            backgroundColor: PAPER_TONE_BG[layout.paperTone],
            paddingTop: `${layout.margins.top}mm`,
            paddingRight: `${layout.margins.right}mm`,
            paddingBottom: `${layout.margins.bottom}mm`,
            paddingLeft: `${layout.margins.left}mm`,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            boxSizing: 'border-box',
          }}
        >
          {/* Optional Margin Guides */}
          {layout.showMarginGuides && (
            <div
              className="scripta-margin-guide pointer-events-none absolute border border-dashed border-blue-500/20"
              style={{
                top: `${layout.margins.top}mm`,
                right: `${layout.margins.right}mm`,
                bottom: `${layout.margins.bottom}mm`,
                left: `${layout.margins.left}mm`,
              }}
            />
          )}

          {/* Optional Baseline Grid */}
          {layout.showBaselineGrid && (
            <div
              className="scripta-baseline-grid pointer-events-none absolute"
              style={{
                top: `${layout.margins.top}mm`,
                right: `${layout.margins.right}mm`,
                bottom: `${layout.margins.bottom}mm`,
                left: `${layout.margins.left}mm`,
              }}
            />
          )}

          {/* Running Header */}
          <div
            className="no-print-hide absolute left-0 right-0 flex items-center justify-between text-[10px] text-zinc-400"
            style={{
              top: `${Math.max(6, layout.margins.top / 2 - 4)}mm`,
              paddingLeft: `${layout.margins.left}mm`,
              paddingRight: `${layout.margins.right}mm`,
              fontFamily: layout.defaultFontFamily,
            }}
          >
            <input
              type="text"
              value={layout.headerText}
              onChange={(e) => onLayoutChange({ headerText: e.target.value })}
              placeholder="點此編輯頁首文字..."
              className="w-full bg-transparent text-right text-[10px] text-zinc-400 focus:text-zinc-700 focus:outline-none"
            />
          </div>

          {/* Contextual Selection Bubble Menu */}
          {editor && (
            <BubbleMenu
              editor={editor}
              tippyOptions={{ duration: 120, placement: 'top' }}
              shouldShow={({ state }) => {
                const { from, to } = state.selection;
                return to - from > 0;
              }}
              className="no-print flex items-center gap-0.5 bg-zinc-900 text-white px-1.5 py-1 rounded-lg shadow-xl border border-zinc-700/80"
            >
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleBold().run()}
                className={`p-1.5 rounded hover:bg-zinc-800 ${editor.isActive('bold') ? 'text-blue-400' : ''}`}
                title="粗體"
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleItalic().run()}
                className={`p-1.5 rounded hover:bg-zinc-800 ${editor.isActive('italic') ? 'text-blue-400' : ''}`}
                title="斜體"
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleUnderline().run()}
                className={`p-1.5 rounded hover:bg-zinc-800 ${editor.isActive('underline') ? 'text-blue-400' : ''}`}
                title="底線"
              >
                <Underline className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleHighlight({ color: '#FEF08A' }).run()}
                className={`p-1.5 rounded hover:bg-zinc-800 ${editor.isActive('highlight') ? 'text-yellow-300' : ''}`}
                title="螢光標記"
              >
                <Highlighter className="w-3.5 h-3.5" />
              </button>

              <div className="w-px h-4 bg-zinc-700 mx-1" />

              <button
                type="button"
                onClick={() => onTriggerSelectionAI('polish', getSelectedText())}
                className="px-2 py-1 rounded hover:bg-blue-700 text-xs font-medium flex items-center gap-1 text-blue-300 hover:text-white transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3 h-3" />
                <span>AI 潤飾</span>
              </button>
              <button
                type="button"
                onClick={() => onTriggerSelectionAI('expand', getSelectedText())}
                className="px-2 py-1 rounded hover:bg-zinc-800 text-xs text-zinc-200 whitespace-nowrap"
              >
                擴寫
              </button>
              <button
                type="button"
                onClick={() => onTriggerSelectionAI('translate_en', getSelectedText())}
                className="px-2 py-1 rounded hover:bg-zinc-800 text-xs text-zinc-200 whitespace-nowrap"
              >
                英譯
              </button>

              <div className="w-px h-4 bg-zinc-700 mx-1" />

              <button
                type="button"
                onClick={() => onTriggerSelectionComment(getSelectedText())}
                className="p-1.5 rounded hover:bg-zinc-800 text-zinc-200"
                title="針對選取文字新增評論"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
              </button>
            </BubbleMenu>
          )}

          {/* Main Editable WYSIWYG Content Area */}
          <div
            className="scripta-paper-editor relative z-10"
            style={
              {
                fontFamily: layout.defaultFontFamily,
                fontSize: `${layout.defaultFontSizePt}pt`,
                lineHeight: layout.lineHeight,
                letterSpacing: `${layout.letterSpacingEm}em`,
                columnCount: layout.columns,
                columnGap: `${layout.columnGapMm}mm`,
                columnRule: layout.columnRule ? '1px solid #d4d4d8' : 'none',
                '--doc-heading-font': layout.headingFontFamily,
                '--doc-p-spacing': `${layout.paragraphSpacingPt}pt`,
                '--doc-p-indent': `${layout.firstLineIndentEm}em`,
                '--doc-text-align': layout.textAlign,
              } as React.CSSProperties
            }
          >
            <EditorContent editor={editor} />
          </div>

          {/* Running Footer */}
          <div
            className="absolute left-0 right-0 flex items-center justify-between gap-4 text-[10px] text-zinc-400"
            style={{
              bottom: `${Math.max(6, layout.margins.bottom / 2 - 4)}mm`,
              paddingLeft: `${layout.margins.left}mm`,
              paddingRight: `${layout.margins.right}mm`,
              fontFamily: layout.defaultFontFamily,
            }}
          >
            <input
              type="text"
              value={layout.footerText}
              onChange={(e) => onLayoutChange({ footerText: e.target.value })}
              placeholder="點此編輯頁尾文字..."
              className="flex-1 bg-transparent text-[10px] text-zinc-400 focus:text-zinc-700 focus:outline-none"
            />
            {layout.showPageNumbers && (
              <span className="tabular-nums shrink-0 text-[10px] text-zinc-400">第 1 頁</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
