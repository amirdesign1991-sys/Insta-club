import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CalendarCheck2,
  Clock,
  Crown,
  Film,
  Instagram,
  Link2,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wand2,
} from 'lucide-react';
import type {
  AppTab,
  InstagramAuditResult,
  SavedIdea,
  ScheduledStory,
  SocialPlatform,
  StorySlideDraft,
  TrendRadarData,
  UserProfile,
} from '../types';
import type { ClubSectionTab } from './ClubAndAdmin';
import { TrendRadarCard } from './TrendRadarCard';

const PLATFORM_META: {
  id: SocialPlatform;
  label: string;
  placeholder: string;
  activeClass: string;
  dotColor: string;
}[] = [
  {
    id: 'instagram',
    label: 'اینستاگرام',
    placeholder: '@yourpage یا instagram.com/yourpage',
    activeClass: 'bg-[#FF3E6C] text-white border-[#FF3E6C]',
    dotColor: 'bg-[#FF3E6C]',
  },
  {
    id: 'eitaa',
    label: 'ایتا',
    placeholder: '@channel_id یا eitaa.com/channel_id',
    activeClass: 'bg-orange-500 text-white border-orange-500',
    dotColor: 'bg-orange-500',
  },
  {
    id: 'rubika',
    label: 'روبیکا',
    placeholder: '@page_id یا rubika.ir/page_id',
    activeClass: 'bg-emerald-500 text-white border-emerald-500',
    dotColor: 'bg-emerald-500',
  },
  {
    id: 'bale',
    label: 'بله',
    placeholder: '@shop_id یا ble.ir/shop_id',
    activeClass: 'bg-sky-500 text-white border-sky-500',
    dotColor: 'bg-sky-500',
  },
];

const ENERGY_LEVELS = [
  {
    level: 5,
    label: 'پرانرژی',
    hint: 'بهترین فرصت برای ضبط یک ریلز با قلاب قوی و ۳ استوری فروش.',
    color: 'border-emerald-500 bg-emerald-500 text-white',
  },
  {
    level: 4,
    label: 'سرحال',
    hint: 'یک استوری آموزشی سریع با استوری‌فونت بساز و دایرکت‌های باز را ببند.',
    color: 'border-sky-500 bg-sky-500 text-white',
  },
  {
    level: 3,
    label: 'معمولی',
    hint: 'از قالب‌های آماده استودیو کمک بگیر تا در کمتر از ۲ دقیقه استوری آماده شود.',
    color: 'border-amber-500 bg-amber-500 text-slate-950',
  },
  {
    level: 2,
    label: 'کم‌حوصله',
    hint: 'متن و سناریو را به تیم ۶ ایجنت بسپار و فقط با یک کلیک منتشر کن.',
    color: 'border-orange-500 bg-orange-500 text-white',
  },
  {
    level: 1,
    label: 'خسته',
    hint: 'یک نظرسنجی کوتاه بگذار تا تعامل و ریتم الگوریتم پیجت قطع نشود.',
    color: 'border-rose-500 bg-rose-500 text-white',
  },
];

interface HomeViewProps {
  profile: UserProfile | null;
  isAdmin: boolean;
  scheduledStories: ScheduledStory[];
  savedPagesCount: number;
  pendingDmCount: number;
  completedTasksCount: number;
  totalTasksCount: number;
  auditResult: InstagramAuditResult | null;
  trendRadar?: TrendRadarData | null;
  isSignedIn?: boolean;
  onSaveIdea?: (idea: {
    kind: SavedIdea['kind'];
    title: string;
    content: string;
    sourceAgent: string;
  }) => Promise<void>;
  onToast?: (msg: string) => void;
  onConnectPlatform: (
    handleOrUrl: string,
    niche: string,
    manualBio: string,
    platform: SocialPlatform,
  ) => Promise<void>;
  onSelectEnergy: (level: number) => Promise<void>;
  onNavigate: (tab: AppTab) => void;
  onOpenClubSection: (section: ClubSectionTab) => void;
  onOpenVideoStudio?: () => void;
  onSendSlidesToStoryStudio: (slides: StorySlideDraft[]) => void;
}

