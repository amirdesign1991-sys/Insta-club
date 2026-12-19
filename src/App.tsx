import React, { useCallback, useEffect, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { StatusBar, Style as StatusBarStyle } from '@capacitor/status-bar';
import {
  AlertTriangle,
  Bot,
  CalendarCheck2,
  Crown,
  Film,
  Home,
  LayoutGrid,
  Megaphone,
  Palette,
  ShieldAlert,
  ShieldCheck,
  UserCircle2,
} from 'lucide-react';
import { AgentsHub } from './components/AgentsHub';
import { AuthModal } from './components/AuthModal';
import { ClubAndAdmin, type ClubSectionTab } from './components/ClubAndAdmin';
import { HomeView } from './components/HomeView';
import { MyPageView } from './components/MyPageView';
import { PlanAndSchedule } from './components/PlanAndSchedule';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallBanner';
import { StoryStudio } from './components/StoryStudio';
import { VideoStudio } from './components/VideoStudio';
import { useStoryNotifications } from './hooks/usePWA';
import { apiUrl, isNativeApp } from './lib/api';
import { apiFetch, clearAuthToken, isVerifiedAdminUser, setAuthToken } from './lib/client';
import type {
  AppConfig,
  AppTab,
  AutoReplyRule,
  CommunityMessage,
  ConnectedPage,
  DailyTask,
  DmThread,
  InstagramAuditResult,
  MetaStatus,
  PageSnapshot,
  SavedIdea,
  ScheduledStory,
  SocialPlatform,
  StorySlideDraft,
  SubscriptionPlanId,
  SubscriptionRequest,
  TeamState,
  TrendRadarData,
  UserProfile,
  VideoQuotaState,
  VideoStylePreset,
} from './types';

const NAV_ITEMS: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'خانه', icon: Home },
  { id: 'mypage', label: 'پیج من', icon: LayoutGrid },
  { id: 'story', label: 'استودیو', icon: Palette },
  { id: 'agents', label: 'ایجنت‌ها', icon: Bot },
  { id: 'plan', label: 'برنامه', icon: CalendarCheck2 },
  { id: 'club', label: 'کلاب', icon: UserCircle2 },
];

const PENDING_PAGE_STORAGE_KEY = 'instaclub_pending_page_v1';

