import React, { useEffect, useState } from 'react';
import { Lock, Mail, ShieldCheck, User, X } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/client';

interface AuthBootstrapResponse {
  token: string;
  user: unknown;
  [key: string]: unknown;
}

interface AuthStatusResponse {
  adminEmail: string;
  adminClaimRequired: boolean;
}

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (payload: AuthBootstrapResponse) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'register' | 'claim_admin'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [adminEmail, setAdminEmail] = useState('amirdesign1991@gmail.com');
  const [adminClaimRequired, setAdminClaimRequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    apiFetch<AuthStatusResponse>('/api/auth/status')
      .then((res) => {
        if (res?.adminEmail) setAdminEmail(res.adminEmail);
        setAdminClaimRequired(Boolean(res?.adminClaimRequired));
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      let result: AuthBootstrapResponse;
      if (mode === 'claim_admin') {
        result = await apiFetch<AuthBootstrapResponse>('/api/auth/claim-admin', {
          method: 'POST',
          body: JSON.stringify({ password }),
        });
      } else if (mode === 'register') {
        result = await apiFetch<AuthBootstrapResponse>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            identifier: identifier.trim(),
            password,
            displayName: displayName.trim(),
          }),
        });
      } else {
        result = await apiFetch<AuthBootstrapResponse>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            identifier: identifier.trim(),
            password,
          }),
        });
      }
      if (result?.token) {
        setAuthToken(result.token);
        onAuthenticated(result);
        setPassword('');
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ورود انجام نشد. دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="surface-card w-full max-w-sm rounded-3xl p-6 space-y-5 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="بستن"
          className="absolute top-4 left-4 w-8 h-8 rounded-xl surface-recessed flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="text-center space-y-2 pt-1">
          <img
            src="/pwa-192x192.png"
            alt="اینستا کلاب"
            className="w-14 h-14 rounded-2xl mx-auto object-cover ring-1 ring-white/15"
          />
          <h2 className="text-lg font-black">
            {mode === 'claim_admin'
              ? 'تنظیم اولیه رمز مدیریت'
              : mode === 'register'
                ? 'ساخت حساب در اینستا کلاب'
                : 'ورود به حساب اینستا کلاب'}
          </h2>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            اتصال مستقیم به سرور اختصاصی شما · سریع و بدون نیاز به VPN
          </p>
        </div>

        <div className="surface-recessed p-1 rounded-xl grid grid-cols-2 gap-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`py-2 rounded-lg cursor-pointer transition ${
              mode === 'login'
                ? 'bg-gradient-to-l from-[#FF3E6C] to-[#7B42F6] text-white'
                : 'text-slate-400'
            }`}
          >
            ورود
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`py-2 rounded-lg cursor-pointer transition ${
              mode === 'register'
                ? 'bg-gradient-to-l from-[#FF3E6C] to-[#7B42F6] text-white'
                : 'text-slate-400'
            }`}
          >
            ثبت‌نام سریع
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          {mode === 'claim_admin' ? (
            <div className="rounded-xl border border-[#7B42F6]/35 bg-[#7B42F6]/10 p-3 text-xs text-slate-200 space-y-1">
              <div className="font-bold flex items-center gap-1.5 text-[#C4B5FD]">
                <ShieldCheck className="w-4 h-4" />
                <span>فعال‌سازی یک‌باره حساب مدیر</span>
              </div>
              <div className="text-[11px] text-slate-300" dir="ltr">
                {adminEmail}
              </div>
            </div>
          ) : (
            <>
              {mode === 'register' && (
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="نام شما یا نام فروشگاه"
                    className="w-full rounded-xl surface-recessed pr-10 pl-3.5 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF3E6C]/50"
                  />
                </div>
              )}
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="09123456789 یا email@example.com"
                  className="w-full rounded-xl surface-recessed pr-10 pl-3.5 py-3 text-sm text-left focus:outline-none focus:ring-2 focus:ring-[#FF3E6C]/50"
                />
              </div>
            </>
          )}

          <div className="relative">
            <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="password"
              dir="ltr"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                mode === 'claim_admin'
                  ? 'رمز دلخواه مدیر (حداقل ۶ کاراکتر)'
                  : 'رمز عبور (حداقل ۶ کاراکتر)'
              }
              className="w-full rounded-xl surface-recessed pr-10 pl-3.5 py-3 text-sm text-left focus:outline-none focus:ring-2 focus:ring-[#FF3E6C]/50"
            />
          </div>

          {error && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2 leading-relaxed">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="btn-primary w-full py-3 rounded-xl text-sm font-bold cursor-pointer disabled:opacity-60 min-h-[46px]"
          >
            {busy
              ? 'در حال بررسی...'
              : mode === 'claim_admin'
                ? 'ثبت رمز مدیر و ورود'
                : mode === 'register'
                  ? 'ایجاد حساب و ورود'
                  : 'ورود به حساب'}
          </button>
        </form>

        {adminClaimRequired && mode !== 'claim_admin' && (
          <button
            type="button"
            onClick={() => {
              setMode('claim_admin');
              setError('');
            }}
            className="w-full text-[11px] font-bold text-[#C4B5FD] hover:underline flex items-center justify-center gap-1.5 cursor-pointer pt-1"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>اولین ورود؟ تنظیم رمز حساب مدیریت ({adminEmail})</span>
          </button>
        )}
      </div>
    </div>
  );
};
