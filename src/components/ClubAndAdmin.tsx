import React, { useEffect, useState } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Crown,
  ExternalLink,
  Flag,
  LogOut,
  Moon,
  Search,
  Send,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  AppConfig,
  CommunityMessage,
  MetaStatus,
  SubscriptionPlanId,
  SubscriptionRequest,
  UserProfile,
} from '../types';

export type ClubSectionTab = 'subscription' | 'persian_collab' | 'support_dm' | 'admin';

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
  onAdminToggleBan: (targetUser: UserProfile, ban: boolean, reason: string) => Promise<void>;
  onAdminFlagMessage: (msg: CommunityMessage, flag: boolean, remove: boolean) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSignIn: () => Promise<void>;
  onToast: (msg: string) => void;
}

const PLAN_LABELS: Record<SubscriptionPlanId, { title: string; days: number; badge?: string }> = {
  pro_1m: { title: 'اشتراک ۱ ماهه حرفه‌ای', days: 30 },
  pro_3m: { title: 'اشتراک ۳ ماهه حرفه‌ای', days: 90, badge: 'پیشنهادی' },
  pro_1y: { title: 'اشتراک ۱ ساله حرفه‌ای', days: 365, badge: 'به‌صرفه‌ترین' },
};

function formatToman(amount: number): string {
  return new Intl.NumberFormat('fa-IR').format(amount) + ' تومان';
}

