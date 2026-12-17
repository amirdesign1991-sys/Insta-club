# راهنمای انتقال منتور PRO از Netlify به Cloudflare

## ۱) چیدمان فایل‌ها در گیت‌هاب
کنار فایل‌های قبلی (`index.html`، `app.html`، `privacy.html`، `sw.js`، `manifest.webmanifest`، `*.png`) این‌ها را اضافه کن:

```
wrangler.jsonc   package.json   build.sh   _headers   schema.sql
src/worker.mjs   src/app.mjs    src/admin-html.mjs    src/igcore.mjs
```
این‌ها دیگر لازم نیستند و حذف می‌شوند: `netlify.toml`، `igsync.mjs`، `weekly.mjs`، و نسخه‌های قدیمیِ `app.mjs` / `admin-html.mjs` / `igcore.mjs` در ریشه.

## ۲) ساخت دیتابیس (جایگزین Netlify Blobs)
داشبورد: Storage & databases ← D1 ← Create database با نام `mentor-data`.
بعد در تب Console محتوای `schema.sql` را اجرا کن.
`database_id` را کپی کن و در `wrangler.jsonc` به‌جای `PUT-YOUR-D1-ID-HERE` بگذار.

## ۳) اتصال ریپو
Workers & Pages ← Create ← Import a repository. Deploy command همان پیش‌فرض (`npx wrangler deploy`) بماند؛ `build.sh` خودکار از wrangler.jsonc اجرا می‌شود.

## ۴) متغیرها (Worker ← Settings ← Variables and Secrets)
Secret (نوع Secret): `BOT_TOKEN`, `CRON_KEY`, `IG_TOKEN`, `ANTHROPIC_API_KEY` و/یا `GEMINI_API_KEY`, `SETUP_KEY`, `RESET_KEY`, `AUTH_SECRET`, `IG_APP_SECRET`
Text: `IG_USER_ID`, `OWNER_TG_ID`, `SITE_URL` (آدرس جدید)، `IG_APP_ID`, و در صورت استفاده `OWNER_IP_ALLOWLIST`, `ANDROID_PACKAGE`, `ANDROID_SHA256`, `OWNER_EMAIL`, `OWNER_PHONE`, `AI_MODEL`

مقدارهای `BOT_TOKEN` و `CRON_KEY` را همان قبلی بگذار؛ توکن اینستاگرام که در دیتابیس رمز شده با این دو کلید باز می‌شود.

## ۵) بعد از اولین دیپلوی
- در `app.html` خط `CONFIG={bot:..., site:'https://mentorapppro.netlify.app'}` را به آدرس جدید عوض کن.
- Webhook یا دکمهٔ Mini App ربات تلگرام را روی آدرس جدید بگذار.
- پنل مدیریت ← تب اینستاگرام ← «به‌روزرسانی همین الان».

## انتقال داده‌های قبلی از Netlify
```
npm i @netlify/blobs
NETLIFY_SITE_ID=... NETLIFY_TOKEN=... node scripts/export-netlify.mjs
npx wrangler d1 execute mentor-data --remote --file=import.sql
```
بعد از ایمپورت `import.sql` را حذف کن (حاوی داده‌های حساس است). ایمپورت جدول را اول خالی می‌کند، پس فقط قبل از شروع به کار سایت جدید اجرایش کن.

## پلن رایگان یا Paid؟
- پلن رایگان ۱۰ms CPU به هر درخواست می‌دهد. هش رمز با تنظیم پیش‌فرض ~۴۵ms می‌گیرد.
- **روی رایگان:** متغیر `SCRYPT_N=1024` را بگذار (~۴ms). رمزهای ادمینِ قبلی با هزینهٔ قدیمی ساخته شده‌اند و دیگر وارد نمی‌شوند؛ با `RESET_KEY` یا دعوت‌نامهٔ تازه دوباره رمز بساز. امنیت ورود به رمز ≥۱۲ نویسه + کد دومرحله‌ای + قفل بعد از ۵ تلاش تکیه دارد.
- **روی Workers Paid (۵ دلار):** `SCRYPT_N` را نگذار؛ همه‌چیز مثل قبل است و رمزهای قبلی کار می‌کنند.

## کرون‌ها
اینستاگرام: هر ۲ دقیقه در ساعت ۰۱ UTC (هر اجرا یک دستهٔ ۶ هشتگی). هفتگی: یکشنبه ۰۰:۰۰ UTC (معادل `@weekly` در `weekly.mjs` قدیمی). هر دو در `src/worker.mjs` و `wrangler.jsonc` باید یکی باشند.

