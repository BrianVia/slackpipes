import type { SlackMessage, SlackApiResponse, SlackOAuthResponse } from './types';

const SLACK_API_BASE = 'https://slack.com/api';

export class SlackClient {
  private token: string;

  constructor(token: string) {
    this.token = token;
  }

  private async request<T extends { ok: boolean; error?: string }>(
    method: string,
    endpoint: string,
    body?: object
  ): Promise<T> {
    const url = `${SLACK_API_BASE}/${endpoint}`;

    const response = await fetch(url, {
      method,
      headers: {
        'Authorization': `Bearer ${this.token}`,
        'Content-Type': 'application/json; charset=utf-8',
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    // Handle 429 rate limit specifically - return structured error for retry logic
    if (response.status === 429) {
      const retryAfter = response.headers.get('Retry-After');
      console.warn(`Slack rate limited. Retry-After: ${retryAfter}s`);
      return { ok: false, error: 'rate_limited', retryAfter: retryAfter ? parseInt(retryAfter) : undefined } as unknown as T;
    }

    // Handle other HTTP errors
    if (!response.ok) {
      console.error(`Slack API HTTP error: ${response.status} ${response.statusText}`);
      return { ok: false, error: `http_error_${response.status}` } as unknown as T;
    }

    return response.json() as Promise<T>;
  }

  // Post a message to a channel
  async postMessage(message: SlackMessage): Promise<SlackApiResponse> {
    return this.request<SlackApiResponse>('POST', 'chat.postMessage', message);
  }

  // List conversations (channels) the bot can access
  async listConversations(options: {
    types?: string;
    limit?: number;
    cursor?: string;
  } = {}): Promise<{
    ok: boolean;
    channels: Array<{
      id: string;
      name: string;
      is_private: boolean;
      is_member: boolean;
    }>;
    response_metadata?: { next_cursor: string };
    error?: string;
  }> {
    const params = new URLSearchParams({
      types: options.types || 'public_channel,private_channel',
      limit: String(options.limit || 100),
      exclude_archived: 'true',
    });

    if (options.cursor) {
      params.set('cursor', options.cursor);
    }

    const response = await fetch(`${SLACK_API_BASE}/conversations.list?${params}`, {
      headers: {
        'Authorization': `Bearer ${this.token}`,
      },
    });

    if (!response.ok) {
      console.error(`Slack conversations.list HTTP error: ${response.status}`);
      return { ok: false, channels: [], error: `http_error_${response.status}` };
    }

    return response.json();
  }

  // Get channel info
  async getConversationInfo(channel: string): Promise<{
    ok: boolean;
    channel?: { id: string; name: string; is_private: boolean };
    error?: string;
  }> {
    const params = new URLSearchParams({ channel });

    const response = await fetch(`${SLACK_API_BASE}/conversations.info?${params}`, {
      headers: {
        'Authorization': `Bearer ${this.token}`,
      },
    });

    if (!response.ok) {
      console.error(`Slack conversations.info HTTP error: ${response.status}`);
      return { ok: false, error: `http_error_${response.status}` };
    }

    return response.json();
  }

  // Join a channel (for public channels)
  async joinConversation(channel: string): Promise<SlackApiResponse> {
    return this.request<SlackApiResponse>('POST', 'conversations.join', { channel });
  }

  // Test authentication
  async authTest(): Promise<{
    ok: boolean;
    url?: string;
    team?: string;
    user?: string;
    team_id?: string;
    user_id?: string;
    bot_id?: string;
    error?: string;
  }> {
    const response = await fetch(`${SLACK_API_BASE}/auth.test`, {
      headers: {
        'Authorization': `Bearer ${this.token}`,
      },
    });

    if (!response.ok) {
      console.error(`Slack auth.test HTTP error: ${response.status}`);
      return { ok: false, error: `http_error_${response.status}` };
    }

    return response.json();
  }

  // Revoke token
  async revokeToken(): Promise<{ ok: boolean; revoked: boolean }> {
    return this.request<{ ok: boolean; revoked: boolean }>('POST', 'auth.revoke', {});
  }
}

// OAuth helper functions (don't require token)
export class SlackOAuth {
  private clientId: string;
  private clientSecret: string;
  private redirectUri: string;

  constructor(clientId: string, clientSecret: string, redirectUri: string) {
    this.clientId = clientId;
    this.clientSecret = clientSecret;
    this.redirectUri = redirectUri;
  }

  // Generate OAuth authorization URL
  getAuthorizationUrl(state: string, scopes: string[] = []): string {
    const defaultScopes = [
      'chat:write',
      'chat:write.public',
      'channels:read',
      'groups:read',
    ];

    const params = new URLSearchParams({
      client_id: this.clientId,
      scope: [...defaultScopes, ...scopes].join(','),
      redirect_uri: this.redirectUri,
      state,
    });

    return `https://slack.com/oauth/v2/authorize?${params}`;
  }

  // Exchange code for access token
  async exchangeCode(code: string): Promise<SlackOAuthResponse> {
    const params = new URLSearchParams({
      client_id: this.clientId,
      client_secret: this.clientSecret,
      code,
      redirect_uri: this.redirectUri,
    });

    const response = await fetch('https://slack.com/api/oauth.v2.access', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params,
    });

    return response.json();
  }
}

// Rate limit tracking
export interface RateLimitState {
  count: number;
  windowStart: number;
  retryAfter?: number;
}

export function parseRateLimitHeaders(headers: Headers): RateLimitState | null {
  const retryAfter = headers.get('Retry-After');
  
  if (retryAfter) {
    return {
      count: 0,
      windowStart: Date.now(),
      retryAfter: parseInt(retryAfter) * 1000,
    };
  }

  return null;
}

// Helper to determine if we should retry
export function shouldRetry(error: string): boolean {
  const retryableErrors = [
    'rate_limited',
    'service_unavailable',
    'internal_error',
    'request_timeout',
  ];
  
  return retryableErrors.includes(error);
}

// Calculate backoff delay
export function calculateBackoff(attempt: number, baseDelay = 1000): number {
  // Exponential backoff with jitter
  const exponentialDelay = baseDelay * Math.pow(2, attempt);
  const jitter = Math.random() * 1000;
  return Math.min(exponentialDelay + jitter, 60000); // Max 60 seconds
}
