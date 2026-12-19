import React, { useState } from 'react';
import {
  Bot,
  BookmarkCheck,
  Copy,
  MessageSquareReply,
  Plus,
  Send,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  Wand2,
} from 'lucide-react';
import { apiUrl } from '../lib/api';
import type {
  AgentCouncilResult,
  AutoReplyRule,
  SavedIdea,
  SocialPlatform,
  StorySlideDraft,
} from '../types';

const PLATFORM_OPTIONS: { id: SocialPlatform; label: string }[] = [
  { id: 'instagram', label: 'اینستاگرام' },
  { id: 'eitaa', label: 'ایتا' },
  { id: 'rubika', label: 'روبیکا' },
  { id: 'bale', label: 'بله' },
];

interface AgentsHubProps {
  niche: string;
  instagramHandle: string;
  eitaaHandle?: string;
  rubikaHandle?: string;
  baleHandle?: string;
  savedIdeas: SavedIdea[];
  autoReplyRules: AutoReplyRule[];
  onSaveIdea: (idea: {
    kind: SavedIdea['kind'];
    title: string;
    content: string;
    sourceAgent: string;
  }) => Promise<void>;
  onDeleteIdea: (id: string) => Promise<void>;
  onAddAutoReplyRule: (rule: {
    triggerType: 'dm' | 'comment';
    keyword: string;
    replyTemplate: string;
    tone: 'friendly' | 'sales' | 'professional';
    autoSendEnabled: boolean;
  }) => Promise<void>;
  onToggleAutoReply: (rule: AutoReplyRule) => Promise<void>;
  onDeleteAutoReply: (id: string) => Promise<void>;
  onSendSlidesToStoryStudio: (slides: StorySlideDraft[]) => void;
  onAddTasksFromCouncil: (
    tasks: { title: string; subtitle: string; category: string }[],
  ) => Promise<void>;
  onToast: (msg: string) => void;
}

const DEPARTMENTS = [
  { index: '01', name: 'مدیرکل رشد', role: 'اولویت اول و برنامه امروز', goal: 'بهترین برنامه عملی امروز برای رشد و فروش پیج من چیه؟' },
  { index: '02', name: 'آنالیزور پیج', role: 'عیب‌یابی بایو و قلاب', goal: 'بیو و ویترین پیج من را نقد کن و ۳ اصلاح فوری فروش بده' },
  { index: '03', name: 'شکارچی ترند', role: 'ایده‌های داغ بین‌حوزه‌ای', goal: '۵ ایده ترند و وایرال متناسب با محصول من پیشنهاد بده' },
  { index: '04', name: 'مربی الگوریتم', role: 'واچ‌تایم و جذب مخاطب', goal: 'ایده ریلز وایرال بر اساس الگوریتم برای جذب فالوور واقعی بده' },
  { index: '05', name: 'طراح استوری', role: 'اسلایدهای فروش استوری‌فونت', goal: 'سناریوی ۳ اسلاید استوری فروش قدرتمند با دعوت به دایرکت بنویس' },
  { index: '06', name: 'ادمین دایرکت', role: 'تبدیل پیام به سفارش قطعی', goal: 'پاسخ‌های حرفه‌ای فروش برای تبدیل دایرکت و کامنت به خرید بنویس' },
];

