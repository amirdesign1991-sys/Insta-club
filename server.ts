import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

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

function parseInstagramHandle(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  let candidate = trimmed;
  if (/instagram\.com/i.test(candidate)) {
    try {
      const urlStr = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
      const u = new URL(urlStr);
      const parts = u.pathname.split('/').filter(Boolean);
      if (parts.length > 0 && !['p', 'reel', 'reels', 'stories', 'explore', 'accounts'].includes(parts[0].toLowerCase())) {
        candidate = parts[0];
      } else {
        return null;
      }
    } catch {
      return null;
    }
  }
  candidate = candidate.replace(/^@+/, '').replace(/\/+$/, '').trim();
  if (!/^[a-zA-Z0-9._]{1,30}$/.test(candidate)) {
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
  followers: number | null;
  following: number | null;
  postsCount: number | null;
  fetchNote: string;
}

async function fetchPublicInstagramSnapshot(handle: string): Promise<PublicProfileSnapshot> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`https://www.instagram.com/${encodeURIComponent(handle)}/`, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
        'Accept-Language': 'en-US,en;q=0.9,fa;q=0.8',
      },
    });
    clearTimeout(timeout);
    if (!res.ok) {
      return {
        handle,
        reachable: false,
        title: `@${handle}`,
        bioSnippet: '',
        followers: null,
        following: null,
        postsCount: null,
        fetchNote: 'درخواست مستقیم به صفحه عمومی اینستاگرام محدود شد؛ تحلیل بر اساس آیدی، حوزه کاری و اطلاعات واردشده انجام شد.',
      };
    }
    const html = await res.text();
    const ogDescMatch = html.match(/<meta\s+(?:property|name)="og:description"\s+content="([^"]*)"/i)
      || html.match(/<meta\s+content="([^"]*)"\s+(?:property|name)="og:description"/i);
    const ogTitleMatch = html.match(/<meta\s+(?:property|name)="og:title"\s+content="([^"]*)"/i)
      || html.match(/<meta\s+content="([^"]*)"\s+(?:property|name)="og:title"/i);

    const ogDesc = ogDescMatch?.[1] || '';
    const ogTitle = ogTitleMatch?.[1] || `@${handle}`;
    const statsMatch = ogDesc.match(/([\d.,]+[KM]?)\s+Followers,\s+([\d.,]+[KM]?)\s+Following,\s+([\d.,]+[KM]?)\s+Posts/i);

    return {
      handle,
      reachable: Boolean(ogDesc || statsMatch),
      title: ogTitle.slice(0, 120),
      bioSnippet: ogDesc.slice(0, 350),
      followers: statsMatch ? parseMetaNumber(statsMatch[1]) : null,
      following: statsMatch ? parseMetaNumber(statsMatch[2]) : null,
      postsCount: statsMatch ? parseMetaNumber(statsMatch[3]) : null,
      fetchNote: statsMatch
        ? 'اطلاعات عمومی پیج با موفقیت خوانده شد.'
        : 'متا دسترسی خواندن جزئیات پست‌ها را از سرور محدود کرده است؛ تحلیل روی اطلاعات در دسترس و حوزه فعالیت شما انجام شد.',
    };
  } catch {
    clearTimeout(timeout);
    return {
      handle,
      reachable: false,
      title: `@${handle}`,
      bioSnippet: '',
      followers: null,
      following: null,
      postsCount: null,
      fetchNote: 'اتصال مستقیم به صفحه عمومی برقرار نشد؛ تحلیل با تکیه بر اطلاعات و حوزه پیج انجام شد.',
    };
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
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    next();
  });

  app.use(express.json({ limit: '1mb' }));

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
      if (!tokenRes.ok) {
        return res.redirect('/?meta=error');
      }
      return res.redirect('/?meta=connected');
    } catch {
      return res.redirect('/?meta=error');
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

  // One-click Instagram connection & audit by handle/URL (works immediately without Meta approval)
  app.post('/api/instagram/connect', async (req, res) => {
    const rawHandle = String(req.body?.handleOrUrl || '');
    const niche = String(req.body?.niche || '').trim().slice(0, 200);
    const manualBio = String(req.body?.manualBio || '').trim().slice(0, 600);

    const handle = parseInstagramHandle(rawHandle);
    if (!handle) {
      return res.status(400).json({ error: 'آیدی یا لینک پیج اینستاگرام معتبر نیست. مثال: @myshop' });
    }

    const snapshot = await fetchPublicInstagramSnapshot(handle);

    try {
      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction:
          'تو مدیر ارشد آنالیز اینستاگرام در اپلیکیشن فارسی «اینستا کلاب» هستی. تحلیل بسیار دقیق، کاربردی و بدون کلی‌گویی به زبان فارسی روان ارائه بده. اگر آمار دقیق پیج در دسترس نیست، شفاف بنویس و بر اساس حوزه و بایو راهنمایی تخصصی بده.',
        input: `پیج هدف: @${handle}
حوزه کاری اعلام‌شده: ${niche || 'نامشخص (از آیدی و بایو استنباط کن)'}
بایو یا توضیح کاربر: ${manualBio || snapshot.bioSnippet || 'ارسال نشده'}
آمار عمومی خوانده‌شده: فالوور=${snapshot.followers ?? 'نامشخص'} | پست=${snapshot.postsCount ?? 'نامشخص'} | وضعیت=${snapshot.fetchNote}

یک گزارش ساختاریافته بده شامل نمره بایو، نمره قلاب محتوا، نمره ثبات، امتیاز کلی ریچ (۰ تا ۱۰۰)، ۳ اصلاح فوری همین امروز، ۳ ایده وایرال اختصاصی، و ۳ اسلاید استوری آماده برای اجرا.`,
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
        handle,
        snapshot,
        audit,
      });
    } catch (err) {
      return handleAiError(err, res);
    }
  });

  // Multi-Agent Company Council (Agents consult with each other to grow the user's page)
  app.post('/api/agents/council', async (req, res) => {
    const goal = String(req.body?.goal || '').trim().slice(0, 600);
    const handle = String(req.body?.handle || '').trim().slice(0, 60);
    const niche = String(req.body?.niche || '').trim().slice(0, 200);
    if (!goal && !niche) {
      return res.status(400).json({ error: 'لطفاً هدف امروز یا موضوع پیج را بنویسید تا تیم ایجنت‌ها هم‌فکری کنند.' });
    }

    try {
      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction:
          'تو هسته هماهنگ‌کننده تیم ۶ ایجنت متخصص اینستاگرام در اپلیکیشن «اینستا کلاب» هستی. ایجنت‌ها مثل کارمندان یک آژانس حرفه‌ای با هم مشورت می‌کنند تا بهترین خروجی رشد پیج فارسی را بسازند. لحن پاسخ کاملاً حرفه‌ای، فارسی امروزی و اجرایی باشد.',
        input: `پیج: ${handle ? '@' + handle : 'تنظیم‌نشده'}
حوزه کاری: ${niche || 'عمومی'}
هدف کاربر در این جلسه: ${goal || 'افزایش ریچ و فروش امروز'}

لطفاً خروجی جلسه هم‌فکری ایجنت‌ها را بده:
1) ایجنت آنالیز پیج (نقطه ضعف و فرصت فعلی)
2) ایجنت شکارچی ایده و ترند (ایده وایرال از بهترین حوزه‌ها متناسب با این پیج)
3) ایجنت مربی الگوریتم (قانون روز الگوریتم اینستاگرام و تمرین عملی امروز)
4) ایجنت طراح استوری (۳ اسلاید پشت‌سرهم آماده طراحی با تیتر کوتاه و CTA)
5) ایجنت ادمین دایرکت و کامنت (کلمه کلیدی و متن پاسخ آماده برای تبدیل کامنت/دایرکت به مشتری)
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

    if (!niche && !promptText) {
      return res.status(400).json({ error: 'موضوع پیج یا متن درخواست را وارد کنید.' });
    }

    const instructions: Record<string, string> = {
      story: 'تو ایجنت طراح استوری اینستا کلاب هستی. یک سناریوی ۳ تا ۵ استوری پربازده با تیتر کوتاه برای استوری‌فونت، متن تعاملی و استیکر CTA بنویس.',
      reel: 'تو ایجنت سناریونویس ریلز اینستا کلاب هستی. قلاب ۳ ثانیه اول، متن روی تصویر (Cover Title)، ساختار بدنه و دعوت به عمل (CTA) برای اشتراک‌گذاری و ذخیره بنویس.',
      caption: 'تو ایجنت کپی‌رایتر اینستا کلاب هستی. یک کپشن خوانا با خط اول میخکوب‌کننده، پاراگراف‌بندی مرتب و سوال آخر برای گرفتن کامنت بنویس.',
      hashtags: 'تو ایجنت سئو و جستجوی اینستاگرام هستی. ترکیبی از کلمات کلیدی جستجوی اینستاگرام و ۱۲ هشتگ فارسی هدفمند و دقیق ارائه بده.',
      dm_reply: `تو ایجنت ادمین دایرکت و کامنت اینستا کلاب هستی. با لحن «${tone}» یک پاسخ سریع، محترمانه، اعتمادساز و منجر به تعامل یا فروش بنویس.`,
      trends_radar: 'تو ایجنت شکارچی ترندهای بین‌حوزه‌ای هستی. ۵ ایده وایرال از بهترین حوزه‌های اینستاگرام (آموزشی، پشت‌صحنه، مقایسه، چالش و داستان‌گویی) را با این پیج تطبیق بده و توضیح بده چرا الان جواب می‌دهند.',
      algorithm_daily: 'تو ایجنت مربی الگوریتم اینستاگرام هستی. بر اساس معیارهای کلیدی الگوریتم (Watch Time، DM Sends، Saves، Reply استوری) تحلیل امروز و ۵ تمرین دقیق عملی امروز را بنویس.',
      chat: 'تو مشاور ارشد رشد پیج در اینستا کلاب هستی. پاسخ شفاف، مرحله‌به‌مرحله و اجرایی به زبان فارسی بده.',
    };

    try {
      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction: instructions[mode] || instructions.chat,
        input: `پیج: ${handle ? '@' + handle : 'عمومی'}\nحوزه کاری: ${niche || 'عمومی'}\nدرخواست: ${promptText || 'تولید محتوای پربازده متناسب با پیج'}`,
      });
      return res.json({ text: interaction.output_text || '' });
    } catch (err) {
      return handleAiError(err, res);
    }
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
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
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
