import type { Express, NextFunction, Request, Response } from 'express';
import {
  buildTeamState,
  consumeVideoQuota,
  createSessionToken,
  findOrCreateAdminUser,
  generateInviteCode,
  getAdminEmail,
  getDb,
  getVideoQuota,
  getWorkspaceUid,
  hashPassword,
  isAdminClaimRequired,
  isAdminEnvConfigured,
  makeId,
  normalizeIdentifier,
  sanitizeUser,
  saveDb,
  verifyAdminPassword,
  verifyPassword,
  verifySessionToken,
  type StoredUser,
} from './db';
import { generateTrendRadar, getOrRefreshTrendRadar } from './trends';
import type {
  AutoReplyRule,
  CommunityMessage,
  ConnectedPage,
  DailyTask,
  DmThread,
  PageSnapshot,
  SavedIdea,
  ScheduledStory,
  SocialPlatform,
  SubscriptionPlanId,
  SubscriptionRequest,
} from '../src/types';

interface AuthedRequest extends Request {
  authUser?: StoredUser;
}

const VALID_PLATFORMS: SocialPlatform[] = ['instagram', 'eitaa', 'rubika', 'bale'];
const VALID_PLANS: SubscriptionPlanId[] = ['pro_1m', 'pro_3m', 'pro_1y'];
const VALID_RATIOS = ['9:16', '4:5', '1:1'] as const;
const VALID_IDEA_KINDS = ['story', 'reel', 'caption', 'hashtags', 'audit', 'algorithm'] as const;
const VALID_TONES = ['friendly', 'sales', 'professional'] as const;
const VALID_TASK_CATS = ['algorithm', 'content', 'engagement'] as const;
const VALID_DM_STATUS = ['unread', 'replied', 'order_won'] as const;

const authAttempts = new Map<string, { count: number; resetAt: number }>();
function checkAuthRateLimit(ip: string, max = 18, windowMs = 60_000): boolean {
  const now = Date.now();
  const entry = authAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    authAttempts.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= max) return false;
  entry.count += 1;
  return true;
}

function extractBearer(req: Request): string {
  const header = String(req.headers.authorization || '');
  if (!header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

function requireAuth(allowBanned = false) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const token = extractBearer(req);
    const user = verifySessionToken(token);
    if (!user) {
      return res.status(401).json({ error: 'لطفاً ابتدا وارد حساب کاربری خود شوید.' });
    }
    if (!allowBanned && user.status === 'banned') {
      return res.status(403).json({
        error: user.banReason || 'دسترسی این حساب کاربری مسدود شده است.',
      });
    }
    req.authUser = user;
    return next();
  };
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = extractBearer(req);
  const user = verifySessionToken(token);
  if (!user) {
    return res.status(401).json({ error: 'لطفاً ابتدا وارد حساب مدیریت شوید.' });
  }
  if (user.role !== 'admin' || user.status === 'banned') {
    return res.status(403).json({ error: 'این بخش فقط مخصوص مدیریت سیستم است.' });
  }
  req.authUser = user;
  return next();
}

function buildBootstrapPayload(user: StoredUser) {
  const db = getDb();
  const isAdmin = user.role === 'admin';
  const uid = user.uid;
  const wsUid = getWorkspaceUid(user);

  const visibleMessages = isAdmin
    ? [...db.communityMessages].slice(0, 80)
    : db.communityMessages
        .filter(
          (m) =>
            (m.channel === 'persian_collab' && m.status === 'active') || m.senderId === uid,
        )
        .slice(0, 60);

  const visibleSubReqs = isAdmin
    ? [...db.subscriptionRequests].slice(0, 80)
    : db.subscriptionRequests.filter((r) => r.userId === uid).slice(0, 20);

  return {
    user: sanitizeUser(user),
    appConfig: db.appConfig,
    scheduledStories: (db.stories[wsUid] || []).slice(0, 25),
    savedIdeas: (db.ideas[wsUid] || []).slice(0, 40),
    autoReplyRules: (db.autoReplies[wsUid] || []).slice(0, 40),
    tasks: (db.tasks[wsUid] || []).slice(0, 60),
    savedPages: (db.connectedPages[wsUid] || []).slice(0, 10),
    pageHistory: (db.pageHistory[wsUid] || []).slice(0, 90),
    dmThreads: (db.dmThreads[wsUid] || []).slice(0, 60),
    messages: visibleMessages,
    subscriptionRequests: visibleSubReqs,
    adminUsers: isAdmin ? Object.values(db.users).map(sanitizeUser).slice(0, 200) : [],
    team: buildTeamState(user),
    trendRadar: db.trendRadar,
    videoQuota: getVideoQuota(user),
  };
}

