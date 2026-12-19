import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AppConfig,
  AutoReplyRule,
  CommunityMessage,
  ConnectedPage,
  DailyTask,
  DmThread,
  PageSnapshot,
  SavedIdea,
  ScheduledStory,
  SubscriptionRequest,
  TeamState,
  TrendRadarData,
  UserProfile,
  VideoQuotaState,
} from '../src/types';

export interface StoredUser extends UserProfile {
  loginKey: string;
  passwordHash: string;
  tokenVersion: number;
}

export interface DatabaseState {
  version: number;
  adminSetup: {
    email?: string;
    passwordHash?: string;
    claimedAt?: string;
    updatedAt?: string;
  };
  appConfig: AppConfig;
  users: Record<string, StoredUser>;
  stories: Record<string, ScheduledStory[]>;
  ideas: Record<string, SavedIdea[]>;
  autoReplies: Record<string, AutoReplyRule[]>;
  tasks: Record<string, DailyTask[]>;
  connectedPages: Record<string, ConnectedPage[]>;
  pageHistory: Record<string, PageSnapshot[]>;
  dmThreads: Record<string, DmThread[]>;
  communityMessages: CommunityMessage[];
  subscriptionRequests: SubscriptionRequest[];
  trendRadar: TrendRadarData | null;
  videoExports: Record<string, string[]>;
}

export const DEFAULT_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'amirdesign1991@gmail.com')
  .trim()
  .toLowerCase();

export function getAdminEmail(): string {
  return (state.adminSetup.email || DEFAULT_ADMIN_EMAIL).trim().toLowerCase();
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.resolve(DATA_DIR, 'instaclub-db.json');

const SESSION_SECRET =
  (process.env.SESSION_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');

const DEFAULT_CONFIG: AppConfig = {
  id: 'main',
  dailyAlgorithmTip:
    'در ۳ ثانیه اول ریلز تیتر درشت و کنجکاوکننده بگذار و از مخاطب بخواه برای دوستانش ارسال کند.',
  announcement: '',
  proMonthlyPrice: 290_000,
  proQuarterlyPrice: 750_000,
  proYearlyPrice: 2_400_000,
  paymentCardNumber: '',
  paymentCardOwner: '',
  paymentLink: '',
  supportContact: '',
  updatedAt: new Date().toISOString(),
};

function createEmptyDb(): DatabaseState {
  return {
    version: 1,
    adminSetup: {},
    appConfig: { ...DEFAULT_CONFIG },
    users: {},
    stories: {},
    ideas: {},
    autoReplies: {},
    tasks: {},
    connectedPages: {},
    pageHistory: {},
    dmThreads: {},
    communityMessages: [],
    subscriptionRequests: [],
    trendRadar: null,
    videoExports: {},
  };
}

let state: DatabaseState = loadDbFromDisk();

function loadDbFromDisk(): DatabaseState {
  try {
    if (!fs.existsSync(DB_FILE)) {
      return createEmptyDb();
    }
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseState>;
    return {
      ...createEmptyDb(),
      ...parsed,
      adminSetup: parsed.adminSetup || {},
      appConfig: { ...DEFAULT_CONFIG, ...(parsed.appConfig || {}) },
      users: parsed.users || {},
      stories: parsed.stories || {},
      ideas: parsed.ideas || {},
      autoReplies: parsed.autoReplies || {},
      tasks: parsed.tasks || {},
      connectedPages: parsed.connectedPages || {},
      pageHistory: parsed.pageHistory || {},
      dmThreads: parsed.dmThreads || {},
      communityMessages: Array.isArray(parsed.communityMessages) ? parsed.communityMessages : [],
      subscriptionRequests: Array.isArray(parsed.subscriptionRequests)
        ? parsed.subscriptionRequests
        : [],
      trendRadar: parsed.trendRadar || null,
      videoExports: parsed.videoExports || {},
    };
  } catch {
    return createEmptyDb();
  }
}

export function saveDb(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpFile, DB_FILE);
}

export function getDb(): DatabaseState {
  return state;
}

export function normalizeDigits(input: string): string {
  return String(input || '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

export function normalizeIdentifier(raw: string): { key: string; email: string } | null {
  const cleaned = normalizeDigits(raw).trim().toLowerCase();
  if (!cleaned || cleaned.length > 180) return null;

  if (cleaned.includes('@')) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) return null;
    return { key: cleaned, email: cleaned };
  }

  let digits = cleaned.replace(/[\s\-()+]/g, '');
  if (digits.startsWith('0098')) digits = '0' + digits.slice(4);
  else if (digits.startsWith('98') && digits.length === 12) digits = '0' + digits.slice(2);
  else if (digits.startsWith('9') && digits.length === 10) digits = '0' + digits;

  if (!/^09\d{9}$/.test(digits)) return null;
  return { key: digits, email: `${digits}@instaclub.local` };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, hexDigest] = parts;
  try {
    const expected = Buffer.from(hexDigest, 'hex');
    const actual = crypto.scryptSync(password, salt, 64);
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function isAdminEnvConfigured(): boolean {
  return Boolean((process.env.ADMIN_PASSWORD || '').trim());
}

export function isAdminClaimRequired(): boolean {
  return !isAdminEnvConfigured() && !state.adminSetup.passwordHash;
}

export function verifyAdminPassword(password: string): boolean {
  // Password changed inside Admin Panel takes priority over initial .env fallback
  if (state.adminSetup.passwordHash) {
    return verifyPassword(password, state.adminSetup.passwordHash);
  }
  const envPass = (process.env.ADMIN_PASSWORD || '').trim();
  if (envPass) {
    return safeEqualString(password, envPass);
  }
  return false;
}

export function findOrCreateAdminUser(): StoredUser {
  const adminEmail = getAdminEmail();
  const usersList = Object.values(state.users);
  const existing =
    usersList.find((u) => u.uid === 'usr_admin_root' || u.role === 'admin') ||
    usersList.find((u) => u.loginKey === adminEmail || u.email.toLowerCase() === adminEmail);
  if (existing) {
    existing.role = 'admin';
    existing.status = 'active';
    existing.loginKey = adminEmail;
    existing.email = adminEmail;
    if (state.adminSetup.passwordHash) {
      existing.passwordHash = state.adminSetup.passwordHash;
    }
    existing.updatedAt = new Date().toISOString();
    saveDb();
    return existing;
  }
  const uid = 'usr_admin_root';
  const now = new Date().toISOString();
  const adminUser: StoredUser = {
    uid,
    loginKey: adminEmail,
    email: adminEmail,
    displayName: 'مدیریت اینستا کلاب',
    role: 'admin',
    status: 'active',
    planTier: 'pro',
    niche: 'رشد و فروش اینستاگرام',
    instagramHandle: '',
    instagramConnected: false,
    metaConnected: false,
    dailyEnergy: 5,
    passwordHash: state.adminSetup.passwordHash || '',
    tokenVersion: 1,
    createdAt: now,
    updatedAt: now,
  };
  state.users[uid] = adminUser;
  saveDb();
  return adminUser;
}

export function sanitizeUser(user: StoredUser): UserProfile {
  const { passwordHash: _ph, loginKey: _lk, tokenVersion: _tv, ...publicProfile } = user;
  return publicProfile;
}

export interface SessionPayload {
  uid: string;
  role: 'user' | 'admin';
  ver: number;
  exp: number;
}

export function createSessionToken(user: StoredUser): string {
  const payload: SessionPayload = {
    uid: user.uid,
    role: user.role,
    ver: user.tokenVersion || 1,
    exp: Date.now() + 30 * 86_400_000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): StoredUser | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  if (!safeEqualString(sig, expectedSig)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload?.uid || !payload?.exp || Date.now() > payload.exp) return null;
    const user = state.users[payload.uid];
    if (!user) return null;
    if ((user.tokenVersion || 1) !== payload.ver) return null;
    return user;
  } catch {
    return null;
  }
}

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function generateInviteCode(): string {
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  }
  return code;
}

