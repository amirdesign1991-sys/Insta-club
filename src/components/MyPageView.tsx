import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Instagram,
  Link2,
  MessageCircle,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  ShoppingBag,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { apiUrl } from '../lib/api';
import type {
  AppTab,
  ConnectedPage,
  DmThread,
  LiveMetaConversation,
  LiveMetaPage,
  MetaStatus,
  PageSnapshot,
  SavedIdea,
  ScheduledStory,
  SocialPlatform,
  TopVideoBlueprint,
  UserProfile,
  VideoStylePreset,
} from '../types';

interface MyPageViewProps {
  profile: UserProfile | null;
  savedPages: ConnectedPage[];
  pageHistory?: PageSnapshot[];
  dmThreads: DmThread[];
  scheduledStories: ScheduledStory[];
  savedIdeas: SavedIdea[];
  metaStatus: MetaStatus | null;
  onRefreshPage: (
    handleOrUrl: string,
    niche: string,
    manualBio: string,
    platform: SocialPlatform,
  ) => Promise<void>;
  onAddDmThread: (payload: {
    platform: SocialPlatform;
    customerName: string;
    customerHandle: string;
    lastMessage: string;
  }) => Promise<void>;
  onUpdateDmThread: (
    thread: DmThread,
    patch: Partial<Pick<DmThread, 'aiSuggestedReply' | 'status'>>,
  ) => Promise<void>;
  onDeleteDmThread: (id: string) => Promise<void>;
  onNavigate: (tab: AppTab) => void;
  onApplyVideoPreset?: (preset: VideoStylePreset) => void;
  onToast: (msg: string) => void;
}

const PLATFORM_LABELS: Record<SocialPlatform, string> = {
  instagram: 'اینستاگرام',
  eitaa: 'ایتا',
  rubika: 'روبیکا',
  bale: 'بله',
};

function getExternalPageUrl(platform: SocialPlatform, handle: string): string {
  const clean = encodeURIComponent(handle.replace(/^@+/, ''));
  if (platform === 'eitaa') return `https://eitaa.com/${clean}`;
  if (platform === 'rubika') return `https://rubika.ir/${clean}`;
  if (platform === 'bale') return `https://ble.ir/${clean}`;
  return `https://www.instagram.com/${clean}/`;
}

function getExternalInboxUrl(platform: SocialPlatform, handle: string): string {
  const clean = encodeURIComponent(handle.replace(/^@+/, ''));
  if (platform === 'eitaa') return `https://eitaa.com/${clean}`;
  if (platform === 'rubika') return `https://rubika.ir/${clean}`;
  if (platform === 'bale') return `https://ble.ir/${clean}`;
  return 'https://www.instagram.com/direct/inbox/';
}

