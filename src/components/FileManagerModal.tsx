import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  FolderKanban,
  Lock,
  Pencil,
  Plus,
  Presentation,
  Search,
  Star,
  Table2,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { AuthUser, DocumentListItem, DocumentMode } from '../types/editor';

interface FileManagerModalProps {
  open: boolean;
  onClose: () => void;
  documents: DocumentListItem[];
  activeDocId: string;
  currentUser: AuthUser | null;
  onSelectDoc: (id: string) => void;
  onCreateNewDoc: (mode: DocumentMode) => Promise<void>;
  onUploadFiles: (files: FileList | File[]) => Promise<void>;
  onRenameDoc: (id: string, nextTitle: string) => Promise<void>;
  onToggleStarDoc: (id: string, starred: boolean) => Promise<void>;
  onToggleVisibilityDoc: (id: string, visibility: 'workspace' | 'private') => Promise<void>;
  onDuplicateDoc: (id: string) => Promise<void>;
  onDeleteDoc: (id: string) => Promise<void>;
}

export const FileManagerModal: React.FC<FileManagerModalProps> = ({
  open,
  onClose,
  documents,
  activeDocId,
  currentUser,
  onSelectDoc,
  onCreateNewDoc,
  onUploadFiles,
  onRenameDoc,
  onToggleStarDoc,
  onToggleVisibilityDoc,
  onDuplicateDoc,
  onDeleteDoc,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | DocumentMode>('all');
  const [query, setQuery] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const counts = useMemo(() => {
    let doc = 0;
    let pres = 0;
    let sheet = 0;
    documents.forEach((d) => {
      if (d.docType === 'presentation') pres++;
      else if (d.docType === 'spreadsheet') sheet++;
      else doc++;
    });
    return { all: documents.length, document: doc, presentation: pres, spreadsheet: sheet };
  }, [documents]);

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter((d) => {
      if (filterMode !== 'all' && d.docType !== filterMode) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        (d.fileSource && d.fileSource.toLowerCase().includes(q)) ||
        (d.ownerName && d.ownerName.toLowerCase().includes(q))
      );
    });
  }, [documents, filterMode, query]);

  if (!open) return null;

  const handleFilesSelected = async (files: FileList | File[]) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      await onUploadFiles(files);
    } finally {
      setUploading(false);
    }
  };

  const getModeMeta = (mode: DocumentMode) => {
    if (mode === 'presentation') return { label: '簡報', Icon: Presentation, color: 'text-amber-700 bg-amber-50' };
    if (mode === 'spreadsheet') return { label: '試算表', Icon: Table2, color: 'text-emerald-700 bg-emerald-50' };
    return { label: '文件', Icon: FileText, color: 'text-blue-700 bg-blue-50' };
  };

  const canModifyDoc = (doc: DocumentListItem) => {
    if (!doc.ownerId) return true;
    return Boolean(currentUser && (currentUser.id === doc.ownerId || currentUser.role === 'admin'));
  };

  return (
    <div className="no-print fixed inset-0 z-50 bg-zinc-950/45 flex items-center justify-center p-4">
      <div className="bg-[#FAF9F6] border border-zinc-200 rounded-xl shadow-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".docx,.pptx,.xlsx,.xls,.csv,.tsv,.md,.markdown,.txt,.rtf,.tex,.html,.htm,.json"
          className="hidden"
          onChange={async (e) => {
            if (e.target.files) {
              await handleFilesSelected(e.target.files);
              e.target.value = '';
            }
          }}
        />

        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-zinc-200 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <FolderKanban className="w-5 h-5 text-blue-700" />
            <div>
              <h2 className="text-base font-bold text-zinc-900">墨稿檔案管理與智慧匯入中心</h2>
              <p className="text-xs text-zinc-500">
                上傳檔案將自動識別並轉換為文件、簡報或試算表格式，支援重新命名、星號釘選、複製與刪除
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

        {/* Drag & Drop Smart File Upload Zone */}
        <div className="px-5 pt-4 shrink-0">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={async (e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer.files?.length) {
                await handleFilesSelected(e.dataTransfer.files);
              }
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-4 cursor-pointer transition-colors flex flex-col sm:flex-row items-center justify-between gap-3 ${
              dragOver
                ? 'border-blue-600 bg-blue-50/70'
                : 'border-zinc-300 bg-white hover:border-blue-500'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                <UploadCloud className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-semibold text-zinc-900">
                  {uploading ? '正在解析並自動識別檔案類型...' : '點擊或拖曳檔案至此處上傳至墨稿編輯'}
                </div>
                <div className="text-[11px] text-zinc-500 mt-0.5">
                  自動識別：Word (.docx / .md / .txt / .rtf / .tex / .html) · 簡報 (.pptx / .slides.html) · 試算表 (.xlsx / .xls / .csv / .tsv) · JSON
                </div>
              </div>
            </div>
            <span className="px-3 py-1.5 bg-zinc-900 text-white rounded-md text-xs font-medium shrink-0">
              選擇檔案匯入
            </span>
          </div>
        </div>

        {/* Filter + Search + Quick Create */}
        <div className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1 bg-zinc-200/70 p-0.5 rounded-lg text-xs">
            {(
              [
                ['all', `全部 (${counts.all})`],
                ['document', `文件 (${counts.document})`],
                ['presentation', `簡報 (${counts.presentation})`],
                ['spreadsheet', `試算表 (${counts.spreadsheet})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterMode(key)}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  filterMode === key ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-1 max-w-md justify-end">
            <div className="relative flex-1 max-w-xs">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜尋檔名或建立者..."
                className="w-full h-8 pl-8 pr-3 bg-white border border-zinc-200 rounded-md text-xs focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={async () => {
                  await onCreateNewDoc('document');
                  onClose();
                }}
                className="h-8 px-2.5 bg-white border border-zinc-200 hover:border-blue-500 rounded-md text-xs font-medium text-zinc-700 inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                <span>文件</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onCreateNewDoc('presentation');
                  onClose();
                }}
                className="h-8 px-2.5 bg-white border border-zinc-200 hover:border-amber-500 rounded-md text-xs font-medium text-zinc-700 inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                <span>簡報</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onCreateNewDoc('spreadsheet');
                  onClose();
                }}
                className="h-8 px-2.5 bg-white border border-zinc-200 hover:border-emerald-500 rounded-md text-xs font-medium text-zinc-700 inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                <span>試算表</span>
              </button>
            </div>
          </div>
        </div>

        {/* File List */}
        <div className="flex-1 overflow-y-auto px-5 pb-5 space-y-2">
          {filteredDocs.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-lg py-12 text-center text-xs text-zinc-400">
              找不到符合條件的檔案，您可點擊上方「選擇檔案匯入」或建立新檔案。
            </div>
          ) : (
            filteredDocs.map((doc) => {
              const { label, Icon, color } = getModeMeta(doc.docType);
              const isActive = doc.id === activeDocId;
              const isRenaming = renamingId === doc.id;
              const isConfirmDelete = confirmDeleteId === doc.id;
              const mutable = canModifyDoc(doc);

              return (
                <div
                  key={doc.id}
                  className={`p-3 bg-white border rounded-lg flex items-center justify-between gap-3 transition-colors ${
                    isActive ? 'border-blue-600 ring-1 ring-blue-600/20' : 'border-zinc-200 hover:border-zinc-300'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${color}`}>
                      <Icon className="w-4 h-4" />
                    </div>

                    <div className="min-w-0 flex-1">
                      {isRenaming ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onKeyDown={async (e) => {
                              if (e.key === 'Enter' && renameDraft.trim()) {
                                await onRenameDoc(doc.id, renameDraft.trim());
                                setRenamingId(null);
                              } else if (e.key === 'Escape') {
                                setRenamingId(null);
                              }
                            }}
                            className="h-7 px-2 border border-blue-600 rounded text-xs font-semibold text-zinc-900 flex-1 max-w-sm focus:outline-none"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              if (renameDraft.trim()) {
                                await onRenameDoc(doc.id, renameDraft.trim());
                              }
                              setRenamingId(null);
                            }}
                            className="p-1.5 bg-blue-700 text-white rounded"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingId(null)}
                            className="p-1.5 bg-zinc-100 text-zinc-600 rounded"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectDoc(doc.id);
                            onClose();
                          }}
                          className="text-left block w-full group"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-zinc-900 group-hover:text-blue-700 truncate">
                              {doc.title || '未命名檔案'}
                            </span>
                            {isActive && (
                              <span className="text-[10px] font-medium text-blue-700 shrink-0">
                                目前開啟
                              </span>
                            )}
                            {doc.visibility === 'private' && (
                              <Lock className="w-3 h-3 text-zinc-400 shrink-0" />
                            )}
                          </div>
                          <div className="text-[11px] text-zinc-500 flex items-center gap-1.5 mt-0.5 tabular-nums truncate">
                            <span>{label}</span>
                            <span aria-hidden="true">·</span>
                            <span>修訂 #{doc.revision}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {new Date(doc.updatedAt).toLocaleString('zh-TW', {
                                month: 'numeric',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            {doc.ownerName && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{doc.ownerName}</span>
                              </>
                            )}
                            {doc.fileSource && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate">匯入自 {doc.fileSource}</span>
                              </>
                            )}
                          </div>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Action Controls */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleStarDoc(doc.id, !doc.starred)}
                      disabled={!mutable}
                      title={doc.starred ? '取消星號釘選' : '加入星號釘選'}
                      className={`p-1.5 rounded hover:bg-zinc-100 disabled:opacity-30 ${
                        doc.starred ? 'text-amber-500' : 'text-zinc-400'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${doc.starred ? 'fill-amber-400' : ''}`} />
                    </button>

                    {currentUser && mutable && (
                      <button
                        type="button"
                        onClick={() =>
                          onToggleVisibilityDoc(
                            doc.id,
                            doc.visibility === 'private' ? 'workspace' : 'private'
                          )
                        }
                        title={doc.visibility === 'private' ? '目前為私人檔案（點擊改為工作區公開）' : '點擊設為私人檔案'}
                        className={`p-1.5 rounded hover:bg-zinc-100 ${
                          doc.visibility === 'private' ? 'text-blue-700' : 'text-zinc-400'
                        }`}
                      >
                        <Lock className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={!mutable}
                      onClick={() => {
                        setRenamingId(doc.id);
                        setRenameDraft(doc.title);
                      }}
                      title="重新命名"
                      className="p-1.5 rounded text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-30"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onDuplicateDoc(doc.id)}
                      title="建立副本"
                      className="p-1.5 rounded text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>

                    {isConfirmDelete ? (
                      <div className="flex items-center gap-1 pl-1">
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteDoc(doc.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded text-[11px] font-semibold"
                        >
                          確認刪除
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded text-[11px]"
                        >
                          取消
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!mutable}
                        onClick={() => setConfirmDeleteId(doc.id)}
                        title={mutable ? '刪除檔案' : '僅擁有者可刪除'}
                        className="p-1.5 rounded text-zinc-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