export const AgentsHub: React.FC<AgentsHubProps> = ({
  niche,
  instagramHandle,
  eitaaHandle = '',
  rubikaHandle = '',
  baleHandle = '',
  savedIdeas,
  autoReplyRules,
  onSaveIdea,
  onDeleteIdea,
  onAddAutoReplyRule,
  onToggleAutoReply,
  onDeleteAutoReply,
  onSendSlidesToStoryStudio,
  onAddTasksFromCouncil,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<'council' | 'creator' | 'admin_dm'>('council');
  const [targetPlatform, setTargetPlatform] = useState<SocialPlatform>('instagram');

  const activeHandle =
    targetPlatform === 'eitaa'
      ? eitaaHandle
      : targetPlatform === 'rubika'
        ? rubikaHandle
        : targetPlatform === 'bale'
          ? baleHandle
          : instagramHandle;

  // Council state
  const [goal, setGoal] = useState('');
  const [councilLoading, setCouncilLoading] = useState(false);
  const [councilResult, setCouncilResult] = useState<AgentCouncilResult | null>(null);

  // Fast creator state
  const [mode, setMode] = useState<
    'story' | 'reel' | 'caption' | 'hashtags' | 'trends_radar' | 'chat'
  >('story');
  const [creatorPrompt, setCreatorPrompt] = useState('');
  const [creatorOutput, setCreatorOutput] = useState('');
  const [creatorLoading, setCreatorLoading] = useState(false);

  // DM/Comment Admin state
  const [incomingMsg, setIncomingMsg] = useState('');
  const [replyTone, setReplyTone] = useState<'friendly' | 'sales' | 'professional'>('sales');
  const [generatedReply, setGeneratedReply] = useState('');
  const [replyLoading, setReplyLoading] = useState(false);
  const [ruleType, setRuleType] = useState<'dm' | 'comment'>('comment');
  const [ruleKeyword, setRuleKeyword] = useState('');
  const [ruleTemplate, setRuleTemplate] = useState('');

  const runCouncil = async (customGoal?: string) => {
    const activeGoal = (customGoal ?? goal).trim();
    if (!activeGoal && !niche) {
      onToast('هدف امروز یا موضوع پیج/کانال را وارد کنید.');
      return;
    }
    setCouncilLoading(true);
    try {
      const res = await fetch(apiUrl('/api/agents/council'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal: activeGoal || 'افزایش بازدید و فروش محصول در پیج/کانال',
          handle: activeHandle,
          niche,
          platform: targetPlatform,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'خطا در جلسه تیم ایجنت‌ها');
      }
      setCouncilResult(data as AgentCouncilResult);
      onToast('جلسه هم‌فکری ۶ ایجنت با موفقیت انجام شد.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'خطا در ارتباط با سرور');
    } finally {
      setCouncilLoading(false);
    }
  };

  const runSingleAgent = async () => {
    setCreatorLoading(true);
    try {
      const res = await fetch(apiUrl('/api/agents/create'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          niche,
          handle: activeHandle,
          platform: targetPlatform,
          prompt: creatorPrompt,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'خطا در تولید محتوا');
      }
      setCreatorOutput(data.text || '');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'خطا در تولید محتوا');
    } finally {
      setCreatorLoading(false);
    }
  };

  const generateSmartDmReply = async () => {
    if (!incomingMsg.trim()) {
      onToast('متن کامنت یا دایرکت مشتری را وارد کنید.');
      return;
    }
    setReplyLoading(true);
    try {
      const res = await fetch(apiUrl('/api/agents/create'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'dm_reply',
          niche,
          handle: activeHandle,
          platform: targetPlatform,
          tone: replyTone,
          prompt: incomingMsg,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'خطا در ساخت پاسخ');
      }
      setGeneratedReply(data.text || '');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'خطا در ساخت پاسخ');
    } finally {
      setReplyLoading(false);
    }
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleKeyword.trim() || !ruleTemplate.trim()) {
      onToast('کلمه کلیدی و متن پاسخ آماده را بنویسید.');
      return;
    }
    await onAddAutoReplyRule({
      triggerType: ruleType,
      keyword: ruleKeyword.trim(),
      replyTemplate: ruleTemplate.trim(),
      tone: replyTone,
      autoSendEnabled: true,
    });
    setRuleKeyword('');
    setRuleTemplate('');
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast('متن کپی شد.');
    } catch {
      onToast('کپی انجام نشد.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Target Platform Selector */}
      <div className="surface-card flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3">
        <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
          پلتفرم هدف تولید محتوا و فروش:
        </span>
        <div className="flex flex-wrap gap-1.5">
          {PLATFORM_OPTIONS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setTargetPlatform(p.id)}
              className={`btn-tactile px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                targetPlatform === p.id
                  ? 'bg-[#7B42F6] text-white'
                  : 'surface-recessed text-slate-600 dark:text-slate-300'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl surface-recessed">
        {[
          { id: 'council', label: 'تیم ۶ ایجنت', icon: Users },
          { id: 'creator', label: 'تولید و شکار ایده', icon: TrendingUp },
          { id: 'admin_dm', label: 'ادمین دایرکت و کامنت', icon: MessageSquareReply },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as typeof subTab)}
              className={`btn-tactile flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer min-h-[42px] ${
                subTab === t.id
                  ? 'bg-[#FF3E6C] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{t.label}</span>
            </button>
          );
        })}
      </div>

      {subTab === 'council' && (
        <div className="space-y-5">
          {/* Department Overview */}
          <div className="surface-card rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-black">اتاق فرمان ۶ ایجنت رشد و فروش</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  هر ایجنت مسئول یک دپارتمان است و قبل از پیشنهاد نهایی با بقیه همکارانش مشورت می‌کند.
                </p>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {PLATFORM_OPTIONS.find((p) => p.id === targetPlatform)?.label} ·{' '}
                {activeHandle ? `@${activeHandle}` : 'بدون آیدی'} · {niche || 'حوزه عمومی'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {DEPARTMENTS.map((d) => (
                <button
                  key={d.name}
                  type="button"
                  onClick={() => {
                    setGoal(d.goal);
                    void runCouncil(d.goal);
                  }}
                  className="btn-tactile text-right rounded-xl surface-recessed p-3 hover:border-[#FF3E6C]/60 cursor-pointer space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400">
                    <span>{d.index}</span>
                    <Bot className="w-3.5 h-3.5 text-[#FF3E6C] shrink-0" />
                  </div>
                  <div className="text-xs font-extrabold truncate">{d.name}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug line-clamp-2">
                    {d.role}
                  </div>
                </button>
              ))}
            </div>

            <div className="space-y-2.5">
              <textarea
                rows={2}
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="هدف امروز چیه؟ مثلاً: می‌خوام برای فروش محصول جدیدم ۳ استوری بفروش و یک ریلز وایرال بسازم"
                className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] p-3 text-sm resize-none focus:outline-none focus:border-[#FF3E6C]"
              />
              <div className="flex flex-wrap gap-2">
                {[
                  'افزایش فروش از استوری امروز',
                  'ایده ریلز وایرال بر اساس الگوریتم',
                  'جذب فالوور واقعی و هدفمند',
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => {
                      setGoal(q);
                      void runCouncil(q);
                    }}
                    className="px-3 py-1.5 rounded-xl border border-black/10 dark:border-white/10 text-xs hover:border-[#FF3E6C] cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={councilLoading}
                onClick={() => void runCouncil()}
                className="btn-primary w-full py-3.5 px-4 rounded-xl text-sm font-bold disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2 min-h-[48px]"
              >
                <Sparkles className="w-4 h-4" />
                {councilLoading
                  ? 'ایجنت‌ها در حال مشورت و تدوین برنامه هستند...'
                  : 'تشکیل جلسه تیم ایجنت‌ها و ساخت برنامه رشد'}
              </button>
            </div>
          </div>

          {councilResult && (
            <div className="space-y-4">
              {/* Executive Verdict */}
              <div className="rounded-2xl border border-[#FF3E6C]/30 bg-white dark:bg-[#141824] p-4 space-y-3">
                <div className="text-xs font-bold text-[#FF3E6C]">
                  جمع‌بندی مدیرکل رشد پس از مشورت تیم
                </div>
                <p className="text-sm font-semibold leading-relaxed">
                  {councilResult.priorityActionToday}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {councilResult.councilDebateSummary}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {councilResult.readyStorySlides?.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onSendSlidesToStoryStudio(councilResult.readyStorySlides)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF3E6C] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      ارسال اسلایدهای آماده به استودیوی استوری
                    </button>
                  )}
                  {councilResult.dailyAlgorithmTasks?.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void onAddTasksFromCouncil(councilResult.dailyAlgorithmTasks)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#7B42F6] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      افزودن تمرین‌ها به برنامه امروز
                    </button>
                  )}
                </div>
              </div>

              {/* Individual Agent Reports */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {councilResult.agents?.map((ag, idx) => (
                  <div
                    key={ag.id || idx}
                    className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-[#FF3E6C]">{ag.name}</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">{ag.role}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {ag.verdict}
                    </p>
                    <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.04] p-2.5 text-xs leading-relaxed">
                      {ag.deliverable}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'creator' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-4 space-y-4">
            <h3 className="text-base font-bold">شکارچی ایده و تولید محتوای تخصصی</h3>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'story', label: 'سناریوی استوری' },
                  { id: 'reel', label: 'ریلز وایرال' },
                  { id: 'caption', label: 'کپشن حرفه‌ای' },
                  { id: 'hashtags', label: 'سئو و هشتگ' },
                  { id: 'trends_radar', label: 'رادار ترند حوزه‌ها' },
                  { id: 'chat', label: 'مشورت آزاد با ایجنت' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    mode === m.id
                      ? 'bg-[#FF3E6C] text-white'
                      : 'border border-black/10 dark:border-white/15 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <textarea
              rows={3}
              value={creatorPrompt}
              onChange={(e) => setCreatorPrompt(e.target.value)}
              placeholder="موضوع یا سوژه مورد نظرتان را بنویسید (اختیاری — اگر خالی بگذارید بر اساس حوزه پیج می‌سازد)"
              className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] p-3 text-sm resize-none focus:outline-none focus:border-[#FF3E6C]"
            />

            <button
              type="button"
              disabled={creatorLoading}
              onClick={() => void runSingleAgent()}
              className="w-full py-2.5 px-4 rounded-xl bg-[#FF3E6C] text-white text-sm font-semibold hover:opacity-90 transition disabled:opacity-60 cursor-pointer"
            >
              {creatorLoading ? 'در حال نگارش توسط ایجنت...' : 'تولید محتوای اختصاصی'}
            </button>

            {creatorOutput && (
              <div className="rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.03] p-4 space-y-3">
                <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">
                  {creatorOutput}
                </pre>
                <div className="flex flex-wrap gap-2 pt-2 border-t border-black/10 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => void copyText(creatorOutput)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/15 text-xs font-semibold cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    کپی
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void onSaveIdea({
                        kind: mode === 'reel' ? 'reel' : mode === 'caption' ? 'caption' : mode === 'hashtags' ? 'hashtags' : 'story',
                        title: `${mode === 'trends_radar' ? 'ترند' : 'محتوا'} · ${niche || 'پیج'}`,
                        content: creatorOutput,
                        sourceAgent: mode === 'trends_radar' ? 'شکارچی ترند' : 'ایجنت تولید محتوا',
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#7B42F6] text-white text-xs font-semibold cursor-pointer"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    ذخیره در بانک ایده‌ها
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSendSlidesToStoryStudio([
                        {
                          headline: creatorOutput.split('\n')[0]?.slice(0, 60) || 'ایده جدید',
                          body: creatorOutput.slice(0, 220),
                          cta: 'نظرت چیه؟ دایرکت بده',
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FF3E6C] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    طراحی در استوری‌ساز
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Saved Ideas Library */}
          <div className="lg:col-span-5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">بانک ایده‌های ذخیره‌شده</h3>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {savedIdeas.length} مورد
              </span>
            </div>
            {savedIdeas.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                هنوز ایده‌ای ذخیره نشده است. پس از تولید محتوا روی دکمه ذخیره بزنید.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {savedIdeas.map((idea) => (
                  <div
                    key={idea.id}
                    className="rounded-xl border border-black/10 dark:border-white/10 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold truncate">{idea.title}</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                        {idea.sourceAgent}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                      {idea.content}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void copyText(idea.content)}
                        className="text-[11px] text-[#FF3E6C] font-semibold cursor-pointer"
                      >
                        کپی متن
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteIdea(idea.id)}
                        className="text-[11px] text-rose-500 font-semibold cursor-pointer mr-auto"
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'admin_dm' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Smart instant reply assistant */}
          <div className="lg:col-span-6 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-4 space-y-3">
            <h3 className="text-base font-bold">دستیار هوشمند پاسخ به کامنت و دایرکت</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              متن دایرکت یا کامنت مخاطب را وارد کنید تا ایجنت ادمین بهترین پاسخ متقاعدکننده را آماده کند.
            </p>
            <div className="flex gap-1.5">
              {(
                [
                  { id: 'sales', label: 'فروش و جذب' },
                  { id: 'friendly', label: 'صمیمی' },
                  { id: 'professional', label: 'رسمی و محترمانه' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setReplyTone(t.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                    replyTone === t.id
                      ? 'bg-[#FF3E6C] text-white'
                      : 'border border-black/10 dark:border-white/15'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={incomingMsg}
              onChange={(e) => setIncomingMsg(e.target.value)}
              placeholder="مثال: قیمت این محصول چنده؟ چطور می‌تونم سفارش بدم؟"
              className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] p-3 text-sm resize-none"
            />
            <button
              type="button"
              disabled={replyLoading}
              onClick={() => void generateSmartDmReply()}
              className="w-full py-2.5 px-4 rounded-xl bg-[#7B42F6] text-white text-sm font-semibold cursor-pointer flex items-center justify-center gap-2"
            >
              <Send className="w-4 h-4" />
              {replyLoading ? 'در حال نوشتن پاسخ...' : 'ساخت پاسخ آماده با ایجنت ادمین'}
            </button>
            {generatedReply && (
              <div className="rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] p-3 space-y-2">
                <p className="text-sm leading-relaxed whitespace-pre-wrap">{generatedReply}</p>
                <button
                  type="button"
                  onClick={() => void copyText(generatedReply)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF3E6C] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  کپی پاسخ
                </button>
              </div>
            )}
          </div>

          {/* Prepared keyword auto-reply rules */}
          <div className="lg:col-span-6 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-4 space-y-4">
            <div>
              <h3 className="text-base font-bold">پاسخ‌های خودکار آماده (کلمه کلیدی)</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                پاسخ‌های آماده برای کلمات کلیدی پرکاربرد مشتریان را اینجا ذخیره کنید تا همیشه سریع کپی و ارسال شوند.
              </p>
            </div>

            <form onSubmit={(e) => void handleCreateRule(e)} className="space-y-2.5">
              <div className="flex gap-2">
                <select
                  value={ruleType}
                  onChange={(e) => setRuleType(e.target.value as 'dm' | 'comment')}
                  className="rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-[#1B2030] px-3 py-2 text-xs"
                >
                  <option value="comment">کامنت</option>
                  <option value="dm">دایرکت</option>
                </select>
                <input
                  type="text"
                  value={ruleKeyword}
                  onChange={(e) => setRuleKeyword(e.target.value)}
                  placeholder="کلمه کلیدی (مثلاً: قیمت، شروع، لینک)"
                  className="flex-1 rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-3 py-2 text-xs"
                />
              </div>
              <textarea
                rows={2}
                value={ruleTemplate}
                onChange={(e) => setRuleTemplate(e.target.value)}
                placeholder="متن پاسخ آماده وقتی کاربر این کلمه را نوشت..."
                className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] p-2.5 text-xs resize-none"
              />
              <button
                type="submit"
                className="w-full py-2 px-4 rounded-xl bg-[#FF3E6C] text-white text-xs font-semibold cursor-pointer"
              >
                ذخیره پاسخ آماده در لیست ادمین
              </button>
            </form>

            <div className="space-y-2 max-h-[260px] overflow-y-auto">
              {autoReplyRules.map((rule) => (
                <div
                  key={rule.id}
                  className="rounded-xl border border-black/10 dark:border-white/10 p-3 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs font-bold">
                      {rule.triggerType === 'comment' ? 'کامنت' : 'دایرکت'} · کلمه «{rule.keyword}»
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 break-words">
                      {rule.replyTemplate}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void onToggleAutoReply(rule)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                        rule.autoSendEnabled
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : 'bg-slate-500/15 text-slate-400'
                      }`}
                    >
                      {rule.autoSendEnabled ? 'فعال' : 'متوقف'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteAutoReply(rule.id)}
                      className="p-1.5 text-rose-500 hover:bg-rose-500/10 rounded-lg cursor-pointer"
                      aria-label="حذف قانون"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
