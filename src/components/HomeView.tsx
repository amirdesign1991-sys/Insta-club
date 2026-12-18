import React, { useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Crown,
  Instagram,
  Link2,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wand2,
} from 'lucide-react';
import type {
  AppTab,
  InstagramAuditResult,
  ScheduledStory,
  StorySlideDraft,
  UserProfile,
} from '../types';
import type { ClubSectionTab } from './ClubAndAdmin';

const ENERGY_LEVELS = [
  { level: 5, label: 'پرانرژی', hint: 'امروز بهترین زمان ضبط یک ریلز وایرال و ۳ استوری تعاملی است.', color: 'border-emerald-500 text-emerald-500 bg-emerald-500/10' },
  { level: 4, label: 'سرحال', hint: 'یک استوری آموزشی سریع با استوری‌فونت بساز و به کامنت‌ها جواب بده.', color: 'border-sky-500 text-sky-500 bg-sky-500/10' },
  { level: 3, label: 'معمولی', hint: 'از قالب‌های آماده استودیو استفاده کن تا در ۲ دقیقه استوری آماده شود.', color: 'border-amber-500 text-amber-500 bg-amber-500/10' },
  { level: 2, label: 'کم‌حوصله', hint: 'اجازه بده تیم ایجنت‌ها متن استوری امروز رو آماده کنن و فقط با یک کلیک منتشر کن.', color: 'border-orange-500 text-orange-500 bg-orange-500/10' },
  { level: 1, label: 'خسته', hint: 'امروز فقط یک نظرسنجی ساده بگذار تا زنجیره الگوریتم قطع نشود.', color: 'border-rose-500 text-rose-500 bg-rose-500/10' },
];