export function getWorkspaceUid(user: StoredUser): string {
  if (user.teamOwnerUid && state.users[user.teamOwnerUid]) {
    return user.teamOwnerUid;
  }
  return user.uid;
}

export function buildTeamState(user: StoredUser): TeamState {
  const ownerUid = getWorkspaceUid(user);
  const owner = state.users[ownerUid] || user;
  const isOwner = ownerUid === user.uid;
  const members = Object.values(state.users)
    .filter((u) => u.uid !== ownerUid && u.teamOwnerUid === ownerUid)
    .map((u) => ({
      uid: u.uid,
      displayName: u.displayName,
      email: u.email,
      teamRole: 'editor' as const,
    }));

  return {
    isOwner,
    ownerUid,
    ownerName: owner.displayName,
    inviteCode: isOwner ? owner.teamInviteCode : undefined,
    members: [
      {
        uid: owner.uid,
        displayName: owner.displayName,
        email: owner.email,
        teamRole: 'owner',
      },
      ...members,
    ],
  };
}

const VIDEO_QUOTA_WINDOW_DAYS = 7;

export function getVideoQuota(user: StoredUser): VideoQuotaState {
  const isUnlimited = user.role === 'admin';
  const now = Date.now();
  const windowMs = VIDEO_QUOTA_WINDOW_DAYS * 86_400_000;
  const rawList = state.videoExports[user.uid] || [];
  const recent = rawList
    .map((iso) => ({ iso, ms: new Date(iso).getTime() }))
    .filter((item) => !Number.isNaN(item.ms) && now - item.ms < windowMs)
    .sort((a, b) => a.ms - b.ms);

  // Determine limit: Admin = unlimited, Pro = 2/week, Free = 1 trial/week (no cost to us since rendering is on-device)
  const limit = isUnlimited ? 999 : user.planTier === 'pro' ? 2 : 1;
  const used = recent.length;
  const remaining = isUnlimited ? 999 : Math.max(0, limit - used);
  const oldestMs = recent[0]?.ms;
  const nextResetAt =
    !isUnlimited && used >= limit && oldestMs
      ? new Date(oldestMs + windowMs).toISOString()
      : undefined;

  return {
    used,
    limit,
    remaining,
    windowDays: VIDEO_QUOTA_WINDOW_DAYS,
    isUnlimited,
    planTier: user.planTier,
    nextResetAt,
  };
}

export function consumeVideoQuota(user: StoredUser): { ok: boolean; quota: VideoQuotaState } {
  const current = getVideoQuota(user);
  if (!current.isUnlimited && current.remaining <= 0) {
    return { ok: false, quota: current };
  }
  const nowIso = new Date().toISOString();
  const windowMs = VIDEO_QUOTA_WINDOW_DAYS * 86_400_000;
  const existing = (state.videoExports[user.uid] || []).filter((iso) => {
    const ms = new Date(iso).getTime();
    return !Number.isNaN(ms) && Date.now() - ms < windowMs;
  });
  state.videoExports[user.uid] = [...existing, nowIso].slice(-30);
  saveDb();
  return { ok: true, quota: getVideoQuota(user) };
}