function formatExpiryFa(iso?: string): string {
  if (!iso) return 'نامحدود';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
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
  onAdminToggleBan,
  onAdminFlagMessage,
  onSignOut,
  onSignIn,
  onToast,
}) => {
  const [sectionTab, setSectionTab] = useState<ClubSectionTab>(initialSection);
  const [msgText, setMsgText] = useState('');
  const [sending, setSending] = useState(false);

  // Subscription checkout state
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlanId>('pro_3m');
  const [trackingCode, setTrackingCode] = useState('');
  const [submittingSub, setSubmittingSub] = useState(false);

  // Admin management state
  const [userSearch, setUserSearch] = useState('');
  const [banReasons, setBanReasons] = useState<Record<string, string>>({});
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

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

  const proUsersCount = adminUsers.filter((u) => u.planTier === 'pro').length;
  const bannedUsersCount = adminUsers.filter((u) => u.status === 'banned').length;

  const filteredUsers = adminUsers.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.instagramHandle.toLowerCase().includes(q)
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
      {/* Top Account & Meta Readiness Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Account Card */}
        <div className="lg:col-span-6 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-4 space-y-4">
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
                  ? `${profile.displayName} · ${profile.instagramHandle ? '@' + profile.instagramHandle : 'پیج متصل نشده'}`
                  : 'برای همگام‌سازی ابری و مدیریت اشتراک با حساب گوگل وارد شوید'}
              </p>
              {profile?.planTier === 'pro' && profile.subscriptionExpiresAt && (
                <p className="text-[11px] text-emerald-500 font-semibold mt-1">
                  اعتبار اشتراک تا: {formatExpiryFa(profile.subscriptionExpiresAt)}
                </p>
              )}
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
            <span dir="ltr" className="font-mono">.env</span> سرور مجازی وارد کنید.
          </p>
          {metaStatus && (
            <div className="space-y-1.5 text-[11px] bg-black/[0.03] dark:bg-white/[0.04] rounded-xl p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400 shrink-0">Callback URL:</span>
                <button
                  type="button"
                  onClick={() => void copyText(metaStatus.oauthCallbackUrl)}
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
                  onClick={() => void copyText(metaStatus.webhookUrl)}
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

      {/* Main 4-Tab Workspace: Subscription / Persian Collab / Support / Admin Dashboard */}
      <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-4 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold">اشتراک حرفه‌ای، باشگاه فارسی و مدیریت</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              ارتقای پلن اشتراک، همکاری با پیج‌های فارسی و ارتباط مستقیم با پشتیبانی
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
                      ? ' از تب «پنل مدیریت ← تنظیمات اشتراک» شماره کارت یا لینک پرداخت خودتان را وارد کنید.'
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
          <div className="space-y-6">
            {/* Admin KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-black/10 dark:border-white/10 p-3">
                <div className="text-[11px] text-slate-500">کل کاربران</div>
                <div className="text-xl font-extrabold tabular-nums mt-0.5">{adminUsers.length}</div>
              </div>
              <div className="rounded-xl border border-black/10 dark:border-white/10 p-3">
                <div className="text-[11px] text-slate-500">اشتراک‌های Pro</div>
                <div className="text-xl font-extrabold text-[#FF3E6C] tabular-nums mt-0.5">
                  {proUsersCount}
                </div>
              </div>
              <div className="rounded-xl border border-black/10 dark:border-white/10 p-3">
                <div className="text-[11px] text-slate-500">فیش‌های در انتظار</div>
                <div className="text-xl font-extrabold text-amber-500 tabular-nums mt-0.5">
                  {pendingRequests.length}
                </div>
              </div>
              <div className="rounded-xl border border-black/10 dark:border-white/10 p-3">
                <div className="text-[11px] text-slate-500">کاربران مسدود</div>
                <div className="text-xl font-extrabold text-rose-500 tabular-nums mt-0.5">
                  {bannedUsersCount}
                </div>
              </div>
            </div>

            {/* 1. Subscription Requests Review */}
            <div className="space-y-3 pt-2 border-t border-black/10 dark:border-white/10">
              <h4 className="text-sm font-bold flex items-center gap-1.5">
                <Crown className="w-4 h-4 text-[#FF3E6C]" />
                <span>درخواست‌های خرید و ارتقای اشتراک</span>
              </h4>
              {subscriptionRequests.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">هنوز درخواست اشتراکی ثبت نشده است.</p>
              ) : (
                <div className="space-y-2.5 max-h-[280px] overflow-y-auto pr-1">
                  {subscriptionRequests.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-xl border border-black/10 dark:border-white/10 p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-bold">{req.userName}</span>{' '}
                          <span className="text-slate-500">({req.userEmail})</span>
                          {req.instagramHandle && (
                            <span className="text-[#FF3E6C] mr-1.5">@{req.instagramHandle}</span>
                          )}
                        </div>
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
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        {PLAN_LABELS[req.requestedPlan]?.title} ·{' '}
                        <strong className="tabular-nums">{formatToman(req.amountToman)}</strong> ·
                        کد پیگیری: <strong>{req.trackingCode}</strong>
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

            {/* 2. Users Roster, Manual Pro Grant & Ban Controls */}
            <div className="space-y-3 pt-4 border-t border-black/10 dark:border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#FF3E6C]" />
                  <span>مدیریت کاربران، اعطای اشتراک و اخراج</span>
                </h4>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="جستجوی نام، ایمیل یا پیج..."
                    className="rounded-lg border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] pr-8 pl-3 py-1.5 text-xs w-56"
                  />
                </div>
              </div>

              <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
                {filteredUsers.map((u) => (
                  <div
                    key={u.uid}
                    className="rounded-xl border border-black/10 dark:border-white/10 p-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold flex flex-wrap items-center gap-2">
                        <span>{u.displayName}</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {u.instagramHandle ? `@${u.instagramHandle}` : 'بدون پیج'}
                        </span>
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
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {u.email}
                        {u.subscriptionExpiresAt
                          ? ` · انقضا: ${formatExpiryFa(u.subscriptionExpiresAt)}`
                          : ''}
                        {u.banReason ? ` · دلیل مسدودیت: ${u.banReason}` : ''}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {u.planTier === 'free' ? (
                        <button
                          type="button"
                          onClick={() => void onAdminSetUserPlan(u, 'pro', 30)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#7B42F6] text-white text-xs font-semibold cursor-pointer"
                        >
                          <Crown className="w-3.5 h-3.5" />
                          فعال‌سازی ۳۰ روز Pro
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void onAdminSetUserPlan(u, 'free', 0)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-black/15 dark:border-white/20 text-xs font-semibold cursor-pointer"
                        >
                          تغییر به رایگان
                        </button>
                      )}

                      {u.uid !== profile?.uid && (
                        <>
                          {u.status === 'active' ? (
                            <>
                              <input
                                type="text"
                                value={banReasons[u.uid] || ''}
                                onChange={(e) =>
                                  setBanReasons((prev) => ({ ...prev, [u.uid]: e.target.value }))
                                }
                                placeholder="علت مسدودسازی..."
                                className="rounded-lg border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-2.5 py-1 text-xs w-32"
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
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 3. Global Subscription Prices, Payment Card & Announcement Settings */}
            <form
              onSubmit={(e) => void handleSaveConfig(e)}
              className="space-y-3 pt-4 border-t border-black/10 dark:border-white/10"
            >
              <h4 className="text-sm font-bold flex items-center gap-1.5">
                <Settings2 className="w-4 h-4 text-[#7B42F6]" />
                <span>تنظیمات اشتراک، شماره کارت/درگاه و اطلاعیه کل سایت</span>
              </h4>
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
                className="px-4 py-2 rounded-xl bg-[#7B42F6] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {savingCfg ? 'در حال ذخیره...' : 'ذخیره تنظیمات سایت و اشتراک'}
              </button>
            </form>

            {/* 4. All Internal DMs & Messages Audit */}
            <div className="space-y-3 pt-4 border-t border-black/10 dark:border-white/10">
              <h4 className="text-sm font-bold flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-amber-500" />
                <span>نظارت بر دایرکت‌ها و پیام‌های داخلی (ضدکلاهبرداری)</span>
              </h4>
              <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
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
