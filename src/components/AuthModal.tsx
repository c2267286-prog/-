import React, { useEffect, useState } from 'react';
import { KeyRound, Loader2, LogOut, ShieldCheck, UserCheck, UserPlus, X } from 'lucide-react';
import { AuthUser } from '../types/editor';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: AuthUser | null;
  authToken: string | null;
  onAuthSuccess: (user: AuthUser, token: string) => void;
  onProfileUpdated: (user: AuthUser) => void;
  onLogout: () => Promise<void>;
}

const AVATAR_COLORS = ['#1D4ED8', '#0F766E', '#B45309', '#BE123C', '#7E22CE', '#18181B'];

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  currentUser,
  authToken,
  onAuthSuccess,
  onProfileUpdated,
  onLogout,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [avatarColor, setAvatarColor] = useState('#1D4ED8');

  // Profile edit states when logged in
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('#1D4ED8');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setErrorMsg(null);
      setSuccessMsg(null);
      if (currentUser) {
        setEditName(currentUser.displayName);
        setEditColor(currentUser.avatarColor);
        setCurrentPassword('');
        setNewPassword('');
      }
    }
  }, [open, currentUser]);

  if (!open) return null;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (mode === 'register') {
      if (password !== confirmPassword) {
        setErrorMsg('兩次輸入的密碼不一致，請重新確認。');
        return;
      }
      if (!displayName.trim()) {
        setErrorMsg('請輸入您的顯示名稱。');
        return;
      }
    }

    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body =
        mode === 'login'
          ? { email, password }
          : { email, password, displayName: displayName.trim(), avatarColor };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || (mode === 'login' ? '登入失敗' : '註冊失敗'));
      }
      onAuthSuccess(json.user as AuthUser, json.token as string);
      setPassword('');
      setConfirmPassword('');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '帳號驗證失敗');
    } finally {
      setLoading(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          displayName: editName.trim(),
          avatarColor: editColor,
          currentPassword: currentPassword || undefined,
          newPassword: newPassword || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || '更新帳號設定失敗');
      }
      onProfileUpdated(json.user as AuthUser);
      setCurrentPassword('');
      setNewPassword('');
      setSuccessMsg('已儲存帳號個人設定');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '儲存失敗');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 bg-zinc-950/45 flex items-center justify-center p-4">
      <div className="bg-[#FAF9F6] border border-zinc-200 rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-zinc-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {currentUser ? (
              <UserCheck className="w-4 h-4 text-blue-700" />
            ) : mode === 'login' ? (
              <KeyRound className="w-4 h-4 text-blue-700" />
            ) : (
              <UserPlus className="w-4 h-4 text-blue-700" />
            )}
            <h2 className="text-sm font-bold text-zinc-900">
              {currentUser
                ? '墨稿帳號管理與個人設定'
                : mode === 'login'
                  ? '登入墨稿 Scripta'
                  : '註冊墨稿帳號'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {currentUser ? (
          <form onSubmit={handleProfileSave} className="p-5 space-y-4 text-xs">
            <div className="p-3 bg-white border border-zinc-200 rounded-lg flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold text-white shrink-0"
                style={{ backgroundColor: editColor }}
              >
                {(editName || currentUser.displayName).slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-zinc-900 truncate">{currentUser.displayName}</div>
                <div className="text-[11px] text-zinc-500 truncate">{currentUser.email}</div>
              </div>
              <span className="text-[11px] font-medium text-emerald-700 flex items-center gap-1 shrink-0">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>已驗證</span>
              </span>
            </div>

            <div className="space-y-1.5">
              <label className="block font-medium text-zinc-700">協作顯示名稱</label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full h-9 px-3 bg-white border border-zinc-200 rounded-md text-xs focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block font-medium text-zinc-700">代表色彩</label>
              <div className="flex items-center gap-2">
                {AVATAR_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setEditColor(c)}
                    className={`w-6 h-6 rounded-full transition-transform ${
                      editColor === c ? 'ring-2 ring-offset-2 ring-zinc-900 scale-110' : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-zinc-200 space-y-2.5">
              <div className="font-medium text-zinc-700">變更密碼（選填）</div>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="輸入目前密碼"
                className="w-full h-8 px-3 bg-white border border-zinc-200 rounded-md text-xs focus:outline-none focus:border-blue-600"
              />
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="輸入新密碼（至少 6 字元）"
                className="w-full h-8 px-3 bg-white border border-zinc-200 rounded-md text-xs focus:outline-none focus:border-blue-600"
              />
            </div>

            {errorMsg && <div className="text-xs text-rose-600">{errorMsg}</div>}
            {successMsg && <div className="text-xs text-emerald-700">{successMsg}</div>}

            <div className="pt-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={async () => {
                  await onLogout();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-md border border-rose-200"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>登出帳號</span>
              </button>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white rounded-md text-xs font-semibold disabled:opacity-50"
              >
                {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>儲存變更</span>
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleAuthSubmit} className="p-5 space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-200/75 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                }}
                className={`py-1.5 rounded-md font-semibold transition-colors ${
                  mode === 'login' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
                }`}
              >
                登入帳號
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMsg(null);
                }}
                className={`py-1.5 rounded-md font-semibold transition-colors ${
                  mode === 'register' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
                }`}
              >
                註冊新帳號
              </button>
            </div>

            {mode === 'register' && (
              <div className="space-y-1.5">
                <label className="block font-medium text-zinc-700">顯示名稱</label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="例：主編林若涵"
                  className="w-full h-9 px-3 bg-white border border-zinc-200 rounded-md text-xs focus:outline-none focus:border-blue-600"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block font-medium text-zinc-700">電子郵件</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full h-9 px-3 bg-white border border-zinc-200 rounded-md text-xs focus:outline-none focus:border-blue-600"
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <label className="block font-medium text-zinc-700">密碼</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="至少 6 位字元"
                className="w-full h-9 px-3 bg-white border border-zinc-200 rounded-md text-xs focus:outline-none focus:border-blue-600"
              />
            </div>

            {mode === 'register' && (
              <>
                <div className="space-y-1.5">
                  <label className="block font-medium text-zinc-700">確認密碼</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="再次輸入密碼"
                    className="w-full h-9 px-3 bg-white border border-zinc-200 rounded-md text-xs focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block font-medium text-zinc-700">協作代表色</label>
                  <div className="flex items-center gap-2">
                    {AVATAR_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setAvatarColor(c)}
                        className={`w-6 h-6 rounded-full transition-transform ${
                          avatarColor === c ? 'ring-2 ring-offset-2 ring-zinc-900 scale-110' : ''
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}

            {errorMsg && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded text-xs text-rose-700">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-md font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{mode === 'login' ? '立即登入' : '建立帳號並登入'}</span>
            </button>

            <p className="text-[11px] text-zinc-500 leading-relaxed">
              登入後可同步個人協作名稱、管理私人文件權限，並完整保存您的雲端檔案紀錄。
            </p>
          </form>
        )}
      </div>
    </div>
  );
};
