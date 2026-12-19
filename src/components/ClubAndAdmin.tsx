import React, { useEffect, useState } from 'react';
import {
  Ban,
  Calculator,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Crown,
  Download,
  ExternalLink,
  Flag,
  Instagram,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Moon,
  RefreshCw,
  Search,
  Send,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { apiUrl } from '../lib/api';
import type {
  AppConfig,
  CommunityMessage,
  MetaStatus,
  SubscriptionPlanId,
  SubscriptionRequest,
  TeamState,
  UserProfile,
} from '../types';

export type ClubSectionTab = 'subscription' | 'persian_collab' | 'support_dm' | 'admin';
type AdminSubTab = 'accounting' | 'users_pages' | 'pricing_gateway' | 'moderation';
type UserFilter = 'all' | 'connected' | 'pro' | 'banned';

interface ClubAndAdminProps {
  profile: UserProfile | null;
  isAdmin: boolean;
  isDark: boolean;
  initialSection?: ClubSectionTab;
  onToggleTheme: () => void;
  metaStatus: MetaStatus | null;
  appConfig: AppConfig | null;
  messages: CommunityMessage[];
  subscriptionRequests: SubscriptionRequest[];
  adminUsers: UserProfile[];
  onSendMessage: (channel: 'persian_collab' | 'support_dm', text: string) => Promise<void>;
  onSubmitSubscriptionRequest: (payload: {
    requestedPlan: SubscriptionPlanId;
    amountToman: number;
    trackingCode: string;
  }) => Promise<void>;
  onAdminReviewSubscription: (
    req: SubscriptionRequest,
    approve: boolean,
    adminNote: string,
  ) => Promise<void>;
  onAdminSetUserPlan: (
    targetUser: UserProfile,
    planTier: 'free' | 'pro',
    durationDays: number,
    recordAmountToman?: number,
  ) => Promise<void>;
  onAdminSaveAppConfig: (nextConfig: {
    dailyAlgorithmTip: string;
    announcement: string;
    proMonthlyPrice: number;
    proQuarterlyPrice: number;
    proYearlyPrice: number;
    paymentCardNumber: string;
    paymentCardOwner: string;
    paymentLink: string;
    supportContact: string;
  }) => Promise<void>;
  onAdminUpdateCredentials: (payload: {
    currentPassword: string;
    newEmail?: string;
    newPassword?: string;
  }) => Promise<void>;
  onAdminToggleBan: (targetUser: UserProfile, ban: boolean, reason: string) => Promise<void>;
  onAdminFlagMessage: (msg: CommunityMessage, flag: boolean, remove: boolean) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSignIn: () => Promise<void>;
  onToast: (msg: string) => void;
  team?: TeamState | null;
  onGenerateTeamInvite?: (rotate?: boolean) => Promise<void>;
  onJoinTeam?: (code: string) => Promise<void>;
  onLeaveTeam?: () => Promise<void>;
  onRemoveTeamMember?: (memberUid: string) => Promise<void>;
}

const PLAN_LABELS: Record<SubscriptionPlanId, { title: string; days: number; badge?: string }> = {
  pro_1m: { title: 'اشتراک ۱ ماهه حرفه‌ای', days: 30 },
  pro_3m: { title: 'اشتراک ۳ ماهه حرفه‌ای', days: 90, badge: 'پیشنهادی' },
  pro_1y: { title: 'اشتراک ۱ ساله حرفه‌ای', days: 365, badge: 'به‌صرفه‌ترین' },
};

function formatToman(amount: number): string {
  return new Intl.NumberFormat('fa-IR').format(amount) + ' تومان';
}

function toDateFromFirestore(ts: unknown): Date | null {
  if (!ts) return null;
  if (ts instanceof Date) return ts;
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate();
  }
  if (typeof ts === 'string' || typeof ts === 'number') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function formatDateFa(val: unknown): string {
  const d = toDateFromFirestore(val);
  if (!d) return '—';
  return d.toLocaleDateString('fa-IR');
}

export const ClubAndAdmin: React.FC<ClubAndAdminProps> = ({
  profile,
  isAdmin,
  isDark,
  initialSection = 'subscription',
  onToggleTheme,
  metaStatus,
  appConfig,
  messages,
  subscriptionRequests,
  adminUsers,
  onSendMessage,
  onSubmitSubscriptionRequest,
  onAdminReviewSubscription,
  onAdminSetUserPlan,
  onAdminSaveAppConfig,
  onAdminUpdateCredentials,
  onAdminToggleBan,
  onAdminFlagMessage,
  onSignOut,
  onSignIn,
  onToast,
  team,
  onGenerateTeamInvite,
  onJoinTeam,
  onLeaveTeam,
  onRemoveTeamMember,
}) => {
  const [sectionTab, setSectionTab] = useState<ClubSectionTab>(initialSection);
  const [adminSubTab, setAdminSubTab] = useState<AdminSubTab>('accounting');
  const [userFilter, setUserFilter] = useState<UserFilter>('all');
  const [msgText, setMsgText] = useState('');
  const [sending, setSending] = useState(false);

  // Team collaboration state
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [teamBusy, setTeamBusy] = useState(false);

  // Subscription checkout state
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlanId>('pro_3m');
  const [trackingCode, setTrackingCode] = useState('');
  const [submittingSub, setSubmittingSub] = useState(false);

  // Admin management state
  const [userSearch, setUserSearch] = useState('');
  const [banReasons, setBanReasons] = useState<Record<string, string>>({});
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [grantAmounts, setGrantAmounts] = useState<Record<string, string>>({});

  // Admin credentials editor state
  const [adminNewEmail, setAdminNewEmail] = useState(profile?.email || '');
  const [adminNewPassword, setAdminNewPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [adminCurrentPassword, setAdminCurrentPassword] = useState('');
  const [savingCreds, setSavingCreds] = useState(false);
  const [credsError, setCredsError] = useState('');
  const [credsSuccess, setCredsSuccess] = useState('');

  useEffect(() => {
    if (profile?.email) {
      setAdminNewEmail(profile.email);
    }
  }, [profile?.email]);

  // AppConfig editor state
  const [cfgTip, setCfgTip] = useState(
    appConfig?.dailyAlgorithmTip ||
      'در ۳ ثانیه اول ریلز تیتر کنجکاوکننده بگذارید و از مخاطب بخواهید استوری را برای یک دوست بفرستد.',
  );
  const [cfgAnnouncement, setCfgAnnouncement] = useState(appConfig?.announcement || '');
  const [cfgPrice1m, setCfgPrice1m] = useState(String(appConfig?.proMonthlyPrice ?? 290000));
  const [cfgPrice3m, setCfgPrice3m] = useState(String(appConfig?.proQuarterlyPrice ?? 750000));
  const [cfgPrice1y, setCfgPrice1y] = useState(String(appConfig?.proYearlyPrice ?? 2400000));
  const [cfgCardNumber, setCfgCardNumber] = useState(appConfig?.paymentCardNumber || '');
  const [cfgCardOwner, setCfgCardOwner] = useState(appConfig?.paymentCardOwner || '');
  const [cfgPayLink, setCfgPayLink] = useState(appConfig?.paymentLink || '');
  const [cfgSupport, setCfgSupport] = useState(appConfig?.supportContact || '');
  const [savingCfg, setSavingCfg] = useState(false);

  useEffect(() => {
    setSectionTab(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (!appConfig) return;
    setCfgTip(appConfig.dailyAlgorithmTip || '');
    setCfgAnnouncement(appConfig.announcement || '');
    setCfgPrice1m(String(appConfig.proMonthlyPrice ?? 290000));
    setCfgPrice3m(String(appConfig.proQuarterlyPrice ?? 750000));
    setCfgPrice1y(String(appConfig.proYearlyPrice ?? 2400000));
    setCfgCardNumber(appConfig.paymentCardNumber || '');
    setCfgCardOwner(appConfig.paymentCardOwner || '');
    setCfgPayLink(appConfig.paymentLink || '');
    setCfgSupport(appConfig.supportContact || '');
  }, [appConfig]);

  const prices: Record<SubscriptionPlanId, number> = {
    pro_1m: appConfig?.proMonthlyPrice ?? 290000,
    pro_3m: appConfig?.proQuarterlyPrice ?? 750000,
    pro_1y: appConfig?.proYearlyPrice ?? 2400000,
  };

  const visibleCollab = messages.filter(
    (m) => m.channel === 'persian_collab' && m.status === 'active',
  );
  const visibleSupport = messages.filter(
    (m) =>
      m.channel === 'support_dm' &&
      (isAdmin || m.senderId === profile?.uid || m.recipientId === profile?.uid),
  );

  const myRequests = subscriptionRequests.filter((r) => r.userId === profile?.uid);
  const pendingRequests = subscriptionRequests.filter((r) => r.status === 'pending');
  const approvedRequests = subscriptionRequests.filter((r) => r.status === 'approved');

  const totalRevenue = approvedRequests.reduce((acc, r) => acc + (r.amountToman || 0), 0);
  const pendingRevenue = pendingRequests.reduce((acc, r) => acc + (r.amountToman || 0), 0);
  const now = new Date();
  const thisMonthRevenue = approvedRequests
    .filter((r) => {
      const d = toDateFromFirestore(r.createdAt);
      return d && d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    })
    .reduce((acc, r) => acc + (r.amountToman || 0), 0);

  const hasAnyConnectedPage = (u: UserProfile) =>
    Boolean(u.instagramHandle || u.eitaaHandle || u.rubikaHandle || u.baleHandle);

  const connectedPagesCount = adminUsers.filter(hasAnyConnectedPage).length;
  const proUsersCount = adminUsers.filter((u) => u.planTier === 'pro').length;
  const bannedUsersCount = adminUsers.filter((u) => u.status === 'banned').length;

  const filteredUsers = adminUsers.filter((u) => {
    if (userFilter === 'connected' && !hasAnyConnectedPage(u)) return false;
    if (userFilter === 'pro' && u.planTier !== 'pro') return false;
    if (userFilter === 'banned' && u.status !== 'banned') return false;
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.instagramHandle.toLowerCase().includes(q) ||
      (u.eitaaHandle || '').toLowerCase().includes(q) ||
      (u.rubikaHandle || '').toLowerCase().includes(q) ||
      (u.baleHandle || '').toLowerCase().includes(q) ||
      (u.niche || '').toLowerCase().includes(q)
    );
  });

  const handleSubmitMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgText.trim()) return;
    setSending(true);
    try {
      await onSendMessage(
        sectionTab === 'support_dm' ? 'support_dm' : 'persian_collab',
        msgText.trim(),
      );
      setMsgText('');
    } finally {
      setSending(false);
    }
  };

  const handleSubCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (trackingCode.trim().length < 2) {
      onToast('لطفاً کد پیگیری یا ۴ رقم آخر کارت واریزی را وارد کنید.');
      return;
    }
    setSubmittingSub(true);
    try {
      await onSubmitSubscriptionRequest({
        requestedPlan: selectedPlan,
        amountToman: prices[selectedPlan],
        trackingCode: trackingCode.trim(),
      });
      setTrackingCode('');
    } finally {
      setSubmittingSub(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCfg(true);
    try {
      await onAdminSaveAppConfig({
        dailyAlgorithmTip: cfgTip.trim() || 'روی تعامل دایرکت و ذخیره پست تمرکز کنید.',
        announcement: cfgAnnouncement.trim(),
        proMonthlyPrice: Math.max(0, Math.round(Number(cfgPrice1m) || 0)),
        proQuarterlyPrice: Math.max(0, Math.round(Number(cfgPrice3m) || 0)),
        proYearlyPrice: Math.max(0, Math.round(Number(cfgPrice1y) || 0)),
        paymentCardNumber: cfgCardNumber.trim(),
        paymentCardOwner: cfgCardOwner.trim(),
        paymentLink: cfgPayLink.trim(),
        supportContact: cfgSupport.trim(),
      });
    } finally {
      setSavingCfg(false);
    }
  };

  const handleUpdateAdminCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setCredsError('');
    setCredsSuccess('');

    const trimmedEmail = adminNewEmail.trim().toLowerCase();
    const currentEmail = (profile?.email || '').trim().toLowerCase();
    const emailChanged = Boolean(trimmedEmail && trimmedEmail !== currentEmail);
    const hasNewPass = adminNewPassword.length > 0;

    if (!emailChanged && !hasNewPass) {
      setCredsError('لطفاً ایمیل جدید یا رمز عبور جدید را وارد کنید.');
      return;
    }
    if (hasNewPass && adminNewPassword.length < 6) {
      setCredsError('رمز عبور جدید باید حداقل ۶ کاراکتر باشد.');
      return;
    }
    if (hasNewPass && adminNewPassword !== adminConfirmPassword) {
      setCredsError('رمز عبور جدید و تکرار آن یکسان نیستند.');
      return;
    }
    if (!adminCurrentPassword) {
      setCredsError('برای تایید هویت، رمز عبور فعلی مدیریت را وارد کنید.');
      return;
    }

    setSavingCreds(true);
    try {
      await onAdminUpdateCredentials({
        currentPassword: adminCurrentPassword,
        newEmail: emailChanged ? trimmedEmail : undefined,
        newPassword: hasNewPass ? adminNewPassword : undefined,
      });
      setAdminNewPassword('');
      setAdminConfirmPassword('');
      setAdminCurrentPassword('');
      setCredsSuccess('ایمیل / رمز عبور مدیریت با موفقیت ذخیره شد.');
    } catch (err) {
      setCredsError(err instanceof Error ? err.message : 'خطا در تغییر اطلاعات ورود مدیریت.');
    } finally {
      setSavingCreds(false);
    }
  };

  const handleExportAccountingCsv = () => {
    const header = ['شناسه', 'تاریخ', 'نام کاربر', 'ایمیل', 'آیدی اینستاگرام', 'پلن', 'مبلغ (تومان)', 'کد پیگیری', 'وضعیت'];
    const rows = subscriptionRequests.map((r) => [
      r.id,
      formatDateFa(r.createdAt),
      r.userName,
      r.userEmail,
      r.instagramHandle ? `@${r.instagramHandle}` : '-',
      PLAN_LABELS[r.requestedPlan]?.title || r.requestedPlan,
      String(r.amountToman),
      r.trackingCode,
      r.status === 'approved' ? 'تاییدشده' : r.status === 'rejected' ? 'ردشده' : 'در انتظار',
    ]);
    const csv = '\uFEFF' + [header, ...rows].map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `instaclub-accounting-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('فایل اکسل/CSV حسابداری دانلود شد.');
  };

  const copyText = async (text: string, label = 'کپی شد.') => {
    try {
      await navigator.clipboard.writeText(text);
      onToast(label);
    } catch {
      onToast('کپی انجام نشد.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Account Card (Meta card stays hidden until configured on server) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Account Card */}
        <div
          className={`${
            metaStatus?.configured ? 'lg:col-span-6' : 'lg:col-span-12'
          } rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-4 space-y-4`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold">پروفایل و وضعیت اشتراک</h2>
                {profile && (
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-bold ${
                      profile.planTier === 'pro'
                        ? 'bg-gradient-to-l from-[#FF3E6C] to-[#7B42F6] text-white'
                        : 'bg-black/5 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {profile.planTier === 'pro' ? 'حرفه‌ای Pro' : 'پلن رایگان'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {profile
                  ? `${profile.displayName} · ${
                      [
                        profile.instagramHandle ? `اینستا: @${profile.instagramHandle}` : '',
                        profile.eitaaHandle ? `ایتا: @${profile.eitaaHandle}` : '',
                        profile.rubikaHandle ? `روبیکا: @${profile.rubikaHandle}` : '',
                        profile.baleHandle ? `بله: @${profile.baleHandle}` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'پیج/کانال متصل نشده'
                    }`
                  : 'برای ذخیره دائمی پیج، اشتراک و پنل مدیریت با موبایل یا ایمیل وارد شوید'}
              </p>
              {profile?.planTier === 'pro' && profile.subscriptionExpiresAt && (() => {
                const expDate = toDateFromFirestore(profile.subscriptionExpiresAt);
                const daysLeft = expDate ? Math.ceil((expDate.getTime() - Date.now()) / 86_400_000) : null;
                return (
                  <p
                    className={`text-[11px] font-semibold mt-1 tabular-nums ${
                      daysLeft !== null && daysLeft <= 3 ? 'text-amber-500' : 'text-emerald-500'
                    }`}
                  >
                    اعتبار اشتراک تا: {formatDateFa(profile.subscriptionExpiresAt)}
                    {daysLeft !== null &&
                      (daysLeft > 0
                        ? ` (${daysLeft} روز باقی‌مانده${daysLeft <= 3 ? ' — زمان تمدید نزدیک است' : ''})`
                        : ' (منقضی‌شده)')}
                  </p>
                );
              })()}
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-black/10 dark:border-white/15 text-xs font-semibold cursor-pointer shrink-0"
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
                ورود / ثبت‌نام
              </button>
            )}
          </div>
        </div>

        {/* Meta Connection Card — shown only after Meta credentials are added */}
        {metaStatus?.configured && (
          <div className="lg:col-span-6 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">اتصال رسمی اینستاگرام</h3>
              <span className="text-xs font-semibold text-emerald-500">فعال روی سرور</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              اتصال رسمی پیج برای انتشار خودکار و مدیریت دایرکت آماده است.
            </p>
            <a
              href={apiUrl('/api/meta/oauth/start')}
              className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl bg-gradient-to-l from-[#FF3E6C] to-[#7B42F6] text-white text-xs font-semibold"
            >
              اتصال رسمی اینستاگرام
            </a>
          </div>
        )}
      </div>

      {/* Team Collaboration Card (Shop Owner + Page Admin) */}
      {profile && (
        <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold flex items-center gap-2">
                <Users className="w-4 h-4 text-[#7B42F6]" />
                <span>همکاری تیمی (صاحب فروشگاه + ادمین پیج)</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {team && !team.isOwner
                  ? `شما به عنوان ادمین همکار به فضای کاری «${team.ownerName}» متصل هستید؛ پیج‌ها، استوری‌ها، ایده‌ها و دایرکت‌ها به‌صورت مشترک نمایش داده می‌شوند.`
                  : 'با ارسال کد دعوت ۶ کاراکتری، ادمین پیج خود را به فضای کاری مشترک اضافه کنید تا استوری، ایده، صف زمان‌بندی و دایرکت‌ها را با هم مدیریت کنید.'}
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                team && !team.isOwner
                  ? 'bg-sky-500/15 text-sky-500'
                  : 'bg-[#7B42F6]/15 text-[#7B42F6]'
              }`}
            >
              {team && !team.isOwner ? 'ادمین همکار' : 'مالک فضای کاری'}
            </span>
          </div>

          {team && !team.isOwner ? (
            <div className="rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs space-y-0.5">
                <div className="font-bold">مالک فضا: {team.ownerName}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  تعداد اعضای تیم: {team.members.length.toLocaleString('fa-IR')} نفر · اشتراک و پیام‌های شخصی شما جدا باقی می‌ماند.
                </div>
              </div>
              {onLeaveTeam && (
                <button
                  type="button"
                  disabled={teamBusy}
                  onClick={async () => {
                    setTeamBusy(true);
                    try {
                      await onLeaveTeam();
                    } finally {
                      setTeamBusy(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-500/35 text-rose-500 text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>خروج از این تیم</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Owner invite code */}
              <div className="lg:col-span-6 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">کد دعوت ادمین پیج</span>
                  {onGenerateTeamInvite && (
                    <button
                      type="button"
                      disabled={teamBusy}
                      onClick={async () => {
                        setTeamBusy(true);
                        try {
                          await onGenerateTeamInvite(Boolean(team?.inviteCode));
                        } finally {
                          setTeamBusy(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#7B42F6] text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3 h-3 ${teamBusy ? 'animate-spin' : ''}`} />
                      <span>{team?.inviteCode ? 'ساخت کد جدید' : 'ساخت کد دعوت'}</span>
                    </button>
                  )}
                </div>

                {team?.inviteCode ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-white dark:bg-[#0E111A] border border-black/10 dark:border-white/10 px-3.5 py-2.5">
                    <span dir="ltr" className="font-mono text-lg font-black tracking-[0.25em] text-[#FF3E6C]">
                      {team.inviteCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyText(team.inviteCode || '', 'کد دعوت تیم کپی شد.')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/15 text-[11px] font-bold cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>کپی</span>
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    هنوز کد دعوت فعال نساخته‌اید. روی «ساخت کد دعوت» بزنید و کد ۶ کاراکتری را برای ادمین پیج بفرستید.
                  </p>
                )}

                {team && team.members.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-black/10 dark:border-white/10">
                    <div className="text-[11px] font-bold text-slate-500">
                      اعضای تیم ({team.members.length.toLocaleString('fa-IR')} نفر)
                    </div>
                    <div className="space-y-1.5">
                      {team.members.map((m) => (
                        <div
                          key={m.uid}
                          className="flex items-center justify-between gap-2 rounded-lg bg-white/60 dark:bg-white/[0.03] border border-black/5 dark:border-white/5 px-2.5 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold truncate">{m.displayName}</div>
                            <div className="text-[11px] text-slate-500 truncate" dir="ltr">
                              {m.email}
                            </div>
                          </div>
                          {m.teamRole === 'owner' ? (
                            <span className="px-2 py-0.5 rounded-md bg-[#7B42F6]/15 text-[#7B42F6] text-[10px] font-bold shrink-0">
                              مالک
                            </span>
                          ) : (
                            onRemoveTeamMember && (
                              <button
                                type="button"
                                disabled={teamBusy}
                                onClick={async () => {
                                  setTeamBusy(true);
                                  try {
                                    await onRemoveTeamMember(m.uid);
                                  } finally {
                                    setTeamBusy(false);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-rose-500/30 text-rose-500 text-[10px] font-bold cursor-pointer shrink-0 disabled:opacity-60"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>حذف</span>
                              </button>
                            )
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Join existing team by code */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const clean = joinCodeInput.trim().toUpperCase();
                  if (clean.length < 4 || !onJoinTeam) {
                    onToast('لطفاً کد دعوت معتبر ۶ کاراکتری وارد کنید.');
                    return;
                  }
                  setTeamBusy(true);
                  try {
                    await onJoinTeam(clean);
                    setJoinCodeInput('');
                  } finally {
                    setTeamBusy(false);
                  }
                }}
                className="lg:col-span-6 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-3.5 space-y-3"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <UserPlus className="w-4 h-4 text-[#FF3E6C]" />
                  <span>ادمین پیج هستید؟ اتصال با کد دعوت</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  اگر صاحب فروشگاه به شما کد دعوت داده، اینجا وارد کنید تا به فضای کاری مشترک همان پیج متصل شوید.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    maxLength={8}
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="مثلاً: A7K9P2"
                    className="flex-1 rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#0E111A] px-3 py-2 text-sm font-mono text-center tracking-widest uppercase"
                  />
                  <button
                    type="submit"
                    disabled={teamBusy || !onJoinTeam}
                    className="px-4 py-2 rounded-xl bg-[#FF3E6C] text-white text-xs font-bold cursor-pointer shrink-0 disabled:opacity-60"
                  >
                    عضویت
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Main 4-Tab Workspace: Subscription / Persian Collab / Support / Admin Dashboard */}
      <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-4 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold">اشتراک حرفه‌ای، باشگاه فارسی و مدیریت</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              ارتقای پلن اشتراک، همکاری با پیج‌های فارسی و دسترسی مدیر کل به حسابداری و کاربران
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-black/5 dark:bg-white/5">
            <button
              type="button"
              onClick={() => setSectionTab('subscription')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                sectionTab === 'subscription' ? 'bg-[#FF3E6C] text-white' : ''
              }`}
            >
              <Crown className="w-3.5 h-3.5" />
              اشتراک و ارتقا
            </button>
            <button
              type="button"
              onClick={() => setSectionTab('persian_collab')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                sectionTab === 'persian_collab' ? 'bg-[#FF3E6C] text-white' : ''
              }`}
            >
              همکاری فارسی
            </button>
            <button
              type="button"
              onClick={() => setSectionTab('support_dm')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                sectionTab === 'support_dm' ? 'bg-[#FF3E6C] text-white' : ''
              }`}
            >
              پشتیبانی
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setSectionTab('admin')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  sectionTab === 'admin'
                    ? 'bg-[#7B42F6] text-white'
                    : 'text-[#7B42F6]'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                پنل مدیریت
                {pendingRequests.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold tabular-nums">
                    {pendingRequests.length}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>

        {/* TAB 1: SUBSCRIPTION PLANS & CHECKOUT */}
        {sectionTab === 'subscription' && (
          <div className="space-y-5">
            {/* Free vs Pro Comparison */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-black/10 dark:border-white/10 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">پلن رایگان (شروع کار)</span>
                  <span className="text-xs font-bold text-slate-500">رایگان</span>
                </div>
                <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    استودیوی طراحی استوری با فونت‌های فارسی
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    اتصال پیج و آنالیز اولیه هوش مصنوعی
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    چک‌لیست هفتگی و یادآور نوار وضعیت
                  </li>
                </ul>
              </div>

              <div className="rounded-2xl border border-[#FF3E6C]/40 bg-gradient-to-bl from-[#FF3E6C]/10 via-transparent to-[#7B42F6]/10 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold flex items-center gap-1.5 text-[#FF3E6C]">
                    <Sparkles className="w-4 h-4" />
                    اشتراک حرفه‌ای (اینستا کلاب Pro)
                  </span>
                  <span className="text-xs font-bold text-[#7B42F6]">دسترسی کامل</span>
                </div>
                <ul className="text-xs text-slate-700 dark:text-slate-200 space-y-1.5">
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[#FF3E6C] shrink-0" />
                    جلسه نامحدود با تیم ۶ ایجنت هوشمند و سناریوی ریلز
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[#FF3E6C] shrink-0" />
                    ادمین هوشمند پاسخ به دایرکت و کامنت + قوانین کلیدی
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[#FF3E6C] shrink-0" />
                    صف ۵ استوری روزانه با خروجی استیکر شفاف و پشتیبانی ویژه
                  </li>
                </ul>
              </div>
            </div>

            {/* Duration selector */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(['pro_1m', 'pro_3m', 'pro_1y'] as SubscriptionPlanId[]).map((planId) => {
                const info = PLAN_LABELS[planId];
                const active = selectedPlan === planId;
                return (
                  <button
                    key={planId}
                    type="button"
                    onClick={() => setSelectedPlan(planId)}
                    className={`text-right rounded-2xl border p-4 transition cursor-pointer space-y-1.5 ${
                      active
                        ? 'border-[#FF3E6C] bg-[#FF3E6C]/10'
                        : 'border-black/10 dark:border-white/10 hover:border-[#FF3E6C]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold">{info.title}</span>
                      {info.badge && (
                        <span className="px-2 py-0.5 rounded-full bg-[#7B42F6] text-white text-[10px] font-bold">
                          {info.badge}
                        </span>
                      )}
                    </div>
                    <div className="text-base font-extrabold text-[#FF3E6C] tabular-nums">
                      {formatToman(prices[planId])}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      اعتبار {info.days} روزه · فعال‌سازی سریع
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Payment details & Tracking code form */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-6 rounded-2xl border border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <CreditCard className="w-4 h-4 text-[#FF3E6C]" />
                  <span>روش پرداخت و فعال‌سازی اشتراک</span>
                </div>
                {appConfig?.paymentCardNumber ? (
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-white dark:bg-[#141824] border border-black/10 dark:border-white/10 p-3">
                      <div>
                        <div className="text-[11px] text-slate-500">شماره کارت جهت واریز:</div>
                        <div dir="ltr" className="font-mono font-bold text-sm mt-0.5">
                          {appConfig.paymentCardNumber}
                        </div>
                        {appConfig.paymentCardOwner && (
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            به نام: {appConfig.paymentCardOwner}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void copyText(appConfig.paymentCardNumber || '', 'شماره کارت کپی شد.')
                        }
                        className="p-2 rounded-lg border border-black/10 dark:border-white/15 cursor-pointer"
                        title="کپی شماره کارت"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    شماره کارت یا لینک درگاه پرداخت هنوز از پنل مدیریت ثبت نشده است.
                    {isAdmin
                      ? ' از تب «پنل مدیریت ← قیمت‌ها و درگاه» شماره کارت یا لینک پرداخت خودتان را وارد کنید.'
                      : ' لطفاً از بخش پشتیبانی هماهنگ کنید یا فیش خود را ثبت نمایید.'}
                  </p>
                )}

                {appConfig?.paymentLink && (
                  <a
                    href={appConfig.paymentLink}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                  >
                    <span>پرداخت آنلاین از طریق درگاه</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}

                {appConfig?.supportContact && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    پشتیبانی اشتراک: <span className="font-semibold">{appConfig.supportContact}</span>
                  </div>
                )}
              </div>

              <form
                onSubmit={(e) => void handleSubCheckout(e)}
                className="lg:col-span-6 rounded-2xl border border-black/10 dark:border-white/10 p-4 space-y-3"
              >
                <div className="text-sm font-bold">ثبت رسید / کد پیگیری برای فعال‌سازی</div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  پلن انتخابی: <strong className="text-[#FF3E6C]">{PLAN_LABELS[selectedPlan].title}</strong> ({formatToman(prices[selectedPlan])})
                </p>
                <input
                  type="text"
                  value={trackingCode}
                  onChange={(e) => setTrackingCode(e.target.value)}
                  placeholder="کد پیگیری تراکنش یا ۴ رقم آخر کارت واریزی..."
                  className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-3 py-2.5 text-sm"
                />
                <button
                  type="submit"
                  disabled={submittingSub}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-l from-[#FF3E6C] to-[#7B42F6] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {submittingSub ? 'در حال ثبت درخواست...' : 'ارسال درخواست فعال‌سازی اشتراک'}
                </button>
              </form>
            </div>

            {/* User's previous subscription requests */}
            {myRequests.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-black/10 dark:border-white/10">
                <div className="text-xs font-bold">سابقه درخواست‌های اشتراک شما</div>
                <div className="space-y-2">
                  {myRequests.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-xl border border-black/10 dark:border-white/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-bold">{PLAN_LABELS[req.requestedPlan]?.title}</span>
                        <span className="text-slate-500 mx-1.5">·</span>
                        <span className="tabular-nums">{formatToman(req.amountToman)}</span>
                        <span className="text-slate-500 mx-1.5">·</span>
                        <span>پیگیری: {req.trackingCode}</span>
                        {req.adminNote && (
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            پاسخ مدیریت: {req.adminNote}
                          </div>
                        )}
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-lg font-bold ${
                          req.status === 'approved'
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : req.status === 'rejected'
                              ? 'bg-rose-500/15 text-rose-500'
                              : 'bg-amber-500/15 text-amber-500'
                        }`}
                      >
                        {req.status === 'approved'
                          ? 'تایید و فعال شد'
                          : req.status === 'rejected'
                            ? 'رد شد'
                            : 'در انتظار تایید مدیر'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2 & 3: PERSIAN COLLAB & SUPPORT DM */}
        {(sectionTab === 'persian_collab' || sectionTab === 'support_dm') && (
          <div className="space-y-4">
            <form onSubmit={(e) => void handleSubmitMessage(e)} className="flex gap-2">
              <input
                type="text"
                value={msgText}
                onChange={(e) => setMsgText(e.target.value)}
                placeholder={
                  sectionTab === 'persian_collab'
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
              {(sectionTab === 'persian_collab' ? visibleCollab : visibleSupport).length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                  هنوز پیامی ثبت نشده است.
                </p>
              ) : (
                (sectionTab === 'persian_collab' ? visibleCollab : visibleSupport).map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-black/10 dark:border-white/10 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold">
                        {m.senderName} {m.senderHandle ? `· @${m.senderHandle}` : ''}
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
        )}

        {/* TAB 4: FULL ADMIN MANAGEMENT DASHBOARD */}
        {sectionTab === 'admin' && isAdmin && (
          <div className="space-y-5">
            {/* Top Admin KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="rounded-xl border border-black/10 dark:border-white/10 p-3">
                <div className="text-[11px] text-slate-500">درآمد کل تاییدشده</div>
                <div className="text-sm sm:text-base font-extrabold text-emerald-500 tabular-nums mt-0.5">
                  {formatToman(totalRevenue)}
                </div>
              </div>
              <div className="rounded-xl border border-black/10 dark:border-white/10 p-3">
                <div className="text-[11px] text-slate-500">درآمد این ماه</div>
                <div className="text-sm sm:text-base font-extrabold text-[#7B42F6] tabular-nums mt-0.5">
                  {formatToman(thisMonthRevenue)}
                </div>
              </div>
              <div className="rounded-xl border border-black/10 dark:border-white/10 p-3">
                <div className="text-[11px] text-slate-500">پیج‌های متصل</div>
                <div className="text-base font-extrabold text-[#FF3E6C] tabular-nums mt-0.5">
                  {connectedPagesCount} / {adminUsers.length}
                </div>
              </div>
              <div className="rounded-xl border border-black/10 dark:border-white/10 p-3">
                <div className="text-[11px] text-slate-500">اشتراک‌های Pro</div>
                <div className="text-base font-extrabold tabular-nums mt-0.5">
                  {proUsersCount} کاربر
                </div>
              </div>
              <div className="rounded-xl border border-black/10 dark:border-white/10 p-3 col-span-2 sm:col-span-1">
                <div className="text-[11px] text-slate-500">در انتظار تایید</div>
                <div className="text-base font-extrabold text-amber-500 tabular-nums mt-0.5">
                  {pendingRequests.length} فیش
                </div>
              </div>
            </div>

            {/* Admin Sub-Navigation */}
            <div className="flex flex-wrap gap-1.5 border-b border-black/10 dark:border-white/10 pb-3">
              {[
                { id: 'accounting' as AdminSubTab, label: 'حسابداری و فیش‌ها', icon: Calculator },
                { id: 'users_pages' as AdminSubTab, label: 'کاربران، پیج‌ها و اشتراک‌دهی', icon: Users },
                { id: 'pricing_gateway' as AdminSubTab, label: 'تنظیمات، قیمت و امنیت مدیر', icon: Settings2 },
                { id: 'moderation' as AdminSubTab, label: 'نظارت پیام‌ها', icon: ShieldAlert },
              ].map((t) => {
                const Icon = t.icon;
                const active = adminSubTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setAdminSubTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                      active
                        ? 'bg-[#7B42F6] text-white'
                        : 'border border-black/10 dark:border-white/10 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* ADMIN SUB-TAB 1: ACCOUNTING & SUBSCRIPTION REQUESTS */}
            {adminSubTab === 'accounting' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold flex items-center gap-1.5">
                      <Calculator className="w-4 h-4 text-emerald-500" />
                      <span>دفتر حسابداری و تایید فیش‌های اشتراک</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      مبلغ در انتظار بررسی: <strong className="text-amber-500">{formatToman(pendingRevenue)}</strong> · تعداد کل تراکنش‌ها: {subscriptionRequests.length}
                    </p>
                  </div>
                  {subscriptionRequests.length > 0 && (
                    <button
                      type="button"
                      onClick={handleExportAccountingCsv}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-black/15 dark:border-white/20 text-xs font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      خروجی اکسل (CSV)
                    </button>
                  )}
                </div>

                {subscriptionRequests.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    هنوز تراکنش یا درخواست اشتراکی ثبت نشده است.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                    {subscriptionRequests.map((req) => (
                      <div
                        key={req.id}
                        className="rounded-xl border border-black/10 dark:border-white/10 p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold">{req.userName}</span>
                            <span className="text-slate-500">({req.userEmail})</span>
                            {req.instagramHandle && (
                              <span className="text-[#FF3E6C] font-semibold">@{req.instagramHandle}</span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-slate-500">{formatDateFa(req.createdAt)}</span>
                            <span
                              className={`px-2 py-0.5 rounded-lg font-bold ${
                                req.status === 'approved'
                                  ? 'bg-emerald-500/15 text-emerald-500'
                                  : req.status === 'rejected'
                                    ? 'bg-rose-500/15 text-rose-500'
                                    : 'bg-amber-500/15 text-amber-500'
                              }`}
                            >
                              {req.status === 'approved'
                                ? 'تاییدشده'
                                : req.status === 'rejected'
                                  ? 'ردشده'
                                  : 'در انتظار تایید'}
                            </span>
                          </div>
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-3 gap-y-1">
                          <span>{PLAN_LABELS[req.requestedPlan]?.title}</span>
                          <strong className="text-emerald-500 tabular-nums">
                            {formatToman(req.amountToman)}
                          </strong>
                          <span>کد پیگیری: <strong>{req.trackingCode}</strong></span>
                          {req.adminNote && <span className="text-slate-500">یادداشت: {req.adminNote}</span>}
                        </div>
                        {req.status === 'pending' && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <input
                              type="text"
                              value={reviewNotes[req.id] || ''}
                              onChange={(e) =>
                                setReviewNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                              }
                              placeholder="توضیح مدیر (اختیاری)..."
                              className="flex-1 min-w-[160px] rounded-lg border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-2.5 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                void onAdminReviewSubscription(
                                  req,
                                  true,
                                  reviewNotes[req.id] || 'اشتراک با موفقیت تایید و فعال شد.',
                                )
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              تایید و فعال‌سازی Pro
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void onAdminReviewSubscription(
                                  req,
                                  false,
                                  reviewNotes[req.id] || 'کد پیگیری یافت نشد یا نامعتبر است.',
                                )
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              رد درخواست
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ADMIN SUB-TAB 2: CONNECTED PAGES, USERS & DIRECT SUBSCRIPTION GRANT */}
            {adminSubTab === 'users_pages' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'all' as UserFilter, label: `همه (${adminUsers.length})` },
                      { id: 'connected' as UserFilter, label: `پیج‌های متصل (${connectedPagesCount})` },
                      { id: 'pro' as UserFilter, label: `مشترکین Pro (${proUsersCount})` },
                      { id: 'banned' as UserFilter, label: `مسدود (${bannedUsersCount})` },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setUserFilter(f.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          userFilter === f.id
                            ? 'bg-[#FF3E6C] text-white'
                            : 'border border-black/10 dark:border-white/10 text-slate-500'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="جستجوی نام، ایمیل، @پیج یا حوزه..."
                      className="rounded-lg border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] pr-8 pl-3 py-1.5 text-xs w-60"
                    />
                  </div>
                </div>

                <div className="space-y-2.5 max-h-[440px] overflow-y-auto pr-1">
                  {filteredUsers.map((u) => (
                    <div
                      key={u.uid}
                      className="rounded-xl border border-black/10 dark:border-white/10 p-3 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold flex flex-wrap items-center gap-2">
                            <span>{u.displayName}</span>
                            {u.instagramHandle && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FF3E6C]/15 text-[#FF3E6C]">
                                <Instagram className="w-3 h-3" />@{u.instagramHandle}
                              </span>
                            )}
                            {u.eitaaHandle && (
                              <span className="px-2 py-0.5 rounded-md bg-orange-500/15 text-orange-500">
                                ایتا: @{u.eitaaHandle}
                              </span>
                            )}
                            {u.rubikaHandle && (
                              <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-500">
                                روبیکا: @{u.rubikaHandle}
                              </span>
                            )}
                            {u.baleHandle && (
                              <span className="px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-500">
                                بله: @{u.baleHandle}
                              </span>
                            )}
                            {!hasAnyConnectedPage(u) && (
                              <span className="text-slate-400">پیج/کانال متصل نشده</span>
                            )}
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                u.planTier === 'pro'
                                  ? 'bg-[#7B42F6]/20 text-[#7B42F6]'
                                  : 'bg-black/5 dark:bg-white/10 text-slate-500'
                              }`}
                            >
                              {u.planTier === 'pro' ? 'Pro' : 'رایگان'}
                            </span>
                            <span
                              className={
                                u.status === 'banned' ? 'text-rose-500' : 'text-emerald-500'
                              }
                            >
                              · {u.status === 'banned' ? 'مسدودشده' : 'فعال'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                            <span>{u.email}</span>
                            {u.niche && <span>حوزه: {u.niche}</span>}
                            {u.instagramStats && (
                              <span>
                                امتیاز رشد: {u.instagramStats.reachScore}/100 · فالوور:{' '}
                                {u.instagramStats.followers.toLocaleString('fa-IR')}
                              </span>
                            )}
                            {u.subscriptionExpiresAt && (
                              <span className="text-emerald-500">
                                انقضا: {formatDateFa(u.subscriptionExpiresAt)}
                              </span>
                            )}
                            {u.banReason && (
                              <span className="text-rose-500">دلیل مسدودیت: {u.banReason}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Grant Subscription & Moderation Actions */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-black/5 dark:border-white/5">
                        <input
                          type="number"
                          dir="ltr"
                          value={grantAmounts[u.uid] ?? String(prices.pro_1m)}
                          onChange={(e) =>
                            setGrantAmounts((prev) => ({ ...prev, [u.uid]: e.target.value }))
                          }
                          placeholder="مبلغ حسابداری (تومان)"
                          className="rounded-lg border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-2 py-1 text-[11px] w-28 text-left"
                          title="مبلغ ثبت در حسابداری (تومان)"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            void onAdminSetUserPlan(
                              u,
                              'pro',
                              30,
                              Number(grantAmounts[u.uid] ?? prices.pro_1m) || 0,
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#7B42F6] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          <Crown className="w-3 h-3" />
                          +۱ ماه Pro
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void onAdminSetUserPlan(
                              u,
                              'pro',
                              90,
                              Number(grantAmounts[u.uid] ?? prices.pro_3m) || 0,
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FF3E6C] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          +۳ ماه Pro
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void onAdminSetUserPlan(
                              u,
                              'pro',
                              365,
                              Number(grantAmounts[u.uid] ?? prices.pro_1y) || 0,
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          +۱ سال Pro
                        </button>
                        {u.planTier === 'pro' && (
                          <button
                            type="button"
                            onClick={() => void onAdminSetUserPlan(u, 'free', 0)}
                            className="px-2.5 py-1.5 rounded-lg border border-black/15 dark:border-white/20 text-[11px] font-semibold cursor-pointer"
                          >
                            برگشت به رایگان
                          </button>
                        )}

                        {u.uid !== profile?.uid && (
                          <div className="flex items-center gap-1.5 mr-auto">
                            {u.status === 'active' ? (
                              <>
                                <input
                                  type="text"
                                  value={banReasons[u.uid] || ''}
                                  onChange={(e) =>
                                    setBanReasons((prev) => ({ ...prev, [u.uid]: e.target.value }))
                                  }
                                  placeholder="علت مسدودسازی..."
                                  className="rounded-lg border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-2 py-1 text-[11px] w-28"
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
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  <Ban className="w-3 h-3" />
                                  اخراج
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void onAdminToggleBan(u, false, '')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                <UserCheck className="w-3 h-3" />
                                رفع مسدودیت
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ADMIN SUB-TAB 3: PRICING, PAYMENT CARD, ANNOUNCEMENT & ADMIN CREDENTIALS */}
            {adminSubTab === 'pricing_gateway' && (
              <div className="space-y-6">
              <form onSubmit={(e) => void handleSaveConfig(e)} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">قیمت ۱ ماهه (تومان)</label>
                    <input
                      type="number"
                      dir="ltr"
                      value={cfgPrice1m}
                      onChange={(e) => setCfgPrice1m(e.target.value)}
                      className="w-full rounded-lg border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">قیمت ۳ ماهه (تومان)</label>
                    <input
                      type="number"
                      dir="ltr"
                      value={cfgPrice3m}
                      onChange={(e) => setCfgPrice3m(e.target.value)}
                      className="w-full rounded-lg border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">قیمت ۱ ساله (تومان)</label>
                    <input
                      type="number"
                      dir="ltr"
                      value={cfgPrice1y}
                      onChange={(e) => setCfgPrice1y(e.target.value)}
                      className="w-full rounded-lg border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    dir="ltr"
                    value={cfgCardNumber}
                    onChange={(e) => setCfgCardNumber(e.target.value)}
                    placeholder="شماره کارت ۱۶ رقمی جهت واریز اشتراک..."
                    className="w-full rounded-lg border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-3 py-2 text-xs text-left"
                  />
                  <input
                    type="text"
                    value={cfgCardOwner}
                    onChange={(e) => setCfgCardOwner(e.target.value)}
                    placeholder="نام صاحب کارت..."
                    className="w-full rounded-lg border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={cfgPayLink}
                    onChange={(e) => setCfgPayLink(e.target.value)}
                    placeholder="لینک درگاه پرداخت آنلاین (اختیاری: https://...)"
                    className="w-full rounded-lg border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-3 py-2 text-xs text-left"
                  />
                  <input
                    type="text"
                    value={cfgSupport}
                    onChange={(e) => setCfgSupport(e.target.value)}
                    placeholder="آیدی یا شماره پشتیبانی (مثلاً: @instaclub_support)"
                    className="w-full rounded-lg border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-3 py-2 text-xs"
                  />
                </div>

                <input
                  type="text"
                  value={cfgAnnouncement}
                  onChange={(e) => setCfgAnnouncement(e.target.value)}
                  placeholder="متن بنر اطلاعیه سراسری بالای اپلیکیشن (خالی بگذارید تا نمایش داده نشود)..."
                  className="w-full rounded-lg border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={cfgTip}
                  onChange={(e) => setCfgTip(e.target.value)}
                  placeholder="نکته روز الگوریتم..."
                  className="w-full rounded-lg border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-3 py-2 text-xs"
                />

                <button
                  type="submit"
                  disabled={savingCfg}
                  className="px-5 py-2.5 rounded-xl bg-[#7B42F6] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {savingCfg ? 'در حال ذخیره...' : 'ذخیره قیمت‌ها، شماره کارت و تنظیمات سایت'}
                </button>
              </form>

              <form
                onSubmit={(e) => void handleUpdateAdminCredentials(e)}
                className="rounded-2xl border border-[#7B42F6]/30 bg-[#7B42F6]/5 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#C4B5FD]">
                    <KeyRound className="w-4 h-4 shrink-0" />
                    <span>تغییر ایمیل و رمز عبور مدیریت</span>
                  </div>
                  {profile?.email && (
                    <span dir="ltr" className="text-[11px] font-mono text-slate-400">
                      {profile.email}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  برای تغییر ایمیل یا رمز عبور پنل مدیریت، رمز فعلی خود را برای تایید هویت وارد کنید. پس از ذخیره، نشست‌های باز روی سایر دستگاه‌ها بسته می‌شوند.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">ایمیل جدید مدیر</label>
                    <div className="relative">
                      <Mail className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        dir="ltr"
                        value={adminNewEmail}
                        onChange={(e) => setAdminNewEmail(e.target.value)}
                        placeholder="admin@example.com"
                        className="w-full rounded-lg border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] pr-9 pl-3 py-2 text-xs text-left"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">رمز عبور فعلی مدیر (الزامی)</label>
                    <div className="relative">
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        dir="ltr"
                        required
                        value={adminCurrentPassword}
                        onChange={(e) => setAdminCurrentPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-lg border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] pr-9 pl-3 py-2 text-xs text-left"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">رمز عبور جدید (اختیاری — حداقل ۶ کاراکتر)</label>
                    <div className="relative">
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        dir="ltr"
                        minLength={6}
                        value={adminNewPassword}
                        onChange={(e) => setAdminNewPassword(e.target.value)}
                        placeholder="اگر نمی‌خواهید عوض شود خالی بگذارید"
                        className="w-full rounded-lg border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] pr-9 pl-3 py-2 text-xs text-left"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">تکرار رمز عبور جدید</label>
                    <div className="relative">
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        dir="ltr"
                        value={adminConfirmPassword}
                        onChange={(e) => setAdminConfirmPassword(e.target.value)}
                        placeholder="تکرار رمز عبور جدید"
                        className="w-full rounded-lg border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] pr-9 pl-3 py-2 text-xs text-left"
                      />
                    </div>
                  </div>
                </div>

                {credsError && (
                  <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
                    {credsError}
                  </p>
                )}
                {credsSuccess && (
                  <p className="text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3 py-2">
                    {credsSuccess}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={savingCreds}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#FF3E6C] to-[#7B42F6] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {savingCreds ? 'در حال ذخیره...' : 'ذخیره ایمیل و رمز جدید مدیریت'}
                </button>
              </form>
              </div>
            )}

            {/* ADMIN SUB-TAB 4: ANTI-FRAUD MESSAGE MONITORING */}
            {adminSubTab === 'moderation' && (
              <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                {messages.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">پیامی ثبت نشده است.</p>
                ) : (
                  messages.map((m) => (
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
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
