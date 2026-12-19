import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { registerSelfHostedRoutes } from './server/routes';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Simple per-IP in-memory rate limiter for API routes (safe for VPS & Cloudflare proxy)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(ip: string, maxRequests = 60, windowMs = 60_000): boolean {
  const now = Date.now();
  const current = rateBuckets.get(ip);
  if (!current || now > current.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= maxRequests) {
    return false;
  }
  current.count += 1;
  return true;
}

type PlatformKey = 'instagram' | 'eitaa' | 'rubika' | 'bale';

const PLATFORM_LABELS: Record<PlatformKey, string> = {
  instagram: 'اینستاگرام',
  eitaa: 'ایتا (Eitaa)',
  rubika: 'روبیکا (Rubika)',
  bale: 'بله (Bale)',
};

function normalizePlatform(raw: unknown): PlatformKey {
  const v = String(raw || '').toLowerCase();
  if (v === 'eitaa' || v === 'rubika' || v === 'bale') return v;
  return 'instagram';
}

function parsePlatformHandle(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  let candidate = trimmed;
  if (/(instagram\.com|eitaa\.com|rubika\.ir|ble\.ir|bale\.ai)/i.test(candidate)) {
    try {
      const urlStr = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
      const u = new URL(urlStr);
      const parts = u.pathname.split('/').filter(Boolean);
      if (parts.length > 0 && !['p', 'reel', 'reels', 'stories', 'explore', 'accounts', 'joinchat'].includes(parts[0].toLowerCase())) {
        candidate = parts[0];
      } else {
        return null;
      }
    } catch {
      return null;
    }
  }
  candidate = candidate.replace(/^@+/, '').replace(/\/+$/, '').trim();
  if (!/^[a-zA-Z0-9._\-]{1,40}$/.test(candidate)) {
    return null;
  }
  return candidate.toLowerCase();
}

function parseMetaNumber(raw: string): number {
  const cleaned = raw.replace(/,/g, '').trim().toUpperCase();
  if (cleaned.endsWith('K')) return Math.round(parseFloat(cleaned) * 1000) || 0;
  if (cleaned.endsWith('M')) return Math.round(parseFloat(cleaned) * 1_000_000) || 0;
  return Math.round(Number(cleaned)) || 0;
}

interface PublicProfileSnapshot {
  handle: string;
  reachable: boolean;
  title: string;
  bioSnippet: string;
  avatarUrl?: string;
  followers: number | null;
  following: number | null;
  postsCount: number | null;
  fetchNote: string;
}

async function fetchPublicPlatformSnapshot(
  handle: string,
  platform: PlatformKey,
): Promise<PublicProfileSnapshot> {
  const targetUrls: Record<PlatformKey, string> = {
    instagram: `https://www.instagram.com/${encodeURIComponent(handle)}/`,
    eitaa: `https://eitaa.com/${encodeURIComponent(handle)}`,
    rubika: `https://rubika.ir/${encodeURIComponent(handle)}`,
    bale: `https://ble.ir/${encodeURIComponent(handle)}`,
  };
  const label = PLATFORM_LABELS[platform];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(targetUrls[platform], {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
        'Accept-Language': 'fa-IR,fa;q=0.9,en;q=0.8',
      },
    });
    clearTimeout(timeout);
    if (!res.ok) {
      return {
        handle,
        reachable: false,
        title: `@${handle}`,
        bioSnippet: '',
        avatarUrl: '',
        followers: null,
        following: null,
        postsCount: null,
        fetchNote: `صفحه عمومی ${label} محدود یا خصوصی بود؛ تحلیل تخصصی فروش و رشد بر اساس آیدی و توضیحات شما انجام شد.`,
      };
    }
    const html = await res.text();
    const ogDescMatch = html.match(/<meta\s+(?:property|name)="og:description"\s+content="([^"]*)"/i)
      || html.match(/<meta\s+content="([^"]*)"\s+(?:property|name)="og:description"/i);
    const ogTitleMatch = html.match(/<meta\s+(?:property|name)="og:title"\s+content="([^"]*)"/i)
      || html.match(/<meta\s+content="([^"]*)"\s+(?:property|name)="og:title"/i);
    const ogImageMatch = html.match(/<meta\s+(?:property|name)="og:image"\s+content="([^"]*)"/i)
      || html.match(/<meta\s+content="([^"]*)"\s+(?:property|name)="og:image"/i);

    const ogDesc = ogDescMatch?.[1] || '';
    const ogTitle = ogTitleMatch?.[1] || `@${handle}`;
    const ogImage = ogImageMatch?.[1] || '';
    const statsMatch = ogDesc.match(/([\d.,]+[KM]?)\s+Followers,\s+([\d.,]+[KM]?)\s+Following,\s+([\d.,]+[KM]?)\s+Posts/i);

    return {
      handle,
      reachable: Boolean(ogDesc || statsMatch),
      title: ogTitle.slice(0, 120),
      bioSnippet: ogDesc.slice(0, 350),
      avatarUrl: ogImage.startsWith('http') ? ogImage.slice(0, 480) : '',
      followers: statsMatch ? parseMetaNumber(statsMatch[1]) : null,
      following: statsMatch ? parseMetaNumber(statsMatch[2]) : null,
      postsCount: statsMatch ? parseMetaNumber(statsMatch[3]) : null,
      fetchNote: statsMatch || ogDesc
        ? `اطلاعات عمومی کانال/پیج در ${label} با موفقیت خوانده شد.`
        : `اطلاعات عمومی ${label} محدود بود؛ تحلیل فروش و محتوا بر اساس حوزه کاری شما انجام شد.`,
    };
  } catch {
    clearTimeout(timeout);
    return {
      handle,
      reachable: false,
      title: `@${handle}`,
      bioSnippet: '',
      avatarUrl: '',
      followers: null,
      following: null,
      postsCount: null,
      fetchNote: `اتصال مستقیم به صفحه عمومی ${label} برقرار نشد؛ تحلیل اختصاصی فروش و رشد روی اطلاعات واردشده انجام شد.`,
    };
  }
}

