import React, { useCallback, useEffect, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { StatusBar, Style as StatusBarStyle } from '@capacitor/status-bar';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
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
import { ClubAndAdmin, type ClubSectionTab } from './components/ClubAndAdmin';
import { HomeView } from './components/HomeView';
import { MyPageView } from './components/MyPageView';
import { PlanAndSchedule } from './components/PlanAndSchedule';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallBanner';
import { StoryStudio } from './components/StoryStudio';
import { VideoStudio } from './components/VideoStudio';
import { useStoryNotifications } from './hooks/usePWA';
import { apiUrl, isNativeApp } from './lib/api';
import {
  auth,
  completeMobileAuthFromUrl,
  db,
  ensureUserProfile,
  handleFirestoreError,
  isVerifiedAdminUser,
  OperationType,
  resolveMobileBridgeRedirect,
  signInWithGoogle,
  signOutAccount,
  startGoogleRedirectForMobileBridge,
  triggerGooglePopupForMobileBridge,
} from './lib/firebase';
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
  SavedIdea,
  ScheduledStory,
  SocialPlatform,
  StorySlideDraft,
  SubscriptionPlanId,
  SubscriptionRequest,
  UserProfile,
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

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [studioMode, setStudioMode] = useState<'story' | 'video'>('story');
  const [clubSection, setClubSection] = useState<ClubSectionTab>('subscription');
  const [isDark, setIsDark] = useState(true);
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [scheduledStories, setScheduledStories] = useState<ScheduledStory[]>([]);
  const [savedIdeas, setSavedIdeas] = useState<SavedIdea[]>([]);
  const [autoReplyRules, setAutoReplyRules] = useState<AutoReplyRule[]>([]);
  const [tasks, setTasks] = useState<DailyTask[]>([]);
  const [savedPages, setSavedPages] = useState<ConnectedPage[]>([]);
  const [dmThreads, setDmThreads] = useState<DmThread[]>([]);
  const [messages, setMessages] = useState<CommunityMessage[]>([]);
  const [subscriptionRequests, setSubscriptionRequests] = useState<SubscriptionRequest[]>([]);
  const [appConfig, setAppConfig] = useState<AppConfig | null>(null);
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [metaStatus, setMetaStatus] = useState<MetaStatus | null>(null);
  const [auditResult, setAuditResult] = useState<InstagramAuditResult | null>(null);
  const [incomingDrafts, setIncomingDrafts] = useState<StorySlideDraft[]>([]);
  const [toastMsg, setToastMsg] = useState('');
  const [alertBanner, setAlertBanner] = useState<{ title: string; body: string } | null>(null);
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);

  const isAdmin = isVerifiedAdminUser(user);
  const nativeShell = isNativeApp();

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  const openClubSection = useCallback((section: ClubSectionTab) => {
    setClubSection(section);
    setActiveTab('club');
  }, []);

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

  const [mobileBridgeBusy, setMobileBridgeBusy] = useState(false);
  const [mobileBridgeError, setMobileBridgeError] = useState('');
  const [mobileDeepLinkUrl, setMobileDeepLinkUrl] = useState('');
  const isMobileAuthBridge =
    !isNativeApp() &&
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('mobile_auth') === '1';

  useEffect(() => {
    if (!isMobileAuthBridge) return;
    let active = true;
    setMobileBridgeBusy(true);
    resolveMobileBridgeRedirect()
      .then((deepLinkUrl) => {
        if (!active || !deepLinkUrl) return;
        setMobileDeepLinkUrl(deepLinkUrl);
        window.location.href = deepLinkUrl;
      })
      .catch((err) => {
        if (!active) return;
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/unauthorized-domain') {
          setMobileBridgeError(
            'دامنه insta.dokanoapp.ir باید در Firebase → Authentication → Authorized domains اضافه شود.',
          );
        } else {
          setMobileBridgeError(
            'تکمیل ورود مستقیم انجام نشد. دوباره روی دکمه ورود بزنید.',
          );
        }
      })
      .finally(() => {
        if (active) setMobileBridgeBusy(false);
      });
    return () => {
      active = false;
    };
  }, [isMobileAuthBridge]);

  // Native Android deep-link Google Sign-In callback + hardware back button
  useEffect(() => {
    if (!isNativeApp()) return;
    const urlHandlePromise = CapacitorApp.addListener('appUrlOpen', async ({ url }) => {
      try {
        const signedIn = await completeMobileAuthFromUrl(url);
        if (signedIn) {
          showToast('خوش آمدید! حساب شما متصل شد.');
        }
      } catch {
        showToast('تایید ورود با گوگل ناموفق بود. دوباره تلاش کنید.');
      }
    });
    const backHandlePromise = CapacitorApp.addListener('backButton', () => {
      setActiveTab((prev) => {
        if (prev !== 'home') return 'home';
        void CapacitorApp.exitApp();
        return prev;
      });
    });
    return () => {
      void urlHandlePromise.then((h) => h.remove());
      void backHandlePromise.then((h) => h.remove());
    };
  }, [showToast]);

  // Fetch Meta readiness from Express server
  useEffect(() => {
    fetch(apiUrl('/api/meta/status'))
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setMetaStatus(data as MetaStatus);
      })
      .catch(() => {});
  }, []);

  // Auth listener & profile hydration
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        try {
          const prof = await ensureUserProfile(nextUser);
          setProfile(prof);
        } catch {
          setProfile(null);
        }
      } else {
        setProfile(null);
        setScheduledStories([]);
        setSavedIdeas([]);
        setAutoReplyRules([]);
        setTasks([]);
        setSavedPages([]);
        setDmThreads([]);
        setMessages([]);
        setSubscriptionRequests([]);
        setAppConfig(null);
        setAdminUsers([]);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Sync user's private collections + global appConfig when authenticated
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;

    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) setProfile(snap.data() as UserProfile);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`),
    );

    const unsubAppConfig = onSnapshot(
      doc(db, 'appConfig', 'main'),
      (snap) => {
        if (snap.exists()) setAppConfig(snap.data() as AppConfig);
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'appConfig/main'),
    );

    const unsubStories = onSnapshot(
      query(collection(db, `users/${uid}/stories`), orderBy('createdAt', 'desc'), limit(20)),
      (snap) => setScheduledStories(snap.docs.map((d) => d.data() as ScheduledStory)),
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/stories`),
    );

    const unsubIdeas = onSnapshot(
      query(collection(db, `users/${uid}/ideas`), orderBy('createdAt', 'desc'), limit(30)),
      (snap) => setSavedIdeas(snap.docs.map((d) => d.data() as SavedIdea)),
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/ideas`),
    );

    const unsubRules = onSnapshot(
      query(collection(db, `users/${uid}/autoReplies`), orderBy('createdAt', 'desc'), limit(30)),
      (snap) => setAutoReplyRules(snap.docs.map((d) => d.data() as AutoReplyRule)),
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/autoReplies`),
    );

    const unsubTasks = onSnapshot(
      query(collection(db, `users/${uid}/tasks`), limit(40)),
      (snap) => setTasks(snap.docs.map((d) => d.data() as DailyTask)),
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/tasks`),
    );

    const unsubPages = onSnapshot(
      query(collection(db, `users/${uid}/connectedPages`), limit(10)),
      (snap) => setSavedPages(snap.docs.map((d) => d.data() as ConnectedPage)),
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/connectedPages`),
    );

    const unsubDmThreads = onSnapshot(
      query(collection(db, `users/${uid}/dmThreads`), orderBy('createdAt', 'desc'), limit(40)),
      (snap) => setDmThreads(snap.docs.map((d) => d.data() as DmThread)),
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/dmThreads`),
    );

    return () => {
      unsubProfile();
      unsubAppConfig();
      unsubStories();
      unsubIdeas();
      unsubRules();
      unsubTasks();
      unsubPages();
      unsubDmThreads();
    };
  }, [authReady, user]);

  // Community, Subscription Requests & Admin listeners
  useEffect(() => {
    if (!authReady || !user) return;

    if (isAdmin) {
      const unsubAllMessages = onSnapshot(
        query(collection(db, 'communityMessages'), orderBy('createdAt', 'desc'), limit(80)),
        (snap) => setMessages(snap.docs.map((d) => d.data() as CommunityMessage)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'communityMessages'),
      );
      const unsubAllUsers = onSnapshot(
        query(collection(db, 'users'), limit(100)),
        (snap) => setAdminUsers(snap.docs.map((d) => d.data() as UserProfile)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'users'),
      );
      const unsubAllSubReqs = onSnapshot(
        query(collection(db, 'subscriptionRequests'), orderBy('createdAt', 'desc'), limit(80)),
        (snap) => setSubscriptionRequests(snap.docs.map((d) => d.data() as SubscriptionRequest)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'subscriptionRequests'),
      );
      return () => {
        unsubAllMessages();
        unsubAllUsers();
        unsubAllSubReqs();
      };
    }

    const unsubCollab = onSnapshot(
      query(
        collection(db, 'communityMessages'),
        where('channel', '==', 'persian_collab'),
        where('status', '==', 'active'),
        limit(40),
      ),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as CommunityMessage);
        setMessages((prev) => {
          const mine = prev.filter((m) => m.channel === 'support_dm');
          return [...list, ...mine];
        });
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'communityMessages'),
    );

    const unsubMine = onSnapshot(
      query(
        collection(db, 'communityMessages'),
        where('senderId', '==', user.uid),
        limit(30),
      ),
      (snap) => {
        const mine = snap.docs.map((d) => d.data() as CommunityMessage);
        setMessages((prev) => {
          const pub = prev.filter((m) => m.channel === 'persian_collab' && m.senderId !== user.uid);
          return [...mine, ...pub];
        });
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'communityMessages'),
    );

    const unsubMySubReqs = onSnapshot(
      query(
        collection(db, 'subscriptionRequests'),
        where('userId', '==', user.uid),
        limit(20),
      ),
      (snap) => setSubscriptionRequests(snap.docs.map((d) => d.data() as SubscriptionRequest)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'subscriptionRequests'),
    );

    return () => {
      unsubCollab();
      unsubMine();
      unsubMySubReqs();
    };
  }, [authReady, isAdmin, user]);

  const { permission, requestPermission, triggerSystemNotification } = useStoryNotifications(
    scheduledStories,
    useCallback((title, body) => setAlertBanner({ title, body }), []),
  );

  // Compute remaining Pro days for 3-day expiration notification
  const subscriptionDaysLeft = (() => {
    if (profile?.planTier !== 'pro' || !profile.subscriptionExpiresAt) return null;
    const ms = new Date(profile.subscriptionExpiresAt).getTime();
    if (Number.isNaN(ms)) return null;
    return Math.ceil((ms - Date.now()) / 86_400_000);
  })();

  useEffect(() => {
    if (!user || subscriptionDaysLeft === null || subscriptionDaysLeft > 3) return;
    const todayISO = new Date().toISOString().slice(0, 10);
    const alertKey = `instaclub_sub_warn_${user.uid}_${todayISO}`;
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
  }, [user, subscriptionDaysLeft, triggerSystemNotification]);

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
      uid: string,
      parsed: InstagramAuditResult,
      niche: string,
      manualBio: string,
      platform: SocialPlatform,
    ) => {
      const userRef = doc(db, 'users', uid);
      const handleField =
        platform === 'eitaa'
          ? { eitaaHandle: parsed.handle }
          : platform === 'rubika'
            ? { rubikaHandle: parsed.handle }
            : platform === 'bale'
              ? { baleHandle: parsed.handle }
              : { instagramHandle: parsed.handle, instagramConnected: true };

      const followers = Math.max(0, Math.round(parsed.snapshot.followers ?? 0));
      const following = Math.max(0, Math.round(parsed.snapshot.following ?? 0));
      const postsCount = Math.max(0, Math.round(parsed.snapshot.postsCount ?? 0));
      const reachScore = Math.min(100, Math.max(0, Math.round(parsed.audit.reachScore ?? 70)));
      const resolvedNiche = (niche || parsed.audit.inferredNiche || profile?.niche || 'عمومی').slice(0, 200);
      const resolvedBio = (parsed.snapshot.bioSnippet || manualBio || '').slice(0, 600);
      const nowIso = new Date().toISOString();

      try {
        await updateDoc(userRef, {
          ...handleField,
          niche: resolvedNiche,
          instagramStats: {
            followers,
            following,
            postsCount,
            reachScore,
            bio: resolvedBio.slice(0, 380),
            lastAnalyzedAt: nowIso,
          },
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }

      const pageRef = doc(db, `users/${uid}/connectedPages`, platform);
      try {
        const existingSnap = await getDoc(pageRef);
        const commonFields = {
          handle: parsed.handle.slice(0, 64),
          niche: resolvedNiche,
          title: (parsed.snapshot.title || `@${parsed.handle}`).slice(0, 140),
          bio: resolvedBio,
          avatarUrl: (parsed.snapshot.avatarUrl || '').slice(0, 500),
          followers,
          following,
          postsCount,
          reachScore,
          bioScore: Math.min(100, Math.max(0, Math.round(parsed.audit.bioScore ?? 70))),
          hookScore: Math.min(100, Math.max(0, Math.round(parsed.audit.hookScore ?? 70))),
          consistencyScore: Math.min(100, Math.max(0, Math.round(parsed.audit.consistencyScore ?? 70))),
          summary: (parsed.audit.summary || '').slice(0, 2000),
          urgentFixes: (parsed.audit.urgentFixes || []).slice(0, 6).map((x) => String(x).slice(0, 200)),
          fetchNote: (parsed.snapshot.fetchNote || '').slice(0, 400),
          lastAnalyzedAt: nowIso,
          updatedAt: serverTimestamp(),
        };
        if (existingSnap.exists()) {
          await updateDoc(pageRef, commonFields);
        } else {
          await setDoc(pageRef, {
            id: platform,
            userId: uid,
            platform,
            ...commonFields,
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/connectedPages/${platform}`);
      }
    },
    [profile?.niche],
  );

  // Flush any page connected before Google sign-in once user logs in or buys subscription
  useEffect(() => {
    if (!authReady || !user) return;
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
          user.uid,
          draft.parsed,
          draft.niche || '',
          draft.manualBio || '',
          draft.platform || 'instagram',
        );
      }
    } catch {
      // ignore invalid storage payload
    }
  }, [authReady, user, persistConnectedPage]);

  const requireSignedIn = async (): Promise<User | null> => {
    if (user) return user;
    try {
      const signedIn = await signInWithGoogle();
      if (signedIn) {
        showToast('خوش آمدید! حساب شما متصل شد.');
      }
      return signedIn;
    } catch {
      showToast('برای ذخیره و همگام‌سازی، لطفاً ورود با گوگل را تایید کنید.');
      return null;
    }
  };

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

      if (user) {
        await persistConnectedPage(user.uid, parsed, niche, manualBio, platform);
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
        showToast(`پیج @${parsed.handle} آنالیز شد. برای ذخیره دائمی وارد حساب گوگل شوید.`);
      }
    } catch {
      showToast('خطا در اتصال به سرور آنالیز');
    }
  };

  const handleAddDmThread = async (payload: {
    platform: SocialPlatform;
    customerName: string;
    customerHandle: string;
    lastMessage: string;
  }) => {
    const activeUser = await requireSignedIn();
    if (!activeUser) return;
    const id = `dm_${Date.now()}`;
    try {
      await setDoc(doc(db, `users/${activeUser.uid}/dmThreads`, id), {
        id,
        userId: activeUser.uid,
        platform: payload.platform,
        customerName: payload.customerName.slice(0, 100),
        customerHandle: payload.customerHandle.slice(0, 64),
        lastMessage: payload.lastMessage.slice(0, 1200),
        status: 'unread',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('پیام مشتری در صندوق پیگیری ذخیره شد.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${activeUser.uid}/dmThreads/${id}`);
    }
  };

  const handleUpdateDmThread = async (
    thread: DmThread,
    patch: Partial<Pick<DmThread, 'aiSuggestedReply' | 'status'>>,
  ) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, `users/${user.uid}/dmThreads`, thread.id), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/dmThreads/${thread.id}`);
    }
  };

  const handleDeleteDmThread = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, `users/${user.uid}/dmThreads`, id));
      showToast('پیام از صندوق حذف شد.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/dmThreads/${id}`);
    }
  };

  const handleSelectEnergy = async (level: number) => {
    setProfile((prev) => (prev ? { ...prev, dailyEnergy: level } : prev));
    if (!user) return;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        dailyEnergy: level,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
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
    const activeUser = await requireSignedIn();
    if (!activeUser) return;
    const id = `st_${Date.now()}`;
    const storyDoc: ScheduledStory = {
      id,
      userId: activeUser.uid,
      title: payload.title.slice(0, 140),
      captionText: payload.captionText.slice(0, 1000),
      scheduledDate: payload.scheduledDate,
      scheduledTime: payload.scheduledTime,
      status: payload.status,
      canvasDataUrl: payload.canvasDataUrl.slice(0, 390000),
      aspectRatio: payload.aspectRatio,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, `users/${activeUser.uid}/stories`, id), storyDoc);
      showToast(`استوری برای ساعت ${payload.scheduledTime} در صف ۵ تایی ذخیره شد.`);
      setActiveTab('plan');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${activeUser.uid}/stories/${id}`);
    }
  };

  const handleSaveIdea = async (idea: {
    kind: SavedIdea['kind'];
    title: string;
    content: string;
    sourceAgent: string;
  }) => {
    const activeUser = await requireSignedIn();
    if (!activeUser) return;
    const id = `id_${Date.now()}`;
    try {
      await setDoc(doc(db, `users/${activeUser.uid}/ideas`, id), {
        id,
        userId: activeUser.uid,
        kind: idea.kind,
        title: idea.title.slice(0, 140),
        content: idea.content.slice(0, 4900),
        sourceAgent: idea.sourceAgent.slice(0, 80),
        niche: (profile?.niche || '').slice(0, 200),
        createdAt: serverTimestamp(),
      });
      showToast('در بانک ایده‌ها ذخیره شد.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${activeUser.uid}/ideas/${id}`);
    }
  };

  const handleDeleteIdea = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, `users/${user.uid}/ideas`, id));
      showToast('ایده حذف شد.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/ideas/${id}`);
    }
  };

  const handleAddAutoReplyRule = async (rule: {
    triggerType: 'dm' | 'comment';
    keyword: string;
    replyTemplate: string;
    tone: 'friendly' | 'sales' | 'professional';
    autoSendEnabled: boolean;
  }) => {
    const activeUser = await requireSignedIn();
    if (!activeUser) return;
    const id = `ar_${Date.now()}`;
    try {
      await setDoc(doc(db, `users/${activeUser.uid}/autoReplies`, id), {
        id,
        userId: activeUser.uid,
        ...rule,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('پاسخ خودکار ذخیره شد.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${activeUser.uid}/autoReplies/${id}`);
    }
  };

  const handleToggleAutoReply = async (rule: AutoReplyRule) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, `users/${user.uid}/autoReplies`, rule.id), {
        autoSendEnabled: !rule.autoSendEnabled,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/autoReplies/${rule.id}`);
    }
  };

  const handleDeleteAutoReply = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, `users/${user.uid}/autoReplies`, id));
      showToast('حذف شد.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/autoReplies/${id}`);
    }
  };

  const handleToggleTask = async (task: DailyTask) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, `users/${user.uid}/tasks`, task.id), {
        completed: !task.completed,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/tasks/${task.id}`);
    }
  };

  const handleReplaceAlgorithmTasks = async (
    dayKey: string,
    items: { title: string; subtitle: string; category: 'algorithm' | 'content' | 'engagement' }[],
  ) => {
    const activeUser = await requireSignedIn();
    if (!activeUser) return;
    try {
      const existingSnap = await getDocs(
        query(collection(db, `users/${activeUser.uid}/tasks`), where('dayKey', '==', dayKey), limit(20)),
      );
      for (const d of existingSnap.docs) {
        await deleteDoc(d.ref);
      }
      for (let i = 0; i < items.length; i++) {
        const id = `tsk_${Date.now()}_${i}`;
        await setDoc(doc(db, `users/${activeUser.uid}/tasks`, id), {
          id,
          userId: activeUser.uid,
          dayKey,
          title: items[i].title.slice(0, 200),
          subtitle: items[i].subtitle.slice(0, 300),
          category: items[i].category,
          completed: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${activeUser.uid}/tasks`);
    }
  };

  const handleAddTasksFromCouncil = async (
    items: { title: string; subtitle: string; category: string }[],
  ) => {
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
    if (!user) return;
    try {
      await updateDoc(doc(db, `users/${user.uid}/stories`, story.id), {
        status: 'published',
        updatedAt: serverTimestamp(),
      });
      showToast('وضعیت استوری به «منتشر شد» تغییر کرد.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/stories/${story.id}`);
    }
  };

  const handleDeleteStory = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, `users/${user.uid}/stories`, id));
      showToast('استوری از صف حذف شد.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/stories/${id}`);
    }
  };

  const handleSendMessage = async (channel: 'persian_collab' | 'support_dm', text: string) => {
    const activeUser = await requireSignedIn();
    if (!activeUser) return;
    const id = `msg_${Date.now()}`;
    const primaryHandle =
      profile?.instagramHandle ||
      profile?.eitaaHandle ||
      profile?.rubikaHandle ||
      profile?.baleHandle ||
      '';
    try {
      await setDoc(doc(db, 'communityMessages', id), {
        id,
        senderId: activeUser.uid,
        senderName: (profile?.displayName || activeUser.displayName || 'کاربر').slice(0, 100),
        senderHandle: primaryHandle.slice(0, 64),
        recipientId: channel === 'support_dm' ? 'support' : 'club_feed',
        channel,
        text: text.slice(0, 1200),
        flagged: false,
        status: 'active',
        createdAt: serverTimestamp(),
      });
      showToast('پیام ارسال شد.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `communityMessages/${id}`);
    }
  };

  const handleSubmitSubscriptionRequest = async (payload: {
    requestedPlan: SubscriptionPlanId;
    amountToman: number;
    trackingCode: string;
  }) => {
    const activeUser = await requireSignedIn();
    if (!activeUser) return;
    const id = `sub_${Date.now()}`;
    const primaryHandle =
      profile?.instagramHandle ||
      profile?.eitaaHandle ||
      profile?.rubikaHandle ||
      profile?.baleHandle ||
      '';
    try {
      await setDoc(doc(db, 'subscriptionRequests', id), {
        id,
        userId: activeUser.uid,
        userEmail: (profile?.email || activeUser.email || `${activeUser.uid}@instaclub.local`).slice(0, 200),
        userName: (profile?.displayName || activeUser.displayName || 'کاربر اینستا کلاب').slice(0, 100),
        instagramHandle: primaryHandle.slice(0, 64),
        requestedPlan: payload.requestedPlan,
        amountToman: Math.max(0, Math.round(payload.amountToman)),
        trackingCode: payload.trackingCode.slice(0, 120),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('درخواست اشتراک ثبت شد و برای تایید مدیریت ارسال گردید.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `subscriptionRequests/${id}`);
    }
  };

  const handleAdminSetUserPlan = async (
    targetUser: UserProfile,
    planTier: 'free' | 'pro',
    durationDays: number,
    recordAmountToman = 0,
  ) => {
    if (!isAdmin) return;
    const expiresAt =
      planTier === 'pro'
        ? new Date(Date.now() + Math.max(1, durationDays) * 86_400_000).toISOString()
        : '';
    try {
      await updateDoc(doc(db, 'users', targetUser.uid), {
        planTier,
        subscriptionExpiresAt: expiresAt,
        subscriptionNote:
          planTier === 'pro' ? `فعال‌سازی ${durationDays} روزه توسط مدیریت` : 'تغییر به پلن رایگان',
        updatedAt: serverTimestamp(),
      });
      if (planTier === 'pro' && recordAmountToman >= 0) {
        const requestedPlan: SubscriptionPlanId =
          durationDays >= 300 ? 'pro_1y' : durationDays >= 80 ? 'pro_3m' : 'pro_1m';
        const reqId = `adm_${Date.now()}`;
        await setDoc(doc(db, 'subscriptionRequests', reqId), {
          id: reqId,
          userId: targetUser.uid,
          userEmail: (targetUser.email || `${targetUser.uid}@instaclub.local`).slice(0, 200),
          userName: (targetUser.displayName || 'کاربر').slice(0, 100),
          instagramHandle: (
            targetUser.instagramHandle ||
            targetUser.eitaaHandle ||
            targetUser.rubikaHandle ||
            targetUser.baleHandle ||
            ''
          ).slice(0, 64),
          requestedPlan,
          amountToman: Math.max(0, Math.round(recordAmountToman)),
          trackingCode: `اعطای دستی مدیر (${durationDays} روز)`,
          status: 'approved',
          adminNote: 'ثبت مستقیم در پنل مدیریت و حسابداری',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      showToast(
        planTier === 'pro'
          ? `اشتراک Pro (${durationDays} روز) برای ${targetUser.displayName} فعال و در حسابداری ثبت شد.`
          : `اشتراک ${targetUser.displayName} به رایگان تغییر کرد.`,
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
    }
  };

  const handleAdminReviewSubscription = async (
    req: SubscriptionRequest,
    approve: boolean,
    adminNote: string,
  ) => {
    if (!isAdmin) return;
    const days = req.requestedPlan === 'pro_1y' ? 365 : req.requestedPlan === 'pro_3m' ? 90 : 30;
    try {
      await updateDoc(doc(db, 'subscriptionRequests', req.id), {
        status: approve ? 'approved' : 'rejected',
        adminNote: adminNote.slice(0, 300),
        updatedAt: serverTimestamp(),
      });
      if (approve) {
        const expiresAt = new Date(Date.now() + days * 86_400_000).toISOString();
        await updateDoc(doc(db, 'users', req.userId), {
          planTier: 'pro',
          subscriptionExpiresAt: expiresAt,
          subscriptionNote: `تایید فیش (${req.trackingCode})`.slice(0, 200),
          updatedAt: serverTimestamp(),
        });
      }
      showToast(approve ? 'درخواست تایید و اشتراک Pro فعال شد.' : 'درخواست اشتراک رد شد.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `subscriptionRequests/${req.id}`);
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
      await setDoc(doc(db, 'appConfig', 'main'), {
        id: 'main',
        dailyAlgorithmTip: nextConfig.dailyAlgorithmTip.slice(0, 1000),
        announcement: nextConfig.announcement.slice(0, 400),
        proMonthlyPrice: Math.max(0, Math.round(nextConfig.proMonthlyPrice)),
        proQuarterlyPrice: Math.max(0, Math.round(nextConfig.proQuarterlyPrice)),
        proYearlyPrice: Math.max(0, Math.round(nextConfig.proYearlyPrice)),
        paymentCardNumber: nextConfig.paymentCardNumber.slice(0, 64),
        paymentCardOwner: nextConfig.paymentCardOwner.slice(0, 120),
        paymentLink: nextConfig.paymentLink.slice(0, 300),
        supportContact: nextConfig.supportContact.slice(0, 120),
        updatedAt: serverTimestamp(),
      });
      showToast('تنظیمات سایت و اشتراک با موفقیت ذخیره شد.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'appConfig/main');
    }
  };

  const handleAdminToggleBan = async (targetUser: UserProfile, ban: boolean, reason: string) => {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'users', targetUser.uid), {
        status: ban ? 'banned' : 'active',
        banReason: ban ? reason.slice(0, 300) : '',
        updatedAt: serverTimestamp(),
      });
      showToast(ban ? `پیج ${targetUser.displayName} مسدود و اخراج شد.` : 'مسدودیت برداشته شد.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
    }
  };

  const handleAdminFlagMessage = async (
    msg: CommunityMessage,
    flag: boolean,
    remove: boolean,
  ) => {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'communityMessages', msg.id), {
        flagged: flag,
        status: remove ? 'removed' : msg.status,
        flagReason: flag ? 'بررسی ضدکلاهبرداری مدیر' : '',
      });
      showToast(remove ? 'پیام حذف شد.' : flag ? 'پیام علامت‌گذاری شد.' : 'هشدار برداشته شد.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `communityMessages/${msg.id}`);
    }
  };

  if (isMobileAuthBridge) {
    const startMobileBridgeRedirect = async () => {
      setMobileBridgeBusy(true);
      setMobileBridgeError('');
      try {
        await startGoogleRedirectForMobileBridge();
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/unauthorized-domain') {
          setMobileBridgeError(
            'دامنه insta.dokanoapp.ir باید در Firebase → Authentication → Authorized domains اضافه شود.',
          );
        } else {
          setMobileBridgeError('ورود با گوگل تکمیل نشد. گزینه روش جایگزین را امتحان کنید.');
        }
        setMobileBridgeBusy(false);
      }
    };
    const startMobileBridgePopup = async () => {
      setMobileBridgeBusy(true);
      setMobileBridgeError('');
      try {
        const deepLinkUrl = await triggerGooglePopupForMobileBridge();
        setMobileDeepLinkUrl(deepLinkUrl);
        window.location.href = deepLinkUrl;
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/unauthorized-domain') {
          setMobileBridgeError(
            'دامنه insta.dokanoapp.ir باید در Firebase → Authentication → Authorized domains اضافه شود.',
          );
        } else {
          setMobileBridgeError('پنجره ورود گوگل در این مرورگر مسدود شد. روی دکمه اصلی بالا بزنید.');
        }
      } finally {
        setMobileBridgeBusy(false);
      }
    };
    return (
      <div
        dir="rtl"
        className="min-h-dvh flex items-center justify-center bg-[#07080D] text-[#F4F5F8] p-6"
      >
        <div className="max-w-sm w-full rounded-2xl surface-card p-6 text-center space-y-4">
          <img
            src="/pwa-192x192.png"
            alt="اینستا کلاب"
            className="w-16 h-16 rounded-2xl mx-auto object-cover"
          />
          <h1 className="text-lg font-extrabold">ورود امن به اپلیکیشن اینستا کلاب</h1>
          {mobileDeepLinkUrl ? (
            <>
              <p className="text-xs text-emerald-400 leading-relaxed font-semibold">
                حساب گوگل شما تایید شد! اگر به صورت خودکار به اپلیکیشن برنگشتید، دکمه زیر را لمس کنید.
              </p>
              <a
                href={mobileDeepLinkUrl}
                className="btn-primary block w-full py-3 rounded-xl text-sm font-bold"
              >
                بازگشت به اپلیکیشن اینستا کلاب
              </a>
            </>
          ) : (
            <>
              <p className="text-xs text-slate-300 leading-relaxed">
                برای تایید حساب گوگل و بازگشت خودکار به اپلیکیشن نصبی، دکمه زیر را لمس کنید.
              </p>
              {mobileBridgeError && (
                <p className="text-xs text-rose-400 leading-relaxed">{mobileBridgeError}</p>
              )}
              <button
                type="button"
                disabled={mobileBridgeBusy}
                onClick={() => void startMobileBridgeRedirect()}
                className="btn-primary w-full py-3 rounded-xl text-sm font-bold cursor-pointer disabled:opacity-60"
              >
                {mobileBridgeBusy ? 'در حال اتصال به گوگل...' : 'تایید حساب گوگل و ورود'}
              </button>
              <button
                type="button"
                disabled={mobileBridgeBusy}
                onClick={() => void startMobileBridgePopup()}
                className="w-full py-2.5 rounded-xl surface-recessed text-xs font-semibold text-slate-300 cursor-pointer disabled:opacity-60"
              >
                روش جایگزین (پنجره بازشو)
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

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
            onClick={() => void signOutAccount()}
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
            {user ? (
              <button
                type="button"
                onClick={() => openClubSection('subscription')}
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl surface-recessed text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer max-w-[140px]"
              >
                {profile?.planTier === 'pro' && <Crown className="w-3.5 h-3.5 text-[#FF3E6C] shrink-0" />}
                <span className="truncate">
                  {profile?.instagramHandle ||
                  profile?.eitaaHandle ||
                  profile?.rubikaHandle ||
                  profile?.baleHandle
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
                onClick={() => void requireSignedIn()}
                className="btn-tactile px-3.5 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
              >
                ورود با گوگل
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
            dmThreads={dmThreads}
            scheduledStories={scheduledStories}
            savedIdeas={savedIdeas}
            metaStatus={metaStatus}
            onRefreshPage={handleConnectPlatform}
            onAddDmThread={handleAddDmThread}
            onUpdateDmThread={handleUpdateDmThread}
            onDeleteDmThread={handleDeleteDmThread}
            onNavigate={setActiveTab}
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
                <span>تدوینگر ویدیو و ریلز (AI)</span>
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
              <VideoStudio niche={profile?.niche || ''} onToast={showToast} />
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
            onAdminToggleBan={handleAdminToggleBan}
            onAdminFlagMessage={handleAdminFlagMessage}
            onSignOut={signOutAccount}
            onSignIn={async () => {
              await requireSignedIn();
            }}
            onToast={showToast}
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

