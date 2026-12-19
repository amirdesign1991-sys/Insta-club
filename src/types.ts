export type AppTab = 'home' | 'mypage' | 'story' | 'agents' | 'plan' | 'club';
export type SocialPlatform = 'instagram' | 'eitaa' | 'rubika' | 'bale';

export interface InstagramStats {
  followers: number;
  following: number;
  postsCount: number;
  reachScore: number;
  engagementRate?: number;
  bio?: string;
  lastAnalyzedAt?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: 'user' | 'admin';
  status: 'active' | 'banned';
  banReason?: string;
  planTier: 'free' | 'pro';
  subscriptionExpiresAt?: string;
  subscriptionNote?: string;
  niche: string;
  instagramHandle: string;
  eitaaHandle?: string;
  rubikaHandle?: string;
  baleHandle?: string;
  instagramConnected?: boolean;
  metaConnected?: boolean;
  dailyEnergy?: number;
  teamOwnerUid?: string;
  teamRole?: 'owner' | 'editor';
  teamInviteCode?: string;
  instagramStats?: InstagramStats;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ScheduledStory {
  id: string;
  userId: string;
  title: string;
  captionText?: string;
  scheduledDate?: string;
  scheduledTime?: string;
  status: 'draft' | 'scheduled' | 'published';
  canvasDataUrl?: string;
  aspectRatio: '9:16' | '4:5' | '1:1';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SavedIdea {
  id: string;
  userId: string;
  kind: 'story' | 'reel' | 'caption' | 'hashtags' | 'audit' | 'algorithm';
  title: string;
  content: string;
  sourceAgent: string;
  niche?: string;
  createdAt?: unknown;
}

export interface AutoReplyRule {
  id: string;
  userId: string;
  triggerType: 'dm' | 'comment';
  keyword: string;
  replyTemplate: string;
  tone: 'friendly' | 'sales' | 'professional';
  autoSendEnabled: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DailyTask {
  id: string;
  userId: string;
  dayKey: string;
  title: string;
  subtitle?: string;
  category: 'algorithm' | 'content' | 'engagement';
  completed: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CommunityMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderHandle: string;
  recipientId: string;
  channel: 'support_dm' | 'persian_collab' | 'direct_peer';
  text: string;
  flagged: boolean;
  flagReason?: string;
  status: 'active' | 'removed';
  createdAt?: unknown;
}

export type SubscriptionPlanId = 'pro_1m' | 'pro_3m' | 'pro_1y';

export interface SubscriptionRequest {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  instagramHandle: string;
  requestedPlan: SubscriptionPlanId;
  amountToman: number;
  trackingCode: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppConfig {
  id: string;
  dailyAlgorithmTip: string;
  announcement?: string;
  proMonthlyPrice?: number;
  proQuarterlyPrice?: number;
  proYearlyPrice?: number;
  paymentCardNumber?: string;
  paymentCardOwner?: string;
  paymentLink?: string;
  supportContact?: string;
  updatedAt?: unknown;
}

export interface InstagramAuditResult {
  connected: boolean;
  platform?: SocialPlatform;
  handle: string;
  snapshot: {
    handle: string;
    reachable: boolean;
    title: string;
    bioSnippet: string;
    avatarUrl?: string;
    followers: number | null;
    following: number | null;
    postsCount: number | null;
    fetchNote: string;
  };
  audit: {
    inferredNiche: string;
    bioScore: number;
    hookScore: number;
    consistencyScore: number;
    reachScore: number;
    summary: string;
    urgentFixes: string[];
    nextIdeas: { title: string; hook: string; format: string }[];
    storySlides: { headline: string; body: string; cta: string }[];
  };
}

export interface ConnectedPage {
  id: SocialPlatform;
  userId: string;
  platform: SocialPlatform;
  handle: string;
  niche: string;
  title?: string;
  bio?: string;
  avatarUrl?: string;
  followers: number;
  following: number;
  postsCount: number;
  reachScore: number;
  bioScore?: number;
  hookScore?: number;
  consistencyScore?: number;
  summary?: string;
  urgentFixes?: string[];
  fetchNote?: string;
  lastAnalyzedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DmThread {
  id: string;
  userId: string;
  platform: SocialPlatform;
  customerName: string;
  customerHandle?: string;
  lastMessage: string;
  aiSuggestedReply?: string;
  status: 'unread' | 'replied' | 'order_won';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LiveMetaPage {
  connected: boolean;
  pageName?: string;
  igAccount?: {
    id: string;
    username: string;
    name?: string;
    biography?: string;
    profile_picture_url?: string;
    followers_count?: number;
    follows_count?: number;
    media_count?: number;
  } | null;
  recentMedia?: {
    id: string;
    caption?: string;
    media_type?: string;
    media_url?: string;
    thumbnail_url?: string;
    permalink?: string;
    timestamp?: string;
    like_count?: number;
    comments_count?: number;
  }[];
  note?: string;
}

export interface LiveMetaConversation {
  id: string;
  updated_time?: string;
  participantName: string;
  participantId: string;
  messages: {
    id: string;
    text: string;
    fromName: string;
    fromId: string;
    createdTime: string;
  }[];
}

export interface AgentCouncilResult {
  councilDebateSummary: string;
  priorityActionToday: string;
  agents: {
    id: string;
    name: string;
    role: string;
    verdict: string;
    deliverable: string;
  }[];
  readyStorySlides: {
    headline: string;
    body: string;
    cta: string;
  }[];
  dailyAlgorithmTasks: {
    title: string;
    subtitle: string;
    category: string;
  }[];
}

export interface MetaStatus {
  configured: boolean;
  hasAppId: boolean;
  hasVerifyToken: boolean;
  oauthCallbackUrl: string;
  webhookUrl: string;
  requiredScopes: string[];
}

export interface StorySlideDraft {
  headline: string;
  body: string;
  cta?: string;
}

export type VideoAspectRatio = '9:16' | '4:5' | '1:1' | '16:9';
export type VideoFilterId =
  | 'original'
  | 'studio_cool'
  | 'warm'
  | 'rgb_neon'
  | 'cinema'
  | 'vivid'
  | 'bright'
  | 'noir';

export type SubtitleEffect = 'none' | 'float' | 'neon' | 'neon_float' | 'pop';

export interface VideoOverlayItem {
  id: string;
  text: string;
  startSec: number;
  endSec: number;
  position: 'top' | 'center' | 'bottom';
  fontFamily: string;
  fontSize: number;
  color: string;
  bgColor: string;
  hasBox: boolean;
  effect?: SubtitleEffect;
  neonColor?: string;
}

export interface VideoRgbAdjustments {
  brightness: number; // 50..160 (100 neutral)
  contrast: number; // 60..170 (100 neutral)
  saturation: number; // 0..200 (100 neutral)
  sharpness: number; // 0..100 (0 neutral)
  warmth: number; // -40..40 (0 neutral)
  r: number; // 60..150 (100 neutral)
  g: number; // 60..150 (100 neutral)
  b: number; // 60..150 (100 neutral)
  ambientColor: string;
  ambientIntensity: number; // 0..60
  vignette: number; // 0..60
}

export interface VideoCutSegment {
  id: string;
  startSec: number;
  endSec: number;
  enabled: boolean; // true = skip/remove this silent segment
}

export interface VideoQuotaState {
  used: number;
  limit: number;
  remaining: number;
  windowDays: number;
  isUnlimited: boolean;
  planTier: 'free' | 'pro';
  nextResetAt?: string;
}

export interface VideoStylePreset {
  filterId: VideoFilterId;
  subtitleEffect: SubtitleEffect;
  neonColor: string;
  ambientColor: string;
  ambientIntensity: number;
  label?: string;
}

export interface TopVideoBlueprint {
  summary: string;
  hookFormula: string;
  pacingTip: string;
  recommendedDurationSec: number;
  recommendedLighting: string;
  recommendedFilterId: VideoFilterId;
  recommendedSubtitleEffect: SubtitleEffect;
  recommendedNeonColor: string;
  recommendedAmbientColor: string;
  blueprints: {
    title: string;
    targetDurationSec: number;
    hook: string;
    script: string;
    coverText: string;
    cta: string;
    bestTime: string;
  }[];
  sources: {
    title?: string;
    url: string;
  }[];
}

export interface PageSnapshot {
  id: string;
  platform: SocialPlatform;
  handle: string;
  dateKey: string;
  followers: number;
  following: number;
  postsCount: number;
  reachScore: number;
  bioScore: number;
  hookScore: number;
  consistencyScore: number;
  recordedAt: string;
}

export interface TrendItem {
  id: string;
  title: string;
  niche: string;
  period: 'daily' | 'monthly';
  hook: string;
  script: string;
  coverText: string;
  cta: string;
  hashtags: string[];
  bestTime: string;
  whyViral: string;
  sourceUrl?: string;
  sourceTitle?: string;
}

export interface TrendRadarData {
  updatedAt: string;
  dateKey: string;
  dailyTrends: TrendItem[];
  monthlyTrends: TrendItem[];
  occasions: {
    title: string;
    timing: string;
    idea: string;
  }[];
  sources: {
    title?: string;
    url: string;
  }[];
}

export interface TeamMemberInfo {
  uid: string;
  displayName: string;
  email: string;
  teamRole: 'owner' | 'editor';
}

export interface TeamState {
  isOwner: boolean;
  ownerUid: string;
  ownerName: string;
  inviteCode?: string;
  members: TeamMemberInfo[];
}