export const MyPageView: React.FC<MyPageViewProps> = ({
  profile,
  savedPages,
  pageHistory = [],
  dmThreads,
  scheduledStories,
  savedIdeas,
  metaStatus,
  onRefreshPage,
  onAddDmThread,
  onUpdateDmThread,
  onDeleteDmThread,
  onNavigate,
  onApplyVideoPreset,
  onToast,
}) => {
  const availablePlatforms: SocialPlatform[] = (['instagram', 'eitaa', 'rubika', 'bale'] as SocialPlatform[]).filter(
    (p) => {
      if (savedPages.some((sp) => sp.platform === p)) return true;
      if (!profile) return false;
      if (p === 'instagram') return Boolean(profile.instagramHandle);
      if (p === 'eitaa') return Boolean(profile.eitaaHandle);
      if (p === 'rubika') return Boolean(profile.rubikaHandle);
      return Boolean(profile.baleHandle);
    },
  );

  const [selectedPlatform, setSelectedPlatform] = useState<SocialPlatform>(
    availablePlatforms[0] || 'instagram',
  );
  const [refreshing, setRefreshing] = useState(false);

  // Meta live Page & DMs (when OAuth connected)
  const [liveMetaPage, setLiveMetaPage] = useState<LiveMetaPage | null>(null);
  const [liveMetaDms, setLiveMetaDms] = useState<LiveMetaConversation[]>([]);
  const [metaDmConnected, setMetaDmConnected] = useState(false);
  const [chartMetric, setChartMetric] = useState<'followers' | 'reachScore'>('followers');

  // Top-video pattern analyzer state
  const [bpHandle, setBpHandle] = useState('');
  const [bpNotes, setBpNotes] = useState('');
  const [bpLoading, setBpLoading] = useState(false);
  const [blueprint, setBlueprint] = useState<TopVideoBlueprint | null>(null);
  const [selectedConvId, setSelectedConvId] = useState<string>('');
  const [liveReplyText, setLiveReplyText] = useState('');
  const [sendingLiveReply, setSendingLiveReply] = useState(false);
  const [loadingLiveMeta, setLoadingLiveMeta] = useState(false);

  // Saved Customer DM CRM state
  const [dmFilter, setDmFilter] = useState<'all' | 'unread' | 'replied' | 'order_won'>('all');
  const [customerName, setCustomerName] = useState('');
  const [customerHandle, setCustomerHandle] = useState('');
  const [customerMessage, setCustomerMessage] = useState('');
  const [addingDm, setAddingDm] = useState(false);
  const [generatingId, setGeneratingId] = useState<string | null>(null);

  useEffect(() => {
    if (availablePlatforms.length > 0 && !availablePlatforms.includes(selectedPlatform)) {
      setSelectedPlatform(availablePlatforms[0]);
    }
  }, [availablePlatforms, selectedPlatform]);

  const fetchMetaLiveState = async () => {
    setLoadingLiveMeta(true);
    try {
      const [pageRes, dmsRes] = await Promise.all([
        fetch(apiUrl('/api/meta/page')),
        fetch(apiUrl('/api/meta/dms')),
      ]);
      if (pageRes.ok) {
        const pJson = (await pageRes.json()) as LiveMetaPage;
        setLiveMetaPage(pJson);
      }
      if (dmsRes.ok) {
        const dJson = (await dmsRes.json()) as {
          connected: boolean;
          conversations?: LiveMetaConversation[];
        };
        setMetaDmConnected(Boolean(dJson.connected));
        setLiveMetaDms(dJson.conversations || []);
        if (dJson.conversations?.length && !selectedConvId) {
          setSelectedConvId(dJson.conversations[0].id);
        }
      }
    } catch {
      // Ignore transient offline errors
    } finally {
      setLoadingLiveMeta(false);
    }
  };

  useEffect(() => {
    void fetchMetaLiveState();
  }, []);

  const savedPage = savedPages.find((p) => p.platform === selectedPlatform);
  const fallbackHandle =
    selectedPlatform === 'eitaa'
      ? profile?.eitaaHandle || ''
      : selectedPlatform === 'rubika'
        ? profile?.rubikaHandle || ''
        : selectedPlatform === 'bale'
          ? profile?.baleHandle || ''
          : profile?.instagramHandle || '';

  const activeHandle = savedPage?.handle || fallbackHandle;
  const activeBio =
    (selectedPlatform === 'instagram' && liveMetaPage?.igAccount?.biography) ||
    savedPage?.bio ||
    profile?.instagramStats?.bio ||
    '';
  const activeAvatar =
    (selectedPlatform === 'instagram' && liveMetaPage?.igAccount?.profile_picture_url) ||
    savedPage?.avatarUrl ||
    '';
  const activeFollowers =
    (selectedPlatform === 'instagram' ? liveMetaPage?.igAccount?.followers_count : undefined) ??
    savedPage?.followers ??
    profile?.instagramStats?.followers ??
    0;
  const activeFollowing =
    (selectedPlatform === 'instagram' ? liveMetaPage?.igAccount?.follows_count : undefined) ??
    savedPage?.following ??
    profile?.instagramStats?.following ??
    0;
  const activePostsCount =
    (selectedPlatform === 'instagram' ? liveMetaPage?.igAccount?.media_count : undefined) ??
    savedPage?.postsCount ??
    profile?.instagramStats?.postsCount ??
    0;
  const activeReachScore = savedPage?.reachScore ?? profile?.instagramStats?.reachScore ?? 0;

  const handleSyncNow = async () => {
    if (!activeHandle) {
      onNavigate('home');
      return;
    }
    setRefreshing(true);
    try {
      await onRefreshPage(
        activeHandle,
        savedPage?.niche || profile?.niche || '',
        activeBio,
        selectedPlatform,
      );
      if (selectedPlatform === 'instagram') {
        await fetchMetaLiveState();
      }
    } finally {
      setRefreshing(false);
    }
  };

  const handleCreateDmThread = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerMessage.trim()) {
      onToast('نام مشتری و متن پیام را وارد کنید.');
      return;
    }
    setAddingDm(true);
    try {
      await onAddDmThread({
        platform: selectedPlatform,
        customerName: customerName.trim(),
        customerHandle: customerHandle.trim().replace(/^@+/, ''),
        lastMessage: customerMessage.trim(),
      });
      setCustomerName('');
      setCustomerHandle('');
      setCustomerMessage('');
    } finally {
      setAddingDm(false);
    }
  };

  const handleGenerateReplyForThread = async (thread: DmThread) => {
    setGeneratingId(thread.id);
    try {
      const res = await fetch(apiUrl('/api/agents/create'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'dm_reply',
          platform: thread.platform,
          niche: savedPage?.niche || profile?.niche || '',
          handle: activeHandle,
          tone: 'sales',
          prompt: `پیام مشتری (${thread.customerName}): ${thread.lastMessage}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'خطا در تولید پاسخ');
      await onUpdateDmThread(thread, {
        aiSuggestedReply: String(data.text || '').slice(0, 1200),
      });
      onToast('پاسخ پیشنهادی فروش آماده شد.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'خطا در تولید پاسخ');
    } finally {
      setGeneratingId(null);
    }
  };

  const handleSendLiveMetaReply = async (conv: LiveMetaConversation) => {
    if (!liveReplyText.trim() || !conv.participantId) return;
    setSendingLiveReply(true);
    try {
      const res = await fetch(apiUrl('/api/meta/dms/reply'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientId: conv.participantId,
          text: liveReplyText.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ارسال پیام ناموفق بود');
      setLiveReplyText('');
      onToast('پاسخ مستقیم در دایرکت اینستاگرام ارسال شد.');
      await fetchMetaLiveState();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'خطا در ارسال دایرکت');
    } finally {
      setSendingLiveReply(false);
    }
  };

  const handleDraftLiveAiReply = async (conv: LiveMetaConversation) => {
    const latestMsg = conv.messages[0]?.text || '';
    if (!latestMsg) return;
    setSendingLiveReply(true);
    try {
      const res = await fetch(apiUrl('/api/agents/create'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'dm_reply',
          platform: 'instagram',
          niche: savedPage?.niche || profile?.niche || '',
          handle: activeHandle,
          tone: 'sales',
          prompt: `پیام مشتری @${conv.participantName}: ${latestMsg}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'خطا در ساخت پاسخ');
      setLiveReplyText(String(data.text || ''));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'خطا در ساخت پاسخ');
    } finally {
      setSendingLiveReply(false);
    }
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast('متن پاسخ کپی شد.');
    } catch {
      onToast('کپی انجام نشد.');
    }
  };

  const filteredThreads = dmThreads.filter((t) => {
    if (dmFilter !== 'all' && t.status !== dmFilter) return false;
    return true;
  });

  const activeLiveConv = liveMetaDms.find((c) => c.id === selectedConvId) || liveMetaDms[0];

  if (!activeHandle) {
    return (
      <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-8 text-center space-y-4">
        <Instagram className="w-10 h-10 text-[#FF3E6C] mx-auto" />
        <h2 className="text-lg font-bold">هنوز پیج یا کانال فروشی ذخیره نکرده‌اید</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
          فقط یک بار پیج اینستاگرام یا کانال ایتا، روبیکا و بله خود را در صفحه خانه متصل کنید تا برای
          همیشه در حساب شما ذخیره بماند و همین‌جا پیج و دایرکت‌ها را مدیریت کنید.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF3E6C] text-white text-xs font-bold cursor-pointer"
        >
          <Link2 className="w-4 h-4" />
          اتصال یک‌باره پیج/کانال من
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Saved Platform Switcher */}
      {availablePlatforms.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-2">
          {availablePlatforms.map((plat) => (
            <button
              key={plat}
              type="button"
              onClick={() => setSelectedPlatform(plat)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                selectedPlatform === plat
                  ? 'bg-[#FF3E6C] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              {PLATFORM_LABELS[plat]}
            </button>
          ))}
        </div>
      )}

      {/* Saved Page Profile Viewer */}
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {activeAvatar ? (
              <img
                src={activeAvatar}
                alt={activeHandle}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-2xl object-cover ring-2 ring-[#FF3E6C]/35 shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#FF3E6C] to-[#7B42F6] text-white flex items-center justify-center text-xl font-black shrink-0 shadow-lg shadow-[#FF3E6C]/25">
                {activeHandle.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <h1 className="text-xl font-black truncate tracking-tight" dir="ltr">
                  @{activeHandle}
                </h1>
                <span className="text-slate-500 dark:text-slate-400">
                  {PLATFORM_LABELS[selectedPlatform]}
                </span>
                {profile?.planTier === 'pro' && (
                  <span className="text-[#FF3E6C] font-bold">· Pro فعال</span>
                )}
              </div>
              <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {savedPage?.title && savedPage.title !== `@${activeHandle}`
                  ? savedPage.title
                  : savedPage?.niche || profile?.niche || 'فروشگاه و تولید محتوا'}
              </div>
              {activeBio && (
                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                  {activeBio}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void handleSyncNow()}
              className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl surface-recessed text-xs font-bold cursor-pointer whitespace-nowrap min-h-[42px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              بروزرسانی آمار پیج
            </button>
            <a
              href={getExternalPageUrl(selectedPlatform, activeHandle)}
              target="_blank"
              rel="noreferrer"
              className="btn-primary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap min-h-[42px]"
            >
              <span>مشاهده پیج اصلی</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Metrics Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-black/[0.06] dark:divide-white/[0.07] rounded-xl surface-recessed overflow-hidden">
          <div className="p-3.5 text-center">
            <div className="text-xl font-black tabular-nums">
              {activeFollowers > 0 ? activeFollowers.toLocaleString('fa-IR') : '—'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">دنبال‌کننده</div>
          </div>
          <div className="p-3.5 text-center border-r border-black/[0.06] dark:border-white/[0.07] sm:border-r-0">
            <div className="text-xl font-black tabular-nums">
              {activeFollowing > 0 ? activeFollowing.toLocaleString('fa-IR') : '—'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">دنبال‌شده</div>
          </div>
          <div className="p-3.5 text-center">
            <div className="text-xl font-black tabular-nums">
              {activePostsCount > 0 ? activePostsCount.toLocaleString('fa-IR') : '—'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">پست / مطلب</div>
          </div>
          <div className="p-3.5 text-center border-r border-black/[0.06] dark:border-white/[0.07] sm:border-r-0">
            <div className="text-xl font-black tabular-nums text-[#FF3E6C]">
              {activeReachScore > 0 ? `${activeReachScore}/100` : '—'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">امتیاز رشد و فروش</div>
          </div>
        </div>

        {savedPage?.summary && (
          <div className="rounded-xl bg-black/[0.02] dark:bg-white/[0.03] p-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed space-y-1">
            <div className="font-bold text-[#7B42F6]">آخرین تحلیل ذخیره‌شده پیج شما:</div>
            <p>{savedPage.summary}</p>
          </div>
        )}
      </section>

      {/* Daily Growth History Chart (SVG, zero external deps) */}
      {(() => {
        const series = [...pageHistory]
          .filter((h) => h.platform === selectedPlatform)
          .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
        if (series.length === 0) return null;
        const values = series.map((s) =>
          chartMetric === 'followers' ? s.followers : s.reachScore,
        );
        const latest = values[values.length - 1] ?? 0;
        const prev = values.length >= 2 ? values[values.length - 2] : latest;
        const delta = latest - prev;
        const minV = Math.min(...values);
        const maxV = Math.max(...values);
        const span = Math.max(1, maxV - minV);
        const w = 520;
        const h = 120;
        const padX = 16;
        const padY = 16;
        const points = series.map((s, idx) => {
          const val = chartMetric === 'followers' ? s.followers : s.reachScore;
          const x =
            series.length === 1
              ? w / 2
              : padX + (idx / (series.length - 1)) * (w - padX * 2);
          const y = h - padY - ((val - minV) / span) * (h - padY * 2);
          return { x, y, val, dateKey: s.dateKey };
        });
        const linePath = points
          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
          .join(' ');
        const areaPath =
          points.length > 1
            ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${h - padY} L ${points[0].x.toFixed(1)} ${h - padY} Z`
            : '';

        return (
          <section className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h2 className="text-base font-bold">نمودار تاریخچه رشد روزانه پیج</h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {series.length} اسنپ‌شات ثبت‌شده
                  {series.length >= 2 && (
                    <span
                      className={`mr-2 font-bold ${
                        delta > 0
                          ? 'text-emerald-500'
                          : delta < 0
                            ? 'text-rose-500'
                            : 'text-slate-400'
                      }`}
                    >
                      ({delta > 0 ? `+${delta.toLocaleString('fa-IR')}` : delta.toLocaleString('fa-IR')}{' '}
                      نسبت به قبل)
                    </span>
                  )}
                </p>
              </div>
              <div className="surface-recessed p-1 rounded-xl flex gap-1 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setChartMetric('followers')}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                    chartMetric === 'followers' ? 'bg-[#FF3E6C] text-white' : 'text-slate-500'
                  }`}
                >
                  دنبال‌کننده
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric('reachScore')}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                    chartMetric === 'reachScore' ? 'bg-[#7B42F6] text-white' : 'text-slate-500'
                  }`}
                >
                  امتیاز رشد
                </button>
              </div>
            </div>

            <div className="rounded-xl surface-recessed p-3">
              <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-32 overflow-visible">
                <defs>
                  <linearGradient id="growthGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={chartMetric === 'followers' ? '#FF3E6C' : '#7B42F6'} stopOpacity="0.35" />
                    <stop offset="100%" stopColor={chartMetric === 'followers' ? '#FF3E6C' : '#7B42F6'} stopOpacity="0" />
                  </linearGradient>
                </defs>
                {areaPath && <path d={areaPath} fill="url(#growthGrad)" />}
                {points.length > 1 && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke={chartMetric === 'followers' ? '#FF3E6C' : '#7B42F6'}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                {points.map((p) => (
                  <circle
                    key={p.dateKey}
                    cx={p.x}
                    cy={p.y}
                    r="4"
                    fill={chartMetric === 'followers' ? '#FF3E6C' : '#7B42F6'}
                  />
                ))}
              </svg>
              <div className="flex justify-between text-[10px] text-slate-400 tabular-nums mt-1 px-1" dir="ltr">
                <span>{series[0]?.dateKey}</span>
                {series.length > 1 && <span>{series[series.length - 1]?.dateKey}</span>}
              </div>
            </div>

            {series.length === 1 && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                هر روز با زدن دکمه «بروزرسانی آمار پیج»، یک نقطه جدید روی نمودار ثبت می‌شود تا روند رشد هفتگی و ماهانه پیجتان مشخص شود.
              </p>
            )}
          </section>
        );
      })()}

      {/* Top-Video Pattern Analyzer (Analyze best videos & clone style into VideoStudio) */}
      <section className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FF3E6C]" />
              <span>آنالیز و الگوبرداری از بهترین ویدیوهای پیج</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              آیدی پیج خود یا رقیب و توضیح کوتاه بهترین ویدیو را بنویسید تا فرمول قلاب، نور/RGB، زیرنویس و ۳ سناریوی آماده ۱۵ تا ۲۵ ثانیه‌ای ساخته شود.
            </p>
          </div>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const targetHandle = (bpHandle || activeHandle || '').trim();
            const nicheVal = (savedPage?.niche || profile?.niche || '').trim();
            if (!targetHandle && !nicheVal && !bpNotes.trim()) {
              onToast('آیدی پیج یا توضیح کوتاه بهترین ویدیو را وارد کنید.');
              return;
            }
            setBpLoading(true);
            try {
              const res = await fetch(apiUrl('/api/platform/top-video-blueprint'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  handle: targetHandle,
                  platform: selectedPlatform,
                  niche: nicheVal,
                  topVideoNotes: bpNotes.trim(),
                }),
              });
              const data = (await res.json()) as TopVideoBlueprint & { error?: string };
              if (!res.ok) throw new Error(data.error || 'خطا در آنالیز بهترین ویدیوها.');
              setBlueprint(data);
              onToast('الگوی بهترین ویدیوها و ۳ سناریوی الگوبرداری آماده شد.');
            } catch (err) {
              onToast(err instanceof Error ? err.message : 'تحلیل انجام نشد.');
            } finally {
              setBpLoading(false);
            }
          }}
          className="space-y-2.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              dir="ltr"
              value={bpHandle}
              onChange={(e) => setBpHandle(e.target.value)}
              placeholder={activeHandle ? `@${activeHandle}` : '@competitor_page'}
              className="rounded-xl surface-recessed px-3 py-2.5 text-xs text-left"
            />
            <input
              type="text"
              value={bpNotes}
              onChange={(e) => setBpNotes(e.target.value)}
              placeholder="مثال: بهترین ویدیویم آنباکس ۲۰ ثانیه‌ای با نور گرم بود..."
              className="sm:col-span-2 rounded-xl surface-recessed px-3 py-2.5 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={bpLoading}
            className="btn-primary w-full sm:w-auto px-5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{bpLoading ? 'در حال جست‌وجو و الگوبرداری...' : 'استخراج الگوی بهترین ویدیوها'}</span>
          </button>
        </form>

        {blueprint && (
          <div className="space-y-4 pt-3 border-t border-black/10 dark:border-white/10">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl surface-recessed p-3 space-y-1">
                <div className="font-bold text-[#FF3E6C]">فرمول قلاب برنده</div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  {blueprint.hookFormula}
                </p>
              </div>
              <div className="rounded-xl surface-recessed p-3 space-y-1">
                <div className="font-bold text-[#7B42F6]">ریتم کات و مدت ایده‌آل</div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  مدت پیشنهادی: <strong className="tabular-nums">{blueprint.recommendedDurationSec} ثانیه</strong> · {blueprint.pacingTip}
                </p>
              </div>
              <div className="rounded-xl surface-recessed p-3 space-y-1">
                <div className="font-bold text-emerald-500">نور، RGB و استایل زیرنویس</div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  {blueprint.recommendedLighting}
                </p>
              </div>
            </div>

            {onApplyVideoPreset && (
              <button
                type="button"
                onClick={() =>
                  onApplyVideoPreset({
                    filterId: blueprint.recommendedFilterId,
                    subtitleEffect: blueprint.recommendedSubtitleEffect,
                    neonColor: blueprint.recommendedNeonColor,
                    ambientColor: blueprint.recommendedAmbientColor,
                    ambientIntensity: 24,
                    label: 'الگوی بهترین ویدیو',
                  })
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#7B42F6] text-white text-xs font-bold cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>اعمال تنظیمات نور، RGB و افکت زیرنویس در ویدیوساز</span>
              </button>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {blueprint.blueprints.map((item, idx) => (
                <div
                  key={`${item.title}_${idx}`}
                  className="rounded-xl border border-black/10 dark:border-white/10 p-3.5 space-y-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold leading-snug">{item.title}</div>
                    <span className="text-[10px] font-bold text-[#FF3E6C] shrink-0 tabular-nums">
                      {item.targetDurationSec}s
                    </span>
                  </div>
                  <div className="text-[11px] text-[#7B42F6] font-semibold">
                    قلاب: «{item.hook}»
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {item.script}
                  </p>
                  <div className="flex items-center justify-between pt-1.5 border-t border-black/5 dark:border-white/5 text-[10px] text-slate-400">
                    <span>زمان انتشار: {item.bestTime}</span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(
                          `عنوان: ${item.title}\nقلاب: ${item.hook}\nسناریو:\n${item.script}\nCTA: ${item.cta}`,
                        );
                        onToast('سناریوی الگوبرداری کپی شد.');
                      }}
                      className="inline-flex items-center gap-1 text-[#FF3E6C] font-bold cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      کپی
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {blueprint.sources.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                <span>منابع بررسی‌شده:</span>
                {blueprint.sources.map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 underline hover:text-[#FF3E6C]"
                  >
                    <span>{src.title || src.url.slice(0, 32)}</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Live Posts (if Meta OAuth active) OR Saved Story Showcase */}
      {selectedPlatform === 'instagram' &&
      liveMetaPage?.connected &&
      liveMetaPage.recentMedia &&
      liveMetaPage.recentMedia.length > 0 ? (
        <section className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">پست‌ها و ریلزهای زنده پیج شما</h2>
            <span className="text-xs text-emerald-500 font-semibold">متصل به متا</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {liveMetaPage.recentMedia.map((post) => {
              const imgUrl = post.thumbnail_url || post.media_url;
              return (
                <a
                  key={post.id}
                  href={post.permalink || getExternalPageUrl('instagram', activeHandle)}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-xl border border-black/10 dark:border-white/10 overflow-hidden group block"
                >
                  {imgUrl ? (
                    <img
                      src={imgUrl}
                      alt={post.caption?.slice(0, 40) || 'پست پیج'}
                      referrerPolicy="no-referrer"
                      className="w-full aspect-square object-cover"
                    />
                  ) : (
                    <div className="w-full aspect-square bg-[#1E2436] flex items-center justify-center text-xs text-slate-400">
                      {post.media_type || 'POST'}
                    </div>
                  )}
                  <div className="p-2.5 space-y-1">
                    <p className="text-[11px] line-clamp-2 text-slate-600 dark:text-slate-300">
                      {post.caption || 'بدون کپشن'}
                    </p>
                    <div className="text-[10px] text-slate-400 tabular-nums">
                      لایک {post.like_count ?? 0} · کامنت {post.comments_count ?? 0}
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">استوری‌ها و محتوای ذخیره‌شده این پیج</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                آخرین استوری‌های طراحی‌شده و ایده‌های ذخیره‌شده برای @{activeHandle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('story')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#7B42F6] text-white text-xs font-semibold cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5" />
              ساخت استوری جدید
            </button>
          </div>
          {scheduledStories.length === 0 && savedIdeas.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
              هنوز استوری یا ایده‌ای برای این پیج ذخیره نکرده‌اید.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
              {scheduledStories.slice(0, 5).map((st) => (
                <div
                  key={st.id}
                  className="rounded-xl border border-black/10 dark:border-white/10 overflow-hidden"
                >
                  {st.canvasDataUrl ? (
                    <img
                      src={st.canvasDataUrl}
                      alt={st.title}
                      className="w-full aspect-[9/16] object-cover"
                    />
                  ) : (
                    <div className="w-full aspect-[9/16] bg-[#1E2436] flex items-center justify-center text-xs text-slate-400">
                      استوری
                    </div>
                  )}
                  <div className="p-2 text-[11px] truncate font-semibold">{st.title}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Direct Messages Inbox (Live Meta OAuth + Persistent In-App DM Tracker) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Live Direct Connection / Direct Inbox Launcher */}
        <div className="lg:col-span-6 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-[#FF3E6C]" />
                <span>صندوق دایرکت و پیام‌های مستقیم</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {metaDmConnected
                  ? 'دایرکت‌های زنده اینستاگرام متصل است؛ پیام‌ها را بخوانید و پاسخ دهید.'
                  : 'دسترسی سریع به صندوق دایرکت واقعی و پاسخگویی هوشمند'}
              </p>
            </div>
            <button
              type="button"
              disabled={loadingLiveMeta}
              onClick={() => void fetchMetaLiveState()}
              className="p-2 rounded-xl border border-black/10 dark:border-white/15 cursor-pointer"
              title="بررسی پیام‌های جدید"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingLiveMeta ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {metaDmConnected && liveMetaDms.length > 0 && activeLiveConv ? (
            <div className="space-y-3">
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {liveMetaDms.map((conv) => (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setSelectedConvId(conv.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      activeLiveConv.id === conv.id
                        ? 'bg-[#FF3E6C] text-white'
                        : 'border border-black/10 dark:border-white/10'
                    }`}
                  >
                    @{conv.participantName}
                  </button>
                ))}
              </div>

              <div className="rounded-xl border border-black/10 dark:border-white/10 p-3 space-y-2 max-h-60 overflow-y-auto">
                {activeLiveConv.messages.map((m) => (
                  <div key={m.id} className="text-xs space-y-0.5 border-b border-black/5 dark:border-white/5 pb-1.5 last:border-0">
                    <span className="font-bold text-[#FF3E6C]">{m.fromName || 'کاربر'}: </span>
                    <span className="text-slate-700 dark:text-slate-200">{m.text}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <textarea
                  rows={2}
                  value={liveReplyText}
                  onChange={(e) => setLiveReplyText(e.target.value)}
                  placeholder="متن پاسخ به این مشتری را بنویسید یا از هوش مصنوعی کمک بگیرید..."
                  className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] p-2.5 text-xs resize-none"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={sendingLiveReply}
                    onClick={() => void handleDraftLiveAiReply(activeLiveConv)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#7B42F6] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    پیشنهاد پاسخ با هوش مصنوعی
                  </button>
                  <button
                    type="button"
                    disabled={sendingLiveReply || !liveReplyText.trim()}
                    onClick={() => void handleSendLiveMetaReply(activeLiveConv)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF3E6C] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    <Send className="w-3.5 h-3.5" />
                    ارسال مستقیم در دایرکت
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3 rounded-xl bg-black/[0.02] dark:bg-white/[0.03] p-4">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {metaStatus?.configured
                  ? 'برای نمایش و پاسخ‌دهی خودکار دایرکت‌ها داخل اپلیکیشن، اتصال رسمی را یک‌بار تایید کنید:'
                  : 'می‌توانید با یک کلیک وارد صندوق دایرکت واقعی پیجتان شوید و هم‌زمان پیام‌های مهم مشتریان را در دفترچه روبرو ذخیره و پاسخ‌گویی کنید:'}
              </p>
              <div className="flex flex-wrap gap-2">
                {metaStatus?.configured && (
                  <a
                    href={apiUrl('/api/meta/oauth/start')}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-l from-[#FF3E6C] to-[#7B42F6] text-white text-xs font-bold"
                  >
                    اتصال زنده دایرکت متا
                  </a>
                )}
                <a
                  href={getExternalInboxUrl(selectedPlatform, activeHandle)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FF3E6C] text-white text-xs font-bold"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>باز کردن دایرکت {PLATFORM_LABELS[selectedPlatform]}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Right: Persistent Customer DM & Order Tracker */}
        <div className="lg:col-span-6 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold">مدیریت پیام‌های مشتریان و تبدیل به فروش</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                دایرکت‌های مهم یا سفارش‌های پیج را اینجا ثبت کنید تا همیشه در دسترس باشند و هوش مصنوعی پاسخ بفروش بنویسد.
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleCreateDmThread(e)} className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="نام مشتری (مثلاً: خانم محمدی)"
                className="rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-3 py-2 text-xs"
              />
              <input
                type="text"
                dir="ltr"
                value={customerHandle}
                onChange={(e) => setCustomerHandle(e.target.value)}
                placeholder="@customer_id (اختیاری)"
                className="rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-3 py-2 text-xs text-left"
              />
            </div>
            <textarea
              rows={2}
              value={customerMessage}
              onChange={(e) => setCustomerMessage(e.target.value)}
              placeholder="متن دایرکت یا سوال مشتری درباره قیمت، ارسال یا تخفیف..."
              className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] p-2.5 text-xs resize-none"
            />
            <button
              type="submit"
              disabled={addingDm}
              className="w-full py-2.5 px-4 rounded-xl bg-[#7B42F6] text-white text-xs font-bold cursor-pointer inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              <Plus className="w-3.5 h-3.5" />
              {addingDm ? 'در حال ثبت...' : 'ذخیره پیام در صندوق پیگیری'}
            </button>
          </form>

          {/* Filter buttons */}
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all' as const, label: `همه (${dmThreads.length})` },
              { id: 'unread' as const, label: 'در انتظار پاسخ' },
              { id: 'replied' as const, label: 'پاسخ‌داده‌شده' },
              { id: 'order_won' as const, label: 'سفارش قطعی' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setDmFilter(f.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  dmFilter === f.id
                    ? 'bg-[#FF3E6C] text-white'
                    : 'border border-black/10 dark:border-white/10 text-slate-500'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
            {filteredThreads.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                هنوز پیام مشتری در این بخش ثبت نشده است.
              </p>
            ) : (
              filteredThreads.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl border border-black/10 dark:border-white/10 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="font-bold flex items-center gap-1.5">
                      <span>{t.customerName}</span>
                      {t.customerHandle && (
                        <span className="text-slate-400 font-normal" dir="ltr">
                          @{t.customerHandle}
                        </span>
                      )}
                      <span className="text-[11px] text-slate-400">
                        · {PLATFORM_LABELS[t.platform]}
                      </span>
                    </div>
                    <span
                      className={`text-[11px] font-bold ${
                        t.status === 'order_won'
                          ? 'text-emerald-500'
                          : t.status === 'replied'
                            ? 'text-sky-500'
                            : 'text-amber-500'
                      }`}
                    >
                      {t.status === 'order_won'
                        ? 'فروش موفق'
                        : t.status === 'replied'
                          ? 'پاسخ داده‌شد'
                          : 'منتظر پاسخ'}
                    </span>
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    {t.lastMessage}
                  </p>

                  {t.aiSuggestedReply && (
                    <div className="rounded-lg bg-black/[0.03] dark:bg-white/[0.04] p-2.5 space-y-1.5 text-xs">
                      <div className="text-[11px] font-bold text-[#7B42F6]">
                        پاسخ پیشنهادی هوش مصنوعی:
                      </div>
                      <p className="leading-relaxed whitespace-pre-wrap">{t.aiSuggestedReply}</p>
                      <button
                        type="button"
                        onClick={() => void copyText(t.aiSuggestedReply || '')}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#FF3E6C] cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        کپی پاسخ
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      disabled={generatingId === t.id}
                      onClick={() => void handleGenerateReplyForThread(t)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#7B42F6] text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      {generatingId === t.id ? 'در حال نگارش...' : 'ساخت پاسخ فروش'}
                    </button>
                    {t.status !== 'replied' && (
                      <button
                        type="button"
                        onClick={() => void onUpdateDmThread(t, { status: 'replied' })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-sky-500/40 text-sky-500 text-[11px] font-semibold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        پاسخ داده شد
                      </button>
                    )}
                    {t.status !== 'order_won' && (
                      <button
                        type="button"
                        onClick={() => void onUpdateDmThread(t, { status: 'order_won' })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-500/40 text-emerald-500 text-[11px] font-semibold cursor-pointer"
                      >
                        <ShoppingBag className="w-3 h-3" />
                        سفارش ثبت شد
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void onDeleteDmThread(t.id)}
                      className="p-1 text-rose-500 hover:bg-rose-500/10 rounded-lg cursor-pointer mr-auto"
                      aria-label="حذف پیام"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