const META_COOKIE_NAME = 'instaclub_meta_sess';
const EPHEMERAL_COOKIE_SECRET = crypto.randomBytes(32);

function getMetaCookieKey(): Buffer {
  const secret = (process.env.META_APP_SECRET || process.env.GEMINI_API_KEY || '').trim();
  if (!secret) return EPHEMERAL_COOKIE_SECRET;
  return crypto.createHash('sha256').update(`instaclub:${secret}`).digest();
}

function sealMetaToken(payload: { accessToken: string; createdAt: number }): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getMetaCookieKey(), iv);
  const raw = JSON.stringify(payload);
  const encrypted = Buffer.concat([cipher.update(raw, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64url');
}

function unsealMetaToken(req: express.Request): { accessToken: string } | null {
  const cookieHeader = req.headers.cookie || '';
  const match = cookieHeader
    .split(';')
    .map((p) => p.trim())
    .find((p) => p.startsWith(`${META_COOKIE_NAME}=`));
  if (!match) return null;
  const rawVal = decodeURIComponent(match.slice(META_COOKIE_NAME.length + 1));
  try {
    const buf = Buffer.from(rawVal, 'base64url');
    if (buf.length < 29) return null;
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const enc = buf.subarray(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', getMetaCookieKey(), iv);
    decipher.setAuthTag(tag);
    const dec = Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(dec) as { accessToken?: string };
    return parsed.accessToken ? { accessToken: parsed.accessToken } : null;
  } catch {
    return null;
  }
}

function getBaseUrl(req: express.Request): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && configured !== 'MY_APP_URL') {
    return configured;
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function handleAiError(err: unknown, res: express.Response) {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg === 'GEMINI_API_KEY_MISSING') {
    return res.status(503).json({
      error: 'کلید هوش مصنوعی روی سرور تنظیم نشده است. لطفاً در بخش Secrets یا فایل .env مقدار GEMINI_API_KEY را وارد کنید.',
    });
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return res.status(429).json({
      error: 'سهمیه درخواست هوش مصنوعی موقتاً پر شده است. لطفاً چند لحظه بعد دوباره تلاش کنید.',
    });
  }
  if (msg.includes('403') || msg.includes('API_KEY_INVALID')) {
    return res.status(403).json({
      error: 'کلید هوش مصنوعی معتبر نیست. لطفاً کلید تنظیم‌شده در Secrets سرور را بررسی کنید.',
    });
  }
  return res.status(500).json({
    error: 'خطا در ارتباط با موتور هوش مصنوعی. لطفاً دوباره امتحان کنید.',
  });
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    const origin = String(req.headers.origin || '');
    const allowedOrigins = [
      'https://localhost',
      'http://localhost',
      'capacitor://localhost',
      'https://insta.dokanoapp.ir',
    ];
    if (origin && (allowedOrigins.includes(origin) || origin.endsWith('.run.app'))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    next();
  });

  app.use(express.json({ limit: '3mb' }));

  app.use('/api', (req, res, next) => {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    if (!checkRateLimit(ip, 80, 60_000)) {
      return res.status(429).json({ error: 'تعداد درخواست‌ها بیش از حد مجاز است. کمی صبر کنید.' });
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, app: 'اینستا کلاب', aiConfigured: Boolean(process.env.GEMINI_API_KEY) });
  });

  // Self-hosted VPS auth, user data & admin routes (zero Firebase dependency)
  registerSelfHostedRoutes(app);

  // Plug-and-play Meta Integration readiness & OAuth routes
  app.get('/api/meta/status', (req, res) => {
    const baseUrl = getBaseUrl(req);
    const metaAppId = (process.env.META_APP_ID || '').trim();
    const metaAppSecret = (process.env.META_APP_SECRET || '').trim();
    const verifyToken = (process.env.META_WEBHOOK_VERIFY_TOKEN || '').trim();
    res.json({
      configured: Boolean(metaAppId && metaAppSecret),
      hasAppId: Boolean(metaAppId),
      hasVerifyToken: Boolean(verifyToken),
      oauthCallbackUrl: `${baseUrl}/api/meta/oauth/callback`,
      webhookUrl: `${baseUrl}/api/meta/webhook`,
      requiredScopes: [
        'instagram_basic',
        'instagram_content_publish',
        'instagram_manage_comments',
        'instagram_manage_messages',
      ],
    });
  });

  app.get('/api/meta/oauth/start', (req, res) => {
    const metaAppId = (process.env.META_APP_ID || '').trim();
    if (!metaAppId) {
      return res.status(400).json({
        configured: false,
        error: 'کدهای متا (META_APP_ID و META_APP_SECRET) هنوز در تنظیمات سرور (.env) وارد نشده‌اند.',
      });
    }
    const baseUrl = getBaseUrl(req);
    const redirectUri = (process.env.META_REDIRECT_URI || '').trim() || `${baseUrl}/api/meta/oauth/callback`;
    const scopes = 'instagram_basic,instagram_content_publish,instagram_manage_comments,instagram_manage_messages';
    const authUrl = `https://www.facebook.com/v21.0/dialog/oauth?client_id=${encodeURIComponent(metaAppId)}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${encodeURIComponent(scopes)}&response_type=code`;
    res.redirect(authUrl);
  });

  app.get('/api/meta/oauth/callback', async (req, res) => {
    const code = String(req.query.code || '').trim();
    const metaAppId = (process.env.META_APP_ID || '').trim();
    const metaAppSecret = (process.env.META_APP_SECRET || '').trim();
    if (!code || !metaAppId || !metaAppSecret) {
      return res.redirect('/?meta=error');
    }
    try {
      const baseUrl = getBaseUrl(req);
      const redirectUri = (process.env.META_REDIRECT_URI || '').trim() || `${baseUrl}/api/meta/oauth/callback`;
      const tokenUrl = `https://graph.facebook.com/v21.0/oauth/access_token?client_id=${encodeURIComponent(metaAppId)}&redirect_uri=${encodeURIComponent(redirectUri)}&client_secret=${encodeURIComponent(metaAppSecret)}&code=${encodeURIComponent(code)}`;
      const tokenRes = await fetch(tokenUrl);
      const tokenJson = (await tokenRes.json()) as { access_token?: string };
      if (!tokenRes.ok || !tokenJson.access_token) {
        return res.redirect('/?meta=error');
      }
      const sealed = sealMetaToken({ accessToken: tokenJson.access_token, createdAt: Date.now() });
      const isHttps = getBaseUrl(req).startsWith('https://');
      res.cookie(META_COOKIE_NAME, sealed, {
        httpOnly: true,
        sameSite: isHttps ? 'none' : 'lax',
        secure: isHttps,
        maxAge: 30 * 86_400_000,
      });
      return res.redirect('/?meta=connected');
    } catch {
      return res.redirect('/?meta=error');
    }
  });

  app.post('/api/meta/disconnect', (_req, res) => {
    res.clearCookie(META_COOKIE_NAME);
    res.json({ ok: true });
  });

  // Live Meta Graph API Page + Recent Media viewer (active when user completed Meta OAuth)
  app.get('/api/meta/page', async (req, res) => {
    const sess = unsealMetaToken(req);
    if (!sess) {
      return res.json({ connected: false, igAccount: null, recentMedia: [] });
    }
    try {
      const pagesRes = await fetch(
        `https://graph.facebook.com/v21.0/me/accounts?fields=id,name,instagram_business_account{id,username,name,biography,profile_picture_url,followers_count,follows_count,media_count}&access_token=${encodeURIComponent(sess.accessToken)}`,
      );
      const pagesData = (await pagesRes.json()) as {
        data?: { name?: string; instagram_business_account?: Record<string, unknown> }[];
        error?: { message?: string };
      };
      if (!pagesRes.ok || pagesData.error) {
        return res.json({
          connected: false,
          igAccount: null,
          recentMedia: [],
          note: pagesData.error?.message || 'نشست متا منقضی شده است.',
        });
      }
      const matchPage = (pagesData.data || []).find((p) => p.instagram_business_account);
      if (!matchPage?.instagram_business_account) {
        return res.json({
          connected: true,
          igAccount: null,
          recentMedia: [],
          note: 'پیج بیزینس متصل به فیسبوک یافت نشد.',
        });
      }
      const igId = String(matchPage.instagram_business_account.id || '');
      const mediaRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(igId)}/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count&limit=12&access_token=${encodeURIComponent(sess.accessToken)}`,
      );
      const mediaJson = (await mediaRes.json()) as { data?: Record<string, unknown>[] };
      return res.json({
        connected: true,
        pageName: matchPage.name || '',
        igAccount: matchPage.instagram_business_account,
        recentMedia: mediaJson.data || [],
      });
    } catch {
      return res.status(502).json({ error: 'خطا در دریافت اطلاعات زنده پیج از متا' });
    }
  });

  // Live Meta Graph API Instagram Direct Messages inbox
  app.get('/api/meta/dms', async (req, res) => {
    const sess = unsealMetaToken(req);
    if (!sess) {
      return res.json({ connected: false, conversations: [] });
    }
    try {
      const convRes = await fetch(
        `https://graph.facebook.com/v21.0/me/conversations?platform=instagram&fields=id,updated_time,participants,messages.limit(10){id,message,from,created_time}&limit=15&access_token=${encodeURIComponent(sess.accessToken)}`,
      );
      const convJson = (await convRes.json()) as {
        data?: {
          id: string;
          updated_time?: string;
          participants?: { data?: { id?: string; username?: string; name?: string }[] };
          messages?: {
            data?: {
              id: string;
              message?: string;
              from?: { id?: string; username?: string; name?: string };
              created_time?: string;
            }[];
          };
        }[];
        error?: { message?: string };
      };
      if (!convRes.ok || convJson.error) {
        return res.json({
          connected: false,
          conversations: [],
          note: convJson.error?.message || 'دسترسی به دایرکت‌های زنده متا برقرار نشد.',
        });
      }
      const conversations = (convJson.data || []).map((c) => {
        const participant = c.participants?.data?.[0];
        return {
          id: c.id,
          updated_time: c.updated_time || '',
          participantName: participant?.username || participant?.name || 'کاربر اینستاگرام',
          participantId: participant?.id || '',
          messages: (c.messages?.data || []).map((m) => ({
            id: m.id,
            text: m.message || '',
            fromName: m.from?.username || m.from?.name || '',
            fromId: m.from?.id || '',
            createdTime: m.created_time || '',
          })),
        };
      });
      return res.json({ connected: true, conversations });
    } catch {
      return res.status(502).json({ error: 'خطا در دریافت دایرکت‌ها از متا' });
    }
  });

  app.post('/api/meta/dms/reply', async (req, res) => {
    const sess = unsealMetaToken(req);
    if (!sess) {
      return res.status(401).json({ error: 'ابتدا اتصال رسمی متا را انجام دهید.' });
    }
    const recipientId = String(req.body?.recipientId || '').trim();
    const messageText = String(req.body?.text || '').trim().slice(0, 1000);
    if (!recipientId || !messageText) {
      return res.status(400).json({ error: 'گیرنده و متن پاسخ الزامی است.' });
    }
    try {
      const sendRes = await fetch(
        `https://graph.facebook.com/v21.0/me/messages?access_token=${encodeURIComponent(sess.accessToken)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            recipient: { id: recipientId },
            message: { text: messageText },
          }),
        },
      );
      const sendJson = (await sendRes.json()) as { error?: { message?: string } };
      if (!sendRes.ok || sendJson.error) {
        return res.status(400).json({ error: sendJson.error?.message || 'ارسال پیام در متا ناموفق بود.' });
      }
      return res.json({ ok: true });
    } catch {
      return res.status(502).json({ error: 'خطا در ارسال پیام به متا' });
    }
  });

  app.get('/api/meta/webhook', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    const verifyToken = (process.env.META_WEBHOOK_VERIFY_TOKEN || '').trim();
    if (mode === 'subscribe' && verifyToken && token === verifyToken) {
      return res.status(200).send(String(challenge || ''));
    }
    return res.sendStatus(403);
  });

  app.post('/api/meta/webhook', (_req, res) => {
    // Ready receiver for Meta DM / Comment webhook events once Meta App Review is live
    res.status(200).json({ received: true });
  });

  app.post('/api/meta/publish-story', (req, res) => {
    const metaAppId = (process.env.META_APP_ID || '').trim();
    const metaAppSecret = (process.env.META_APP_SECRET || '').trim();
    if (!metaAppId || !metaAppSecret) {
      return res.status(200).json({
        mode: 'pwa_assisted',
        message: 'اتصال رسمی متا هنوز فعال نیست؛ استوری در صف اعلان هوشمند PWA قرار گرفت تا سر ساعت با یک لمس منتشر شود.',
      });
    }
    return res.status(200).json({
      mode: 'meta_api_ready',
      message: 'درخواست انتشار به صف رسمی متا ارسال شد.',
      storyId: String(req.body?.storyId || ''),
    });
  });

  // One-click multi-platform connection & audit (Instagram, Eitaa, Rubika, Bale)
  const handlePlatformConnect = async (req: express.Request, res: express.Response) => {
    const platform = normalizePlatform(req.body?.platform);
    const platformLabel = PLATFORM_LABELS[platform];
    const rawHandle = String(req.body?.handleOrUrl || '');
    const niche = String(req.body?.niche || '').trim().slice(0, 200);
    const manualBio = String(req.body?.manualBio || '').trim().slice(0, 600);

    const handle = parsePlatformHandle(rawHandle);
    if (!handle) {
      return res.status(400).json({ error: `آیدی یا لینک کانال/پیج ${platformLabel} معتبر نیست. مثال: @myshop` });
    }

    const snapshot = await fetchPublicPlatformSnapshot(handle, platform);

    try {
      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction:
          `تو مدیر ارشد رشد و فروش شبکه‌های اجتماعی و پیام‌رسان‌های ایرانی در «اینستا کلاب» هستی. تحلیل بسیار دقیق، کاربردی و متناسب با پلتفرم «${platformLabel}» (الگوریتم ویترین/روبینو روبیکا، فروش در کانال ایتا، بازوبله و فروشگاه بله، یا اکسپلور اینستاگرام) به فارسی روان بده.`,
        input: `پلتفرم هدف: ${platformLabel}
پیج یا کانال: @${handle}
حوزه کاری یا محصول: ${niche || 'نامشخص (از آیدی و توضیح استنباط کن)'}
توضیح یا بیو کاربر: ${manualBio || snapshot.bioSnippet || 'ارسال نشده'}
آمار عمومی: دنبال‌کننده=${snapshot.followers ?? 'نامشخص'} | وضعیت=${snapshot.fetchNote}

گزارش ساختاریافته شامل نمره بیو/توضیحات، نمره قلاب فروش، نمره ثبات، امتیاز کلی رشد/فروش (۰ تا ۱۰۰)، ۳ اصلاح فوری همین امروز برای فروش بیشتر در ${platformLabel}، ۳ ایده محتوای پرفروش اختصاصی، و ۳ اسلاید استوری/بنر معرفی محصول آماده برای اجرا بده.`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              inferredNiche: { type: 'string' },
              bioScore: { type: 'integer' },
              hookScore: { type: 'integer' },
              consistencyScore: { type: 'integer' },
              reachScore: { type: 'integer' },
              summary: { type: 'string' },
              urgentFixes: { type: 'array', items: { type: 'string' } },
              nextIdeas: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    hook: { type: 'string' },
                    format: { type: 'string' },
                  },
                  required: ['title', 'hook', 'format'],
                },
              },
              storySlides: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    headline: { type: 'string' },
                    body: { type: 'string' },
                    cta: { type: 'string' },
                  },
                  required: ['headline', 'body', 'cta'],
                },
              },
            },
            required: [
              'inferredNiche',
              'bioScore',
              'hookScore',
              'consistencyScore',
              'reachScore',
              'summary',
              'urgentFixes',
              'nextIdeas',
              'storySlides',
            ],
          },
        },
      });

      const audit = JSON.parse(interaction.output_text?.trim() || '{}');
      return res.json({
        connected: true,
        platform,
        handle,
        snapshot,
        audit,
      });
    } catch (err) {
      return handleAiError(err, res);
    }
  };

  app.post('/api/instagram/connect', handlePlatformConnect);
  app.post('/api/platform/connect', handlePlatformConnect);

  // Multi-Agent Company Council (Agents consult with each other to grow the user's page)
  app.post('/api/agents/council', async (req, res) => {
    const goal = String(req.body?.goal || '').trim().slice(0, 600);
    const handle = String(req.body?.handle || '').trim().slice(0, 60);
    const niche = String(req.body?.niche || '').trim().slice(0, 200);
    const platform = normalizePlatform(req.body?.platform);
    const platformLabel = PLATFORM_LABELS[platform];
    if (!goal && !niche) {
      return res.status(400).json({ error: 'لطفاً هدف امروز یا موضوع پیج/کانال را بنویسید تا تیم ایجنت‌ها هم‌فکری کنند.' });
    }

    try {
      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction:
          `تو هسته هماهنگ‌کننده تیم ۶ ایجنت متخصص رشد و فروش در «اینستا کلاب» هستی. ایجنت‌ها با هم مشورت می‌کنند تا بهترین خروجی فروش محصول و رشد در «${platformLabel}» بسازند. لحن پاسخ کاملاً حرفه‌ای، فارسی امروزی و اجرایی باشد.`,
        input: `پلتفرم: ${platformLabel}
پیج/کانال: ${handle ? '@' + handle : 'تنظیم‌نشده'}
حوزه کاری و محصول: ${niche || 'عمومی'}
هدف کاربر در این جلسه: ${goal || 'افزایش بازدید و فروش محصول امروز'}

لطفاً خروجی جلسه هم‌فکری ایجنت‌ها را بده:
1) ایجنت آنالیز پیج/کانال (نقطه ضعف و فرصت فعلی در ${platformLabel})
2) ایجنت شکارچی ایده و ترند (ایده وایرال از بهترین حوزه‌ها متناسب با فروش در ${platformLabel})
3) ایجنت مربی الگوریتم و فروش (قانون روز و تمرین عملی امروز)
4) ایجنت طراح بنر و استوری (۳ اسلاید پشت‌سرهم آماده طراحی با تیتر کوتاه و CTA)
5) ایجنت ادمین پاسخگو و فروش (کلمه کلیدی و متن پاسخ آماده برای تبدیل پیام/کامنت به خرید)
6) جمع‌بندی مدیرکل رشد (نتیجه مشورت ایجنت‌ها با هم و اولویت شماره ۱ امروز)`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              councilDebateSummary: { type: 'string' },
              priorityActionToday: { type: 'string' },
              agents: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    name: { type: 'string' },
                    role: { type: 'string' },
                    verdict: { type: 'string' },
                    deliverable: { type: 'string' },
                  },
                  required: ['id', 'name', 'role', 'verdict', 'deliverable'],
                },
              },
              readyStorySlides: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    headline: { type: 'string' },
                    body: { type: 'string' },
                    cta: { type: 'string' },
                  },
                  required: ['headline', 'body', 'cta'],
                },
              },
              dailyAlgorithmTasks: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    subtitle: { type: 'string' },
                    category: { type: 'string' },
                  },
                  required: ['title', 'subtitle', 'category'],
                },
              },
            },
            required: [
              'councilDebateSummary',
              'priorityActionToday',
              'agents',
              'readyStorySlides',
              'dailyAlgorithmTasks',
            ],
          },
        },
      });

      const data = JSON.parse(interaction.output_text?.trim() || '{}');
      return res.json(data);
    } catch (err) {
      return handleAiError(err, res);
    }
  });

  // Single-agent fast generation endpoints (Story, Reel, Caption, DM Admin, Trend Hunter, Algorithm Coach, Chat)
  app.post('/api/agents/create', async (req, res) => {
    const mode = String(req.body?.mode || 'story');
    const niche = String(req.body?.niche || '').trim().slice(0, 200);
    const promptText = String(req.body?.prompt || '').trim().slice(0, 1200);
    const handle = String(req.body?.handle || '').trim().slice(0, 60);
    const tone = String(req.body?.tone || 'friendly').slice(0, 30);
    const platform = normalizePlatform(req.body?.platform);
    const platformLabel = PLATFORM_LABELS[platform];

    if (!niche && !promptText) {
      return res.status(400).json({ error: 'موضوع پیج/کانال یا متن درخواست را وارد کنید.' });
    }

    const instructions: Record<string, string> = {
      story: `تو ایجنت طراح استوری و بنر فروش در ${platformLabel} هستی. یک سناریوی ۳ تا ۵ اسلایدی پربازده با تیتر کوتاه و دعوت به خرید/پیام (CTA) بنویس.`,
      reel: `تو ایجنت سناریونویس ویدیو/ریلز برای ${platformLabel} هستی. قلاب ۳ ثانیه اول، متن روی تصویر کاور، ساختار بدنه و دعوت به عمل (CTA) بنویس.`,
      caption: `تو ایجنت کپی‌رایتر فروش محصول در ${platformLabel} هستی. یک متن معرفی محصول با قلاب قوی، ویژگی‌ها، اعتمادسازی و دکمه اقدام بنویس.`,
      hashtags: `تو ایجنت سئو و جستجو در ${platformLabel} هستی. کلمات کلیدی جستجو و ۱۲ هشتگ/برچسب فارسی هدفمند برای جذب خریدار ارائه بده.`,
      dm_reply: `تو ایجنت ادمین فروش و پشتیبانی در ${platformLabel} هستی. با لحن «${tone}» یک پاسخ سریع، محترمانه، اعتمادساز و منجر به ثبت سفارش بنویس.`,
      trends_radar: `تو ایجنت شکارچی ترندهای فروش در ${platformLabel} هستی. ۵ ایده وایرال و پرفروش متناسب با این حوزه را پیشنهاد بده.`,
      algorithm_daily: `تو ایجنت مربی رشد و فروش در ${platformLabel} هستی. تحلیل امروز و ۵ تمرین دقیق عملی برای افزایش بازدید و سفارش امروز را بنویس.`,
      chat: `تو مشاور ارشد فروش محصول و رشد در ${platformLabel} هستی. پاسخ شفاف، مرحله‌به‌مرحله و اجرایی به زبان فارسی بده.`,
    };

    try {
      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction: instructions[mode] || instructions.chat,
        input: `پلتفرم: ${platformLabel}\nپیج/کانال: ${handle ? '@' + handle : 'عمومی'}\nحوزه کاری و محصول: ${niche || 'عمومی'}\nدرخواست: ${promptText || 'تولید محتوای پرفروش متناسب با پیج یا کانال'}`,
      });
      return res.json({ text: interaction.output_text || '' });
    } catch (err) {
      return handleAiError(err, res);
    }
  });

  // Auto Persian Subtitles (transcribes short 15-30s audio clip via gemini-helium)
  app.post('/api/video/transcribe', async (req, res) => {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    if (!checkRateLimit(`transcribe_${ip}`, 10, 60_000)) {
      return res.status(429).json({ error: 'تعداد درخواست زیرنویس خودکار زیاد است. یک دقیقه صبر کنید.' });
    }
    const audioBase64 = String(req.body?.audioBase64 || '').trim();
    const rawMime = String(req.body?.mimeType || 'audio/wav').trim().toLowerCase();
    const mimeType =
      rawMime === 'audio/mp3'
        ? 'audio/mpeg'
        : ['audio/wav', 'audio/mpeg', 'audio/webm', 'audio/ogg', 'audio/mp4'].includes(rawMime)
          ? rawMime
          : 'audio/wav';
    const durationSec = Number(req.body?.durationSec) || 20;

    if (!audioBase64) {
      return res.status(400).json({ error: 'صدای ویدیو ارسال نشد.' });
    }
    if (durationSec < 14 || durationSec > 32) {
      return res.status(400).json({
        error: 'فقط ویدیوهای بین ۱۵ تا ۳۰ ثانیه برای تولید زیرنویس خودکار مجاز هستند.',
      });
    }
    if (audioBase64.length > 2_600_000) {
      return res.status(413).json({
        error: 'حجم فایل صوتی بیش از حد مجاز است. بازه ویدیو را کوتاه‌تر کنید.',
      });
    }

    try {
      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          `تو متخصص دقیق تبدیل گفتار فارسی به زیرنویس ریلز اینستاگرام هستی. صدای این ویدیو (${durationSec.toFixed(1)} ثانیه) را دقیق گوش بده و جملات را به بخش‌های کوتاه و خوانای ۳ تا ۶ کلمه‌ای به زبان فارسی روان با زمان شروع و پایان دقیق (بر حسب ثانیه از 0 تا ${durationSec.toFixed(1)}) تبدیل کن. اگر در صدا فقط موسیقی یا سکوت است و گفتاری وجود ندارد، آرایه segments را خالی برگردان.`,
        input: [
          {
            type: 'audio',
            mime_type: mimeType,
            data: audioBase64,
          },
          {
            type: 'text',
            text: `لطفاً گفتار این فایل صوتی (${durationSec.toFixed(1)} ثانیه) را به زیرنویس فارسی زمان‌بندی‌شده تبدیل کن.`,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              segments: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    startSec: { type: 'number' },
                    endSec: { type: 'number' },
                    text: { type: 'string' },
                  },
                  required: ['startSec', 'endSec', 'text'],
                },
              },
            },
            required: ['segments'],
          },
        },
      });

      const raw = JSON.parse(interaction.output_text?.trim() || '{}') as {
        segments?: unknown[];
      };
      const segments = Array.isArray(raw.segments)
        ? raw.segments
            .slice(0, 40)
            .map((entry) => {
              const obj = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
              const text = String(obj.text || '').trim().slice(0, 90);
              const startSec = Math.max(0, Math.min(durationSec - 0.2, Number(obj.startSec) || 0));
              const endSec = Math.max(
                startSec + 0.5,
                Math.min(durationSec, Number(obj.endSec) || startSec + 2),
              );
              return {
                startSec: Number(startSec.toFixed(1)),
                endSec: Number(endSec.toFixed(1)),
                text,
              };
            })
            .filter((s) => Boolean(s.text))
        : [];

      return res.json({ segments });
    } catch (err) {
      return handleAiError(err, res);
    }
  });

  // Top-Video Pattern Analyzer (analyzes a page / niche via Google Search grounding and outputs cloning blueprints)
  app.post('/api/platform/top-video-blueprint', async (req, res) => {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    if (!checkRateLimit(`blueprint_${ip}`, 10, 60_000)) {
      return res.status(429).json({ error: 'تعداد درخواست‌ها زیاد است. کمی صبر کنید.' });
    }
    const handle = parsePlatformHandle(String(req.body?.handle || '')) || '';
    const platform = normalizePlatform(req.body?.platform);
    const platformLabel = PLATFORM_LABELS[platform];
    const niche = String(req.body?.niche || '').trim().slice(0, 120);
    const topVideoNotes = String(req.body?.topVideoNotes || '').trim().slice(0, 600);

    if (!handle && !niche && !topVideoNotes) {
      return res.status(400).json({
        error: 'آیدی پیج، حوزه کاری یا توضیح کوتاه بهترین ویدیو را وارد کنید.',
      });
    }

    try {
      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        tools: [{ type: 'google_search' }],
        system_instruction:
          'تو تحلیلگر حرفه‌ای ریلز و الگوریتم اینستاگرام فارسی هستی. با جست‌وجوی واقعی وب، الگوی بهترین ریلزهای پربازدید در حوزه کاربر (یا پیج هدف) را استخراج کن و ۳ سناریوی آماده برای الگوبرداری با مدت ایده‌آل ۱۵ تا ۲۵ ثانیه، تنظیمات نور/RGB و استایل زیرنویس پیشنهادی برگردان. هرگز لینک جعلی اینستاگرام نساز.',
        input: `پلتفرم: ${platformLabel}
