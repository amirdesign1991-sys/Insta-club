export type AppTab = 'home' | 'story' | 'agents' | 'plan' | 'club';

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
  instagramConnected?: boolean;
  metaConnected?: boolean;
  dailyEnergy?: number;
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
  handle: string;
  snapshot: {
    handle: string;
    reachable: boolean;
    title: string;
    bioSnippet: string;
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