interface HomeViewProps {
  profile: UserProfile | null;
  isAdmin: boolean;
  scheduledStories: ScheduledStory[];
  auditResult: InstagramAuditResult | null;
  onConnectInstagram: (handleOrUrl: string, niche: string, manualBio: string) => Promise<void>;
  onSelectEnergy: (level: number) => Promise<void>;
  onNavigate: (tab: AppTab) => void;
  onOpenClubSection: (section: ClubSectionTab) => void;
  onSendSlidesToStoryStudio: (slides: StorySlideDraft[]) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  isAdmin,
  scheduledStories,
  auditResult,
  onConnectInstagram,
  onSelectEnergy,
  onNavigate,
  onOpenClubSection,
  onSendSlidesToStoryStudio,
}) => {
  const [handleInput, setHandleInput] = useState(profile?.instagramHandle || '');
  const [nicheInput, setNicheInput] = useState(profile?.niche || '');
  const [bioInput, setBioInput] = useState('');
  const [connecting, setConnecting] = useState(false);

  const energy = profile?.dailyEnergy || 0;
  const activeEnergy = ENERGY_LEVELS.find((e) => e.level === energy);

  const reachScore =
    auditResult?.audit.reachScore ?? profile?.instagramStats?.reachScore ?? 0;

  const nextStory = scheduledStories.find((s) => s.status === 'scheduled');

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!handleInput.trim()) return;
    setConnecting(true);
    try {
      await onConnectInstagram(handleInput.trim(), nicheInput.trim(), bioInput.trim());
    } finally {
      setConnecting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Hero Banner with clear value proposition */}
      <section className="relative rounded-3xl overflow-hidden border border-black/10 dark:border-white/10 bg-[#0B0D14] text-white">
        <img
          src="/src/assets/images/instaclub_hero_visual_1797524423813.jpg"
          alt="اینستا کلاب"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-75"
        />
        <div className="relative z-10 bg-gradient-to-l from-[#0B0D14]/95 via-[#0B0D14]/75 to-[#0B0D14]/40 p-6 sm:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="max-w-xl space-y-3">
            <div className="text-xs font-semibold text-[#FF3E6C]">
              اینستا کلاب · دستیار و استودیوی هوشمند اینستاگرام
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight">
              تیم هوشمند ایده‌پردازی، طراحی استوری و رشد پیج شما
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              پیجتان را با یک کلیک وصل کنید تا ۶ ایجنت متخصص استوری بسازند، زمان انتشار را در نوار
              وضعیت گوشی یادآوری کنند، و کامنت و دایرکت‌ها را مدیریت کنند.
            </p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('story')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF3E6C] text-white text-xs font-bold hover:opacity-90 transition cursor-pointer"
              >
                <Wand2 className="w-4 h-4" />
                ساخت استوری (استوری‌فونت)
              </button>
              <button
                type="button"
                onClick={() => onNavigate('agents')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/20 bg-white/10 backdrop-blur-sm text-white text-xs font-bold hover:bg-white/15 transition cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                جلسه تیم ۶ ایجنت
              </button>
              <button
                type="button"
                onClick={() => onOpenClubSection('subscription')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/20 bg-white/10 backdrop-blur-sm text-white text-xs font-bold hover:bg-white/15 transition cursor-pointer"
              >
                <Crown className="w-4 h-4 text-amber-400" />
                {profile?.planTier === 'pro' ? 'اشتراک Pro فعال' : 'خرید اشتراک حرفه‌ای'}
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onOpenClubSection('admin')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#7B42F6] text-white text-xs font-bold hover:opacity-90 transition cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  پنل مدیریت
                </button>
              )}
            </div>
          </div>

          {/* Clean Reach Score Card (zero clipping!) */}
          <div className="shrink-0 rounded-2xl border border-white/15 bg-[#141824]/90 backdrop-blur-md p-4 w-full md:w-56 flex items-center gap-4">
            <div className="relative w-20 h-20 shrink-0">
              <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="8"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  stroke="#FF3E6C"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={`${Math.round((reachScore / 100) * 264)} 264`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-extrabold tabular-nums">
                  {reachScore > 0 ? reachScore : '—'}
                </span>
                <span className="text-[10px] text-slate-400">از ۱۰۰</span>
              </div>
            </div>
            <div className="min-w-0 space-y-1">
              <div className="text-xs font-bold">امتیاز رشد پیج</div>
              <div className="text-[11px] text-slate-400 truncate">
                {profile?.instagramHandle ? `@${profile.instagramHandle}` : 'پیج متصل نشده'}
              </div>
              <div className="text-[11px] font-semibold text-amber-400">
                {profile?.planTier === 'pro' ? 'اشتراک Pro' : 'پلن رایگان'}
              </div>
              {nextStory && (
                <div className="text-[11px] text-[#FF3E6C] flex items-center gap-1 tabular-nums">
                  <Clock className="w-3 h-3 shrink-0" />
                  <span>استوری بعدی {nextStory.scheduledTime}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Main Grid: One-click Instagram Connection + Energy Check-in */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* One-Click Instagram Connect & Analysis */}
        <div className="lg:col-span-7 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold flex items-center gap-2">
                <Instagram className="w-4 h-4 text-[#FF3E6C]" />
                <span>اتصال یک‌کلیکی و آنالیز پیج اینستاگرام</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                فقط آیدی یا لینک پیجتان را بزنید تا بدون نیاز به کد متا، پیجتان فوری آنالیز و به اپ وصل شود.
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleConnect(e)} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="relative">
                <input
                  type="text"
                  dir="ltr"
                  value={handleInput}
                  onChange={(e) => setHandleInput(e.target.value)}
                  placeholder="@yourpage or instagram.com/yourpage"
                  className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-3 py-2.5 text-sm text-left"
                />
              </div>
              <input
                type="text"
                value={nicheInput}
                onChange={(e) => setNicheInput(e.target.value)}
                placeholder="حوزه کاری (مثلاً: آنلاین‌شاپ پوشاک، مشاور)"
                className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-3 py-2.5 text-sm"
              />
            </div>

            <input
              type="text"
              value={bioInput}
              onChange={(e) => setBioInput(e.target.value)}
              placeholder="متن بایو یا توضیح پیج (اختیاری — اگر پیج پرایوت است بنویسید)"
              className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-3 py-2 text-xs"
            />

            <button
              type="submit"
              disabled={connecting}
              className="w-full py-3 px-4 rounded-xl bg-[#FF3E6C] text-white text-sm font-bold hover:opacity-90 transition disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2"
            >
              <Link2 className="w-4 h-4" />
              {connecting ? 'در حال اتصال و آنالیز با هوش مصنوعی...' : 'اتصال و آنالیز فوری پیج'}
            </button>
          </form>

          {auditResult && (
            <div className="space-y-3 pt-2 border-t border-black/10 dark:border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#FF3E6C]">
                  نتیجه آنالیز @{auditResult.handle}
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  {auditResult.audit.inferredNiche}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.04] p-2.5">
                  <div className="text-lg font-extrabold tabular-nums text-[#FF3E6C]">
                    {auditResult.audit.bioScore}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">نمره بایو</div>
                </div>
                <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.04] p-2.5">
                  <div className="text-lg font-extrabold tabular-nums text-[#7B42F6]">
                    {auditResult.audit.hookScore}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">نمره قلاب</div>
                </div>
                <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.04] p-2.5">
                  <div className="text-lg font-extrabold tabular-nums text-emerald-500">
                    {auditResult.audit.consistencyScore}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">ثبات انتشار</div>
                </div>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {auditResult.audit.summary}
              </p>

              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {auditResult.snapshot.fetchNote}
              </div>

              {auditResult.audit.urgentFixes?.length > 0 && (
                <div className="space-y-1">
                  <div className="text-xs font-bold">۳ اصلاح فوری امروز:</div>
                  <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1 list-disc pr-4">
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
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#7B42F6] text-white text-xs font-semibold cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  طراحی استوری‌های پیشنهادی از همین آنالیز
                </button>
              )}
            </div>
          )}
        </div>

        {/* Energy Check-in & Quick Workflow */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-5 space-y-3">
            <h2 className="text-base font-bold">انرژی تولید محتوای امروز چقدره؟</h2>
            <div className="grid grid-cols-5 gap-1.5">
              {ENERGY_LEVELS.map((e) => (
                <button
                  key={e.level}
                  type="button"
                  onClick={() => void onSelectEnergy(e.level)}
                  className={`py-2.5 px-1 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                    energy === e.level
                      ? e.color
                      : 'border-black/10 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:border-white/25'
                  }`}
                >
                  {e.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {activeEnergy
                ? activeEnergy.hint
                : 'وضعیت امروزت رو انتخاب کن تا برنامه متناسب پیشنهاد بدهم.'}
            </p>
          </div>

          <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-[#FF3E6C]" />
                <span>مسیر سریع امروز</span>
              </h3>
            </div>
            <div className="space-y-2">
              {[
                { tab: 'story' as AppTab, title: 'طراحی استوری با فونت‌های فارسی', sub: 'استیکر شفاف و صف ۵ استوری' },
                { tab: 'agents' as AppTab, title: 'مشورت ۶ ایجنت و پاسخ دایرکت', sub: 'ایده بین‌حوزه‌ای + متن آماده فروش' },
                { tab: 'plan' as AppTab, title: 'تمرین روزانه الگوریتم اینستاگرام', sub: 'تنظیم یادآور در نوار وضعیت گوشی' },
              ].map((item) => (
                <button
                  key={item.tab}
                  type="button"
                  onClick={() => onNavigate(item.tab)}
                  className="w-full text-right rounded-xl border border-black/10 dark:border-white/10 p-3 flex items-center justify-between gap-2 hover:border-[#FF3E6C] transition cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-bold">{item.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {item.sub}
                    </div>
                  </div>
                  <ArrowLeft className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
