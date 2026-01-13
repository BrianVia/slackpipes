// Environment bindings from Cloudflare
export interface Env {
  // KV Namespace
  KV: KVNamespace;

  // D1 Database
  DB: D1Database;

  // Queues
  SLACK_QUEUE: Queue<QueueMessage>;
  SLACK_DLQ: Queue<QueueMessage>;

  // R2 Bucket
  PAYLOADS: R2Bucket;

  // Environment variables
  ENVIRONMENT: 'development' | 'production';
  APP_URL: string;
  DASHBOARD_URL: string;

  // Secrets
  SLACK_CLIENT_ID: string;
  SLACK_CLIENT_SECRET: string;
  SLACK_SIGNING_SECRET: string;
  ENCRYPTION_KEY: string;
  SESSION_SECRET: string;

  // Stripe secrets
  STRIPE_SECRET_KEY: string;
  STRIPE_WEBHOOK_SECRET: string;
  STRIPE_PRO_PRICE_ID: string;
  STRIPE_ENTERPRISE_PRICE_ID: string;
}

// Subscription status types
export type SubscriptionStatus = 'none' | 'active' | 'past_due' | 'canceled' | 'trialing';
export type AuthStatus = 'valid' | 'invalid' | 'needs_reauth';

// Database models
export interface Workspace {
  id: string;                    // Slack team_id
  name: string;
  domain: string | null;
  access_token: string;          // Encrypted
  bot_user_id: string | null;
  installing_user_id: string | null;
  scopes: string | null;
  plan: 'free' | 'pro' | 'enterprise';
  // Stripe billing
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  subscription_status: SubscriptionStatus;
  subscription_period_end: string | null;
  // Auth validation
  auth_status: AuthStatus;
  auth_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface Webhook {
  id: string;
  workspace_id: string;
  name: string;
  slug: string | null;
  default_channel: string | null;
  template_id: string | null;
  is_active: number;             // SQLite boolean
  created_at: string;
  updated_at: string;
}

export interface Template {
  id: string;
  workspace_id: string;
  name: string;
  description: string | null;
  template: string;              // JSON string
  created_at: string;
  updated_at: string;
}

export interface RequestLog {
  id: string;
  webhook_id: string;
  timestamp: string;
  method: string | null;
  headers: string | null;        // JSON string
  payload: string | null;        // JSON string
  payload_r2_key: string | null;
  channel: string | null;
  status: 'pending' | 'queued' | 'delivered' | 'failed' | 'rate_limited';
  slack_response: string | null;
  duration_ms: number | null;
  error: string | null;
}

export interface Usage {
  id: number;
  workspace_id: string;
  period: string;                // YYYY-MM
  webhook_count: number;
  request_count: number;
  message_count: number;
}

// KV cached data
export interface CachedWebhook {
  workspaceId: string;
  token: string;                 // Decrypted for hot path
  defaultChannel: string | null;
  templateId: string | null;
  isActive: boolean;
}

// Queue message
export interface QueueMessage {
  webhookId: string;
  workspaceId: string;
  channel: string;
  message: SlackMessage;
  requestLogId: string;
  attempts: number;
  timestamp: number;
}

// Slack API types
export interface SlackMessage {
  channel?: string;
  text?: string;
  blocks?: SlackBlock[];
  attachments?: SlackAttachment[];
  thread_ts?: string;
  mrkdwn?: boolean;
  unfurl_links?: boolean;
  unfurl_media?: boolean;
}

export interface SlackBlock {
  type: string;
  text?: SlackText;
  elements?: any[];
  accessory?: any;
  fields?: SlackText[];
  [key: string]: any;
}

export interface SlackText {
  type: 'plain_text' | 'mrkdwn';
  text: string;
  emoji?: boolean;
  verbatim?: boolean;
}

export interface SlackAttachment {
  color?: string;
  fallback?: string;
  text?: string;
  pretext?: string;
  author_name?: string;
  title?: string;
  title_link?: string;
  fields?: { title: string; value: string; short?: boolean }[];
  footer?: string;
  ts?: number;
}

export interface SlackOAuthResponse {
  ok: boolean;
  access_token: string;
  token_type: string;
  scope: string;
  bot_user_id: string;
  app_id: string;
  team: {
    id: string;
    name: string;
  };
  enterprise?: {
    id: string;
    name: string;
  };
  authed_user: {
    id: string;
  };
  error?: string;
}

export interface SlackApiResponse {
  ok: boolean;
  error?: string;
  channel?: string;
  ts?: string;
  message?: any;
}

// Webhook payload (incoming)
export interface WebhookPayload {
  text?: string;
  channel?: string;
  blocks?: SlackBlock[];
  attachments?: SlackAttachment[];
  template?: string;
  data?: Record<string, any>;
  thread_ts?: string;
  [key: string]: any;
}

// API responses
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
  };
}

// Session data
export interface SessionData {
  userId: string;
  workspaceId: string;
  workspaceName: string;
  expiresAt: number;
}

// Template interpolation context
export interface TemplateContext {
  [key: string]: any;
}

// Webhook creation request
export interface CreateWebhookRequest {
  name: string;
  slug?: string;
  default_channel?: string;
  template_id?: string;
}

// Webhook update request
export interface UpdateWebhookRequest {
  name?: string;
  slug?: string;
  default_channel?: string;
  template_id?: string;
  is_active?: boolean;
}

// Template creation request
export interface CreateTemplateRequest {
  name: string;
  description?: string;
  template: object;
}

// Plan limits
export interface PlanLimits {
  webhooks: number;
  messagesPerMonth: number;
  requestsPerMinute: number;
  logRetentionDays: number;
  templates: number;
  customSlug: boolean;
  replay: boolean;
}

export const PLAN_LIMITS: Record<string, PlanLimits> = {
  free: {
    webhooks: 1,
    messagesPerMonth: 1000,
    requestsPerMinute: 100,
    logRetentionDays: 1,
    templates: 0,
    customSlug: false,
    replay: false,
  },
  pro: {
    webhooks: 10,
    messagesPerMonth: 50000,
    requestsPerMinute: 1000,
    logRetentionDays: 30,
    templates: 20,
    customSlug: true,
    replay: true,
  },
  enterprise: {
    webhooks: 100,
    messagesPerMonth: 500000,
    requestsPerMinute: 10000,
    logRetentionDays: 90,
    templates: 100,
    customSlug: true,
    replay: true,
  },
};

// Quota check result
export interface QuotaCheckResult {
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
}

// Rate limit result
export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
}
