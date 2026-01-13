// Shared types for the dashboard
// These mirror the backend types in src/types.ts
// TODO: Consider creating a shared package for true type sharing

export interface WebhookData {
  id: string;
  name: string;
  slug: string | null;
  default_channel: string | null;
  is_active: 0 | 1;
  webhook_url: string;
  created_at: string;
}

export interface RequestLog {
  id: string;
  timestamp: string;
  method: string;
  channel: string | null;
  status: 'pending' | 'queued' | 'delivered' | 'failed' | 'rate_limited';
  duration_ms: number | null;
  error: string | null;
}

export interface Channel {
  id: string;
  name: string;
  is_private: boolean;
  is_member: boolean;
}

export interface BillingData {
  plan: string;
  subscription_status: string;
  subscription_period_end: string | null;
  auth_status: string;
  auth_error: string | null;
  limits: {
    webhooks: number;
    messagesPerMonth: number;
    requestsPerMinute: number;
    logRetentionDays: number;
    templates: number;
    customSlug: boolean;
  };
  usage: {
    messages: number;
    webhooks: number;
  };
}