export function registerSelfHostedRoutes(app: Express): void {
  // Auth status (safe public info)
  app.get('/api/auth/status', (_req, res) => {
    res.json({
      serverBacked: true,
      adminEmail: getAdminEmail(),
      adminClaimRequired: isAdminClaimRequired(),
      adminEnvConfigured: isAdminEnvConfigured(),
    });
  });

  // Public app configuration (announcements, plan prices, payment info shown on checkout)
  app.get('/api/app/config', (_req, res) => {
    const db = getDb();
    res.json({ appConfig: db.appConfig });
  });

  // One-time admin password setup when ADMIN_PASSWORD env var is not configured
  app.post('/api/auth/claim-admin', (req, res) => {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    if (!checkAuthRateLimit(ip, 10, 60_000)) {
      return res.status(429).json({ error: 'تعداد تلاش‌ها زیاد است. کمی صبر کنید.' });
    }
    const db = getDb();
    if (!isAdminClaimRequired()) {
      return res.status(409).json({
        error: 'رمز حساب مدیریت قبلاً تنظیم شده است. از تب ورود استفاده کنید.',
      });
    }
    const password = String(req.body?.password || '');
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'رمز عبور مدیر باید بین ۶ تا ۱۲۸ کاراکتر باشد.' });
    }
    const hashed = hashPassword(password);
    db.adminSetup = {
      passwordHash: hashed,
      claimedAt: new Date().toISOString(),
    };
    const adminUser = findOrCreateAdminUser();
    adminUser.passwordHash = hashed;
    adminUser.tokenVersion = (adminUser.tokenVersion || 1) + 1;
    saveDb();
    const token = createSessionToken(adminUser);
    return res.status(201).json({
      token,
      ...buildBootstrapPayload(adminUser),
    });
  });

  // Register new user with mobile number or email + password
  app.post('/api/auth/register', (req, res) => {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    if (!checkAuthRateLimit(ip, 15, 60_000)) {
      return res.status(429).json({ error: 'تعداد تلاش‌ها زیاد است. کمی صبر کنید.' });
    }
    const normalized = normalizeIdentifier(String(req.body?.identifier || ''));
    if (!normalized) {
      return res.status(400).json({
        error: 'لطفاً شماره موبایل معتبر (مثل 09123456789) یا ایمیل صحیح وارد کنید.',
      });
    }
    if (normalized.key === getAdminEmail()) {
      return res.status(409).json({
        error: 'این ایمیل مربوط به حساب مدیریت است. از تب ورود استفاده کنید.',
      });
    }
    const password = String(req.body?.password || '');
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'رمز عبور باید حداقل ۶ کاراکتر باشد.' });
    }
    const displayName = String(req.body?.displayName || '')
      .trim()
      .slice(0, 100);
    const db = getDb();
    const exists = Object.values(db.users).find((u) => u.loginKey === normalized.key);
    if (exists) {
      return res.status(409).json({
        error: 'این شماره موبایل یا ایمیل قبلاً ثبت شده است. لطفاً وارد شوید.',
      });
    }

    const uid = makeId('usr');
    const now = new Date().toISOString();
    const newUser: StoredUser = {
      uid,
      loginKey: normalized.key,
      email: normalized.email,
      displayName: displayName || (normalized.key.startsWith('09') ? normalized.key : 'کاربر اینستا کلاب'),
      role: 'user',
      status: 'active',
      planTier: 'free',
      niche: 'تولید محتوای فارسی',
      instagramHandle: '',
      instagramConnected: false,
      metaConnected: false,
      dailyEnergy: 4,
      passwordHash: hashPassword(password),
      tokenVersion: 1,
      createdAt: now,
      updatedAt: now,
    };
    db.users[uid] = newUser;
    saveDb();
    const token = createSessionToken(newUser);
    return res.status(201).json({
      token,
      ...buildBootstrapPayload(newUser),
    });
  });

  // Login with mobile number or email + password
  app.post('/api/auth/login', (req, res) => {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    if (!checkAuthRateLimit(ip, 18, 60_000)) {
      return res.status(429).json({ error: 'تعداد تلاش‌های ورود زیاد است. یک دقیقه صبر کنید.' });
    }
    const normalized = normalizeIdentifier(String(req.body?.identifier || ''));
    const password = String(req.body?.password || '');
    if (!normalized || !password) {
      return res.status(400).json({ error: 'شماره موبایل/ایمیل و رمز عبور را وارد کنید.' });
    }

    if (normalized.key === getAdminEmail()) {
      if (isAdminClaimRequired()) {
        return res.status(403).json({
          error: 'رمز حساب مدیریت هنوز تعیین نشده است. از بخش راه‌اندازی مدیر رمز بگذارید.',
          adminClaimRequired: true,
        });
      }
      if (!verifyAdminPassword(password)) {
        return res.status(401).json({ error: 'رمز عبور مدیریت اشتباه است.' });
      }
      const adminUser = findOrCreateAdminUser();
      const token = createSessionToken(adminUser);
      return res.json({
        token,
        ...buildBootstrapPayload(adminUser),
      });
    }

    const db = getDb();
    const user = Object.values(db.users).find((u) => u.loginKey === normalized.key);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ error: 'شماره موبایل/ایمیل یا رمز عبور نادرست است.' });
    }
    const token = createSessionToken(user);
    return res.json({
      token,
      ...buildBootstrapPayload(user),
    });
  });

  // Logout (invalidates token on server by bumping tokenVersion)
  app.post('/api/auth/logout', requireAuth(true), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    user.tokenVersion = (user.tokenVersion || 1) + 1;
    saveDb();
    return res.json({ ok: true });
  });

  // Current user profile
  app.get('/api/auth/me', requireAuth(true), (req: AuthedRequest, res) => {
    return res.json({ user: sanitizeUser(req.authUser!) });
  });

  // Full app bootstrap payload (single fast round-trip)
  app.get('/api/app/bootstrap', requireAuth(false), (req: AuthedRequest, res) => {
    return res.json(buildBootstrapPayload(req.authUser!));
  });

  // Update user profile preferences (energy, niche, displayName)
  app.patch('/api/user/profile', requireAuth(false), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (req.body?.dailyEnergy !== undefined) {
      const energy = Math.round(Number(req.body.dailyEnergy));
      if (energy >= 0 && energy <= 5) {
        user.dailyEnergy = energy;
      }
    }
    if (typeof req.body?.niche === 'string') {
      user.niche = req.body.niche.trim().slice(0, 200);
    }
    if (typeof req.body?.displayName === 'string' && req.body.displayName.trim()) {
      user.displayName = req.body.displayName.trim().slice(0, 100);
    }
    user.updatedAt = new Date().toISOString();
    saveDb();
    return res.json({ user: sanitizeUser(user) });
  });

  // Persist connected/analyzed page permanently
  app.post('/api/pages/save', requireAuth(false), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const db = getDb();
    const rawPlatform = String(req.body?.platform || 'instagram').toLowerCase();
    const platform: SocialPlatform = VALID_PLATFORMS.includes(rawPlatform as SocialPlatform)
      ? (rawPlatform as SocialPlatform)
      : 'instagram';
    const handle = String(req.body?.handle || '')
      .replace(/^@+/, '')
      .trim()
      .slice(0, 64);
    if (!handle) {
      return res.status(400).json({ error: 'آیدی پیج یا کانال نامعتبر است.' });
    }
    const now = new Date().toISOString();
    const niche = String(req.body?.niche || user.niche || 'عمومی').slice(0, 200);
    const followers = Math.max(0, Math.round(Number(req.body?.followers) || 0));
    const following = Math.max(0, Math.round(Number(req.body?.following) || 0));
    const postsCount = Math.max(0, Math.round(Number(req.body?.postsCount) || 0));
    const reachScore = Math.min(100, Math.max(0, Math.round(Number(req.body?.reachScore) || 70)));
    const bio = String(req.body?.bio || '').slice(0, 600);

    if (platform === 'eitaa') user.eitaaHandle = handle;
    else if (platform === 'rubika') user.rubikaHandle = handle;
    else if (platform === 'bale') user.baleHandle = handle;
    else {
      user.instagramHandle = handle;
      user.instagramConnected = true;
    }
    user.niche = niche;
    user.instagramStats = {
      followers,
      following,
      postsCount,
      reachScore,
      bio: bio.slice(0, 380),
      lastAnalyzedAt: now,
    };
    user.updatedAt = now;

    const wsUid = getWorkspaceUid(user);
    const existingList = db.connectedPages[wsUid] || [];
    const prev = existingList.find((p) => p.platform === platform);
    const bioScore = Math.min(100, Math.max(0, Math.round(Number(req.body?.bioScore) || 70)));
    const hookScore = Math.min(100, Math.max(0, Math.round(Number(req.body?.hookScore) || 70)));
    const consistencyScore = Math.min(
      100,
      Math.max(0, Math.round(Number(req.body?.consistencyScore) || 70)),
    );
    const page: ConnectedPage = {
      id: platform,
      userId: wsUid,
      platform,
      handle,
      niche,
      title: String(req.body?.title || `@${handle}`).slice(0, 140),
      bio,
      avatarUrl: String(req.body?.avatarUrl || '').slice(0, 500),
      followers,
      following,
      postsCount,
      reachScore,
      bioScore,
      hookScore,
      consistencyScore,
      summary: String(req.body?.summary || '').slice(0, 2000),
      urgentFixes: Array.isArray(req.body?.urgentFixes)
        ? req.body.urgentFixes.slice(0, 6).map((x: unknown) => String(x).slice(0, 200))
        : [],
      fetchNote: String(req.body?.fetchNote || '').slice(0, 400),
      lastAnalyzedAt: now,
      createdAt: prev?.createdAt || now,
      updatedAt: now,
    };
    db.connectedPages[wsUid] = [
      page,
      ...existingList.filter((p) => p.platform !== platform),
    ];

    // Record daily growth snapshot (deduplicated by dateKey + platform)
    const dateKey = now.slice(0, 10);
    const snapshot: PageSnapshot = {
      id: `${platform}_${dateKey}`,
      platform,
      handle,
      dateKey,
      followers,
      following,
      postsCount,
      reachScore,
      bioScore,
      hookScore,
      consistencyScore,
      recordedAt: now,
    };
    const prevHistory = db.pageHistory[wsUid] || [];
    db.pageHistory[wsUid] = [
      snapshot,
      ...prevHistory.filter((h) => !(h.platform === platform && h.dateKey === dateKey)),
    ].slice(0, 90);

    saveDb();
    return res.json({
      user: sanitizeUser(user),
      savedPages: db.connectedPages[wsUid],
      pageHistory: db.pageHistory[wsUid],
    });
  });

  // Scheduled stories (shared across workspace team)
  app.post('/api/stories', requireAuth(false), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const wsUid = getWorkspaceUid(user);
    const db = getDb();
    const title = String(req.body?.title || '').trim().slice(0, 140);
    if (!title) return res.status(400).json({ error: 'عنوان استوری الزامی است.' });
    const aspectRatio = VALID_RATIOS.includes(req.body?.aspectRatio)
      ? req.body.aspectRatio
      : '9:16';
    const canvasDataUrl = String(req.body?.canvasDataUrl || '').slice(0, 400_000);
    if (canvasDataUrl && !canvasDataUrl.startsWith('data:image/')) {
      return res.status(400).json({ error: 'فرمت تصویر استوری نامعتبر است.' });
    }
    const now = new Date().toISOString();
    const story: ScheduledStory = {
      id: makeId('st'),
      userId: wsUid,
      title,
      captionText: String(req.body?.captionText || '').slice(0, 1000),
      scheduledDate: String(req.body?.scheduledDate || '').slice(0, 20),
      scheduledTime: String(req.body?.scheduledTime || '').slice(0, 10),
      status: req.body?.status === 'draft' ? 'draft' : 'scheduled',
      canvasDataUrl,
      aspectRatio,
      createdAt: now,
      updatedAt: now,
    };
    db.stories[wsUid] = [story, ...(db.stories[wsUid] || [])].slice(0, 30);
    saveDb();
    return res.status(201).json({ story });
  });

  app.patch('/api/stories/:id', requireAuth(false), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const wsUid = getWorkspaceUid(user);
    const db = getDb();
    const list = db.stories[wsUid] || [];
    const target = list.find((s) => s.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'استوری پیدا نشد.' });
    if (
      req.body?.status === 'draft' ||
      req.body?.status === 'scheduled' ||
      req.body?.status === 'published'
    ) {
      target.status = req.body.status;
    }
    target.updatedAt = new Date().toISOString();
    saveDb();
    return res.json({ story: target });
  });

  app.delete('/api/stories/:id', requireAuth(false), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const wsUid = getWorkspaceUid(user);
    const db = getDb();
    db.stories[wsUid] = (db.stories[wsUid] || []).filter((s) => s.id !== req.params.id);
    saveDb();
    return res.json({ ok: true });
  });

  // Saved ideas (shared across workspace team)
  app.post('/api/ideas', requireAuth(false), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const wsUid = getWorkspaceUid(user);
    const db = getDb();
    const title = String(req.body?.title || '').trim().slice(0, 140);
    const content = String(req.body?.content || '').trim().slice(0, 5000);
    if (!title || !content) return res.status(400).json({ error: 'عنوان و متن ایده الزامی است.' });
    const kind = VALID_IDEA_KINDS.includes(req.body?.kind) ? req.body.kind : 'story';
    const idea: SavedIdea = {
      id: makeId('id'),
      userId: wsUid,
      kind,
      title,
      content,
      sourceAgent: String(req.body?.sourceAgent || 'تیم ایجنت').slice(0, 80),
      niche: String(user.niche || '').slice(0, 200),
      createdAt: new Date().toISOString(),
    };
    db.ideas[wsUid] = [idea, ...(db.ideas[wsUid] || [])].slice(0, 60);
    saveDb();
    return res.status(201).json({ idea });
  });

  app.delete('/api/ideas/:id', requireAuth(false), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const wsUid = getWorkspaceUid(user);
    const db = getDb();
    db.ideas[wsUid] = (db.ideas[wsUid] || []).filter((i) => i.id !== req.params.id);
    saveDb();
    return res.json({ ok: true });
  });

  // Auto-reply rules (shared across workspace team)
  app.post('/api/auto-replies', requireAuth(false), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const wsUid = getWorkspaceUid(user);
    const db = getDb();
    const keyword = String(req.body?.keyword || '').trim().slice(0, 100);
    const replyTemplate = String(req.body?.replyTemplate || '').trim().slice(0, 1200);
    if (!keyword || !replyTemplate) {
      return res.status(400).json({ error: 'کلیدواژه و متن پاسخ الزامی است.' });
    }
    const now = new Date().toISOString();
    const rule: AutoReplyRule = {
      id: makeId('ar'),
      userId: wsUid,
      triggerType: req.body?.triggerType === 'comment' ? 'comment' : 'dm',
      keyword,
      replyTemplate,
      tone: VALID_TONES.includes(req.body?.tone) ? req.body.tone : 'friendly',
      autoSendEnabled: Boolean(req.body?.autoSendEnabled),
      createdAt: now,
      updatedAt: now,
    };
    db.autoReplies[wsUid] = [rule, ...(db.autoReplies[wsUid] || [])].slice(0, 50);
    saveDb();
    return res.status(201).json({ rule });
  });

  app.patch('/api/auto-replies/:id', requireAuth(false), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const wsUid = getWorkspaceUid(user);
    const db = getDb();
    const rule = (db.autoReplies[wsUid] || []).find((r) => r.id === req.params.id);
    if (!rule) return res.status(404).json({ error: 'قانون پیدا نشد.' });
    if (typeof req.body?.autoSendEnabled === 'boolean') {
      rule.autoSendEnabled = req.body.autoSendEnabled;
    }
    rule.updatedAt = new Date().toISOString();
    saveDb();
    return res.json({ rule });
  });

  app.delete('/api/auto-replies/:id', requireAuth(false), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const wsUid = getWorkspaceUid(user);
    const db = getDb();
    db.autoReplies[wsUid] = (db.autoReplies[wsUid] || []).filter(
      (r) => r.id !== req.params.id,
    );
    saveDb();
    return res.json({ ok: true });
  });

  // Daily tasks (shared across workspace team)
  app.put('/api/tasks/:dayKey', requireAuth(false), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const wsUid = getWorkspaceUid(user);
    const db = getDb();
    const dayKey = String(req.params.dayKey || 'sat').slice(0, 20);
    const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 20) : [];
    const now = new Date().toISOString();
    const created: DailyTask[] = items
      .map((it: Record<string, unknown>) => ({
        id: makeId('tsk'),
        userId: wsUid,
        dayKey,
        title: String(it?.title || '').trim().slice(0, 200),
        subtitle: String(it?.subtitle || '').slice(0, 300),
        category: VALID_TASK_CATS.includes(it?.category as DailyTask['category'])
          ? (it.category as DailyTask['category'])
          : 'algorithm',
        completed: false,
        createdAt: now,
        updatedAt: now,
      }))
      .filter((t: DailyTask) => Boolean(t.title));

    const remaining = (db.tasks[wsUid] || []).filter((t) => t.dayKey !== dayKey);
    db.tasks[wsUid] = [...created, ...remaining].slice(0, 80);
    saveDb();
    return res.json({ tasks: db.tasks[wsUid] });
  });

  app.patch('/api/tasks/:id', requireAuth(false), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const wsUid = getWorkspaceUid(user);
    const db = getDb();
    const task = (db.tasks[wsUid] || []).find((t) => t.id === req.params.id);
    if (!task) return res.status(404).json({ error: 'تمرین پیدا نشد.' });
    if (typeof req.body?.completed === 'boolean') task.completed = req.body.completed;
    task.updatedAt = new Date().toISOString();
    saveDb();
    return res.json({ task });
  });

  // DM Threads (shared across workspace team)
  app.post('/api/dm-threads', requireAuth(false), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const wsUid = getWorkspaceUid(user);
    const db = getDb();
    const customerName = String(req.body?.customerName || '').trim().slice(0, 100);
    const lastMessage = String(req.body?.lastMessage || '').trim().slice(0, 1200);
    if (!customerName || !lastMessage) {
      return res.status(400).json({ error: 'نام مشتری و متن پیام الزامی است.' });
    }
    const platform: SocialPlatform = VALID_PLATFORMS.includes(req.body?.platform)
      ? req.body.platform
      : 'instagram';
    const now = new Date().toISOString();
    const thread: DmThread = {
      id: makeId('dm'),
      userId: wsUid,
      platform,
      customerName,
      customerHandle: String(req.body?.customerHandle || '').slice(0, 64),
      lastMessage,
      status: 'unread',
      createdAt: now,
      updatedAt: now,
    };
    db.dmThreads[wsUid] = [thread, ...(db.dmThreads[wsUid] || [])].slice(0, 80);
    saveDb();
    return res.status(201).json({ thread });
  });

  app.patch('/api/dm-threads/:id', requireAuth(false), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const wsUid = getWorkspaceUid(user);
    const db = getDb();
    const thread = (db.dmThreads[wsUid] || []).find((t) => t.id === req.params.id);
    if (!thread) return res.status(404).json({ error: 'پیام پیدا نشد.' });
    if (typeof req.body?.aiSuggestedReply === 'string') {
      thread.aiSuggestedReply = req.body.aiSuggestedReply.slice(0, 1200);
    }
    if (VALID_DM_STATUS.includes(req.body?.status)) {
      thread.status = req.body.status;
    }
    thread.updatedAt = new Date().toISOString();
    saveDb();
    return res.json({ thread });
  });

  app.delete('/api/dm-threads/:id', requireAuth(false), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const wsUid = getWorkspaceUid(user);
    const db = getDb();
    db.dmThreads[wsUid] = (db.dmThreads[wsUid] || []).filter(
      (t) => t.id !== req.params.id,
    );
    saveDb();
    return res.json({ ok: true });
  });

  // Community & support messages
  app.post('/api/messages', requireAuth(false), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const db = getDb();
    const text = String(req.body?.text || '').trim().slice(0, 1200);
    if (!text) return res.status(400).json({ error: 'متن پیام نمی‌تواند خالی باشد.' });
    const channel = req.body?.channel === 'support_dm' ? 'support_dm' : 'persian_collab';
    const primaryHandle =
      user.instagramHandle || user.eitaaHandle || user.rubikaHandle || user.baleHandle || '';
    const msg: CommunityMessage = {
      id: makeId('msg'),
      senderId: user.uid,
      senderName: user.displayName.slice(0, 100),
      senderHandle: primaryHandle.slice(0, 64),
      recipientId: channel === 'support_dm' ? 'support' : 'club_feed',
      channel,
      text,
      flagged: false,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    db.communityMessages = [msg, ...db.communityMessages].slice(0, 300);
    saveDb();
    return res.status(201).json({ message: msg });
  });

  // Subscription requests
  app.post('/api/subscription-requests', requireAuth(false), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const db = getDb();
    const requestedPlan: SubscriptionPlanId = VALID_PLANS.includes(req.body?.requestedPlan)
      ? req.body.requestedPlan
      : 'pro_1m';
    const trackingCode = String(req.body?.trackingCode || '').trim().slice(0, 120);
    if (trackingCode.length < 2) {
      return res.status(400).json({ error: 'کد پیگیری معتبر وارد کنید.' });
    }
    const primaryHandle =
      user.instagramHandle || user.eitaaHandle || user.rubikaHandle || user.baleHandle || '';
    const now = new Date().toISOString();
    const subReq: SubscriptionRequest = {
      id: makeId('sub'),
      userId: user.uid,
      userEmail: user.email,
      userName: user.displayName,
      instagramHandle: primaryHandle,
      requestedPlan,
      amountToman: Math.max(0, Math.round(Number(req.body?.amountToman) || 0)),
      trackingCode,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
    db.subscriptionRequests = [subReq, ...db.subscriptionRequests].slice(0, 400);
    saveDb();
    return res.status(201).json({ subscriptionRequest: subReq });
  });

  // === Admin routes ===
  app.patch('/api/admin/users/:uid/plan', requireAdmin, (req: AuthedRequest, res) => {
    const db = getDb();
    const target = db.users[req.params.uid];
    if (!target) return res.status(404).json({ error: 'کاربر پیدا نشد.' });
    const planTier = req.body?.planTier === 'pro' ? 'pro' : 'free';
    const durationDays = Math.max(1, Math.min(3650, Math.round(Number(req.body?.durationDays) || 30)));
    const recordAmountToman = Math.max(0, Math.round(Number(req.body?.recordAmountToman) || 0));
    const now = new Date().toISOString();

    target.planTier = planTier;
    target.subscriptionExpiresAt =
      planTier === 'pro' ? new Date(Date.now() + durationDays * 86_400_000).toISOString() : '';
    target.subscriptionNote =
      planTier === 'pro'
        ? `فعال‌سازی ${durationDays} روزه توسط مدیریت`
        : 'تغییر به پلن رایگان';
    target.updatedAt = now;

    if (planTier === 'pro') {
      const requestedPlan: SubscriptionPlanId =
        durationDays >= 300 ? 'pro_1y' : durationDays >= 80 ? 'pro_3m' : 'pro_1m';
      db.subscriptionRequests = [
        {
          id: makeId('adm'),
          userId: target.uid,
          userEmail: target.email,
          userName: target.displayName,
          instagramHandle:
            target.instagramHandle ||
            target.eitaaHandle ||
            target.rubikaHandle ||
            target.baleHandle ||
            '',
          requestedPlan,
          amountToman: recordAmountToman,
          trackingCode: `اعطای دستی مدیر (${durationDays} روز)`,
          status: 'approved' as const,
          adminNote: 'ثبت مستقیم در پنل مدیریت و حسابداری',
          createdAt: now,
          updatedAt: now,
        },
        ...db.subscriptionRequests,
      ].slice(0, 400);
    }
    saveDb();
    return res.json({
      user: sanitizeUser(target),
      subscriptionRequests: db.subscriptionRequests.slice(0, 80),
    });
  });

  app.patch('/api/admin/users/:uid/ban', requireAdmin, (req: AuthedRequest, res) => {
    const db = getDb();
    const target = db.users[req.params.uid];
    if (!target) return res.status(404).json({ error: 'کاربر پیدا نشد.' });
    if (target.role === 'admin') {
      return res.status(400).json({ error: 'امکان مسدود کردن حساب مدیر وجود ندارد.' });
    }
    const ban = Boolean(req.body?.ban);
    target.status = ban ? 'banned' : 'active';
    target.banReason = ban ? String(req.body?.reason || '').slice(0, 300) : '';
    target.updatedAt = new Date().toISOString();
    if (ban) target.tokenVersion = (target.tokenVersion || 1) + 1;
    saveDb();
    return res.json({ user: sanitizeUser(target) });
  });

  app.patch('/api/admin/subscription-requests/:id', requireAdmin, (req: AuthedRequest, res) => {
    const db = getDb();
    const subReq = db.subscriptionRequests.find((r) => r.id === req.params.id);
    if (!subReq) return res.status(404).json({ error: 'درخواست اشتراک پیدا نشد.' });
    const approve = Boolean(req.body?.approve);
    const now = new Date().toISOString();
    subReq.status = approve ? 'approved' : 'rejected';
    subReq.adminNote = String(req.body?.adminNote || '').slice(0, 300);
    subReq.updatedAt = now;

    if (approve && db.users[subReq.userId]) {
      const days =
        subReq.requestedPlan === 'pro_1y' ? 365 : subReq.requestedPlan === 'pro_3m' ? 90 : 30;
      const target = db.users[subReq.userId];
      target.planTier = 'pro';
      target.subscriptionExpiresAt = new Date(Date.now() + days * 86_400_000).toISOString();
      target.subscriptionNote = `تایید فیش (${subReq.trackingCode})`.slice(0, 200);
      target.updatedAt = now;
    }
    saveDb();
    return res.json({
      subscriptionRequest: subReq,
      adminUsers: Object.values(db.users).map(sanitizeUser).slice(0, 200),
    });
  });

  app.put('/api/admin/app-config', requireAdmin, (req: AuthedRequest, res) => {
    const db = getDb();
    db.appConfig = {
      id: 'main',
      dailyAlgorithmTip: String(req.body?.dailyAlgorithmTip || '').slice(0, 1000),
      announcement: String(req.body?.announcement || '').slice(0, 400),
      proMonthlyPrice: Math.max(0, Math.round(Number(req.body?.proMonthlyPrice) || 0)),
      proQuarterlyPrice: Math.max(0, Math.round(Number(req.body?.proQuarterlyPrice) || 0)),
      proYearlyPrice: Math.max(0, Math.round(Number(req.body?.proYearlyPrice) || 0)),
      paymentCardNumber: String(req.body?.paymentCardNumber || '').slice(0, 64),
      paymentCardOwner: String(req.body?.paymentCardOwner || '').slice(0, 120),
      paymentLink: String(req.body?.paymentLink || '').slice(0, 300),
      supportContact: String(req.body?.supportContact || '').slice(0, 120),
      updatedAt: new Date().toISOString(),
    };
    saveDb();
    return res.json({ appConfig: db.appConfig });
  });

  app.patch('/api/admin/messages/:id', requireAdmin, (req: AuthedRequest, res) => {
    const db = getDb();
    const msg = db.communityMessages.find((m) => m.id === req.params.id);
    if (!msg) return res.status(404).json({ error: 'پیام پیدا نشد.' });
    const flag = Boolean(req.body?.flag);
    const remove = Boolean(req.body?.remove);
    msg.flagged = flag;
    msg.status = remove ? 'removed' : msg.status;
    msg.flagReason = flag ? 'بررسی ضدکلاهبرداری مدیر' : '';
    saveDb();
    return res.json({ message: msg });
  });

  // Update admin login email & password from inside the admin panel
  app.put('/api/admin/credentials', requireAdmin, (req: AuthedRequest, res) => {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    if (!checkAuthRateLimit(`cred_${ip}`, 10, 60_000)) {
      return res.status(429).json({ error: 'تعداد تلاش‌ها زیاد است. یک دقیقه صبر کنید.' });
    }
    const adminUser = req.authUser!;
    const currentPassword = String(req.body?.currentPassword || '');
    if (!currentPassword || !verifyAdminPassword(currentPassword)) {
      return res.status(401).json({ error: 'رمز عبور فعلی مدیریت نادرست است.' });
    }

    const rawNewEmail = String(req.body?.newEmail ?? '').trim();
    const newPassword = String(req.body?.newPassword ?? '');
    if (!rawNewEmail && !newPassword) {
      return res.status(400).json({ error: 'لطفاً ایمیل جدید یا رمز عبور جدید را وارد کنید.' });
    }

    const db = getDb();
    const currentAdminEmail = getAdminEmail();
    let updatedEmail = currentAdminEmail;

    if (rawNewEmail) {
      const normalized = normalizeIdentifier(rawNewEmail);
      if (!normalized || !normalized.key.includes('@')) {
        return res.status(400).json({ error: 'لطفاً یک آدرس ایمیل معتبر وارد کنید.' });
      }
      const collision = Object.values(db.users).find(
        (u) => u.uid !== adminUser.uid && (u.loginKey === normalized.key || u.email.toLowerCase() === normalized.key),
      );
      if (collision) {
        return res.status(409).json({ error: 'این ایمیل قبلاً توسط کاربر دیگری ثبت شده است.' });
      }
      updatedEmail = normalized.key;
    }

    if (newPassword && (newPassword.length < 6 || newPassword.length > 128)) {
      return res.status(400).json({ error: 'رمز عبور جدید باید بین ۶ تا ۱۲۸ کاراکتر باشد.' });
    }

    const nothingChanged = updatedEmail === currentAdminEmail && !newPassword;
    if (nothingChanged) {
      return res.status(400).json({ error: 'ایمیل یا رمز جدیدی برای تغییر وارد نشده است.' });
    }

    const now = new Date().toISOString();
    db.adminSetup.email = updatedEmail;
    adminUser.loginKey = updatedEmail;
    adminUser.email = updatedEmail;

    if (newPassword) {
      const hashed = hashPassword(newPassword);
      db.adminSetup.passwordHash = hashed;
      adminUser.passwordHash = hashed;
    } else if (!db.adminSetup.passwordHash && (process.env.ADMIN_PASSWORD || '').trim()) {
      // Preserve current env password as hashed DB password so the admin email change keeps working seamlessly
      const hashed = hashPassword(currentPassword);
      db.adminSetup.passwordHash = hashed;
      adminUser.passwordHash = hashed;
    }

    db.adminSetup.updatedAt = now;
    adminUser.updatedAt = now;
    adminUser.tokenVersion = (adminUser.tokenVersion || 1) + 1;
    saveDb();

    const freshToken = createSessionToken(adminUser);
    return res.json({
      token: freshToken,
      user: sanitizeUser(adminUser),
      adminEmail: updatedEmail,
    });
  });

  // === Automated Daily & Monthly Trend Radar ===
  app.get('/api/trends', async (_req, res) => {
    try {
      const result = await getOrRefreshTrendRadar();
      return res.json(result);
    } catch (err) {
      return res.status(502).json({
        error: err instanceof Error ? err.message : 'خطا در دریافت رادار ترند',
      });
    }
  });

  app.post('/api/trends/refresh', requireAuth(false), async (req: AuthedRequest, res) => {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    if (!checkAuthRateLimit(`trend_${ip}`, 4, 60_000)) {
      return res.status(429).json({ error: 'لطفاً یک دقیقه صبر کنید و دوباره به‌روزرسانی بزنید.' });
    }
    try {
      const niche = String(req.body?.niche || req.authUser?.niche || '').trim().slice(0, 80);
      const trendRadar = await generateTrendRadar(niche);
      return res.json({ trendRadar, stale: false });
    } catch (err) {
      return res.status(502).json({
        error: err instanceof Error ? err.message : 'به‌روزرسانی رادار ترند انجام نشد.',
      });
    }
  });

  // === Team Collaboration (Shop Owner + Page Admin) ===
  app.post('/api/team/invite', requireAuth(false), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.teamOwnerUid && user.teamOwnerUid !== user.uid) {
      return res.status(403).json({
        error: 'فقط صاحب اصلی فروشگاه می‌تواند کد دعوت بسازد.',
      });
    }
    const db = getDb();
    let code = generateInviteCode();
    const existingCodes = new Set(
      Object.values(db.users)
        .map((u) => u.teamInviteCode)
        .filter(Boolean),
    );
    while (existingCodes.has(code)) {
      code = generateInviteCode();
    }
    user.teamInviteCode = code;
    user.teamRole = 'owner';
    user.updatedAt = new Date().toISOString();
    saveDb();
    return res.json({ team: buildTeamState(user), user: sanitizeUser(user) });
  });

  app.post('/api/team/join', requireAuth(false), (req: AuthedRequest, res) => {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    if (!checkAuthRateLimit(`team_join_${ip}`, 10, 60_000)) {
      return res.status(429).json({ error: 'تعداد تلاش‌ها زیاد است. کمی صبر کنید.' });
    }
    const user = req.authUser!;
    const rawCode = String(req.body?.inviteCode || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    if (rawCode.length !== 6) {
      return res.status(400).json({ error: 'کد دعوت باید دقیقاً ۶ کاراکتر باشد.' });
    }
    const db = getDb();
    const owner = Object.values(db.users).find(
      (u) => u.teamInviteCode && u.teamInviteCode.toUpperCase() === rawCode,
    );
    if (!owner) {
      return res.status(404).json({ error: 'کد دعوت نامعتبر یا منقضی شده است.' });
    }
    if (owner.uid === user.uid) {
      return res.status(400).json({ error: 'نمی‌توانید به فضای کاری خودتان بپیوندید.' });
    }
    user.teamOwnerUid = owner.uid;
    user.teamRole = 'editor';
    user.updatedAt = new Date().toISOString();
    saveDb();
    return res.json(buildBootstrapPayload(user));
  });

  app.post('/api/team/leave', requireAuth(false), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!user.teamOwnerUid) {
      return res.status(400).json({ error: 'شما عضو هیچ تیمی نیستید.' });
    }
    delete user.teamOwnerUid;
    user.teamRole = 'owner';
    user.updatedAt = new Date().toISOString();
    saveDb();
    return res.json(buildBootstrapPayload(user));
  });

  app.delete('/api/team/members/:uid', requireAuth(false), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.teamOwnerUid && user.teamOwnerUid !== user.uid) {
      return res.status(403).json({ error: 'فقط صاحب اصلی فروشگاه می‌تواند عضو را حذف کند.' });
    }
    const db = getDb();
    const target = db.users[req.params.uid];
    if (!target || target.teamOwnerUid !== user.uid) {
      return res.status(404).json({ error: 'این عضو در تیم شما نیست.' });
    }
    delete target.teamOwnerUid;
    target.teamRole = 'owner';
    target.updatedAt = new Date().toISOString();
    saveDb();
    return res.json({ team: buildTeamState(user) });
  });

  // === Weekly Video Export Quota (Pro: 2/week, Free: 1 trial/week, Admin: unlimited) ===
  app.get('/api/video/quota', requireAuth(false), (req: AuthedRequest, res) => {
    return res.json({ quota: getVideoQuota(req.authUser!) });
  });

  app.post('/api/video/quota/consume', requireAuth(false), (req: AuthedRequest, res) => {
    const result = consumeVideoQuota(req.authUser!);
    if (!result.ok) {
      return res.status(403).json({
        error:
          result.quota.planTier === 'pro'
            ? 'سهمیه هفتگی شما (۲ ویدیو در هفته) تمام شده است.'
            : 'سهمیه آزمایشی رایگان این هفته تمام شده است. برای ۲ ویدیو در هفته اشتراک Pro را فعال کنید.',
        quota: result.quota,
      });
    }
    return res.json({ quota: result.quota });
  });
}
