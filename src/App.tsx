import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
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
  Bot,
  CalendarCheck2,
  Crown,
  Home,
  Megaphone,
  Palette,
  ShieldAlert,
  ShieldCheck,
  UserCircle2,
} from 'lucide-react';
import { AgentsHub } from './components/AgentsHub';
import { ClubAndAdmin, type ClubSectionTab } from './components/ClubAndAdmin';
import { HomeView } from './components/HomeView';
import { PlanAndSchedule } from './components/PlanAndSchedule';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallBanner';
import { StoryStudio } from './components/StoryStudio';
import { useStoryNotifications } from './hooks/usePWA';
import {
  auth,
  db,
  ensureUserProfile,
  handleFirestoreError,
  isVerifiedAdminUser,
  OperationType,
  signInWithGoogle,
  signOutAccount,
} from './lib/firebase';
import type {
  AppConfig,
  AppTab,
  AutoReplyRule,
  CommunityMessage,
  DailyTask,
  InstagramAuditResult,
  MetaStatus,
  SavedIdea,
  ScheduledStory,
  StorySlideDraft,
  SubscriptionPlanId,
  SubscriptionRequest,
  UserProfile,
} from './types';

const NAV_ITEMS: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'خانه', icon: Home },
  { id: 'story', label: 'طراحی استوری', icon: Palette },
  { id: 'agents', label: 'تیم ایجنت‌ها', icon: Bot },
  { id: 'plan', label: 'برنامه', icon: CalendarCheck2 },
  { id: 'club', label: 'کلاب و اشتراک', icon: UserCircle2 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [clubSection, setClubSection] = useState<ClubSectionTab>('subscription');
  const [isDark, setIsDark] = useState(true);
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [scheduledStories, setScheduledStories] = useState<ScheduledStory[]>([]);
  const [savedIdeas, setSavedIdeas] = useState<SavedIdea[]>([]);
  const [autoReplyRules, setAutoReplyRules] = useState<AutoReplyRule[]>([]);
  const [tasks, setTasks] = useState<DailyTask[]>([]);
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
  }, [isDark]);

  // Fetch Meta readiness from Express server
  useEffect(() => {
    fetch('/api/meta/status')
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

    return () => {
      unsubProfile();
      unsubAppConfig();
      unsubStories();
      unsubIdeas();
      unsubRules();
      unsubTasks();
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

  const requireSignedIn = async (): Promise<User | null> => {
    if (user) return user;
    try {
      const signedIn = await signInWithGoogle();
      showToast('خوش آمدید! حساب شما متصل شد.');
      return signedIn;
    } catch {
      showToast('برای ذخیره و همگام‌سازی، لطفاً ورود با گوگل را تایید کنید.');
      return null;
    }
  };

  const handleConnectInstagram = async (
    handleOrUrl: string,
    niche: string,
    manualBio: string,
  ) => {
    try {
      const res = await fetch('/api/instagram/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ handleOrUrl, niche, manualBio }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'خطا در اتصال پیج');
        return;
      }
      const parsed = data as InstagramAuditResult;
      setAuditResult(parsed);
      showToast(`پیج @${parsed.handle} متصل و آنالیز شد.`);

      if (user) {
        const userRef = doc(db, 'users', user.uid);
        try {
          await updateDoc(userRef, {
            instagramHandle: parsed.handle,
            instagramConnected: true,
            niche: niche || parsed.audit.inferredNiche || profile?.niche || 'عمومی',
            instagramStats: {
              followers: parsed.snapshot.followers ?? 0,
              following: parsed.snapshot.following ?? 0,
              postsCount: parsed.snapshot.postsCount ?? 0,
              reachScore: parsed.audit.reachScore ?? 70,
              bio: (parsed.snapshot.bioSnippet || manualBio || '').slice(0, 380),
              lastAnalyzedAt: new Date().toISOString(),
            },
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
        }
      }
    } catch {
      showToast('خطا در اتصال به سرور آنالیز');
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
    try {
      await setDoc(doc(db, 'communityMessages', id), {
        id,
        senderId: activeUser.uid,
        senderName: (profile?.displayName || activeUser.displayName || 'کاربر').slice(0, 100),
        senderHandle: (profile?.instagramHandle || '').slice(0, 64),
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
    try {
      await setDoc(doc(db, 'subscriptionRequests', id), {
        id,
        userId: activeUser.uid,
        userEmail: (profile?.email || activeUser.email || `${activeUser.uid}@instaclub.local`).slice(0, 200),
        userName: (profile?.displayName || activeUser.displayName || 'کاربر اینستا کلاب').slice(0, 100),
        instagramHandle: (profile?.instagramHandle || '').slice(0, 64),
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
          planTier === 'pro' ? `تمدید ${durationDays} روزه توسط مدیریت` : 'تغییر به پلن رایگان',
        updatedAt: serverTimestamp(),
      });
      showToast(
        planTier === 'pro'
          ? `اشتراک Pro برای ${targetUser.displayName} فعال شد.`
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

  return (
    <div dir="rtl" className="min-h-dvh flex flex-col bg-[#F6F6F9] dark:bg-[#0B0D14] text-[#11131C] dark:text-[#F4F5F8]">
      {/* Safe-area Top Bar (3-zone contract) */}
      <header className="sticky top-0 z-40 pt-safe bg-[#F6F6F9]/90 dark:bg-[#0B0D14]/90 backdrop-blur-md border-b border-black/10 dark:border-white/10">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          {/* Zone 1: Brand */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src="/src/assets/images/instaclub_logo_mark_1797524857565.jpg"
              alt="اینستا کلاب"
              className="w-8 h-8 rounded-xl object-cover border border-white/10"
            />
            <span className="text-base font-extrabold tracking-tight">اینستا کلاب</span>
          </button>

          {/* Zone 2: Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition cursor-pointer ${
                  activeTab === item.id
                    ? 'border-[#FF3E6C] text-[#FF3E6C] font-bold'
                    : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Admin Shortcut / Subscription / Account */}
          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => openClubSection('admin')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#7B42F6] text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-black/10 dark:border-white/15 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {profile?.planTier === 'pro' && <Crown className="w-3.5 h-3.5 text-[#FF3E6C]" />}
                <span>
                  {profile?.instagramHandle ? `@${profile.instagramHandle}` : 'اشتراک و حساب'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void requireSignedIn()}
                className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                ورود با گوگل
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-5 pb-24 md:pb-10 space-y-4">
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

        {activeTab === 'home' && (
          <HomeView
            profile={profile}
            isAdmin={isAdmin}
            scheduledStories={scheduledStories}
            auditResult={auditResult}
            onConnectInstagram={handleConnectInstagram}
            onSelectEnergy={handleSelectEnergy}
            onNavigate={setActiveTab}
            onOpenClubSection={openClubSection}
            onSendSlidesToStoryStudio={(slides) => {
              setIncomingDrafts(slides);
              setActiveTab('story');
            }}
          />
        )}

        {activeTab === 'story' && (
          <StoryStudio
            incomingDrafts={incomingDrafts}
            scheduledCountToday={todayScheduledCount}
            onSaveScheduledStory={handleSaveScheduledStory}
            onToast={showToast}
          />
        )}

        {activeTab === 'agents' && (
          <AgentsHub
            niche={profile?.niche || ''}
            instagramHandle={profile?.instagramHandle || ''}
            savedIdeas={savedIdeas}
            autoReplyRules={autoReplyRules}
            onSaveIdea={handleSaveIdea}
            onDeleteIdea={handleDeleteIdea}
            onAddAutoReplyRule={handleAddAutoReplyRule}
            onToggleAutoReply={handleToggleAutoReply}
            onDeleteAutoReply={handleDeleteAutoReply}
            onSendSlidesToStoryStudio={(slides) => {
              setIncomingDrafts(slides);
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
      </main>

      {/* Mobile 5-Tab Bottom Bar with Safe Area */}
      <nav
        aria-label="ناوبری اصلی"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 pb-safe bg-[#F6F6F9]/95 dark:bg-[#0B0D14]/95 backdrop-blur-md border-t border-black/10 dark:border-white/10"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] transition cursor-pointer ${
                  active ? 'text-[#FF3E6C]' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-semibold mt-1 whitespace-nowrap">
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
                setAlertBanner(null);
                setActiveTab('plan');
              }}
              className="px-3 py-1.5 rounded-lg bg-[#FF3E6C] text-white text-xs font-semibold cursor-pointer"
            >
              مشاهده صف انتشار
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

