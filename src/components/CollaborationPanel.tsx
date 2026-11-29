import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  MessageSquare,
  RotateCcw,
  Save,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import { CollaboratorUser, DocComment, DocSnapshot } from '../types/editor';

interface CollaborationPanelProps {
  clientId: string;
  userName: string;
  userColor: string;
  onUpdateProfile: (name: string, color: string) => void;
  users: CollaboratorUser[];
  comments: DocComment[];
  pendingQuote: string;
  onClearPendingQuote: () => void;
  onAddComment: (text: string, quote?: string) => void;
  onToggleResolveComment: (commentId: string) => void;
  onReplyComment: (commentId: string, text: string) => void;
  onDeleteComment: (commentId: string) => void;
  versions: DocSnapshot[];
  onCreateSnapshot: (label: string) => void;
  onRestoreSnapshot: (snapshotId: string) => void;
}

const USER_COLORS = ['#1D4ED8', '#0F766E', '#B45309', '#BE123C', '#7E22CE', '#18181B'];

export const CollaborationPanel: React.FC<CollaborationPanelProps> = ({
  clientId,
  userName,
  userColor,
  onUpdateProfile,
  users,
  comments,
  pendingQuote,
  onClearPendingQuote,
  onAddComment,
  onToggleResolveComment,
  onReplyComment,
  onDeleteComment,
  versions,
  onCreateSnapshot,
  onRestoreSnapshot,
}) => {
  const [subTab, setSubTab] = useState<'comments' | 'versions'>('comments');
  const [commentText, setCommentText] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [editingName, setEditingName] = useState(userName);

  useEffect(() => {
    setEditingName(userName);
  }, [userName]);

  const handlePostComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    onAddComment(commentText.trim(), pendingQuote || undefined);
    setCommentText('');
    onClearPendingQuote();
  };

  const handleSaveSnapshot = (e: React.FormEvent) => {
    e.preventDefault();
    const label = snapshotLabel.trim() || `版本快照 ${new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })}`;
    onCreateSnapshot(label);
    setSnapshotLabel('');
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden text-xs">
      {/* Live Collaborators Header */}
      <div className="p-4 border-b border-zinc-200/80 space-y-3 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-semibold text-zinc-900">
            <Users className="w-3.5 h-3.5 text-zinc-500" />
            <span>目前在線協作者 ({users.length})</span>
          </div>
        </div>

        {/* Own Profile */}
        <div className="p-2.5 bg-white border border-zinc-200 rounded-md space-y-2">
          <div className="text-[11px] text-zinc-500">我的協作顯示名稱</div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={editingName}
              onChange={(e) => setEditingName(e.target.value)}
              onBlur={() => {
                if (editingName.trim() && editingName !== userName) {
                  onUpdateProfile(editingName.trim(), userColor);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && editingName.trim()) {
                  onUpdateProfile(editingName.trim(), userColor);
                }
              }}
              className="flex-1 h-7 px-2 border border-zinc-200 rounded text-xs text-zinc-900 focus:outline-none focus:border-blue-600"
            />
            <div className="flex items-center gap-1">
              {USER_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onUpdateProfile(editingName.trim() || userName, c)}
                  className={`w-4 h-4 rounded-full transition-transform ${
                    userColor === c ? 'ring-2 ring-offset-1 ring-zinc-900 scale-110' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Active Room User List */}
        <div className="space-y-1 max-h-28 overflow-y-auto">
          {users.map((u) => (
            <div key={u.clientId} className="flex items-center justify-between py-1 text-[11px]">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: u.color }}
                />
                <span className="font-medium text-zinc-800 truncate">
                  {u.name}
                  {u.clientId === clientId ? '（您）' : ''}
                </span>
              </div>
              <span className="text-zinc-400 shrink-0">
                {u.isTyping ? '輸入中...' : u.activeSection || '檢視中'}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Sub-Tabs: Comments vs Version History */}
      <div className="px-4 pt-3 pb-2 border-b border-zinc-200/80 shrink-0">
        <div className="grid grid-cols-2 gap-1 p-0.5 bg-zinc-200/70 rounded-md">
          <button
            type="button"
            onClick={() => setSubTab('comments')}
            className={`py-1.5 rounded text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
              subTab === 'comments' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>編輯評論 ({comments.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('versions')}
            className={`py-1.5 rounded text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
              subTab === 'versions' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>版本紀錄 ({versions.length})</span>
          </button>
        </div>
      </div>

      {/* Sub-Tab Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {subTab === 'comments' ? (
          <>
            <form onSubmit={handlePostComment} className="space-y-2">
              {pendingQuote && (
                <div className="p-2 bg-blue-50/70 border border-blue-200 rounded text-[11px] text-blue-900 flex items-start justify-between gap-2">
                  <span className="line-clamp-2">引用：「{pendingQuote}」</span>
                  <button
                    type="button"
                    onClick={onClearPendingQuote}
                    className="text-blue-700 hover:underline shrink-0"
                  >
                    取消
                  </button>
                </div>
              )}
              <textarea
                rows={2}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="輸入審稿建議或協作筆記..."
                className="w-full p-2.5 bg-white border border-zinc-200 rounded-md text-xs text-zinc-800 focus:outline-none focus:border-blue-600 resize-none"
              />
              <button
                type="submit"
                disabled={!commentText.trim()}
                className="w-full py-1.5 px-3 bg-zinc-900 hover:bg-zinc-800 text-white rounded-md font-medium flex items-center justify-center gap-1.5 disabled:opacity-40"
              >
                <Send className="w-3 h-3" />
                <span>發佈即時評論</span>
              </button>
            </form>

            {comments.length === 0 ? (
              <div className="text-center py-6 text-zinc-400">
                尚無評論。選取文章段落即可引用並發起討論。
              </div>
            ) : (
              <div className="space-y-3">
                {comments.map((c) => (
                  <div
                    key={c.id}
                    className={`p-3 bg-white border rounded-md space-y-2 ${
                      c.resolved ? 'border-zinc-200/70 opacity-65' : 'border-zinc-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: c.authorColor }}
                        />
                        <span className="font-semibold text-zinc-900 truncate">
                          {c.authorName}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleResolveComment(c.id)}
                          title={c.resolved ? '重新開啟' : '標記已解決'}
                          className={`p-1 rounded hover:bg-zinc-100 ${
                            c.resolved ? 'text-emerald-700' : 'text-zinc-400'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteComment(c.id)}
                          title="刪除評論"
                          className="p-1 rounded hover:bg-rose-50 text-zinc-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {c.quote && (
                      <div className="px-2 py-1 bg-zinc-50 border border-zinc-200/70 rounded text-[11px] text-zinc-500 line-clamp-2">
                        「{c.quote}」
                      </div>
                    )}

                    <p className="text-zinc-800 leading-relaxed">{c.text}</p>

                    <div className="text-[10px] text-zinc-400 tabular-nums">
                      {new Date(c.createdAt).toLocaleString('zh-TW', {
                        month: 'numeric',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      {c.resolved ? ' · 已解決' : ''}
                    </div>

                    {/* Replies */}
                    {c.replies.length > 0 && (
                      <div className="pt-2 border-t border-zinc-100 space-y-1.5">
                        {c.replies.map((r) => (
                          <div key={r.id} className="pl-2 text-[11px] space-y-0.5">
                            <span className="font-medium text-zinc-800">{r.authorName}：</span>
                            <span className="text-zinc-600">{r.text}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Reply Input */}
                    {!c.resolved && (
                      <div className="flex gap-1 pt-1">
                        <input
                          type="text"
                          value={replyDrafts[c.id] || ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && (replyDrafts[c.id] || '').trim()) {
                              onReplyComment(c.id, replyDrafts[c.id].trim());
                              setReplyDrafts((prev) => ({ ...prev, [c.id]: '' }));
                            }
                          }}
                          placeholder="回覆..."
                          className="flex-1 h-7 px-2 bg-zinc-50 border border-zinc-200 rounded text-[11px] focus:outline-none focus:border-blue-600"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if ((replyDrafts[c.id] || '').trim()) {
                              onReplyComment(c.id, replyDrafts[c.id].trim());
                              setReplyDrafts((prev) => ({ ...prev, [c.id]: '' }));
                            }
                          }}
                          className="px-2 h-7 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded text-[11px]"
                        >
                          回覆
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <form onSubmit={handleSaveSnapshot} className="flex gap-1.5">
              <input
                type="text"
                value={snapshotLabel}
                onChange={(e) => setSnapshotLabel(e.target.value)}
                placeholder="輸入版本名稱 (例：二校完稿)"
                className="flex-1 h-8 px-2.5 bg-white border border-zinc-200 rounded-md text-xs focus:outline-none focus:border-blue-600"
              />
              <button
                type="submit"
                className="px-3 h-8 bg-zinc-900 hover:bg-zinc-800 text-white rounded-md font-medium flex items-center gap-1 shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                <span>建立快照</span>
              </button>
            </form>

            {versions.length === 0 ? (
              <div className="text-center py-6 text-zinc-400">
                尚無儲存的版本快照。隨時建立里程碑以利團隊回溯。
              </div>
            ) : (
              <div className="space-y-2">
                {versions.map((v) => (
                  <div
                    key={v.id}
                    className="p-3 bg-white border border-zinc-200 rounded-md flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-semibold text-zinc-900 truncate">{v.label}</div>
                      <div className="text-[11px] text-zinc-500 tabular-nums">
                        {v.authorName} · {v.wordCount} 字
                      </div>
                      <div className="text-[10px] text-zinc-400 tabular-nums">
                        {new Date(v.createdAt).toLocaleString('zh-TW')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRestoreSnapshot(v.id)}
                      className="px-2 py-1 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 rounded text-[11px] font-medium flex items-center gap-1 shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>還原</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
