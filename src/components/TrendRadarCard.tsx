import React, { useCallback, useEffect, useState } from 'react';
import {
  BookmarkPlus,
  Calendar,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Film,
  Flame,
  RefreshCw,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { apiFetch } from '../lib/client';
import type { SavedIdea, StorySlideDraft, TrendItem, TrendRadarData } from '../types';

interface TrendRadarCardProps {
  initialData?: TrendRadarData | null;
  niche?: string;
  isSignedIn: boolean;
  onSaveIdea?: (idea: {
    kind: SavedIdea['kind'];
    title: string;
    content: string;
    sourceAgent: string;
  }) => Promise<void>;
  onSendSlidesToStoryStudio: (slides: StorySlideDraft[]) => void;
  onOpenVideoStudio: () => void;
  onToast: (msg: string) => void;
}

export const TrendRadarCard: React.FC<TrendRadarCardProps> = ({
  initialData,
  niche = '',
  isSignedIn,
  onSaveIdea,
  onSendSlidesToStoryStudio,
  onOpenVideoStudio,
  onToast,
}) => {
  const [radar, setRadar] = useState<TrendRadarData | null>(initialData || null);
  const [period, setPeriod] = useState<'daily' | 'monthly'>('daily');
  const [loading, setLoading] = useState(!initialData);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    if (initialData) setRadar(initialData);
  }, [initialData]);

  const loadTrends = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch<{
        trendRadar: TrendRadarData | null;
        stale?: boolean;
        error?: string;
      }>('/api/trends');
      if (data?.trendRadar) setRadar(data.trendRadar);
      if (data?.error && !data?.trendRadar) setError(data.error);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'دریافت ترندها انجام نشد.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!radar) {
      void loadTrends();
    }
  }, [radar, loadTrends]);

  const handleManualRefresh = async () => {
    if (!isSignedIn) {
      onToast('برای به‌روزرسانی اختصاصی بر اساس حوزه پیج، ابتدا وارد حساب شوید.');
      return;
    }
    setRefreshing(true);
    setError('');
    try {
      const data = await apiFetch<{ trendRadar: TrendRadarData }>('/api/trends/refresh', {
        method: 'POST',
        body: JSON.stringify({ niche }),
      });
      if (data?.trendRadar) {
        setRadar(data.trendRadar);
        onToast('رادار ترند با داده‌های جدید روز به‌روزرسانی شد.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'به‌روزرسانی رادار ترند ناموفق بود.');
    } finally {
      setRefreshing(false);
    }
  };

  const items: TrendItem[] =
    period === 'daily' ? radar?.dailyTrends || [] : radar?.monthlyTrends || [];

  const handleUseInStory = (item: TrendItem) => {
    onSendSlidesToStoryStudio([
      { headline: item.coverText || item.title, body: item.hook, cta: '' },
      { headline: 'اجرای سریع', body: item.script, cta: item.cta },
    ]);
  };

  const handleBookmark = async (item: TrendItem) => {
    if (!onSaveIdea) return;
    await onSaveIdea({
      kind: 'reel',
      title: item.title,
      content: `قلاب: ${item.hook}\n\nسناریو:\n${item.script}\n\nکاور: ${item.coverText}\nCTA: ${item.cta}\nبهترین زمان: ${item.bestTime}\nهشتگ‌ها: ${item.hashtags.join(' ')}`,
      sourceAgent: 'رادار ترند زنده',
    });
  };

  return (
    <section className="surface-card rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-base font-extrabold flex items-center gap-2">
            <Flame className="w-4 h-4 text-[#FF3E6C]" />
            <span>رادار ترند روزانه و ماهانه (خودکار)</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            فرمت‌های وایرال ریلز و مناسبت‌های فروش ایران که هر روز خودکار با جستجوی زنده به‌روز می‌شوند
            {radar?.updatedAt
              ? ` · آخرین آپدیت: ${new Date(radar.updatedAt).toLocaleDateString('fa-IR')}`
              : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="surface-recessed p-1 rounded-xl grid grid-cols-2 gap-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setPeriod('daily')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition whitespace-nowrap ${
                period === 'daily'
                  ? 'bg-gradient-to-l from-[#FF3E6C] to-[#7B42F6] text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              ترند امروز
            </button>
            <button
              type="button"
              onClick={() => setPeriod('monthly')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition whitespace-nowrap ${
                period === 'monthly'
                  ? 'bg-gradient-to-l from-[#FF3E6C] to-[#7B42F6] text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              ترند ماه
            </button>
          </div>
          <button
            type="button"
            disabled={refreshing || loading}
            onClick={() => void handleManualRefresh()}
            aria-label="به‌روزرسانی رادار ترند"
            className="btn-tactile p-2.5 rounded-xl surface-recessed cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl surface-recessed py-8 text-center text-xs text-slate-400 space-y-2">
          <Sparkles className="w-5 h-5 mx-auto text-[#FF3E6C] animate-pulse" />
          <p>در حال اسکن خودکار ترندهای روز و فرمت‌های وایرال ریلز...</p>
        </div>
      ) : error && !radar ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-600 dark:text-amber-300 flex flex-wrap items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadTrends()}
            className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold cursor-pointer"
          >
            تلاش مجدد
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {items.map((item) => {
              const expanded = expandedId === item.id;
              return (
                <article
                  key={item.id}
                  className="rounded-xl border border-black/[0.08] dark:border-white/[0.09] bg-black/[0.015] dark:bg-white/[0.02] p-4 space-y-2.5 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-extrabold leading-snug">{item.title}</h3>
                      <span className="text-[11px] font-bold text-[#FF3E6C] shrink-0 whitespace-nowrap">
                        {item.niche}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      <span className="font-bold text-slate-900 dark:text-white">قلاب ۳ ثانیه: </span>
                      {item.hook}
                    </p>

                    {expanded && (
                      <div className="space-y-2 pt-2 border-t border-black/[0.06] dark:border-white/[0.08] text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        <div>
                          <span className="font-bold text-[#8B5CF6]">سناریو: </span>
                          {item.script}
                        </div>
                        {item.whyViral && (
                          <div>
                            <span className="font-bold text-emerald-500">چرا وایرال می‌شود: </span>
                            {item.whyViral}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span>کاور: {item.coverText}</span>
                          <span className="tabular-nums">بهترین ساعت: {item.bestTime}</span>
                        </div>
                        {item.hashtags.length > 0 && (
                          <div className="text-[11px] text-[#FF3E6C] font-medium">
                            {item.hashtags.join(' ')}
                          </div>
                        )}
                        {item.sourceUrl && (
                          <a
                            href={item.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-[#FF3E6C]"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>{item.sourceTitle || 'منبع وب'}</span>
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-black/[0.05] dark:border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : item.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg surface-recessed text-[11px] font-bold cursor-pointer"
                    >
                      {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      <span>{expanded ? 'بستن سناریو' : 'مشاهده سناریو'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUseInStory(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#7B42F6]/15 text-[#7B42F6] dark:text-[#C4B5FD] text-[11px] font-bold cursor-pointer"
                    >
                      <Wand2 className="w-3 h-3" />
                      <span>استوری‌فونت</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOpenVideoStudio}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FF3E6C]/15 text-[#FF3E6C] text-[11px] font-bold cursor-pointer"
                    >
                      <Film className="w-3 h-3" />
                      <span>تدوین ریلز</span>
                    </button>
                    {onSaveIdea && (
                      <button
                        type="button"
                        onClick={() => void handleBookmark(item)}
                        aria-label="ذخیره در بانک ایده‌ها"
                        className="p-1.5 rounded-lg surface-recessed text-slate-500 hover:text-[#FF3E6C] cursor-pointer mr-auto"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {radar?.occasions && radar.occasions.length > 0 && (
            <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.07] space-y-2">
              <div className="text-xs font-extrabold flex items-center gap-1.5 text-[#8B5CF6]">
                <Calendar className="w-3.5 h-3.5" />
                <span>مناسبت‌ها و فرصت‌های فروش پیش‌رو</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {radar.occasions.map((occ, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl surface-recessed p-3 space-y-1 text-xs"
                  >
                    <div className="font-bold">{occ.title}</div>
                    <div className="text-[11px] text-[#FF3E6C] font-semibold">{occ.timing}</div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {occ.idea}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
};
