import React, { useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  Circle,
  Clock,
  RefreshCw,
  Share2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { apiUrl } from '../lib/api';
import type { DailyTask, MetaStatus, ScheduledStory } from '../types';

const WEEK_DAYS = [
  { key: 'sat', short: 'ش', full: 'شنبه', focus: 'ریلز آموزشی با قلاب ۳ ثانیه‌ای' },
  { key: 'sun', short: 'ی', full: 'یکشنبه', focus: 'استوری پشت‌صحنه و نظرسنجی' },
  { key: 'mon', short: 'د', full: 'دوشنبه', focus: 'پست اسلایدی ذخیره محور' },
  { key: 'tue', short: 'س', full: 'سه‌شنبه', focus: 'معرفی خدمات و رفع اشکال مشتری' },
  { key: 'wed', short: 'چ', full: 'چهارشنبه', focus: 'همکاری با هم‌صنفی فارسی' },
  { key: 'thu', short: 'پ', full: 'پنجشنبه', focus: 'بررسی آمار و پاسخ دایرکت‌ها' },
  { key: 'fri', short: 'ج', full: 'جمعه', focus: 'استوری صمیمی و جمع‌آوری ایده' },
];

const ALGORITHM_PILLARS = [
  {
    name: 'ارسال در دایرکت (DM Shares)',
    desc: 'مهم‌ترین سیگنال رشد پیج؛ محتوایی بسازید که کاربر برای دوستش بفرستد.',
  },
  {
    name: 'زمان تماشای کامل ریلز (Watch Time)',
    desc: '۳ ثانیه اول را با تیتر درشت استوری‌فونت قفل کنید تا رها نکنند.',
  },
  {
    name: 'پاسخ به استوری (Story Replies)',
    desc: 'در استوری ۲ به جای فقط لایک، یک سوال دوگزینه‌ای یا کلمه کلیدی دایرکت بگذارید.',
  },
  {
    name: 'ذخیره پست (Saves)',
    desc: 'چک‌لیست و نکته‌های خلاصه باعث سیو و پیشنهاد شدن در اکسپلور می‌شوند.',
  },
];

interface PlanAndScheduleProps {
  niche: string;
  instagramHandle: string;
  tasks: DailyTask[];
  scheduledStories: ScheduledStory[];
  notificationPermission: NotificationPermission;
  metaStatus: MetaStatus | null;
  onRequestNotificationPermission: () => Promise<NotificationPermission>;
  onTestNotification: () => Promise<void>;
  onToggleTask: (task: DailyTask) => Promise<void>;
  onReplaceAlgorithmTasks: (
    dayKey: string,
    items: { title: string; subtitle: string; category: 'algorithm' | 'content' | 'engagement' }[],
  ) => Promise<void>;
  onMarkStoryPublished: (story: ScheduledStory) => Promise<void>;
  onDeleteStory: (id: string) => Promise<void>;
  onToast: (msg: string) => void;
}

export const PlanAndSchedule: React.FC<PlanAndScheduleProps> = ({
  niche,
  instagramHandle,
  tasks,
  scheduledStories,
  notificationPermission,
  metaStatus,
  onRequestNotificationPermission,
  onTestNotification,
  onToggleTask,
  onReplaceAlgorithmTasks,
  onMarkStoryPublished,
  onDeleteStory,
  onToast,
}) => {
  const [selectedDay, setSelectedDay] = useState<string>(WEEK_DAYS[0].key);
  const [refreshingAlgo, setRefreshingAlgo] = useState(false);
  const [algoBrief, setAlgoBrief] = useState('');

  const activeDay = WEEK_DAYS.find((d) => d.key === selectedDay) || WEEK_DAYS[0];
  const dayTasks = tasks.filter((t) => t.dayKey === selectedDay);
  const completedCount = dayTasks.filter((t) => t.completed).length;

  const refreshAlgorithmExercises = async () => {
    setRefreshingAlgo(true);
    try {
      const res = await fetch(apiUrl('/api/agents/create'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'algorithm_daily',
          niche,
          handle: instagramHandle,
          prompt: `تمرین‌های روز ${activeDay.full} با تمرکز بر ${activeDay.focus}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'خطا در به‌روزرسانی تمرین‌ها');
      setAlgoBrief(data.text || '');

      const lines = String(data.text || '')
        .split('\n')
        .map((l) => l.replace(/^[-*۰-۹0-9.)\s]+/, '').trim())
        .filter((l) => l.length > 10)
        .slice(0, 4);

      if (lines.length > 0) {
        await onReplaceAlgorithmTasks(
          selectedDay,
          lines.map((line, i) => ({
            title: line.slice(0, 120),
            subtitle: `تمرین الگوریتم ${activeDay.full}`,
            category: i === 0 ? 'algorithm' : i === 1 ? 'content' : 'engagement',
          })),
        );
      }
      onToast('دستورهای امروز الگوریتم به‌روزرسانی شد.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'خطا در دریافت تمرین‌های امروز');
    } finally {
      setRefreshingAlgo(false);
    }
  };

  const handlePublishStory = async (story: ScheduledStory) => {
    if (metaStatus?.configured) {
      try {
        const res = await fetch(apiUrl('/api/meta/publish-story'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ storyId: story.id }),
        });
        const data = await res.json();
        onToast(data.message || 'ارسال به صف متا انجام شد.');
        await onMarkStoryPublished(story);
        return;
      } catch {
        // fallback below
      }
    }

    if (story.canvasDataUrl) {
      try {
        const blobRes = await fetch(story.canvasDataUrl);
        const blob = await blobRes.blob();
        const file = new File([blob], `story-${story.id}.png`, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: story.title,
            text: story.captionText || '',
          });
        } else {
          const a = document.createElement('a');
          a.href = story.canvasDataUrl;
          a.download = `${story.title}.png`;
          a.click();
        }
      } catch {
        // ignore user cancel
      }
    }
    await onMarkStoryPublished(story);
  };

  const activeSlotsCount = scheduledStories.filter((s) => s.status === 'scheduled').length;

  return (
    <div className="space-y-5">
      {/* 5-Story Queue & Status Bar Notifications */}
      <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold">صف انتشار ۵ استوری و اعلان نوار وضعیت</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {activeSlotsCount} از ۵ استوری در صف انتشار ·{' '}
              {metaStatus?.configured
                ? 'انتشار خودکار رسمی متا فعال است'
                : 'ارسال یادآور سر ساعت در نوار وضعیت گوشی برای انتشار فوری'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {notificationPermission !== 'granted' ? (
              <button
                type="button"
                onClick={() => void onRequestNotificationPermission()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FF3E6C] text-white text-xs font-semibold cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5" />
                فعال‌سازی اعلان نوار وضعیت
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onTestNotification()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#FF3E6C]/40 bg-[#FF3E6C]/10 text-[#FF3E6C] text-xs font-semibold cursor-pointer"
              >
                <BellRing className="w-3.5 h-3.5" />
                تست اعلان ساعت استوری
              </button>
            )}
          </div>
        </div>

        {/* Visual 5-slot progress bar */}
        <div className="grid grid-cols-5 gap-2">
          {[0, 1, 2, 3, 4].map((slot) => {
            const st = scheduledStories[slot];
            return (
              <div
                key={slot}
                className={`h-2 rounded-full transition ${
                  st
                    ? st.status === 'published'
                      ? 'bg-emerald-500'
                      : 'bg-[#FF3E6C]'
                    : 'bg-black/10 dark:bg-white/10'
                }`}
              />
            );
          })}
        </div>

        {scheduledStories.length === 0 ? (
          <div className="rounded-xl border border-dashed border-black/10 dark:border-white/10 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            هنوز استوری زمان‌بندی نشده است. از تب «طراحی استوری» تا ۵ استوری برای امروز آماده کنید.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {scheduledStories.map((st) => (
              <div
                key={st.id}
                className="rounded-xl border border-black/10 dark:border-white/10 p-3 flex gap-3 items-center"
              >
                {st.canvasDataUrl ? (
                  <img
                    src={st.canvasDataUrl}
                    alt={st.title}
                    className="w-12 h-20 rounded-lg object-cover shrink-0 border border-white/10"
                  />
                ) : (
                  <div className="w-12 h-20 rounded-lg bg-[#1E2436] shrink-0 flex items-center justify-center text-[10px] text-slate-400">
                    استوری
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="text-xs font-bold truncate">{st.title}</div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <Clock className="w-3 h-3 text-[#FF3E6C]" />
                    <span>{st.scheduledTime || '۲۰:۳۰'}</span>
                    <span>·</span>
                    <span>{st.status === 'published' ? 'منتشر شد' : 'در صف'}</span>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    {st.status !== 'published' && (
                      <button
                        type="button"
                        onClick={() => void handlePublishStory(st)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FF3E6C] text-white text-[11px] font-semibold cursor-pointer"
                      >
                        <Share2 className="w-3 h-3" />
                        انتشار الان
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void onDeleteStory(st.id)}
                      className="p-1 text-rose-500 hover:bg-rose-500/10 rounded-lg cursor-pointer mr-auto"
                      aria-label="حذف استوری"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Daily Algorithm Coach & Weekly Plan */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold">تقویم محتوا و تمرین‌های الگوریتم</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activeDay.full} · {activeDay.focus}
              </p>
            </div>
            <button
              type="button"
              disabled={refreshingAlgo}
              onClick={() => void refreshAlgorithmExercises()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#7B42F6] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingAlgo ? 'animate-spin' : ''}`} />
              چک کردن الگوریتم امروز
            </button>
          </div>

          {/* Fixed 7-day selector */}
          <div className="grid grid-cols-7 gap-1.5">
            {WEEK_DAYS.map((d) => (
              <button
                key={d.key}
                type="button"
                onClick={() => setSelectedDay(d.key)}
                className={`py-2.5 px-1 rounded-xl border text-center transition cursor-pointer ${
                  selectedDay === d.key
                    ? 'border-[#FF3E6C] bg-[#FF3E6C] text-white font-bold'
                    : 'border-black/10 dark:border-white/10 text-slate-600 dark:text-slate-300'
                }`}
              >
                <div className="text-xs">{d.short}</div>
                <div className="text-[10px] opacity-80 hidden sm:block mt-0.5">{d.full}</div>
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>کارهای امروز</span>
            <span className="tabular-nums">
              {completedCount} از {dayTasks.length} انجام‌شده
            </span>
          </div>

          <div className="space-y-2">
            {dayTasks.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                برای دریافت تمرین‌های اختصاصی این روز روی دکمه «چک کردن الگوریتم امروز» بزنید.
              </p>
            ) : (
              dayTasks.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => void onToggleTask(task)}
                  className="w-full text-right rounded-xl border border-black/10 dark:border-white/10 p-3 flex items-center gap-3 hover:border-[#FF3E6C]/50 transition cursor-pointer"
                >
                  {task.completed ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                  ) : (
                    <Circle className="w-5 h-5 text-slate-400 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-sm font-semibold ${
                        task.completed ? 'line-through text-slate-400' : ''
                      }`}
                    >
                      {task.title}
                    </div>
                    {task.subtitle && (
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {task.subtitle}
                      </div>
                    )}
                  </div>
                </button>
              ))
            )}
          </div>

          {algoBrief && (
            <div className="rounded-xl border border-[#7B42F6]/30 bg-[#7B42F6]/10 p-3 text-xs leading-relaxed whitespace-pre-wrap">
              <div className="font-bold text-[#7B42F6] dark:text-purple-300 mb-1 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                تحلیل روز الگوریتم
              </div>
              {algoBrief}
            </div>
          )}
        </div>

        {/* Algorithm Rules Reference */}
        <div className="lg:col-span-5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-4 space-y-3">
          <h3 className="text-base font-bold">قواعد طلایی الگوریتم اینستاگرام</h3>
          <div className="space-y-2.5">
            {ALGORITHM_PILLARS.map((p, idx) => (
              <div
                key={p.name}
                className="rounded-xl border border-black/10 dark:border-white/10 p-3 space-y-1"
              >
                <div className="text-xs font-bold text-[#FF3E6C]">
                  ۰{idx + 1}. {p.name}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{p.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
