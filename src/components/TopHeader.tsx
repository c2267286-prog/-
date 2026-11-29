import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  FolderKanban,
  FolderOpen,
  LayoutGrid,
  LogIn,
  Maximize2,
  MessageSquare,
  Minimize2,
  PanelLeft,
  Presentation,
  Printer,
  Sparkles,
  Table2,
} from 'lucide-react';
import { AuthUser, CollaboratorUser, DocumentMode } from '../types/editor';

export type RightPanelTab = 'layout' | 'ai' | 'collab' | null;

interface TopHeaderProps {
  docType: DocumentMode;
  onSwitchMode: (mode: DocumentMode) => void;
  title: string;
  onTitleChange: (next: string) => void;
  wordCount: number;
  revision: number;
  wsConnected: boolean;
  users: CollaboratorUser[];
  docId: string;
  currentUser: AuthUser | null;
  onOpenAuth: () => void;
  onOpenFileManager: () => void;
  onOpenPrint: () => void;
  leftSidebarOpen: boolean;
  onToggleLeftSidebar: () => void;
  rightTab: RightPanelTab;
  onChangeRightTab: (tab: RightPanelTab) => void;
  focusMode: boolean;
  onToggleFocusMode: () => void;
  onOpenTemplates: () => void;
  onOpenExport: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  docType,
  onSwitchMode,
  title,
  onTitleChange,
  wordCount,
  revision,
  wsConnected,
  users,
  docId,
  currentUser,
  onOpenAuth,
  onOpenFileManager,
  onOpenPrint,
  leftSidebarOpen,
  onToggleLeftSidebar,
  rightTab,
  onChangeRightTab,
  focusMode,
  onToggleFocusMode,
  onOpenTemplates,
  onOpenExport,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);

  const handleCopyShareLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}?doc=${encodeURIComponent(docId)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      const input = document.createElement('input');
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      input.remove();
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const modeLabel =
    docType === 'presentation' ? '簡報' : docType === 'spreadsheet' ? '試算表' : '文件';

  return (
    <header className="no-print h-14 px-3.5 bg-[#FAF9F6] border-b border-zinc-200/90 flex items-center justify-between gap-3 select-none shrink-0">
      {/* Zone 1: Brand + Mode Switcher + Document Title */}
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <button
          type="button"
          onClick={onToggleLeftSidebar}
          title={leftSidebarOpen ? '收合左側導覽列' : '展開左側導覽列'}
          className={`p-2 rounded-md transition-colors shrink-0 ${
            leftSidebarOpen
              ? 'bg-zinc-200/80 text-zinc-900'
              : 'text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900'
          }`}
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <div className="flex items-baseline gap-1.5 shrink-0 pr-2 border-r border-zinc-200">
          <span
            className="text-lg font-bold tracking-tight text-zinc-900 whitespace-nowrap"
            style={{ fontFamily: '"Noto Serif TC", "Playfair Display", serif' }}
          >
            墨稿
          </span>
          <span className="text-xs font-medium text-zinc-500 whitespace-nowrap">Scripta</span>
        </div>

        {/* 3-App Suite Switcher */}
        <div className="flex items-center gap-0.5 p-0.5 bg-zinc-200/75 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => onSwitchMode('document')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              docType === 'document'
                ? 'bg-white text-zinc-900 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>文件</span>
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('presentation')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              docType === 'presentation'
                ? 'bg-white text-zinc-900 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Presentation className="w-3.5 h-3.5" />
            <span>簡報</span>
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('spreadsheet')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              docType === 'spreadsheet'
                ? 'bg-white text-zinc-900 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Table2 className="w-3.5 h-3.5" />
            <span>試算表</span>
          </button>
        </div>

        <div className="flex flex-col min-w-0 flex-1 max-w-xs">
          <input
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            aria-label="檔案標題"
            placeholder="輸入標題..."
            className="w-full bg-transparent text-sm font-semibold text-zinc-900 focus:outline-none focus:bg-white focus:ring-1 focus:ring-blue-600/40 rounded px-1.5 py-0.5 truncate"
          />
          <div className="flex items-center gap-2 px-1.5 text-[11px] text-zinc-500 tabular-nums whitespace-nowrap">
            <span>{modeLabel}模式</span>
            <span aria-hidden="true">·</span>
            <span>{wsConnected ? '即時同步' : '連線中'}</span>
            {docType === 'document' && (
              <>
                <span aria-hidden="true">·</span>
                <span>{wordCount.toLocaleString()} 字</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>修訂 #{revision}</span>
          </div>
        </div>
      </div>

      {/* Zone 2: Active Presence + File/Print/Auth Actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="hidden 2xl:flex items-center gap-2 pr-2 border-r border-zinc-200">
          <div className="flex -space-x-1.5">
            {users.slice(0, 4).map((u) => (
              <div
                key={u.clientId}
                title={`${u.name}${u.isTyping ? ' (編輯中)' : ''}`}
                className="w-7 h-7 rounded-full border-2 border-[#FAF9F6] flex items-center justify-center text-[11px] font-semibold text-white shrink-0"
                style={{ backgroundColor: u.color }}
              >
                {u.name.slice(0, 1).toUpperCase()}
              </div>
            ))}
          </div>
          <span className="text-xs text-zinc-500 tabular-nums whitespace-nowrap">
            {users.length} 人在線
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenFileManager}
          title="管理檔案、刪除與上傳匯入"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:text-zinc-900 hover:bg-zinc-200/70 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <FolderKanban className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">檔案管理</span>
        </button>

        {docType === 'document' && (
          <button
            type="button"
            onClick={onOpenTemplates}
            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-zinc-700 hover:text-zinc-900 hover:bg-zinc-200/70 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">範本庫</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenPrint}
          title="線上列印與列印預覽"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:text-zinc-900 hover:bg-zinc-200/70 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <Printer className="w-3.5 h-3.5" />
          <span className="hidden md:inline">線上列印</span>
        </button>

        <button
          type="button"
          onClick={handleCopyShareLink}
          className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-zinc-700 hover:text-zinc-900 hover:bg-zinc-200/70 rounded-md transition-colors whitespace-nowrap shrink-0"
          title="複製協作連結"
        >
          {copiedLink ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-700" />
              <span className="text-emerald-700 hidden xl:inline">已複製</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">邀請協作</span>
            </>
          )}
        </button>

        {docType === 'document' && (
          <button
            type="button"
            onClick={onToggleFocusMode}
            title={focusMode ? '退出專注模式' : '專注寫作模式'}
            className={`p-1.5 rounded-md transition-colors shrink-0 ${
              focusMode
                ? 'bg-zinc-900 text-white'
                : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/70'
            }`}
          >
            {focusMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        )}

        {/* Right Studio Tabs */}
        <div className="flex items-center gap-0.5 p-0.5 bg-zinc-200/70 rounded-lg shrink-0">
          {docType === 'document' && (
            <>
              <button
                type="button"
                onClick={() => onChangeRightTab(rightTab === 'layout' ? null : 'layout')}
                className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  rightTab === 'layout'
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">版面編排</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeRightTab(rightTab === 'ai' ? null : 'ai')}
                className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  rightTab === 'ai'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">AI 寫作</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => onChangeRightTab(rightTab === 'collab' ? null : 'collab')}
            className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              rightTab === 'collab'
                ? 'bg-white text-zinc-900 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>協作</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenExport}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>匯出</span>
        </button>

        {/* Auth Button: Login / Register or User Profile */}
        <button
          type="button"
          onClick={onOpenAuth}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
            currentUser
              ? 'bg-white border-zinc-200 hover:border-zinc-300 text-zinc-900'
              : 'bg-zinc-900 border-zinc-900 hover:bg-zinc-800 text-white'
          }`}
          title={currentUser ? `已登入：${currentUser.email}` : '登入或註冊墨稿帳號'}
        >
          {currentUser ? (
            <>
              <span
                className="w-4 h-4 rounded-full text-[10px] font-bold text-white flex items-center justify-center shrink-0"
                style={{ backgroundColor: currentUser.avatarColor }}
              >
                {currentUser.displayName.slice(0, 1).toUpperCase()}
              </span>
              <span className="max-w-[76px] truncate">{currentUser.displayName}</span>
            </>
          ) : (
            <>
              <LogIn className="w-3.5 h-3.5" />
              <span>登入 / 註冊</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
};