interface BootstrapPayload {
  user?: UserProfile;
  appConfig?: AppConfig;
  scheduledStories?: ScheduledStory[];
  savedIdeas?: SavedIdea[];
  autoReplyRules?: AutoReplyRule[];
  tasks?: DailyTask[];
  savedPages?: ConnectedPage[];
  pageHistory?: PageSnapshot[];
  dmThreads?: DmThread[];
  messages?: CommunityMessage[];
  subscriptionRequests?: SubscriptionRequest[];
  adminUsers?: UserProfile[];
  team?: TeamState;
  trendRadar?: TrendRadarData | null;
  videoQuota?: VideoQuotaState;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [studioMode, setStudioMode] = useState<'story' | 'video'>('story');
  const [clubSection, setClubSection] = useState<ClubSectionTab>('subscription');
  const [isDark, setIsDark] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [scheduledStories, setScheduledStories] = useState<ScheduledStory[]>([]);
  const [savedIdeas, setSavedIdeas] = useState<SavedIdea[]>([]);
  const [autoReplyRules, setAutoReplyRules] = useState<AutoReplyRule[]>([]);
  const [tasks, setTasks] = useState<DailyTask[]>([]);
  const [savedPages, setSavedPages] = useState<ConnectedPage[]>([]);
  const [pageHistory, setPageHistory] = useState<PageSnapshot[]>([]);
  const [dmThreads, setDmThreads] = useState<DmThread[]>([]);
  const [messages, setMessages] = useState<CommunityMessage[]>([]);
  const [subscriptionRequests, setSubscriptionRequests] = useState<SubscriptionRequest[]>([]);
  const [appConfig, setAppConfig] = useState<AppConfig | null>(null);
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [team, setTeam] = useState<TeamState | null>(null);
  const [trendRadar, setTrendRadar] = useState<TrendRadarData | null>(null);
  const [videoQuota, setVideoQuota] = useState<VideoQuotaState | null>(null);
  const [incomingVideoPreset, setIncomingVideoPreset] = useState<VideoStylePreset | null>(null);
  const [metaStatus, setMetaStatus] = useState<MetaStatus | null>(null);
  const [auditResult, setAuditResult] = useState<InstagramAuditResult | null>(null);
  const [incomingDrafts, setIncomingDrafts] = useState<StorySlideDraft[]>([]);
  const [toastMsg, setToastMsg] = useState('');
  const [alertBanner, setAlertBanner] = useState<{ title: string; body: string } | null>(null);
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);

  const isAdmin = isVerifiedAdminUser(profile);
  const nativeShell = isNativeApp();

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  const openClubSection = useCallback((section: ClubSectionTab) => {
    setClubSection(section);
    setActiveTab('club');
  }, []);

  const resetUserState = useCallback(() => {
    setProfile(null);
    setScheduledStories([]);
    setSavedIdeas([]);
    setAutoReplyRules([]);
    setTasks([]);
    setSavedPages([]);
    setPageHistory([]);
    setDmThreads([]);
    setMessages([]);
    setSubscriptionRequests([]);
    setAdminUsers([]);
    setTeam(null);
    setVideoQuota(null);
  }, []);

  const hydrateBootstrap = useCallback((data: BootstrapPayload) => {
    if (data.user) setProfile(data.user);
    if (data.appConfig) setAppConfig(data.appConfig);
    if (Array.isArray(data.scheduledStories)) setScheduledStories(data.scheduledStories);
    if (Array.isArray(data.savedIdeas)) setSavedIdeas(data.savedIdeas);
    if (Array.isArray(data.autoReplyRules)) setAutoReplyRules(data.autoReplyRules);
    if (Array.isArray(data.tasks)) setTasks(data.tasks);
    if (Array.isArray(data.savedPages)) setSavedPages(data.savedPages);
    if (Array.isArray(data.pageHistory)) setPageHistory(data.pageHistory);
    if (Array.isArray(data.dmThreads)) setDmThreads(data.dmThreads);
    if (Array.isArray(data.messages)) setMessages(data.messages);
    if (Array.isArray(data.subscriptionRequests)) {
      setSubscriptionRequests(data.subscriptionRequests);
    }
    if (Array.isArray(data.adminUsers)) setAdminUsers(data.adminUsers);
    if (data.team) setTeam(data.team);
    if (data.trendRadar !== undefined) setTrendRadar(data.trendRadar);
    if (data.videoQuota) setVideoQuota(data.videoQuota);
  }, []);

  const handleApiError = useCallback(
    (err: unknown, fallback: string) => {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        clearAuthToken();
        resetUserState();
        setAuthModalOpen(true);
        showToast('نشست شما منقضی شده است. لطفاً دوباره وارد شوید.');
        return;
      }
      showToast(err instanceof Error ? err.message : fallback);
    },
    [resetUserState, showToast],
  );

  useEffect(() => {
    if (!toastMsg) return;
    const id = window.setTimeout(() => setToastMsg(''), 3200);
    return () => window.clearTimeout(id);
  }, [toastMsg]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    if (isNativeApp()) {
      void StatusBar.setStyle({
        style: isDark ? StatusBarStyle.Dark : StatusBarStyle.Light,
      }).catch(() => {});
      void StatusBar.setBackgroundColor({
        color: isDark ? '#07080D' : '#F4F5F8',
      }).catch(() => {});
    }
  }, [isDark]);

  // Native Android hardware back button handling
  useEffect(() => {
    if (!isNativeApp()) return;
    const backHandlePromise = CapacitorApp.addListener('backButton', () => {
      if (authModalOpen) {
        setAuthModalOpen(false);
        return;
      }
      setActiveTab((prev) => {
        if (prev !== 'home') return 'home';
        void CapacitorApp.exitApp();
        return prev;
      });
    });
    return () => {
      void backHandlePromise.then((h) => h.remove());
    };
  }, [authModalOpen]);

  // Fetch Meta readiness and public app config directly from our VPS server
  useEffect(() => {
    fetch(apiUrl('/api/meta/status'))
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setMetaStatus(data as MetaStatus);
      })
      .catch(() => {});

    apiFetch<{ appConfig: AppConfig }>('/api/app/config')
      .then((data) => {
        if (data?.appConfig) setAppConfig(data.appConfig);
      })
      .catch(() => {});
  }, []);

  const { permission, requestPermission, triggerSystemNotification } = useStoryNotifications(
    scheduledStories,
    useCallback((title, body) => setAlertBanner({ title, body }), []),
  );

  // Compute remaining Pro days for 3-day expiration notification
  const subscriptionDaysLeft = (() => {
    if (profile?.planTier !== 'pro' || !profile.subscriptionExpiresAt) return null;
    const ms = new Date(String(profile.subscriptionExpiresAt)).getTime();
    if (Number.isNaN(ms)) return null;
    return Math.ceil((ms - Date.now()) / 86_400_000);
  })();

  useEffect(() => {
    if (!profile || subscriptionDaysLeft === null || subscriptionDaysLeft > 3) return;
    const todayISO = new Date().toISOString().slice(0, 10);
    const alertKey = `instaclub_sub_warn_${profile.uid}_${todayISO}`;
    try {
      if (window.localStorage.getItem(alertKey)) return;
      window.localStorage.setItem(alertKey, '1');
    } catch {
      // ignore storage restrictions
    }
    const title =
      subscriptionDaysLeft <= 0
        ? 'اشتراک Pro شما به پایان رسید | اینستا کلاب'
        : `هشدار تمدید: فقط ${subscriptionDaysLeft} روز از اشتراک شما باقی مانده`;
    const body =
      subscriptionDaysLeft <= 0
        ? 'برای حفظ دسترسی کامل به تیم ایجنت‌ها و ابزارهای حرفه‌ای، اشتراک خود را تمدید کنید.'
        : 'تا ۳ روز آینده اعتبار اشتراک حرفه‌ای شما تمام می‌شود. همین حالا تمدید کنید تا وقفه‌ای پیش نیاید.';
    void triggerSystemNotification(title, body);
  }, [profile, subscriptionDaysLeft, triggerSystemNotification]);

  // Auto-hydrate auditResult from savedPages on return (zero re-entry needed)
  useEffect(() => {
    if (auditResult || savedPages.length === 0) return;
    const primary = savedPages.find((p) => p.platform === 'instagram') || savedPages[0];
    if (!primary) return;
    setAuditResult({
      connected: true,
      platform: primary.platform,
      handle: primary.handle,
      snapshot: {
        handle: primary.handle,
        reachable: true,
        title: primary.title || `@${primary.handle}`,
        bioSnippet: primary.bio || '',
        avatarUrl: primary.avatarUrl || '',
        followers: primary.followers,
        following: primary.following,
        postsCount: primary.postsCount,
        fetchNote: primary.fetchNote || 'اطلاعات پیج از حافظه حساب شما بازیابی شد.',
      },
      audit: {
        inferredNiche: primary.niche,
        bioScore: primary.bioScore ?? 75,
        hookScore: primary.hookScore ?? 75,
        consistencyScore: primary.consistencyScore ?? 75,
        reachScore: primary.reachScore,
        summary: primary.summary || '',
        urgentFixes: primary.urgentFixes || [],
        nextIdeas: [],
        storySlides: [],
      },
    });
  }, [auditResult, savedPages]);

  const persistConnectedPage = useCallback(
    async (
      parsed: InstagramAuditResult,
      niche: string,
      manualBio: string,
      platform: SocialPlatform,
    ) => {
      const data = await apiFetch<{
        user: UserProfile;
        savedPages: ConnectedPage[];
        pageHistory?: PageSnapshot[];
      }>(
        '/api/pages/save',
        {
          method: 'POST',
          body: JSON.stringify({
            platform,
            handle: parsed.handle,
            niche: niche || parsed.audit.inferredNiche || profile?.niche || 'عمومی',
            title: parsed.snapshot.title || `@${parsed.handle}`,
            bio: parsed.snapshot.bioSnippet || manualBio || '',
            avatarUrl: parsed.snapshot.avatarUrl || '',
            followers: parsed.snapshot.followers ?? 0,
            following: parsed.snapshot.following ?? 0,
            postsCount: parsed.snapshot.postsCount ?? 0,
            reachScore: parsed.audit.reachScore ?? 70,
            bioScore: parsed.audit.bioScore ?? 70,
            hookScore: parsed.audit.hookScore ?? 70,
            consistencyScore: parsed.audit.consistencyScore ?? 70,
            summary: parsed.audit.summary || '',
            urgentFixes: parsed.audit.urgentFixes || [],
            fetchNote: parsed.snapshot.fetchNote || '',
          }),
        },
      );
      if (data?.user) setProfile(data.user);
      if (Array.isArray(data?.savedPages)) setSavedPages(data.savedPages);
      if (Array.isArray(data?.pageHistory)) setPageHistory(data.pageHistory);
    },
    [profile?.niche],
  );

  const handleAuthenticated = useCallback(
    (payload: unknown) => {
      const data = payload as BootstrapPayload;
      hydrateBootstrap(data);
      showToast('خوش آمدید! حساب شما با موفقیت متصل شد.');

      // Flush any page connected before login
      try {
        const raw = window.localStorage.getItem(PENDING_PAGE_STORAGE_KEY);
        if (!raw) return;
        const draft = JSON.parse(raw) as {
          parsed: InstagramAuditResult;
          niche: string;
          manualBio: string;
          platform: SocialPlatform;
        };
        window.localStorage.removeItem(PENDING_PAGE_STORAGE_KEY);
        if (draft?.parsed?.handle) {
          void persistConnectedPage(
            draft.parsed,
            draft.niche || '',
            draft.manualBio || '',
            draft.platform || 'instagram',
          ).catch(() => {});
        }
      } catch {
        // ignore invalid storage payload
      }
    },
    [hydrateBootstrap, persistConnectedPage, showToast],
  );

  const handleSignOut = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore logout network errors
    }
    clearAuthToken();
    resetUserState();
    showToast('از حساب کاربری خارج شدید.');
  }, [resetUserState, showToast]);

  const requireSignedIn = useCallback((): boolean => {
    if (profile) return true;
    setAuthModalOpen(true);
    return false;
  }, [profile]);

  const handleConnectPlatform = async (
    handleOrUrl: string,
    niche: string,
    manualBio: string,
    platform: SocialPlatform = 'instagram',
  ) => {
    try {
      const res = await fetch(apiUrl('/api/platform/connect'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ handleOrUrl, niche, manualBio, platform }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'خطا در اتصال پیج یا کانال');
        return;
      }
      const parsed = data as InstagramAuditResult;
      setAuditResult(parsed);
      const platformLabel =
        platform === 'eitaa'
          ? 'ایتا'
          : platform === 'rubika'
            ? 'روبیکا'
            : platform === 'bale'
              ? 'بله'
              : 'اینستاگرام';

      if (profile) {
        await persistConnectedPage(parsed, niche, manualBio, platform);
        showToast(`پیج @${parsed.handle} (${platformLabel}) ذخیره همیشگی و آنالیز شد.`);
      } else {
        try {
          window.localStorage.setItem(
            PENDING_PAGE_STORAGE_KEY,
            JSON.stringify({ parsed, niche, manualBio, platform }),
          );
        } catch {
          // ignore
        }
        showToast(`پیج @${parsed.handle} آنالیز شد. برای ذخیره دائمی وارد حساب شوید.`);
      }
    } catch (err) {
      handleApiError(err, 'خطا در اتصال به سرور آنالیز');
    }
  };

  const handleAddDmThread = async (payload: {
    platform: SocialPlatform;
    customerName: string;
    customerHandle: string;
    lastMessage: string;
  }) => {
    if (!requireSignedIn()) return;
    try {
      const data = await apiFetch<{ thread: DmThread }>('/api/dm-threads', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (data?.thread) {
        setDmThreads((prev) => [data.thread, ...prev]);
        showToast('پیام مشتری در صندوق پیگیری ذخیره شد.');
      }
    } catch (err) {
      handleApiError(err, 'خطا در ذخیره پیام مشتری');
    }
  };

  const handleUpdateDmThread = async (
    thread: DmThread,
    patch: Partial<Pick<DmThread, 'aiSuggestedReply' | 'status'>>,
  ) => {
    if (!profile) return;
    try {
      const data = await apiFetch<{ thread: DmThread }>(`/api/dm-threads/${thread.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      if (data?.thread) {
        setDmThreads((prev) => prev.map((t) => (t.id === thread.id ? data.thread : t)));
      }
    } catch (err) {
      handleApiError(err, 'خطا در به‌روزرسانی پیام');
    }
  };

  const handleDeleteDmThread = async (id: string) => {
    if (!profile) return;
    try {
      await apiFetch(`/api/dm-threads/${id}`, { method: 'DELETE' });
      setDmThreads((prev) => prev.filter((t) => t.id !== id));
      showToast('پیام از صندوق حذف شد.');
    } catch (err) {
      handleApiError(err, 'خطا در حذف پیام');
    }
  };

  const handleSelectEnergy = async (level: number) => {
    setProfile((prev) => (prev ? { ...prev, dailyEnergy: level } : prev));
    if (!profile) return;
    try {
      const data = await apiFetch<{ user: UserProfile }>('/api/user/profile', {
        method: 'PATCH',
        body: JSON.stringify({ dailyEnergy: level }),
      });
      if (data?.user) setProfile(data.user);
    } catch (err) {
      handleApiError(err, 'خطا در ذخیره انرژی روزانه');
    }
  };

  const handleSaveScheduledStory = async (payload: {
    title: string;
    captionText: string;
    scheduledDate: string;
    scheduledTime: string;
    status: 'draft' | 'scheduled';
    canvasDataUrl: string;
    aspectRatio: '9:16' | '4:5' | '1:1';
  }) => {
    if (!requireSignedIn()) return;
    try {
      const data = await apiFetch<{ story: ScheduledStory }>('/api/stories', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (data?.story) {
        setScheduledStories((prev) => [data.story, ...prev]);
        showToast(`استوری برای ساعت ${payload.scheduledTime} در صف ۵ تایی ذخیره شد.`);
        setActiveTab('plan');
      }
    } catch (err) {
      handleApiError(err, 'خطا در ذخیره استوری');
    }
  };

  const handleSaveIdea = async (idea: {
    kind: SavedIdea['kind'];
    title: string;
    content: string;
    sourceAgent: string;
  }) => {
    if (!requireSignedIn()) return;
    try {
      const data = await apiFetch<{ idea: SavedIdea }>('/api/ideas', {
        method: 'POST',
        body: JSON.stringify(idea),
      });
      if (data?.idea) {
        setSavedIdeas((prev) => [data.idea, ...prev]);
        showToast('در بانک ایده‌ها ذخیره شد.');
      }
    } catch (err) {
      handleApiError(err, 'خطا در ذخیره ایده');
    }
  };

  const handleDeleteIdea = async (id: string) => {
    if (!profile) return;
    try {
      await apiFetch(`/api/ideas/${id}`, { method: 'DELETE' });
      setSavedIdeas((prev) => prev.filter((i) => i.id !== id));
      showToast('ایده حذف شد.');
    } catch (err) {
      handleApiError(err, 'خطا در حذف ایده');
    }
  };

  const handleAddAutoReplyRule = async (rule: {
    triggerType: 'dm' | 'comment';
    keyword: string;
    replyTemplate: string;
    tone: 'friendly' | 'sales' | 'professional';
    autoSendEnabled: boolean;
  }) => {
    if (!requireSignedIn()) return;
    try {
      const data = await apiFetch<{ rule: AutoReplyRule }>('/api/auto-replies', {
        method: 'POST',
        body: JSON.stringify(rule),
      });
      if (data?.rule) {
        setAutoReplyRules((prev) => [data.rule, ...prev]);
        showToast('پاسخ خودکار ذخیره شد.');
      }
    } catch (err) {
      handleApiError(err, 'خطا در ذخیره پاسخ خودکار');
    }
  };

  const handleToggleAutoReply = async (rule: AutoReplyRule) => {
    if (!profile) return;
    try {
      const data = await apiFetch<{ rule: AutoReplyRule }>(`/api/auto-replies/${rule.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ autoSendEnabled: !rule.autoSendEnabled }),
      });
      if (data?.rule) {
        setAutoReplyRules((prev) => prev.map((r) => (r.id === rule.id ? data.rule : r)));
      }
    } catch (err) {
      handleApiError(err, 'خطا در تغییر وضعیت پاسخ خودکار');
    }
  };

  const handleDeleteAutoReply = async (id: string) => {
    if (!profile) return;
    try {
      await apiFetch(`/api/auto-replies/${id}`, { method: 'DELETE' });
      setAutoReplyRules((prev) => prev.filter((r) => r.id !== id));
      showToast('حذف شد.');
    } catch (err) {
      handleApiError(err, 'خطا در حذف پاسخ خودکار');
    }
  };

  const handleToggleTask = async (task: DailyTask) => {
    if (!profile) return;
    try {
      const data = await apiFetch<{ task: DailyTask }>(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: !task.completed }),
      });
      if (data?.task) {
        setTasks((prev) => prev.map((t) => (t.id === task.id ? data.task : t)));
      }
    } catch (err) {
      handleApiError(err, 'خطا در به‌روزرسانی تمرین');
    }
  };

  const handleReplaceAlgorithmTasks = async (
    dayKey: string,
    items: { title: string; subtitle: string; category: 'algorithm' | 'content' | 'engagement' }[],
  ) => {
    if (!requireSignedIn()) return;
    try {
      const data = await apiFetch<{ tasks: DailyTask[] }>(`/api/tasks/${dayKey}`, {
        method: 'PUT',
        body: JSON.stringify({ items }),
      });
      if (Array.isArray(data?.tasks)) setTasks(data.tasks);
    } catch (err) {
      handleApiError(err, 'خطا در ذخیره تمرین‌های روزانه');
    }
  };

  const handleAddTasksFromCouncil = async (
    items: { title: string; subtitle: string; category: string }[],
  ) => {
    if (!requireSignedIn()) return;
    await handleReplaceAlgorithmTasks(
      'sat',
      items.map((it) => ({
        title: it.title,
        subtitle: it.subtitle,
        category:
          it.category === 'content' || it.category === 'engagement' ? it.category : 'algorithm',
      })),
    );
    showToast('تمرین‌های پیشنهادی تیم ایجنت‌ها به برنامه اضافه شد.');
    setActiveTab('plan');
  };

  const handleMarkStoryPublished = async (story: ScheduledStory) => {
    if (!profile) return;
    try {
      const data = await apiFetch<{ story: ScheduledStory }>(`/api/stories/${story.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'published' }),
      });
      if (data?.story) {
        setScheduledStories((prev) => prev.map((s) => (s.id === story.id ? data.story : s)));
        showToast('وضعیت استوری به «منتشر شد» تغییر کرد.');
      }
    } catch (err) {
      handleApiError(err, 'خطا در تغییر وضعیت استوری');
    }
  };

  const handleDeleteStory = async (id: string) => {
    if (!profile) return;
    try {
      await apiFetch(`/api/stories/${id}`, { method: 'DELETE' });
      setScheduledStories((prev) => prev.filter((s) => s.id !== id));
      showToast('استوری از صف حذف شد.');
    } catch (err) {
      handleApiError(err, 'خطا در حذف استوری');
    }
  };

  const handleSendMessage = async (channel: 'persian_collab' | 'support_dm', text: string) => {
    if (!requireSignedIn()) return;
    try {
      const data = await apiFetch<{ message: CommunityMessage }>('/api/messages', {
        method: 'POST',
        body: JSON.stringify({ channel, text }),
      });
      if (data?.message) {
        setMessages((prev) => [data.message, ...prev]);
        showToast('پیام ارسال شد.');
      }
    } catch (err) {
      handleApiError(err, 'خطا در ارسال پیام');
    }
  };

  const handleSubmitSubscriptionRequest = async (payload: {
    requestedPlan: SubscriptionPlanId;
    amountToman: number;
    trackingCode: string;
  }) => {
    if (!requireSignedIn()) return;
    try {
      const data = await apiFetch<{ subscriptionRequest: SubscriptionRequest }>(
        '/api/subscription-requests',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
      if (data?.subscriptionRequest) {
        setSubscriptionRequests((prev) => [data.subscriptionRequest, ...prev]);
        showToast('درخواست اشتراک ثبت شد و برای تایید مدیریت ارسال گردید.');
      }
    } catch (err) {
      handleApiError(err, 'خطا در ثبت درخواست اشتراک');
    }
  };

  const handleAdminSetUserPlan = async (
    targetUser: UserProfile,
    planTier: 'free' | 'pro',
    durationDays: number,
    recordAmountToman = 0,
  ) => {
    if (!isAdmin) return;
    try {
      const data = await apiFetch<{
        user: UserProfile;
        subscriptionRequests: SubscriptionRequest[];
      }>(`/api/admin/users/${targetUser.uid}/plan`, {
        method: 'PATCH',
        body: JSON.stringify({ planTier, durationDays, recordAmountToman }),
      });
      if (data?.user) {
        setAdminUsers((prev) => prev.map((u) => (u.uid === targetUser.uid ? data.user : u)));
        if (profile?.uid === targetUser.uid) setProfile(data.user);
      }
      if (Array.isArray(data?.subscriptionRequests)) {
        setSubscriptionRequests(data.subscriptionRequests);
      }
      showToast(
        planTier === 'pro'
          ? `اشتراک Pro (${durationDays} روز) برای ${targetUser.displayName} فعال و در حسابداری ثبت شد.`
          : `اشتراک ${targetUser.displayName} به رایگان تغییر کرد.`,
      );
    } catch (err) {
      handleApiError(err, 'خطا در تغییر پلن کاربر');
    }
  };

  const handleAdminReviewSubscription = async (
    req: SubscriptionRequest,
    approve: boolean,
    adminNote: string,
  ) => {
    if (!isAdmin) return;
    try {
      const data = await apiFetch<{
        subscriptionRequest: SubscriptionRequest;
        adminUsers: UserProfile[];
      }>(`/api/admin/subscription-requests/${req.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ approve, adminNote }),
      });
      if (data?.subscriptionRequest) {
        setSubscriptionRequests((prev) =>
          prev.map((r) => (r.id === req.id ? data.subscriptionRequest : r)),
        );
      }
      if (Array.isArray(data?.adminUsers)) {
        setAdminUsers(data.adminUsers);
        const selfUpdated = data.adminUsers.find((u) => u.uid === profile?.uid);
        if (selfUpdated) setProfile(selfUpdated);
      }
      showToast(approve ? 'درخواست تایید و اشتراک Pro فعال شد.' : 'درخواست اشتراک رد شد.');
    } catch (err) {
      handleApiError(err, 'خطا در بررسی درخواست اشتراک');
    }
  };

  const handleAdminSaveAppConfig = async (nextConfig: {
    dailyAlgorithmTip: string;
    announcement: string;
    proMonthlyPrice: number;
    proQuarterlyPrice: number;
    proYearlyPrice: number;
    paymentCardNumber: string;
    paymentCardOwner: string;
    paymentLink: string;
    supportContact: string;
  }) => {
    if (!isAdmin) return;
    try {
      const data = await apiFetch<{ appConfig: AppConfig }>('/api/admin/app-config', {
        method: 'PUT',
        body: JSON.stringify(nextConfig),
      });
      if (data?.appConfig) setAppConfig(data.appConfig);
      showToast('تنظیمات سایت و اشتراک با موفقیت ذخیره شد.');
    } catch (err) {
      handleApiError(err, 'خطا در ذخیره تنظیمات سایت');
    }
  };

  const handleAdminUpdateCredentials = async (payload: {
    currentPassword: string;
    newEmail?: string;
    newPassword?: string;
  }) => {
    if (!isAdmin) return;
    const data = await apiFetch<{
      token: string;
      user: UserProfile;
      adminEmail: string;
    }>('/api/admin/credentials', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    if (data?.token) setAuthToken(data.token);
    if (data?.user) {
      setProfile(data.user);
      setAdminUsers((prev) => prev.map((u) => (u.uid === data.user.uid ? data.user : u)));
    }
    showToast('اطلاعات ورود مدیریت با موفقیت تغییر کرد و نشست‌های قدیمی بسته شدند.');
  };

  const handleAdminToggleBan = async (targetUser: UserProfile, ban: boolean, reason: string) => {
    if (!isAdmin) return;
    try {
      const data = await apiFetch<{ user: UserProfile }>(`/api/admin/users/${targetUser.uid}/ban`, {
        method: 'PATCH',
        body: JSON.stringify({ ban, reason }),
      });
      if (data?.user) {
        setAdminUsers((prev) => prev.map((u) => (u.uid === targetUser.uid ? data.user : u)));
      }
      showToast(ban ? `پیج ${targetUser.displayName} مسدود و اخراج شد.` : 'مسدودیت برداشته شد.');
    } catch (err) {
      handleApiError(err, 'خطا در تغییر وضعیت مسدودیت');
    }
  };

  const handleAdminFlagMessage = async (
    msg: CommunityMessage,
    flag: boolean,
    remove: boolean,
  ) => {
    if (!isAdmin) return;
    try {
      const data = await apiFetch<{ message: CommunityMessage }>(`/api/admin/messages/${msg.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ flag, remove }),
      });
      if (data?.message) {
        setMessages((prev) => prev.map((m) => (m.id === msg.id ? data.message : m)));
      }
      showToast(remove ? 'پیام حذف شد.' : flag ? 'پیام علامت‌گذاری شد.' : 'هشدار برداشته شد.');
    } catch (err) {
      handleApiError(err, 'خطا در بررسی پیام');
    }
  };

  const handleGenerateTeamInvite = async (rotate = false) => {
    if (!requireSignedIn()) return;
    try {
      const data = await apiFetch<{ team: TeamState; user: UserProfile }>('/api/team/invite', {
        method: 'POST',
      });
      if (data?.team) setTeam(data.team);
      if (data?.user) setProfile(data.user);
      showToast(rotate ? 'کد دعوت جدید ساخته شد و کد قبلی منقضی گردید.' : 'کد دعوت تیم آماده ارسال است.');
    } catch (err) {
      handleApiError(err, 'خطا در ساخت کد دعوت تیم');
    }
  };

  const handleJoinTeam = async (inviteCode: string) => {
    if (!requireSignedIn()) return;
    try {
      const data = await apiFetch<BootstrapPayload>('/api/team/join', {
        method: 'POST',
        body: JSON.stringify({ inviteCode }),
      });
      hydrateBootstrap(data);
      setAuditResult(null);
      showToast('با موفقیت به فضای کاری تیمی متصل شدید!');
    } catch (err) {
      handleApiError(err, 'کد دعوت معتبر نبود یا اتصال انجام نشد.');
    }
  };

  const handleLeaveTeam = async () => {
    if (!profile) return;
    try {
      const data = await apiFetch<BootstrapPayload>('/api/team/leave', {
        method: 'POST',
      });
      hydrateBootstrap(data);
      setAuditResult(null);
      showToast('از تیم خارج شدید و به فضای کاری شخصی خود بازگشتید.');
    } catch (err) {
      handleApiError(err, 'خطا در خروج از تیم');
    }
  };

  const handleRemoveTeamMember = async (memberUid: string) => {
    if (!profile) return;
    try {
      const data = await apiFetch<{ team: TeamState }>(`/api/team/members/${memberUid}`, {
        method: 'DELETE',
      });
      if (data?.team) setTeam(data.team);
      showToast('عضو تیم حذف شد.');
    } catch (err) {
      handleApiError(err, 'خطا در حذف عضو تیم');
    }
  };

  // Banned user lockout screen
  if (profile?.status === 'banned') {
    return (
      <div
        dir="rtl"
        className="min-h-dvh flex items-center justify-center bg-[#0B0D14] text-[#F4F5F8] p-6"
      >
        <div className="max-w-md w-full rounded-2xl border border-rose-500/40 bg-[#141824] p-6 text-center space-y-4">
          <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto" />
          <h1 className="text-lg font-bold">دسترسی حساب شما مسدود شده است</h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            دلیل: {profile.banReason || 'نقض قوانین امنیتی یا گزارش تخلف توسط مدیریت اینستا کلاب'}
          </p>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full py-2.5 rounded-xl bg-rose-600 text-white text-sm font-semibold cursor-pointer"
          >
            خروج از حساب
          </button>
        </div>
      </div>
    );
  }

  const todayScheduledCount = scheduledStories.filter((s) => s.status === 'scheduled').length;
  const pendingDmCount = dmThreads.filter((t) => t.status === 'unread').length;
  const completedTasksCount = tasks.filter((t) => t.completed).length;

  return (
    <div dir="rtl" className="studio-shell min-h-dvh flex flex-col text-[#11131C] dark:text-[#F4F5F8]">
      {/* Safe-area Top Bar (3-zone contract) */}
      <header className="sticky top-0 z-40 pt-safe bg-[#F4F5F8]/82 dark:bg-[#07080D]/82 backdrop-blur-xl border-b border-black/[0.06] dark:border-white/[0.08]">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
          {/* Zone 1: Brand */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="btn-tactile flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src="/src/assets/images/instaclub_logo_mark_1797524857565.jpg"
              alt="اینستا کلاب"
              className="w-8 h-8 rounded-xl object-cover ring-1 ring-black/10 dark:ring-white/15 shadow-sm"
            />
            <span className="text-[15px] font-black tracking-tight">اینستا کلاب</span>
          </button>

          {/* Zone 2: Desktop Navigation (hidden inside native Android app) */}
          {!nativeShell && (
            <nav className="hidden md:flex items-center gap-7 text-sm font-semibold">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`whitespace-nowrap shrink-0 py-1.5 border-b-2 transition cursor-pointer ${
                    activeTab === item.id
                      ? 'border-[#FF3E6C] text-[#FF3E6C] font-bold'
                      : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          )}

          {/* Zone 3: Admin Shortcut / Subscription / Account */}
          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => openClubSection('admin')}
                className="btn-tactile inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#7B42F6] text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>مدیریت</span>
              </button>
            )}
            <PWAInstallButton />
            {profile ? (
              <button
                type="button"
                onClick={() => openClubSection('subscription')}
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl surface-recessed text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer max-w-[140px]"
              >
                {profile.planTier === 'pro' && <Crown className="w-3.5 h-3.5 text-[#FF3E6C] shrink-0" />}
                <span className="truncate">
                  {profile.instagramHandle ||
                  profile.eitaaHandle ||
                  profile.rubikaHandle ||
                  profile.baleHandle
                    ? `@${
                        profile.instagramHandle ||
                        profile.eitaaHandle ||
                        profile.rubikaHandle ||
                        profile.baleHandle
                      }`
                    : 'حساب و اشتراک'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="btn-tactile px-3.5 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
              >
                ورود / ثبت‌نام
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 max-w-7xl w-full mx-auto px-4 py-5 space-y-4 ${
          nativeShell ? 'pb-24' : 'pb-24 md:pb-10'
        }`}
      >
        {appConfig?.announcement && !announcementDismissed && (
          <div className="rounded-2xl border border-[#7B42F6]/30 bg-[#7B42F6]/10 px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 font-medium">
              <Megaphone className="w-4 h-4 text-[#7B42F6] shrink-0" />
              <span>{appConfig.announcement}</span>
            </div>
            <button
              type="button"
              onClick={() => setAnnouncementDismissed(true)}
              className="text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0 cursor-pointer"
            >
              بستن
            </button>
          </div>
        )}

        {subscriptionDaysLeft !== null && subscriptionDaysLeft <= 3 && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 font-bold text-amber-600 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                {subscriptionDaysLeft <= 0
                  ? 'اعتبار اشتراک حرفه‌ای Pro شما به پایان رسیده است!'
                  : `یادآور تمدید: فقط ${subscriptionDaysLeft} روز تا پایان اشتراک Pro شما باقی مانده است.`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => openClubSection('subscription')}
              className="px-3.5 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-extrabold cursor-pointer shrink-0"
            >
              تمدید سریع اشتراک
            </button>
          </div>
        )}

        <div key={activeTab} className="tab-stage">
          {activeTab === 'home' && (
            <HomeView
              profile={profile}
              isAdmin={isAdmin}
              scheduledStories={scheduledStories}
              savedPagesCount={savedPages.length}
              pendingDmCount={pendingDmCount}
              completedTasksCount={completedTasksCount}
              totalTasksCount={tasks.length}
              auditResult={auditResult}
              trendRadar={trendRadar}
              isSignedIn={Boolean(profile)}
              onSaveIdea={handleSaveIdea}
              onToast={showToast}
              onConnectPlatform={handleConnectPlatform}
              onSelectEnergy={handleSelectEnergy}
              onNavigate={setActiveTab}
              onOpenClubSection={openClubSection}
              onOpenVideoStudio={() => {
                setStudioMode('video');
                setActiveTab('story');
              }}
              onSendSlidesToStoryStudio={(slides) => {
                setIncomingDrafts(slides);
                setStudioMode('story');
                setActiveTab('story');
              }}
            />
          )}

          {activeTab === 'mypage' && (
            <MyPageView
              profile={profile}
              savedPages={savedPages}
              pageHistory={pageHistory}
              dmThreads={dmThreads}
              scheduledStories={scheduledStories}
              savedIdeas={savedIdeas}
              metaStatus={metaStatus}
              onRefreshPage={handleConnectPlatform}
              onAddDmThread={handleAddDmThread}
              onUpdateDmThread={handleUpdateDmThread}
              onDeleteDmThread={handleDeleteDmThread}
              onNavigate={setActiveTab}
              onApplyVideoPreset={(preset) => {
                setIncomingVideoPreset(preset);
                setStudioMode('video');
                setActiveTab('story');
              }}
              onToast={showToast}
            />
          )}

          {activeTab === 'story' && (
            <div className="space-y-4">
              <div className="surface-recessed p-1 rounded-2xl grid grid-cols-2 gap-1 max-w-md mx-auto">
                <button
                  type="button"
                  onClick={() => setStudioMode('story')}
                  className={`btn-tactile flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold cursor-pointer min-h-[42px] transition ${
                    studioMode === 'story'
                      ? 'bg-gradient-to-l from-[#FF3E6C] to-[#7B42F6] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Palette className="w-4 h-4 shrink-0" />
                  <span>طراحی استوری</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStudioMode('video')}
                  className={`btn-tactile flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold cursor-pointer min-h-[42px] transition ${
                    studioMode === 'video'
                      ? 'bg-gradient-to-l from-[#FF3E6C] to-[#7B42F6] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Film className="w-4 h-4 shrink-0" />
                  <span>ادیتور ویدیو، نور و زیرنویس</span>
                </button>
              </div>

              {studioMode === 'story' ? (
                <StoryStudio
                  incomingDrafts={incomingDrafts}
                  scheduledCountToday={todayScheduledCount}
                  onSaveScheduledStory={handleSaveScheduledStory}
                  onToast={showToast}
                />
              ) : (
                <VideoStudio
                  isSignedIn={Boolean(profile)}
                  videoQuota={videoQuota}
                  incomingPreset={incomingVideoPreset}
                  onConsumeQuota={setVideoQuota}
                  onRequireSignIn={() => setAuthModalOpen(true)}
                  onOpenSubscription={() => openClubSection('subscription')}
                  onToast={showToast}
                />
              )}
            </div>
          )}

          {activeTab === 'agents' && (
            <AgentsHub
              niche={profile?.niche || ''}
              instagramHandle={profile?.instagramHandle || ''}
              eitaaHandle={profile?.eitaaHandle || ''}
              rubikaHandle={profile?.rubikaHandle || ''}
              baleHandle={profile?.baleHandle || ''}
              savedIdeas={savedIdeas}
              autoReplyRules={autoReplyRules}
              onSaveIdea={handleSaveIdea}
              onDeleteIdea={handleDeleteIdea}
              onAddAutoReplyRule={handleAddAutoReplyRule}
              onToggleAutoReply={handleToggleAutoReply}
              onDeleteAutoReply={handleDeleteAutoReply}
              onSendSlidesToStoryStudio={(slides) => {
                setIncomingDrafts(slides);
                setStudioMode('story');
                setActiveTab('story');
              }}
              onAddTasksFromCouncil={handleAddTasksFromCouncil}
              onToast={showToast}
            />
          )}

          {activeTab === 'plan' && (
            <PlanAndSchedule
              niche={profile?.niche || ''}
              instagramHandle={profile?.instagramHandle || ''}
              tasks={tasks}
              scheduledStories={scheduledStories}
              notificationPermission={permission}
              metaStatus={metaStatus}
              onRequestNotificationPermission={requestPermission}
              onTestNotification={() =>
                triggerSystemNotification(
                  'یادآور انتشار استوری | اینستا کلاب',
                  'الان زمان پیشنهادی انتشار استوری یا پست شماست!',
                )
              }
              onToggleTask={handleToggleTask}
              onReplaceAlgorithmTasks={handleReplaceAlgorithmTasks}
              onMarkStoryPublished={handleMarkStoryPublished}
              onDeleteStory={handleDeleteStory}
              onToast={showToast}
            />
          )}

          {activeTab === 'club' && (
            <ClubAndAdmin
              profile={profile}
              isAdmin={isAdmin}
              isDark={isDark}
              initialSection={clubSection}
              onToggleTheme={() => setIsDark((v) => !v)}
              metaStatus={metaStatus}
              appConfig={appConfig}
              messages={messages}
              subscriptionRequests={subscriptionRequests}
              adminUsers={adminUsers}
              onSendMessage={handleSendMessage}
              onSubmitSubscriptionRequest={handleSubmitSubscriptionRequest}
              onAdminReviewSubscription={handleAdminReviewSubscription}
              onAdminSetUserPlan={handleAdminSetUserPlan}
              onAdminSaveAppConfig={handleAdminSaveAppConfig}
              onAdminUpdateCredentials={handleAdminUpdateCredentials}
              onAdminToggleBan={handleAdminToggleBan}
              onAdminFlagMessage={handleAdminFlagMessage}
              onSignOut={handleSignOut}
              onSignIn={async () => {
                setAuthModalOpen(true);
              }}
              onToast={showToast}
              team={team}
              onGenerateTeamInvite={handleGenerateTeamInvite}
              onJoinTeam={handleJoinTeam}
              onLeaveTeam={handleLeaveTeam}
              onRemoveTeamMember={handleRemoveTeamMember}
            />
          )}
        </div>
      </main>

      {/* Mobile 6-Tab Native Command Dock with Safe Area */}
      <nav
        aria-label="ناوبری اصلی"
        className={`${
          nativeShell ? 'block' : 'md:hidden'
        } fixed bottom-0 left-0 right-0 z-40 pb-safe bg-[#F4F5F8]/92 dark:bg-[#07080D]/95 backdrop-blur-xl border-t border-black/[0.06] dark:border-white/[0.08]`}
      >
        <div className="grid grid-cols-6 h-16 items-stretch">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex flex-col items-center justify-center min-h-[48px] transition-transform duration-150 active:scale-95 cursor-pointer ${
                  active ? 'text-[#FF3E6C]' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-7 h-[2.5px] rounded-b-full bg-[#FF3E6C]"
                  />
                )}
                <Icon className={`w-5 h-5 transition-transform ${active ? 'scale-105' : ''}`} />
                <span
                  className={`text-[10px] mt-1 whitespace-nowrap ${
                    active ? 'font-extrabold' : 'font-semibold'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Scheduled Story Alert Banner */}
      {alertBanner && (
        <div className="fixed top-20 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-sm z-50 rounded-2xl border border-[#FF3E6C] bg-[#141824] text-white p-4 shadow-2xl space-y-2">
          <div className="text-xs font-bold text-[#FF3E6C]">{alertBanner.title}</div>
          <p className="text-xs text-slate-200 leading-relaxed">{alertBanner.body}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                const isSubAlert = alertBanner.title.includes('اشتراک');
                setAlertBanner(null);
                if (isSubAlert) {
                  openClubSection('subscription');
                } else {
                  setActiveTab('plan');
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-[#FF3E6C] text-white text-xs font-semibold cursor-pointer"
            >
              {alertBanner.title.includes('اشتراک') ? 'تمدید اشتراک' : 'مشاهده صف انتشار'}
            </button>
            <button
              type="button"
              onClick={() => setAlertBanner(null)}
              className="px-3 py-1.5 rounded-lg border border-white/15 text-xs cursor-pointer"
            >
              بستن
            </button>
          </div>
        </div>
      )}

      {/* Self-Hosted Auth Modal */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />

      {/* Toast */}
      {toastMsg && (
        <div className="fixed bottom-24 md:bottom-8 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-2.5 text-xs font-bold shadow-xl whitespace-nowrap">
          {toastMsg}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