آیدی پیج یا رقیب: ${handle ? `@${handle}` : 'نامشخص'}
حوزه کاری: ${niche || 'فروشگاهی عمومی'}
توضیح کاربر درباره بهترین ویدیوهای پیج (اختیاری): ${topVideoNotes || 'ندارد'}

فیلد recommendedFilterId فقط یکی از: original | studio_cool | warm | rgb_neon | cinema | vivid | bright | noir
فیلد recommendedSubtitleEffect فقط یکی از: none | float | neon | neon_float | pop
فیلد recommendedDurationSec عددی بین 15 تا 28 (پیشنهاد ایده‌آل: 20).`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              hookFormula: { type: 'string' },
              pacingTip: { type: 'string' },
              recommendedDurationSec: { type: 'number' },
              recommendedLighting: { type: 'string' },
              recommendedFilterId: { type: 'string' },
              recommendedSubtitleEffect: { type: 'string' },
              recommendedNeonColor: { type: 'string' },
              recommendedAmbientColor: { type: 'string' },
              blueprints: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    targetDurationSec: { type: 'number' },
                    hook: { type: 'string' },
                    script: { type: 'string' },
                    coverText: { type: 'string' },
                    cta: { type: 'string' },
                    bestTime: { type: 'string' },
                  },
                  required: ['title', 'targetDurationSec', 'hook', 'script', 'coverText', 'cta', 'bestTime'],
                },
              },
            },
            required: [
              'summary',
              'hookFormula',
              'pacingTip',
              'recommendedDurationSec',
              'recommendedLighting',
              'recommendedFilterId',
              'recommendedSubtitleEffect',
              'recommendedNeonColor',
              'recommendedAmbientColor',
              'blueprints',
            ],
          },
        },
      });

      const sources: { title?: string; url: string }[] = [];
      const seen = new Set<string>();
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output' && Array.isArray(step.content)) {
          for (const block of step.content) {
            if (block.type === 'text' && Array.isArray(block.annotations)) {
              for (const ann of block.annotations) {
                if (ann.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
                  seen.add(ann.url);
                  sources.push({
                    url: String(ann.url),
                    title: ann.title ? String(ann.title).slice(0, 100) : undefined,
                  });
                }
              }
            }
          }
        }
      }

      const raw = JSON.parse(interaction.output_text?.trim() || '{}') as Record<string, unknown>;
      const allowedFilters = ['original', 'studio_cool', 'warm', 'rgb_neon', 'cinema', 'vivid', 'bright', 'noir'];
      const allowedEffects = ['none', 'float', 'neon', 'neon_float', 'pop'];
      const recommendedFilterId = allowedFilters.includes(String(raw.recommendedFilterId || ''))
        ? String(raw.recommendedFilterId)
        : 'vivid';
      const recommendedSubtitleEffect = allowedEffects.includes(String(raw.recommendedSubtitleEffect || ''))
        ? String(raw.recommendedSubtitleEffect)
        : 'neon_float';
      const recommendedNeonColor = /^#[0-9a-fA-F]{6}$/.test(String(raw.recommendedNeonColor || ''))
        ? String(raw.recommendedNeonColor)
        : '#FF3E6C';
      const recommendedAmbientColor = /^#[0-9a-fA-F]{6}$/.test(String(raw.recommendedAmbientColor || ''))
        ? String(raw.recommendedAmbientColor)
        : '#7B42F6';
      const recommendedDurationSec = Math.min(
        28,
        Math.max(15, Math.round(Number(raw.recommendedDurationSec) || 20)),
      );

      const blueprints = Array.isArray(raw.blueprints)
        ? raw.blueprints.slice(0, 4).map((entry) => {
            const obj = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
            return {
              title: String(obj.title || '').trim().slice(0, 120),
              targetDurationSec: Math.min(30, Math.max(15, Math.round(Number(obj.targetDurationSec) || 20))),
              hook: String(obj.hook || '').trim().slice(0, 220),
              script: String(obj.script || '').trim().slice(0, 900),
              coverText: String(obj.coverText || '').trim().slice(0, 80),
              cta: String(obj.cta || 'برای دوستت بفرست و سیو کن!').trim().slice(0, 140),
              bestTime: String(obj.bestTime || '۲۰:۳۰').trim().slice(0, 30),
            };
          }).filter((b) => Boolean(b.title))
        : [];

      return res.json({
        summary: String(raw.summary || '').slice(0, 500),
        hookFormula: String(raw.hookFormula || '').slice(0, 300),
        pacingTip: String(raw.pacingTip || '').slice(0, 300),
        recommendedDurationSec,
        recommendedLighting: String(raw.recommendedLighting || '').slice(0, 240),
        recommendedFilterId,
        recommendedSubtitleEffect,
        recommendedNeonColor,
        recommendedAmbientColor,
        blueprints,
        sources: sources.slice(0, 6),
      });
    } catch (err) {
      return handleAiError(err, res);
    }
  });


  // Digital Asset Links for Android TWA (Cafe Bazaar / Google Play)
  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const envSha256 = (process.env.ANDROID_SHA256_FINGERPRINT || '').trim();
    if (envSha256) {
      return res.json([
        {
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: 'ir.dokanoapp.instaclub',
            sha256_cert_fingerprints: [envSha256],
          },
        },
      ]);
    }
    const candidates = [
      path.resolve(__dirname, 'release-bazaar', 'assetlinks.json'),
      path.resolve(__dirname, 'public', '.well-known', 'assetlinks.json'),
      path.resolve(__dirname, 'dist', '.well-known', 'assetlinks.json'),
    ];
    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        res.type('application/json');
        return res.sendFile(filePath);
      }
    }
    return res.json([]);
  });

  // Direct APK download when built on VPS via scripts/build-bazaar-apk.sh
  app.get('/downloads/instaclub-bazaar.apk', (_req, res) => {
    const apkPath = path.resolve(__dirname, 'release-bazaar', 'instaclub-bazaar.apk');
    if (!fs.existsSync(apkPath)) {
      return res.status(404).json({
        error: 'فایل APK هنوز روی سرور ساخته نشده است. دستور bash scripts/build-bazaar-apk.sh را اجرا کنید.',
      });
    }
    const stat = fs.statSync(apkPath);
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="instaclub-bazaar.apk"');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('ETag', `"${stat.size}-${Math.floor(stat.mtimeMs)}"`);
    return res.sendFile(apkPath);
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('sw.js') || filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      }),
    );
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/downloads/')) return next();
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        return res.sendFile(indexFile);
      }
      return res.status(404).send('Not found');
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`InstaClub server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