function getHandleForPlatform(profile: UserProfile | null, platform: SocialPlatform): string {
  if (!profile) return '';
  if (platform === 'eitaa') return profile.eitaaHandle || '';
  if (platform === 'rubika') return profile.rubikaHandle || '';
  if (platform === 'bale') return profile.baleHandle || '';
  return profile.instagramHandle || '';
}

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  isAdmin,
  scheduledStories,
  savedPagesCount,
  pendingDmCount,
  completedTasksCount,
  totalTasksCount,
  auditResult,
  trendRadar,
  isSignedIn,
  onSaveIdea,
  onToast,
  onConnectPlatform,
  onSelectEnergy,
  onNavigate,
  onOpenClubSection,
  onOpenVideoStudio,
  onSendSlidesToStoryStudio,
}) => {
  const [selectedPlatform, setSelectedPlatform] = useState<SocialPlatform>('instagram');
  const [handleInput, setHandleInput] = useState('');
  const [nicheInput, setNicheInput] = useState('');
  const [bioInput, setBioInput] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [showConnectForm, setShowConnectForm] = useState(false);

  useEffect(() => {
    setHandleInput(getHandleForPlatform(profile, selectedPlatform));
  }, [profile, selectedPlatform]);

  useEffect(() => {
    if (profile?.niche) {
      setNicheInput((prev) => prev || profile.niche);
    }
  }, [profile?.niche]);

  const energy = profile?.dailyEnergy || 0;
  const activeEnergy = ENERGY_LEVELS.find((e) => e.level === energy);
  const reachScore =
    auditResult?.audit.reachScore ?? profile?.instagramStats?.reachScore ?? 0;

  const scheduledQueueCount = scheduledStories.filter((s) => s.status === 'scheduled').length;
  const nextStory = scheduledStories.find((s) => s.status === 'scheduled');
  const activePlatformMeta = PLATFORM_META.find((p) => p.id === selectedPlatform) || PLATFORM_META[0];

  const connectedChannels = [
    profile?.instagramHandle
      ? { id: 'instagram' as SocialPlatform, label: 'اینستاگرام', handle: profile.instagramHandle, dot: 'bg-[#FF3E6C]' }
      : null,
    profile?.eitaaHandle
      ? { id: 'eitaa' as SocialPlatform, label: 'ایتا', handle: profile.eitaaHandle, dot: 'bg-orange-500' }
      : null,
    profile?.rubikaHandle
      ? { id: 'rubika' as SocialPlatform, label: 'روبیکا', handle: profile.rubikaHandle, dot: 'bg-emerald-500' }
      : null,
    profile?.baleHandle
      ? { id: 'bale' as SocialPlatform, label: 'بله', handle: profile.baleHandle, dot: 'bg-sky-500' }
      : null,
  ].filter(Boolean) as { id: SocialPlatform; label: string; handle: string; dot: string }[];

  const effectivePagesCount = Math.max(savedPagesCount, connectedChannels.length);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!handleInput.trim()) return;
    setConnecting(true);
    try {
      await onConnectPlatform(
        handleInput.trim(),
        nicheInput.trim(),
        bioInput.trim(),
        selectedPlatform,
      );
      setShowConnectForm(false);
    } finally {
      setConnecting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Commanding Studio Hero */}
      <section className="relative rounded-3xl overflow-hidden bg-[#07080D] text-white border border-white/10 shadow-[0_24px_60px_-28px_rgba(0,0,0,0.85)]">
        <img
          src="/src/assets/images/instaclub_hero_visual_1797524423813.jpg"
          alt="اینستا کلاب"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-left opacity-95 scale-[1.03]"
        />
        <div className="relative z-10 bg-gradient-to-l from-[#07080D]/95 via-[#07080D]/72 to-[#07080D]/20 p-6 sm:p-9 lg:p-11 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
          <div className="max-w-xl space-y-4">
            <div className="text-xs font-semibold tracking-wide text-[#FF6B8E]">
              استودیو فرماندهی رشد و فروش · اینستاگرام، ایتا، روبیکا و بله
            </div>
            <h1
              className="text-2xl sm:text-4xl font-black leading-[1.28] tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              کنترل کامل پیج، استوری و فروش در یک اپلیکیشن
            </h1>
            <p className="text-sm sm:text-[15px] text-slate-300 leading-relaxed max-w-lg">
              {connectedChannels.length > 0
                ? `پیج شما ذخیره شده است. مستقیم دایرکت‌ها را بررسی کنید، استوری بفروش بسازید و با تیم ۶ ایجنت برنامه امروز را ببندید.`
                : `پیج اینستاگرام یا کانال فروش خود را فقط یک بار وصل کنید تا ۶ ایجنت متخصص سناریو بسازند، استوری طراحی کنند و فروش را بالا ببرند.`}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate(connectedChannels.length > 0 ? 'mypage' : 'story')}
                className="btn-primary inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-bold cursor-pointer whitespace-nowrap min-h-[44px]"
              >
                {connectedChannels.length > 0 ? (
                  <>
                    <MessageCircle className="w-4 h-4" />
                    <span>ورود به پیج من و دایرکت</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" />
                    <span>شروع طراحی استوری</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('agents')}
                className="btn-tactile inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-white/20 bg-white/10 backdrop-blur-md text-white text-sm font-semibold hover:bg-white/16 cursor-pointer whitespace-nowrap min-h-[44px]"
              >
                <Sparkles className="w-4 h-4 text-[#FF6B8E]" />
                <span>اتاق ۶ ایجنت</span>
              </button>
            </div>
          </div>

          {/* Minimalist Architectural Score Anchor */}
          <div className="shrink-0 flex items-center gap-5 self-start lg:self-center rounded-2xl bg-[#0D0F18]/80 backdrop-blur-xl border border-white/12 px-5 py-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
            <div className="relative w-20 h-20 shrink-0">
              <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  stroke="rgba(255,255,255,0.1)"
                  strokeWidth="8"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  stroke="url(#heroScoreGrad)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={`${Math.round((reachScore / 100) * 264)} 264`}
                />
                <defs>
                  <linearGradient id="heroScoreGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#FF3E6C" />
                    <stop offset="100%" stopColor="#8B5CF6" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-black tabular-nums leading-none">
                  {reachScore > 0 ? reachScore : '—'}
                </span>
                <span className="text-[10px] text-slate-400 mt-0.5">از ۱۰۰</span>
              </div>
            </div>
            <div className="space-y-1 min-w-[120px]">
              <div className="text-xs font-bold text-white">امتیاز رشد پیج</div>
              <div className="text-[11px] text-slate-400">
                {profile?.planTier === 'pro' ? 'اشتراک حرفه‌ای فعال' : 'پلن رایگان'}
              </div>
              {nextStory ? (
                <div className="text-[11px] text-[#FF6B8E] font-semibold flex items-center gap-1 tabular-nums pt-0.5">
                  <Clock className="w-3 h-3 shrink-0" />
                  <span>استوری بعدی {nextStory.scheduledTime}</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenClubSection('subscription')}
                  className="text-[11px] text-amber-400 font-semibold inline-flex items-center gap-1 cursor-pointer hover:underline pt-0.5"
                >
                  <Crown className="w-3 h-3 shrink-0" />
                  <span>{profile?.planTier === 'pro' ? 'مدیریت اشتراک' : 'ارتقا به Pro'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Full-Width 4-Column Command KPI Strip (real live counts, zero pill soup) */}
      <section className="surface-card rounded-2xl overflow-hidden grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-black/[0.06] dark:divide-white/[0.07]">
        <button
          type="button"
          onClick={() => onNavigate('mypage')}
          className="btn-tactile p-4 sm:p-5 text-right hover:bg-black/[0.02] dark:hover:bg-white/[0.02] cursor-pointer"
        >
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            پیج و کانال ذخیره‌شده
          </div>
          <div className="text-2xl font-black tabular-nums mt-1">
            {effectivePagesCount.toLocaleString('fa-IR')}
          </div>
          <div className="text-[11px] text-[#FF3E6C] font-semibold mt-1">مشاهده پروفایل</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('mypage')}
          className="btn-tactile p-4 sm:p-5 text-right border-r border-black/[0.06] dark:border-white/[0.07] lg:border-r-0 hover:bg-black/[0.02] dark:hover:bg-white/[0.02] cursor-pointer"
        >
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            دایرکت‌های در انتظار
          </div>
          <div className="text-2xl font-black tabular-nums mt-1">
            {pendingDmCount.toLocaleString('fa-IR')}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">ورود به صندوق</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('plan')}
          className="btn-tactile p-4 sm:p-5 text-right hover:bg-black/[0.02] dark:hover:bg-white/[0.02] cursor-pointer"
        >
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            استوری در صف انتشار
          </div>
          <div className="text-2xl font-black tabular-nums mt-1">
            {scheduledQueueCount.toLocaleString('fa-IR')}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">صف زمان‌بندی</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('plan')}
          className="btn-tactile p-4 sm:p-5 text-right border-r border-black/[0.06] dark:border-white/[0.07] lg:border-r-0 hover:bg-black/[0.02] dark:hover:bg-white/[0.02] cursor-pointer"
        >
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            تمرین‌های انجام‌شده
          </div>
          <div className="text-2xl font-black tabular-nums mt-1">
            {totalTasksCount > 0
              ? `${completedTasksCount.toLocaleString('fa-IR')}/${totalTasksCount.toLocaleString('fa-IR')}`
              : '۰'}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">برنامه امروز</div>
        </button>
      </section>

      {/* Main Split: Channels & Audit + Energy & Quick Launch */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 surface-card rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
                {selectedPlatform === 'instagram' ? (
                  <Instagram className="w-4 h-4 text-[#FF3E6C]" />
                ) : (
                  <MessageCircle className="w-4 h-4 text-[#8B5CF6]" />
                )}
                <span>
                  {connectedChannels.length > 0
                    ? 'کانال‌ها و پیج‌های متصل شما'
                    : 'اتصال یک‌باره پیج یا کانال فروش'}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {connectedChannels.length > 0
                  ? 'روی هر پیج بزنید تا آمار، استوری‌ها و صندوق دایرکت آن باز شود.'
                  : 'آیدی خود را یک بار ثبت کنید تا در تمام مراجعات بعدی بدون تایپ مجدد آماده باشد.'}
              </p>
            </div>
            {connectedChannels.length > 0 && (
              <button
                type="button"
                onClick={() => setShowConnectForm((v) => !v)}
                className="btn-tactile px-3.5 py-2 rounded-xl surface-recessed text-xs font-bold cursor-pointer min-h-[38px]"
              >
                {showConnectForm ? 'بستن فرم' : 'افزودن / تغییر پیج'}
              </button>
            )}
          </div>

          {connectedChannels.length > 0 && (
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07] rounded-xl surface-recessed overflow-hidden">
              {connectedChannels.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onNavigate('mypage')}
                  className="btn-tactile w-full flex items-center justify-between gap-3 px-4 py-3.5 text-right hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${c.dot}`} />
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate" dir="ltr">
                        @{c.handle}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {c.label} · ذخیره همیشگی
                      </div>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FF3E6C] shrink-0">
                    <span>دایرکت و آمار</span>
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </div>
                </button>
              ))}
            </div>
          )}

          {(connectedChannels.length === 0 || showConnectForm) && (
            <>
              <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl surface-recessed">
                {PLATFORM_META.map((plat) => {
                  const active = selectedPlatform === plat.id;
                  return (
                    <button
                      key={plat.id}
                      type="button"
                      onClick={() => setSelectedPlatform(plat.id)}
                      className={`btn-tactile py-2.5 px-2 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap min-h-[40px] ${
                        active
                          ? plat.activeClass
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {plat.label}
                    </button>
                  );
                })}
              </div>

              <form onSubmit={(e) => void handleConnect(e)} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    dir="ltr"
                    value={handleInput}
                    onChange={(e) => setHandleInput(e.target.value)}
                    placeholder={activePlatformMeta.placeholder}
                    className="w-full rounded-xl surface-recessed px-3.5 py-3 text-sm text-left focus:outline-none focus:ring-2 focus:ring-[#FF3E6C]/50"
                  />
                  <input
                    type="text"
                    value={nicheInput}
                    onChange={(e) => setNicheInput(e.target.value)}
                    placeholder="محصول یا حوزه کاری (مثلاً: پوشاک، آرایشی)"
                    className="w-full rounded-xl surface-recessed px-3.5 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF3E6C]/50"
                  />
                </div>

                <input
                  type="text"
                  value={bioInput}
                  onChange={(e) => setBioInput(e.target.value)}
                  placeholder={`توضیحات یا بیو پیج در ${activePlatformMeta.label} (اختیاری)`}
                  className="w-full rounded-xl surface-recessed px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#FF3E6C]/50"
                />

                <button
                  type="submit"
                  disabled={connecting}
                  className="btn-primary w-full py-3.5 px-4 rounded-xl text-sm font-bold disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2 min-h-[48px]"
                >
                  <Link2 className="w-4 h-4" />
                  {connecting
                    ? `در حال ثبت و آنالیز ${activePlatformMeta.label}...`
                    : `ثبت و آنالیز هوشمند پیج ${activePlatformMeta.label}`}
                </button>
              </form>
            </>
          )}

          {auditResult && (
            <div className="space-y-4 pt-4 border-t border-black/[0.06] dark:border-white/[0.07]">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#FF3E6C]">
                  گزارش آنالیز @{auditResult.handle}
                  {' · '}
                  {PLATFORM_META.find((p) => p.id === (auditResult.platform || 'instagram'))?.label}
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  {auditResult.audit.inferredNiche}
                </span>
              </div>

              <div className="grid grid-cols-3 divide-x divide-x-reverse divide-black/[0.06] dark:divide-white/[0.07] rounded-xl surface-recessed py-3 text-center">
                <div>
                  <div className="text-xl font-black tabular-nums text-[#FF3E6C]">
                    {auditResult.audit.bioScore}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">بیو</div>
                </div>
                <div>
                  <div className="text-xl font-black tabular-nums text-[#8B5CF6]">
                    {auditResult.audit.hookScore}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">قلاب فروش</div>
                </div>
                <div>
                  <div className="text-xl font-black tabular-nums text-emerald-500">
                    {auditResult.audit.consistencyScore}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">ثبات انتشار</div>
                </div>
              </div>

              <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {auditResult.audit.summary}
              </p>

              {auditResult.audit.urgentFixes?.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-bold">۳ اصلاح فوری برای رشد امروز</div>
                  <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1 list-disc pr-4 leading-relaxed">
                    {auditResult.audit.urgentFixes.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                </div>
              )}

              {auditResult.audit.storySlides?.length > 0 && (
                <button
                  type="button"
                  onClick={() => onSendSlidesToStoryStudio(auditResult.audit.storySlides)}
                  className="btn-tactile inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#7B42F6] text-white text-xs font-bold cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  انتقال اسلایدهای پیشنهادی به استوری‌فونت
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Energy Pulse & Native Quick Launcher */}
        <div className="lg:col-span-5 space-y-5">
          <div className="surface-card rounded-2xl p-5 space-y-3.5">
            <h2 className="text-base font-extrabold">انرژی تولید محتوای امروز</h2>
            <div className="grid grid-cols-5 gap-1.5">
              {ENERGY_LEVELS.map((e) => (
                <button
                  key={e.level}
                  type="button"
                  onClick={() => void onSelectEnergy(e.level)}
                  className={`btn-tactile py-2.5 px-1 rounded-xl border text-[11px] font-bold cursor-pointer min-h-[44px] ${
                    energy === e.level
                      ? e.color
                      : 'border-black/10 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:border-[#FF3E6C]/50'
                  }`}
                >
                  {e.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {activeEnergy
                ? activeEnergy.hint
                : 'وضعیت امروزت را انتخاب کن تا برنامه پیشنهادی متناسب با انرژی‌ات تنظیم شود.'}
            </p>
          </div>

          <div className="surface-card rounded-2xl overflow-hidden">
            <div className="px-5 pt-5 pb-3 flex items-center justify-between">
              <h3 className="text-sm font-extrabold flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#FF3E6C]" />
                <span>ابزارهای سریع</span>
              </h3>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onOpenClubSection('admin')}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#8B5CF6] cursor-pointer hover:underline"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  پنل مدیریت
                </button>
              )}
            </div>
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
              {[
                {
                  key: 'video',
                  tab: 'story' as AppTab,
                  title: 'ادیتور ویدیو، نور RGB و زیرنویس',
                  sub: 'اصلاح نور، RGB، حذف سکوت و زیرنویس نئونی خودکار (۱۵ تا ۳۰ ثانیه)',
                  icon: Film,
                  accent: 'text-[#FF3E6C] bg-[#FF3E6C]/12',
                },
                {
                  key: 'story',
                  tab: 'story' as AppTab,
                  title: 'استودیوی استوری‌فونت',
                  sub: 'طراحی فونت فارسی، استیکر شفاف و صف ۵ استوری',
                  icon: Wand2,
                  accent: 'text-pink-500 bg-pink-500/12',
                },
                {
                  key: 'agents',
                  tab: 'agents' as AppTab,
                  title: 'اتاق فرمان ۶ ایجنت',
                  sub: 'سناریوی ریلز، ایده فروش و پاسخ آماده دایرکت',
                  icon: Sparkles,
                  accent: 'text-[#8B5CF6] bg-[#8B5CF6]/12',
                },
                {
                  key: 'plan',
                  tab: 'plan' as AppTab,
                  title: 'تقویم الگوریتم و یادآور',
                  sub: 'تمرین روزانه رشد و نوتیفیکیشن سر ساعت',
                  icon: CalendarCheck2,
                  accent: 'text-emerald-500 bg-emerald-500/12',
                },
                {
                  key: 'club',
                  tab: 'club' as AppTab,
                  title: 'اشتراک حرفه‌ای و باشگاه',
                  sub: 'مدیریت پلن Pro، همکاری فارسی و پشتیبانی',
                  icon: Crown,
                  accent: 'text-amber-500 bg-amber-500/12',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      if (item.key === 'video' && onOpenVideoStudio) {
                        onOpenVideoStudio();
                      } else if (item.tab === 'club') {
                        onOpenClubSection('subscription');
                      } else {
                        onNavigate(item.tab);
                      }
                    }}
                    className="btn-tactile w-full px-5 py-3.5 text-right flex items-center justify-between gap-3 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] cursor-pointer min-h-[60px]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${item.accent}`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate">{item.title}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {item.sub}
                        </div>
                      </div>
                    </div>
                    <ArrowLeft className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Automated Daily & Monthly Trend Radar */}
      <TrendRadarCard
        initialData={trendRadar}
        niche={profile?.niche || auditResult?.audit.inferredNiche || ''}
        isSignedIn={Boolean(isSignedIn)}
        onSaveIdea={onSaveIdea}
        onSendSlidesToStoryStudio={onSendSlidesToStoryStudio}
        onOpenVideoStudio={() => (onOpenVideoStudio ? onOpenVideoStudio() : onNavigate('story'))}
        onToast={(msg) => onToast?.(msg)}
      />
    </div>
  );
};
