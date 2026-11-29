import React, { useRef, useState } from 'react';
import { Editor } from '@tiptap/react';
import {
  FileText,
  FolderKanban,
  ListTree,
  Plus,
  Presentation,
  RefreshCw,
  Star,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react';
import { AuthUser, DocumentListItem, DocumentMode, OutlineHeading } from '../types/editor';

interface LeftOutlineSidebarProps {
  docType: DocumentMode;
  editor: Editor | null;
  headings: OutlineHeading[];
  stats: {
    cjkChars: number;
    latinWords: number;
    totalChars: number;
    paragraphs: number;
    readMinutes: number;
  };
  slideCount?: number;
  sheetCellCount?: number;
  documents: DocumentListItem[];
  activeDocId: string;
  currentUser: AuthUser | null;
  onSelectDoc: (id: string) => void;
  onCreateNewDoc: (mode: DocumentMode) => void;
  onUploadFiles: (files: FileList | File[]) => Promise<void>;
  onDeleteDoc: (id: string) => Promise<void>;
  onOpenFileManager: () => void;
  onRefreshDocs: () => void;
}

export const LeftOutlineSidebar: React.FC<LeftOutlineSidebarProps> = ({
  docType,
  editor,
  headings,
  stats,
  slideCount = 0,
  sheetCellCount = 0,
  documents,
  activeDocId,
  currentUser,
  onSelectDoc,
  onCreateNewDoc,
  onUploadFiles,
  onDeleteDoc,
  onOpenFileManager,
  onRefreshDocs,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const handleJumpToHeading = (pos: number) => {
    if (!editor) return;
    editor.chain().focus().setTextSelection(pos + 1).scrollIntoView().run();
  };

  const handleInsertToc = () => {
    if (!editor || headings.length === 0) return;
    const tocItems = headings
      .map((h) => {
        const prefix = h.level === 1 ? '' : h.level === 2 ? '　' : '　　';
        return `<li>${prefix}${h.text.replace(/</g, '&lt;')}</li>`;
      })
      .join('');
    const html = `<div data-callout="true" data-callout-tone="info"><p><strong>文件目錄</strong></p><ul>${tocItems}</ul></div><p></p>`;
    editor.chain().focus().insertContentAt(0, html).run();
  };

  const getDocIcon = (type: DocumentMode) => {
    if (type === 'presentation') return Presentation;
    if (type === 'spreadsheet') return Table2;
    return FileText;
  };

  const canDelete = (doc: DocumentListItem) => {
    if (!doc.ownerId) return true;
    return Boolean(currentUser && (currentUser.id === doc.ownerId || currentUser.role === 'admin'));
  };

  return (
    <aside className="no-print w-64 bg-[#FAF9F6] border-r border-zinc-200 flex flex-col shrink-0 overflow-hidden select-none">
      <input
        ref={uploadInputRef}
        type="file"
        multiple
        accept=".docx,.pptx,.xlsx,.xls,.csv,.tsv,.md,.markdown,.txt,.rtf,.tex,.html,.htm,.json"
        className="hidden"
        onChange={async (e) => {
          if (e.target.files?.length) {
            await onUploadFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Section 1: Mode-specific overview */}
      {docType === 'document' ? (
        <>
          <div className="p-3.5 border-b border-zinc-200/80 flex-1 overflow-y-auto min-h-0">
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
                <ListTree className="w-3.5 h-3.5 text-zinc-500" />
                <span>大綱與目錄導覽</span>
              </div>
              {headings.length > 0 && (
                <button
                  type="button"
                  onClick={handleInsertToc}
                  className="text-[11px] font-medium text-blue-700 hover:text-blue-800 hover:underline"
                >
                  插入目錄
                </button>
              )}
            </div>

            {headings.length === 0 ? (
              <div className="text-xs text-zinc-400 leading-relaxed py-3">
                使用「標題 1 / 2 / 3」建立章節結構，此處將自動同步產生即時大綱。
              </div>
            ) : (
              <nav className="space-y-0.5">
                {headings.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => handleJumpToHeading(h.pos)}
                    className={`w-full text-left px-2 py-1.5 rounded text-xs transition-colors truncate hover:bg-zinc-200/60 ${
                      h.level === 1
                        ? 'font-semibold text-zinc-900'
                        : h.level === 2
                          ? 'pl-4 text-zinc-700'
                          : 'pl-7 text-zinc-500'
                    }`}
                  >
                    {h.text || '（未命名標題）'}
                  </button>
                ))}
              </nav>
            )}
          </div>

          <div className="p-3.5 border-b border-zinc-200/80 space-y-2">
            <div className="text-xs font-semibold text-zinc-800">即時字數與版面統計</div>
            <div className="grid grid-cols-2 gap-y-1.5 gap-x-3 text-xs tabular-nums">
              <div className="text-zinc-500">中文字數</div>
              <div className="text-right font-medium text-zinc-800">
                {stats.cjkChars.toLocaleString()}
              </div>
              <div className="text-zinc-500">英文單字</div>
              <div className="text-right font-medium text-zinc-800">
                {stats.latinWords.toLocaleString()}
              </div>
              <div className="text-zinc-500">總字元數</div>
              <div className="text-right font-medium text-zinc-800">
                {stats.totalChars.toLocaleString()}
              </div>
              <div className="text-zinc-500">段落數</div>
              <div className="text-right font-medium text-zinc-800">
                {stats.paragraphs.toLocaleString()}
              </div>
              <div className="text-zinc-500">預估閱讀</div>
              <div className="text-right font-medium text-zinc-800">約 {stats.readMinutes} 分鐘</div>
            </div>
          </div>
        </>
      ) : (
        <div className="p-3.5 border-b border-zinc-200/80 space-y-2">
          <div className="text-xs font-semibold text-zinc-800">
            {docType === 'presentation' ? '簡報工作區資訊' : '試算表工作區資訊'}
          </div>
          <div className="text-xs text-zinc-500 leading-relaxed">
            {docType === 'presentation'
              ? `共 ${slideCount} 張投影片。支援全螢幕簡報放映、講者備忘稿、圖片上傳貼上、自訂字型與多頁線上列印。`
              : `已填寫 ${sheetCellCount} 個儲存格。支援 =SUM、=AVERAGE、=IF 等公式運算、視覺長條圖與表格報表列印。`}
          </div>
        </div>
      )}

      {/* Section 2: Quick Create + Smart File Import + File Management */}
      <div
        className={`p-3.5 flex-1 overflow-y-auto flex flex-col min-h-0 transition-colors ${
          dragOver ? 'bg-blue-50/70' : ''
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={async (e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files?.length) {
            await onUploadFiles(e.dataTransfer.files);
          }
        }}
      >
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-zinc-800">雲端協作檔案庫</span>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={onOpenFileManager}
              title="開啟檔案管理中心"
              className="p-1 rounded text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800"
            >
              <FolderKanban className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRefreshDocs}
              title="重新整理檔案列表"
              className="p-1 rounded text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800"
            >
              <RefreshCw className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Upload file with auto-detection */}
        <button
          type="button"
          onClick={() => uploadInputRef.current?.click()}
          className="w-full mb-2 px-2.5 py-1.5 bg-blue-50/80 hover:bg-blue-100 border border-blue-200/90 rounded text-[11px] font-medium text-blue-700 flex items-center justify-center gap-1.5 transition-colors"
          title="支援 .docx / .pptx / .xlsx / .csv / .md / .txt / .html / .json，自動識別檔案類型"
        >
          <Upload className="w-3 h-3" />
          <span>上傳檔案編輯（自動識別）</span>
        </button>

        {/* Create New Document / Presentation / Spreadsheet */}
        <div className="grid grid-cols-3 gap-1 mb-2.5">
          <button
            type="button"
            onClick={() => onCreateNewDoc('document')}
            className="px-1.5 py-1.5 bg-white border border-zinc-200 hover:border-blue-500 rounded text-[11px] font-medium text-zinc-700 flex items-center justify-center gap-1"
          >
            <Plus className="w-3 h-3" />
            <span>文件</span>
          </button>
          <button
            type="button"
            onClick={() => onCreateNewDoc('presentation')}
            className="px-1.5 py-1.5 bg-white border border-zinc-200 hover:border-blue-500 rounded text-[11px] font-medium text-zinc-700 flex items-center justify-center gap-1"
          >
            <Plus className="w-3 h-3" />
            <span>簡報</span>
          </button>
          <button
            type="button"
            onClick={() => onCreateNewDoc('spreadsheet')}
            className="px-1.5 py-1.5 bg-white border border-zinc-200 hover:border-blue-500 rounded text-[11px] font-medium text-zinc-700 flex items-center justify-center gap-1"
          >
            <Plus className="w-3 h-3" />
            <span>試算表</span>
          </button>
        </div>

        <div className="space-y-1 overflow-y-auto">
          {documents.map((doc) => {
            const active = doc.id === activeDocId;
            const Icon = getDocIcon(doc.docType);
            const confirming = confirmDeleteId === doc.id;
            const deletable = canDelete(doc);

            return (
              <div
                key={doc.id}
                className={`group rounded text-xs transition-colors flex items-center gap-1 pr-1 ${
                  active ? 'bg-zinc-900 text-white font-medium' : 'text-zinc-700 hover:bg-zinc-200/60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectDoc(doc.id)}
                  className="flex-1 min-w-0 text-left px-2 py-1.5 flex items-center gap-2"
                >
                  <Icon className="w-3.5 h-3.5 shrink-0 opacity-75" />
                  <span className="truncate flex-1">{doc.title || '未命名檔案'}</span>
                  {doc.starred && (
                    <Star className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />
                  )}
                </button>

                {confirming ? (
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={async (e) => {
                        e.stopPropagation();
                        await onDeleteDoc(doc.id);
                        setConfirmDeleteId(null);
                      }}
                      className="px-1.5 py-0.5 bg-rose-600 text-white rounded text-[10px] font-semibold"
                    >
                      刪除
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteId(null);
                      }}
                      className={`px-1 py-0.5 rounded text-[10px] ${
                        active ? 'text-zinc-300 hover:text-white' : 'text-zinc-500 hover:text-zinc-800'
                      }`}
                    >
                      取消
                    </button>
                  </div>
                ) : (
                  deletable && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteId(doc.id);
                      }}
                      title="刪除檔案"
                      className={`opacity-0 group-hover:opacity-100 p-1 rounded transition-opacity shrink-0 ${
                        active
                          ? 'text-zinc-400 hover:text-rose-300'
                          : 'text-zinc-400 hover:text-rose-600'
                      }`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )
                )}
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
