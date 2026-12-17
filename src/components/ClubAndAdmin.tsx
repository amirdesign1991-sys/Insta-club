import React, { useState } from 'react';
import {
  Ban,
  Check,
  ExternalLink,
  Flag,
  LogOut,
  Moon,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import type { CommunityMessage, MetaStatus, UserProfile } from '../types';

interface ClubAndAdminProps {
  profile: UserProfile | null;
  isAdmin: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  metaStatus: MetaStatus | null;
  messages: CommunityMessage[];
  adminUsers: UserProfile[];
  onSendMessage: (channel: 'persian_collab' | 'support_dm', text: string) => Promise<void>;
  onAdminToggleBan: (targetUser: UserProfile, ban: boolean, reason: string) => Promise<void>;
  onAdminFlagMessage: (msg: CommunityMessage, flag: boolean, remove: boolean) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSignIn: () => Promise<void>;
  onToast: (msg: string) => void;
}

export const ClubAndAdmin: React.FC<ClubAndAdminProps> = ({
  profile,
  isAdmin,
  isDark,
  onToggleTheme,
  metaStatus,
  messages,
  adminUsers,
  onSendMessage,
  onAdminToggleBan,
  onAdminFlagMessage,
  onSignOut,
  onSignIn,
  onToast,
}) => {
  const [channelTab, setChannelTab] = useState<'persian_collab' | 'support_dm' | 'admin'>(
    'persian_collab',
  );
  const [msgText, setMsgText] = useState('');
  const [sending, setSending] = useState(false);
  const [banReasons, setBanReasons] = useState<Record<string, string>>({});

  const visibleCollab = messages.filter(
    (m) => m.channel === 'persian_collab' && m.status === 'active',
  );
  const visibleSupport = messages.filter(
    (m) =>
      m.channel === 'support_dm' &&
      (isAdmin || m.senderId === profile?.uid || m.recipientId === profile?.uid),
  );

  const handleSubmitMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgText.trim()) return;
    setSending(true);
    try {
      await onSendMessage(
        channelTab === 'support_dm' ? 'support_dm' : 'persian_collab',
        msgText.trim(),
      );
      setMsgText('');
    } finally {
      setSending(false);
    }
  };

  const copyCallback = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      onToast('آدرس کپی شد.');
    } catch {
      onToast('کپی انجام نشد.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Account & Meta Readiness Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Account Card */}
        <div className="lg:col-span-6 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">پروفایل و تنظیمات امنیتی</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {profile
                  ? `${profile.displayName} · ${profile.instagramHandle ? '@' + profile.instagramHandle : 'پیج متصل نشده'}`
                  : 'برای همگام‌سازی ابری با حساب گوگل وارد شوید'}
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-black/10 dark:border-white/15 text-xs font-semibold cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              <span>{isDark ? 'تم روشن' : 'تم ذغالی'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-black/10 dark:border-white/10 text-xs">
            <a
              href="/privacy.html"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[#FF3E6C] font-semibold"
            >
              <span>حریم خصوصی و قوانین ضدکلاهبرداری</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            {profile ? (
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-500/30 text-rose-500 font-semibold cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                خروج از حساب
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF3E6C] text-white font-semibold cursor-pointer"
              >
                ورود با حساب گوگل
              </button>
            )}
          </div>
        </div>

        {/* Meta Plug-and-Play Card */}
        <div className="lg:col-span-6 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold">اتصال رسمی متا (انتشار خودکار و دایرکت)</h3>
            <span
              className={`text-xs font-semibold ${
                metaStatus?.configured ? 'text-emerald-500' : 'text-amber-500'
              }`}
            >
              {metaStatus?.configured ? 'متا فعال روی سرور' : 'آماده اتصال کد متا'}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            اپلیکیشن همین الان بدون کد متا کامل کار می‌کند. هر زمان تاییدیه متا را گرفتید، کافی است
            متغیرهای <span dir="ltr" className="font-mono">META_APP_ID</span> و{' '}
            <span dir="ltr" className="font-mono">META_APP_SECRET</span> را در فایل{' '}
            <span dir="ltr" className="font-mono">.env</span> سرور مجازی یا Secrets وارد کنید.
          </p>
          {metaStatus && (
            <div className="space-y-1.5 text-[11px] bg-black/[0.03] dark:bg-white/[0.04] rounded-xl p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400 shrink-0">Callback URL:</span>
                <button
                  type="button"
                  onClick={() => void copyCallback(metaStatus.oauthCallbackUrl)}
                  dir="ltr"
                  className="font-mono truncate text-[#FF3E6C] cursor-pointer"
                >
                  {metaStatus.oauthCallbackUrl}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400 shrink-0">Webhook URL:</span>
                <button
                  type="button"
                  onClick={() => void copyCallback(metaStatus.webhookUrl)}
                  dir="ltr"
                  className="font-mono truncate text-[#FF3E6C] cursor-pointer"
                >
                  {metaStatus.webhookUrl}
                </button>
              </div>
            </div>
          )}
          {metaStatus?.configured && (
            <a
              href="/api/meta/oauth/start"
              className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl bg-gradient-to-l from-[#FF3E6C] to-[#7B42F6] text-white text-xs font-semibold"
            >
              اتصال رسمی اینستاگرام از طریق متا
            </a>
          )}
        </div>
      </div>

      {/* Purely Persian Community / Support / Admin Moderation */}
      <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold">باشگاه همکاری فارسی و پشتیبانی</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              فقط ویژه پیج‌های فارسی‌زبان · پیام‌ها برای امنیت اعضا و جلوگیری از کلاهبرداری رصد می‌شوند
            </p>
          </div>
          <div className="flex gap-1.5 p-1 rounded-xl bg-black/5 dark:bg-white/5">
            <button
              type="button"
              onClick={() => setChannelTab('persian_collab')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                channelTab === 'persian_collab' ? 'bg-[#FF3E6C] text-white' : ''
              }`}
            >
              همکاری فارسی
            </button>
            <button
              type="button"
              onClick={() => setChannelTab('support_dm')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                channelTab === 'support_dm' ? 'bg-[#FF3E6C] text-white' : ''
              }`}
            >
              پیام به پشتیبانی
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setChannelTab('admin')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  channelTab === 'admin' ? 'bg-[#7B42F6] text-white' : 'text-[#7B42F6]'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                پنل نظارت مدیر
              </button>
            )}
          </div>
        </div>

        {channelTab !== 'admin' ? (
          <div className="space-y-4">
            <form onSubmit={(e) => void handleSubmitMessage(e)} className="flex gap-2">
              <input
                type="text"
                value={msgText}
                onChange={(e) => setMsgText(e.target.value)}
                placeholder={
                  channelTab === 'persian_collab'
                    ? 'درخواست همکاری فارسی بنویسید (مثلاً: لایو مشترک حوزه پوشاک)...'
                    : 'پیام یا گزارش تخلف خود را برای مدیر ارسال کنید...'
                }
                className="flex-1 rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-3 py-2.5 text-sm"
              />
              <button
                type="submit"
                disabled={sending}
                className="px-4 py-2.5 rounded-xl bg-[#FF3E6C] text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                ارسال
              </button>
            </form>

            <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
              {(channelTab === 'persian_collab' ? visibleCollab : visibleSupport).length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                  هنوز پیامی ثبت نشده است.
                </p>
              ) : (
                (channelTab === 'persian_collab' ? visibleCollab : visibleSupport).map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-black/10 dark:border-white/10 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold">
                        {m.senderName}{' '}
                        {m.senderHandle ? `· @${m.senderHandle}` : ''}
                      </span>
                      {m.flagged && (
                        <span className="text-amber-500 font-semibold">علامت‌گذاری‌شده</span>
                      )}
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                      {m.text}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          /* Admin Anti-Fraud Monitoring & Ban Panel */
          <div className="space-y-6">
            {/* Users Roster & Ban Controls */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#FF3E6C]" />
                  <span>رصد کاربران و پیج‌های متصل</span>
                </h4>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {adminUsers.length} کاربر
                </span>
              </div>

              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {adminUsers.map((u) => (
                  <div
                    key={u.uid}
                    className="rounded-xl border border-black/10 dark:border-white/10 p-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold flex items-center gap-2">
                        <span>{u.displayName}</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {u.instagramHandle ? `@${u.instagramHandle}` : 'بدون پیج'}
                        </span>
                        <span
                          className={
                            u.status === 'banned' ? 'text-rose-500' : 'text-emerald-500'
                          }
                        >
                          · {u.status === 'banned' ? 'مسدودشده' : 'فعال'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {u.email}
                        {u.banReason ? ` · دلیل مسدودیت: ${u.banReason}` : ''}
                      </div>
                    </div>

                    {u.uid !== profile?.uid && (
                      <div className="flex items-center gap-2">
                        {u.status === 'active' ? (
                          <>
                            <input
                              type="text"
                              value={banReasons[u.uid] || ''}
                              onChange={(e) =>
                                setBanReasons((prev) => ({ ...prev, [u.uid]: e.target.value }))
                              }
                              placeholder="علت مسدودسازی..."
                              className="rounded-lg border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-2.5 py-1 text-xs w-36"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                void onAdminToggleBan(
                                  u,
                                  true,
                                  banReasons[u.uid] || 'تخلف یا گزارش کلاهبرداری',
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              اخراج پیج
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void onAdminToggleBan(u, false, '')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            رفع مسدودیت
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* All Internal DMs & Messages Audit */}
            <div className="space-y-3 pt-4 border-t border-black/10 dark:border-white/10">
              <h4 className="text-sm font-bold flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-amber-500" />
                <span>نظارت بر دایرکت‌ها و پیام‌های داخلی (ضدکلاهبرداری)</span>
              </h4>
              <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl border p-3 space-y-2 ${
                      m.flagged
                        ? 'border-amber-500/40 bg-amber-500/5'
                        : 'border-black/10 dark:border-white/10'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold">
                        {m.senderName} ({m.senderHandle ? `@${m.senderHandle}` : m.senderId.slice(0, 6)})
                        {' · '}
                        {m.channel === 'support_dm' ? 'دایرکت پشتیبانی' : 'همکاری فارسی'}
                        {' · '}
                        {m.status === 'removed' ? 'حذف‌شده' : 'منتشرشده'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void onAdminFlagMessage(m, !m.flagged, false)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-amber-500/40 text-amber-500 text-[11px] font-semibold cursor-pointer"
                        >
                          {m.flagged ? <Check className="w-3 h-3" /> : <Flag className="w-3 h-3" />}
                          {m.flagged ? 'رفع هشدار' : 'مشکوک'}
                        </button>
                        {m.status !== 'removed' && (
                          <button
                            type="button"
                            onClick={() => void onAdminFlagMessage(m, true, true)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            حذف پیام
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {m.text}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
