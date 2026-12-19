import { GoogleGenAI } from '@google/genai';
import { getDb, saveDb } from './db';
import type { TrendItem, TrendRadarData } from '../src/types';

let inFlightPromise: Promise<TrendRadarData> | null = null;

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getAiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('کلید هوش مصنوعی (GEMINI_API_KEY) روی سرور تنظیم نشده است.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function sanitizeTrendList(
  rawList: unknown,
  period: 'daily' | 'monthly',
  sources: { title?: string; url: string }[],
): TrendItem[] {
  if (!Array.isArray(rawList)) return [];
  const results: TrendItem[] = [];
  for (let idx = 0; idx < Math.min(rawList.length, 6); idx += 1) {
    const entry = rawList[idx];
    const obj = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const title = String(obj.title || '').trim().slice(0, 120);
    if (!title) continue;
    const hashtags = Array.isArray(obj.hashtags)
      ? obj.hashtags
          .map((h) => String(h || '').trim())
          .filter(Boolean)
          .slice(0, 6)
      : [];
    const fallbackSource = sources[idx % Math.max(1, sources.length)];
    results.push({
      id: `${period}_${Date.now()}_${idx}`,
      title,
      niche: String(obj.niche || 'همه پیج‌ها').trim().slice(0, 48),
      period,
      hook: String(obj.hook || '').trim().slice(0, 220),
      script: String(obj.script || '').trim().slice(0, 1000),
      coverText: String(obj.coverText || '').trim().slice(0, 80),
      cta: String(obj.cta || 'برای دوستت بفرست و سیو کن!').trim().slice(0, 140),
      hashtags,
      bestTime: String(obj.bestTime || '۲۰:۳۰').trim().slice(0, 30),
      whyViral: String(obj.whyViral || '').trim().slice(0, 220),
      sourceUrl: fallbackSource?.url,
      sourceTitle: fallbackSource?.title,
    });
  }
  return results;
}

export async function generateTrendRadar(focusNiche = ''): Promise<TrendRadarData> {
  if (inFlightPromise) return inFlightPromise;

  const task = (async () => {
    const ai = getAiClient();
    const todayIso = getTodayKey();
    const persianDate = new Date().toLocaleDateString('fa-IR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    const nicheLine = focusNiche.trim()
      ? `تمرکز ویژه برای بخشی از ایده‌ها روی حوزه «${focusNiche.trim().slice(0, 80)}» هم باشد.`
      : 'حوزه‌های پرمخاطب ایرانی (فروشگاه آنلاین، پوشاک، زیبایی، غذا، آموزش و تولید محتوا) را پوشش بده.';

    const prompt = `امروز ${persianDate} (${todayIso}) است.
با استفاده از جستجوی وب، ترندهای واقعی و به‌روز محتوایی، فروشگاهی و شبکه‌های اجتماعی (اینستاگرام، ایتا، روبیکا) در ایران و ترندهای جهانی قابل اجرا برای پیج‌های فارسی را بررسی کن.
${nicheLine}

خروجی را **فقط** به صورت یک شیء JSON معتبر با ساختار زیر برگردان (هیچ متن اضافه‌ای بیرون از JSON ننویس):
{
  "dailyTrends": [
    {
      "title": "عنوان جذاب فرمت یا ترند ریلز امروز",
      "niche": "نام حوزه یا «همه پیج‌ها»",
      "hook": "قلاب ۳ ثانیه اول (کوتاه و کنجکاوکننده)",
      "script": "سناریوی کوتاه شات‌به‌شات در ۳ بخش",
      "coverText": "تیتر کوتاه ۲ تا ۴ کلمه‌ای روی کاور",
      "cta": "دعوت به اقدام پایانی برای افزایش سیو و دایرکت",
      "hashtags": ["#هشتگ۱", "#هشتگ۲", "#هشتگ۳"],
      "bestTime": "۲۰:۳۰",
      "whyViral": "چرا این ترند الان بازدید و فروش خوبی می‌گیرد؟"
    }
  ],
  "monthlyTrends": [
    { ...همان ساختار بالا با ۴ آیتم مناسب کل ماه و مناسبت‌های پیش‌رو... }
  ],
  "occasions": [
    {
      "title": "نام مناسبت یا کمپین فروش پیش‌رو",
      "timing": "زمان تقریبی",
      "idea": "یک ایده فروش یا محتوای سریع برای همان مناسبت"
    }
  ]
}
دقیقاً ۴ مورد در dailyTrends، ۴ مورد در monthlyTrends و ۴ مورد در occasions بنویس. همه متون فارسی روان، حرفه‌ای و کاربردی باشند.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const sources: { title?: string; url: string }[] = [];
    const seenUrls = new Set<string>();
    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url && !seenUrls.has(ann.url)) {
                seenUrls.add(ann.url);
                sources.push({
                  url: ann.url,
                  title: ann.title ? String(ann.title).slice(0, 80) : undefined,
                });
              }
            }
          }
        }
      }
    }

    const parsed = extractJsonObject(interaction.output_text || '');
    if (!parsed) {
      throw new Error('پاسخ رادار ترند از هوش مصنوعی قابل خواندن نبود. دوباره تلاش کنید.');
    }

    const dailyTrends = sanitizeTrendList(parsed.dailyTrends, 'daily', sources);
    const monthlyTrends = sanitizeTrendList(parsed.monthlyTrends, 'monthly', sources);
    const occasions = Array.isArray(parsed.occasions)
      ? parsed.occasions
          .slice(0, 6)
          .map((o) => {
            const obj = (o && typeof o === 'object' ? o : {}) as Record<string, unknown>;
            const title = String(obj.title || '').trim().slice(0, 100);
            if (!title) return null;
            return {
              title,
              timing: String(obj.timing || '').trim().slice(0, 60),
              idea: String(obj.idea || '').trim().slice(0, 220),
            };
          })
          .filter((x): x is { title: string; timing: string; idea: string } => Boolean(x))
      : [];

    if (dailyTrends.length === 0 && monthlyTrends.length === 0) {
      throw new Error('ترندی از جستجو استخراج نشد. لطفاً دوباره امتحان کنید.');
    }

    const radar: TrendRadarData = {
      updatedAt: new Date().toISOString(),
      dateKey: todayIso,
      dailyTrends,
      monthlyTrends,
      occasions,
      sources: sources.slice(0, 8),
    };

    const db = getDb();
    db.trendRadar = radar;
    saveDb();
    return radar;
  })();

  inFlightPromise = task.finally(() => {
    inFlightPromise = null;
  });

  return inFlightPromise;
}

export async function getOrRefreshTrendRadar(): Promise<{
  trendRadar: TrendRadarData | null;
  stale: boolean;
  error?: string;
}> {
  const db = getDb();
  const todayIso = getTodayKey();
  if (db.trendRadar && db.trendRadar.dateKey === todayIso) {
    return { trendRadar: db.trendRadar, stale: false };
  }
  try {
    const fresh = await generateTrendRadar();
    return { trendRadar: fresh, stale: false };
  } catch (err) {
    return {
      trendRadar: db.trendRadar || null,
      stale: true,
      error: err instanceof Error ? err.message : 'به‌روزرسانی رادار ترند انجام نشد.',
    };
  }
}
