import { useCallback, useEffect, useRef, useState } from 'react';
import { LocalNotifications } from '@capacitor/local-notifications';
import { isNativeApp } from '../lib/api';
import type { ScheduledStory } from '../types';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(() => isNativeApp());
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      isNativeApp() ||
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(!isNativeApp() && /iphone|ipad|ipod/.test(ua));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  }, [deferredPrompt]);

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}

export function useStoryNotifications(
  scheduledStories: ScheduledStory[],
  onNotifyBanner: (title: string, body: string) => void,
) {
  const [permission, setPermission] = useState<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'default',
  );
  const notifiedKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!isNativeApp()) return;
    LocalNotifications.checkPermissions()
      .then((res) => {
        if (res.display === 'granted') setPermission('granted');
        else if (res.display === 'denied') setPermission('denied');
      })
      .catch(() => {});
  }, []);

  const requestPermission = useCallback(async () => {
    if (isNativeApp()) {
      try {
        const res = await LocalNotifications.requestPermissions();
        const mapped: NotificationPermission = res.display === 'granted' ? 'granted' : 'denied';
        setPermission(mapped);
        return mapped;
      } catch {
        return 'denied' as NotificationPermission;
      }
    }
    if (typeof Notification === 'undefined') {
      return 'denied' as NotificationPermission;
    }
    const res = await Notification.requestPermission();
    setPermission(res);
    return res;
  }, []);

  const triggerSystemNotification = useCallback(
    async (title: string, body: string) => {
      onNotifyBanner(title, body);
      if (isNativeApp()) {
        try {
          const check = await LocalNotifications.checkPermissions();
          if (check.display !== 'granted') {
            await LocalNotifications.requestPermissions();
          }
          await LocalNotifications.schedule({
            notifications: [
              {
                id: Math.floor(Date.now() % 2_000_000_000),
                title,
                body,
                schedule: { at: new Date(Date.now() + 800) },
              },
            ],
          });
          return;
        } catch {
          // fallback to banner already shown
        }
      }
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
        return;
      }
      try {
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) {
            await reg.showNotification(title, {
              body,
              icon: '/pwa-192x192.png',
              badge: '/favicon-64.png',
              dir: 'rtl',
              lang: 'fa',
              tag: 'instaclub-schedule',
            });
            return;
          }
        }
        new Notification(title, {
          body,
          icon: '/pwa-192x192.png',
          dir: 'rtl',
          lang: 'fa',
        });
      } catch {
        // Fallback to in-app banner already fired above
      }
    },
    [onNotifyBanner],
  );

  useEffect(() => {
    const checkDueStories = () => {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const currentHHMM = `${hh}:${mm}`;
      const todayISO = now.toISOString().slice(0, 10);

      for (const story of scheduledStories) {
        if (story.status !== 'scheduled' || !story.scheduledTime) continue;
        const targetDate = story.scheduledDate || todayISO;
        const notifyKey = `${story.id}_${targetDate}_${story.scheduledTime}`;
        if (
          targetDate === todayISO &&
          story.scheduledTime === currentHHMM &&
          !notifiedKeysRef.current.has(notifyKey)
        ) {
          notifiedKeysRef.current.add(notifyKey);
          void triggerSystemNotification(
            'زمان انتشار استوری رسید | اینستا کلاب',
            `استوری «${story.title}» آماده انتشار است. برای اشتراک‌گذاری سریع لمس کنید.`,
          );
        }
      }
    };

    const id = window.setInterval(checkDueStories, 20_000);
    checkDueStories();
    return () => window.clearInterval(id);
  }, [scheduledStories, triggerSystemNotification]);

  return {
    permission,
    requestPermission,
    triggerSystemNotification,
  };
}
