# SlackPipes Architecture Document

**Version:** 1.0
**Last Updated:** January 2025

This document provides deep technical architecture details for the SlackPipes codebase. For product requirements and feature roadmap, see [SPEC.md](./SPEC.md). For development commands, see [CLAUDE.md](./CLAUDE.md).

---

## Table of Contents

1. [System Overview](#system-overview)
2. [Component Architecture](#component-architecture)
3. [Request Flows](#request-flows)
4. [Data Architecture](#data-architecture)
5. [Caching Strategy](#caching-strategy)
6. [Queue Architecture](#queue-architecture)
7. [Security Architecture](#security-architecture)
8. [Error Handling](#error-handling)
9. [Deployment Architecture](#deployment-architecture)

---

## System Overview

```
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                                   INTERNET                                           │
└─────────────────────────────────────────────────────────────────────────────────────┘
                │                           │                           │
                ▼                           ▼                           ▼
┌───────────────────────┐   ┌───────────────────────┐   ┌───────────────────────┐
│   Webhook Clients     │   │     Dashboard SPA     │   │    Marketing Site     │
│   (External Services) │   │   (React + Vite)      │   │      (Astro SSG)      │
└───────────┬───────────┘   └───────────┬───────────┘   └───────────┬───────────┘
            │                           │                           │
            │                           │                           │
            ▼                           ▼                           ▼
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                           CLOUDFLARE EDGE NETWORK                                    │
├─────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                      │
│   ┌─────────────────────────────────────────────────────────────────────────────┐   │
│   │                     api.slackpipes.com (Workers)                             │   │
│   │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │   │
│   │  │   Webhook    │  │    OAuth     │  │  Dashboard   │  │   Stripe     │     │   │
│   │  │   Ingress    │  │    Flow      │  │     API      │  │   Webhook    │     │   │
│   │  │  (router.ts) │  │  (router.ts) │  │  (router.ts) │  │  (router.ts) │     │   │
│   │  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘     │   │
│   │         │                 │                 │                 │              │   │
│   │         └─────────────────┴─────────────────┴─────────────────┘              │   │
│   │                                    │                                         │   │
│   └────────────────────────────────────┼─────────────────────────────────────────┘   │
│                                        │                                             │
│   ┌────────────────────────────────────┼────────────────────────────────────────┐   │
│   │                           Data Layer                                         │   │
│   │                                    │                                         │   │
│   │  ┌──────────────┐  ┌──────────────┼──────────────┐  ┌──────────────┐        │   │
│   │  │      D1      │  │      KV      │              │  │      R2      │        │   │
│   │  │  (SQLite)    │◄─┤   (Cache)    │              │  │   (Blobs)    │        │   │
│   │  │              │  │              │              │  │              │        │   │
│   │  │ - workspaces │  │ - webhooks   │              │  │ - payloads   │        │   │
│   │  │ - webhooks   │  │ - sessions   │              │  │   (>10KB)    │        │   │
│   │  │ - templates  │  │ - channels   │              │  │              │        │   │
│   │  │ - logs       │  │ - rate limits│              │  │              │        │   │
│   │  │ - usage      │  │ - oauth state│              │  │              │        │   │
│   │  └──────────────┘  └──────────────┴──────────────┘  └──────────────┘        │   │
│   │                                    │                                         │   │
│   └────────────────────────────────────┼────────────────────────────────────────┘   │
│                                        │                                             │
│   ┌────────────────────────────────────┼────────────────────────────────────────┐   │
│   │                        Queue System                                          │   │
│   │                                    │                                         │   │
│   │      ┌──────────────┐         ┌────┴─────┐         ┌──────────────┐         │   │
│   │      │ SLACK_QUEUE  │────────►│  Queue   │────────►│  SLACK_DLQ   │         │   │
│   │      │  (Producer)  │         │ Consumer │         │(Dead Letter) │         │   │
│   │      │              │         │(queue.ts)│         │              │         │   │
│   │      └──────────────┘         └────┬─────┘         └──────────────┘         │   │
│   │                                    │                                         │   │
│   └────────────────────────────────────┼────────────────────────────────────────┘   │
│                                        │                                             │
└────────────────────────────────────────┼─────────────────────────────────────────────┘
                                         │
                                         ▼
                              ┌──────────────────────┐
                              │      SLACK API       │
                              │  chat.postMessage    │
                              │  conversations.list  │
                              │  oauth.v2.access     │
                              └──────────────────────┘
```

---

## Component Architecture

### Source File Structure

```
src/
├── index.ts          # Worker entry point (fetch, queue, scheduled handlers)
├── router.ts         # HTTP routing + all API handlers (914 lines)
├── queue.ts          # Queue consumer for Slack delivery (197 lines)
├── db.ts             # D1 operations + KV caching (467 lines)
├── slack.ts          # Slack API client + OAuth (239 lines)
├── stripe.ts         # Stripe API client (222 lines)
├── ratelimit.ts      # Sliding window rate limiter (80 lines)
├── quota.ts          # Monthly quota enforcement (131 lines)
├── utils.ts          # Encryption, validation, templates (347 lines)
└── types.ts          # TypeScript interfaces + plan limits (310 lines)
```

### Module Dependency Graph

```
                            index.ts
                               │
              ┌────────────────┼────────────────┐
              ▼                ▼                ▼
          router.ts        queue.ts       (scheduled)
              │                │                │
    ┌─────────┼─────────┐     │                │
    ▼         ▼         ▼     ▼                ▼
 slack.ts  stripe.ts   db.ts──┘                db.ts
    │         │         │
    │         │    ┌────┴────┐
    ▼         ▼    ▼         ▼
         utils.ts      ratelimit.ts
              │            │
              ▼            ▼
          types.ts     quota.ts
                           │
                           ▼
                       types.ts
```

### Handler Entry Points (index.ts)

```typescript
export default {
  // HTTP requests → router.ts
  async fetch(request, env, ctx): Promise<Response> {
    return router.handle(request, env, ctx);
  },

  // Queue messages → queue.ts
  async queue(batch, env): Promise<void> {
    const dlqBatch = batch.queue === 'slack-dlq';
    return dlqBatch
      ? handleDeadLetterQueue(batch, env)
      : handleQueue(batch, env);
  },

  // Daily cron → log cleanup
  async scheduled(event, env, ctx): Promise<void> {
    // Delete logs older than plan retention
    // Failsafe: max 10,000 logs per webhook
  }
};
```

---

## Request Flows

### Webhook Ingress Flow

```
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                          POST /webhook/:webhookId                                    │
└─────────────────────────────────────────────────────────────────────────────────────┘
                                         │
                                         ▼
┌─────────────────────────────────────────────────────────────────────────────────────┐
│  1. LOOKUP WEBHOOK                                                                   │
│     ┌──────────────────────────────────────────────────────────────────────────┐    │
│     │  KV.get(`webhook:${webhookId}`)  ──[HIT]──►  Return cached config         │    │
│     │         │                                                                 │    │
│     │      [MISS]                                                               │    │
│     │         ▼                                                                 │    │
│     │  D1: SELECT * FROM webhooks JOIN workspaces                               │    │
│     │         │                                                                 │    │
│     │         ▼                                                                 │    │
│     │  Decrypt access_token (AES-256-GCM)                                       │    │
│     │         │                                                                 │    │
│     │         ▼                                                                 │    │
│     │  KV.put(`webhook:${webhookId}`, config, { ttl: 300 })                     │    │
│     └──────────────────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────────────────────┘
                                         │
                                         ▼
┌─────────────────────────────────────────────────────────────────────────────────────┐
│  2. VALIDATE & CHECK LIMITS                                                          │
│     ┌──────────────────────────────────────────────────────────────────────────┐    │
│     │  Check webhook.is_active ──[INACTIVE]──► 404 Webhook Disabled             │    │
│     │         │                                                                 │    │
│     │      [ACTIVE]                                                             │    │
│     │         ▼                                                                 │    │
│     │  getEffectivePlan(workspace) ──► Downgrade to free if subscription lapsed │    │
│     │         │                                                                 │    │
│     │         ▼                                                                 │    │
│     │  checkRateLimit(workspaceId, plan) ──[EXCEEDED]──► 429 Rate Limited       │    │
│     │         │                                                                 │    │
│     │      [OK]                                                                 │    │
│     │         ▼                                                                 │    │
│     │  checkQuota(workspaceId, plan) ──[EXCEEDED]──► 429 Quota Exceeded         │    │
│     │         │                                                                 │    │
│     │      [OK]                                                                 │    │
│     │         ▼                                                                 │    │
│     │  checkBodySize(request) ──[>1MB]──► 413 Payload Too Large                 │    │
│     └──────────────────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────────────────────┘
                                         │
                                         ▼
┌─────────────────────────────────────────────────────────────────────────────────────┐
│  3. RESOLVE CHANNEL                                                                  │
│     ┌──────────────────────────────────────────────────────────────────────────┐    │
│     │  Priority Resolution:                                                     │    │
│     │                                                                           │    │
│     │  1. Header: X-SlackPipes-Channel                                          │    │
│     │  2. Path:   /webhook/:id/:channel                                         │    │
│     │  3. Query:  ?channel=C0123                                                │    │
│     │  4. Body:   payload.channel                                               │    │
│     │  5. Default: webhook.default_channel                                      │    │
│     │         │                                                                 │    │
│     │         ▼                                                                 │    │
│     │  Validate format:                                                         │    │
│     │    - ID: /^[CGD][A-Z0-9]{8,}$/i                                           │    │
│     │    - Name: /^[a-z0-9_-]{1,80}$/                                           │    │
│     │         │                                                                 │    │
│     │      [NAME]                                                               │    │
│     │         ▼                                                                 │    │
│     │  KV.get(`channel:${workspaceId}:${name}`) ──[HIT]──► Use cached ID        │    │
│     │         │                                                                 │    │
│     │      [MISS] (resolved later by Slack API, cached on success)              │    │
│     └──────────────────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────────────────────┘
                                         │
                                         ▼
┌─────────────────────────────────────────────────────────────────────────────────────┐
│  4. BUILD MESSAGE                                                                    │
│     ┌──────────────────────────────────────────────────────────────────────────┐    │
│     │  if (webhook.template_id) {                                               │    │
│     │    template = await getTemplate(webhook.template_id);                     │    │
│     │    message = interpolateTemplate(template, payload);                      │    │
│     │  } else {                                                                 │    │
│     │    message = buildSlackMessage(payload);                                  │    │
│     │  }                                                                        │    │
│     │                                                                           │    │
│     │  // Message structure:                                                    │    │
│     │  {                                                                        │    │
│     │    channel: resolved_channel,                                             │    │
│     │    text: string,                // Plain text fallback                    │    │
│     │    blocks?: SlackBlock[],       // Block Kit                              │    │
│     │    attachments?: Attachment[],  // Legacy attachments                     │    │
│     │    thread_ts?: string,          // Thread reply                           │    │
│     │    mrkdwn?: boolean             // Enable markdown                        │    │
│     │  }                                                                        │    │
│     └──────────────────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────────────────────┘
                                         │
                                         ▼
┌─────────────────────────────────────────────────────────────────────────────────────┐
│  5. QUEUE & RESPOND                                                                  │
│     ┌──────────────────────────────────────────────────────────────────────────┐    │
│     │  // Create request log (metadata only, no payload)                        │    │
│     │  logId = await createRequestLog({                                         │    │
│     │    webhook_id, channel, status: 'queued', timestamp                       │    │
│     │  });                                                                      │    │
│     │                                                                           │    │
│     │  // Increment usage counter                                               │    │
│     │  await incrementUsage(workspaceId, 'request');                            │    │
│     │                                                                           │    │
│     │  // Queue for delivery                                                    │    │
│     │  await env.SLACK_QUEUE.send({                                             │    │
│     │    webhookId, workspaceId, channel, message, logId                        │    │
│     │  });                                                                      │    │
│     │                                                                           │    │
│     │  // Return immediately                                                    │    │
│     │  return Response(202, {                                                   │    │
│     │    id: logId,                                                             │    │
│     │    status: 'queued',                                                      │    │
│     │    headers: {                                                             │    │
│     │      'X-RateLimit-Limit': limit,                                          │    │
│     │      'X-RateLimit-Remaining': remaining,                                  │    │
│     │      'X-RateLimit-Reset': resetAt                                         │    │
│     │    }                                                                      │    │
│     │  });                                                                      │    │
│     └──────────────────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

### OAuth Flow

```
┌──────────┐         ┌──────────────┐         ┌──────────────┐         ┌──────────────┐
│  User    │         │   Dashboard  │         │   Worker     │         │   Slack      │
└────┬─────┘         └──────┬───────┘         └──────┬───────┘         └──────┬───────┘
     │                      │                        │                        │
     │  Click "Add to Slack"│                        │                        │
     │─────────────────────►│                        │                        │
     │                      │                        │                        │
     │                      │  GET /auth/slack       │                        │
     │                      │───────────────────────►│                        │
     │                      │                        │                        │
     │                      │                        │  Generate state token  │
     │                      │                        │  KV.put(state, 5min)   │
     │                      │                        │                        │
     │                      │  302 → Slack OAuth URL │                        │
     │◄─────────────────────│◄───────────────────────│                        │
     │                      │                        │                        │
     │  Redirect to Slack   │                        │                        │
     │─────────────────────────────────────────────────────────────────────►│
     │                      │                        │                        │
     │                      │                        │         Authorize      │
     │◄────────────────────────────────────────────────────────────────────│
     │                      │                        │                        │
     │  GET /auth/slack/callback?code=xxx&state=yyy │                        │
     │─────────────────────────────────────────────►│                        │
     │                      │                        │                        │
     │                      │                        │  Validate state (KV)   │
     │                      │                        │  Delete state from KV  │
     │                      │                        │                        │
     │                      │                        │  Exchange code         │
     │                      │                        │───────────────────────►│
     │                      │                        │                        │
     │                      │                        │  { access_token, ... } │
     │                      │                        │◄───────────────────────│
     │                      │                        │                        │
     │                      │                        │  Encrypt token         │
     │                      │                        │  Upsert workspace      │
     │                      │                        │  Create session (KV)   │
     │                      │                        │                        │
     │  302 → /dashboard?token=session_token        │                        │
     │◄─────────────────────────────────────────────│                        │
     │                      │                        │                        │
```

### Queue Consumer Flow

```
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                          QUEUE CONSUMER (queue.ts)                                   │
└─────────────────────────────────────────────────────────────────────────────────────┘
                                         │
                                         ▼
┌─────────────────────────────────────────────────────────────────────────────────────┐
│  FOR EACH MESSAGE IN BATCH                                                           │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │                                                                               │   │
│  │  ┌─────────────┐     ┌─────────────┐     ┌─────────────┐                     │   │
│  │  │ Get Webhook │────►│ Send Slack  │────►│   Result    │                     │   │
│  │  │   Config    │     │   Message   │     │  Handler    │                     │   │
│  │  └─────────────┘     └─────────────┘     └──────┬──────┘                     │   │
│  │                                                  │                            │   │
│  │                           ┌──────────────────────┼──────────────────────┐     │   │
│  │                           │                      │                      │     │   │
│  │                           ▼                      ▼                      ▼     │   │
│  │                    ┌─────────────┐        ┌─────────────┐        ┌─────────┐ │   │
│  │                    │   SUCCESS   │        │  RETRYABLE  │        │  FATAL  │ │   │
│  │                    │             │        │   ERROR     │        │  ERROR  │ │   │
│  │                    └──────┬──────┘        └──────┬──────┘        └────┬────┘ │   │
│  │                           │                      │                    │      │   │
│  │                           ▼                      ▼                    ▼      │   │
│  │                    ┌─────────────┐        ┌─────────────┐        ┌─────────┐ │   │
│  │                    │ Update log: │        │ attempts<5? │        │ Update  │ │   │
│  │                    │ "delivered" │        │             │        │  log:   │ │   │
│  │                    │             │        │  YES    NO  │        │"failed" │ │   │
│  │                    │ Increment   │        │   │      │  │        │         │ │   │
│  │                    │ msg_count   │        │   ▼      ▼  │        │ msg.ack │ │   │
│  │                    │             │        │ retry   DLQ │        └─────────┘ │   │
│  │                    │ msg.ack()   │        │ w/backoff   │                     │   │
│  │                    └─────────────┘        └─────────────┘                     │   │
│  │                                                                               │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
│  RETRY BACKOFF CALCULATION                                                           │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │  delay = min(2^attempt + random(0-1), 60)  // Exponential with jitter        │   │
│  │                                                                               │   │
│  │  Attempt 1: 2-3 seconds                                                       │   │
│  │  Attempt 2: 4-5 seconds                                                       │   │
│  │  Attempt 3: 8-9 seconds                                                       │   │
│  │  Attempt 4: 16-17 seconds                                                     │   │
│  │  Attempt 5: 32-33 seconds → then DLQ                                          │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
│  ERROR CLASSIFICATION                                                                │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │  RETRYABLE:                           FATAL:                                  │   │
│  │  - rate_limited (429)                 - channel_not_found                     │   │
│  │  - service_unavailable                - invalid_auth                          │   │
│  │  - internal_error                     - token_revoked                         │   │
│  │  - request_timeout                    - no_permission                         │   │
│  │  - network errors                     - invalid_blocks                        │   │
│  │  - 502/503/504 status                 - message_too_long                      │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

---

## Data Architecture

### Database Schema (D1)

```sql
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                                    workspaces                                        │
├─────────────────────────────────────────────────────────────────────────────────────┤
│  id                    TEXT PRIMARY KEY    -- Slack team_id (T0123ABC)              │
│  name                  TEXT NOT NULL       -- Workspace name                         │
│  domain                TEXT                -- workspace.slack.com                    │
│  access_token          TEXT NOT NULL       -- Encrypted bot token                    │
│  bot_user_id           TEXT                -- Bot's Slack user ID                    │
│  installing_user_id    TEXT                -- Who installed the app                  │
│  scopes                TEXT                -- Comma-separated OAuth scopes           │
│  plan                  TEXT DEFAULT 'free' -- free | pro | enterprise               │
│  stripe_customer_id    TEXT                -- Stripe customer ID                     │
│  stripe_subscription_id TEXT               -- Stripe subscription ID                 │
│  subscription_status   TEXT                -- active | past_due | canceled | none   │
│  subscription_period_end TEXT              -- ISO timestamp                          │
│  auth_status           TEXT DEFAULT 'valid'-- valid | needs_reauth                  │
│  auth_error            TEXT                -- Last auth error message                │
│  created_at            TEXT                -- Auto timestamp                         │
│  updated_at            TEXT                -- Auto via trigger                       │
├─────────────────────────────────────────────────────────────────────────────────────┤
│  INDEXES: stripe_customer_id, stripe_subscription_id                                 │
└─────────────────────────────────────────────────────────────────────────────────────┘
         │
         │ 1:N
         ▼
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                                     webhooks                                         │
├─────────────────────────────────────────────────────────────────────────────────────┤
│  id                    TEXT PRIMARY KEY    -- nanoid (12 chars)                      │
│  workspace_id          TEXT FK             -- References workspaces(id)              │
│  name                  TEXT NOT NULL       -- "Production Alerts"                    │
│  slug                  TEXT                -- Custom path (unique per workspace)     │
│  default_channel       TEXT                -- Fallback channel ID                    │
│  template_id           TEXT FK             -- References templates(id)               │
│  is_active             INTEGER DEFAULT 1   -- 0 = disabled                           │
│  created_at            TEXT                -- Auto timestamp                         │
│  updated_at            TEXT                -- Auto via trigger                       │
├─────────────────────────────────────────────────────────────────────────────────────┤
│  INDEXES: workspace_id, slug                                                         │
│  UNIQUE: (workspace_id, slug)                                                        │
└─────────────────────────────────────────────────────────────────────────────────────┘
         │
         │ 1:N
         ▼
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                                   request_logs                                       │
├─────────────────────────────────────────────────────────────────────────────────────┤
│  id                    TEXT PRIMARY KEY    -- nanoid                                 │
│  webhook_id            TEXT FK             -- References webhooks(id)                │
│  timestamp             TEXT                -- ISO timestamp                          │
│  method                TEXT                -- HTTP method                            │
│  channel               TEXT                -- Resolved channel ID                    │
│  status                TEXT                -- queued | delivered | failed            │
│  duration_ms           INTEGER             -- Processing time                        │
│  error                 TEXT                -- Error message if failed                │
├─────────────────────────────────────────────────────────────────────────────────────┤
│  INDEXES: webhook_id, timestamp, status                                              │
│  NOTE: NO payload storage (privacy by design)                                        │
└─────────────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────────────┐
│                                    templates                                         │
├─────────────────────────────────────────────────────────────────────────────────────┤
│  id                    TEXT PRIMARY KEY    -- nanoid                                 │
│  workspace_id          TEXT FK             -- References workspaces(id)              │
│  name                  TEXT NOT NULL       -- "GitHub PR Alert"                      │
│  description           TEXT                -- Template description                   │
│  template              TEXT NOT NULL       -- JSON template with {{placeholders}}    │
│  created_at            TEXT                                                          │
│  updated_at            TEXT                                                          │
├─────────────────────────────────────────────────────────────────────────────────────┤
│  INDEXES: workspace_id                                                               │
└─────────────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────────────┐
│                                      usage                                           │
├─────────────────────────────────────────────────────────────────────────────────────┤
│  id                    INTEGER PRIMARY KEY AUTOINCREMENT                             │
│  workspace_id          TEXT FK             -- References workspaces(id)              │
│  period                TEXT NOT NULL       -- YYYY-MM                                │
│  webhook_count         INTEGER DEFAULT 0   -- Active webhooks this period            │
│  request_count         INTEGER DEFAULT 0   -- Inbound requests                       │
│  message_count         INTEGER DEFAULT 0   -- Successfully delivered                 │
├─────────────────────────────────────────────────────────────────────────────────────┤
│  UNIQUE: (workspace_id, period)                                                      │
│  INDEXES: workspace_id + period                                                      │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

### Plan Limits

```typescript
const PLAN_LIMITS = {
  free: {
    maxWebhooks: 1,
    maxMessagesPerMonth: 1000,
    maxRequestsPerMinute: 100,
    logRetentionDays: 1,
    maxTemplates: 0,
    customSlug: false,
  },
  pro: {
    maxWebhooks: 10,
    maxMessagesPerMonth: 50000,
    maxRequestsPerMinute: 1000,
    logRetentionDays: 30,
    maxTemplates: 20,
    customSlug: true,
  },
  enterprise: {
    maxWebhooks: 100,
    maxMessagesPerMonth: 500000,
    maxRequestsPerMinute: 10000,
    logRetentionDays: 90,
    maxTemplates: 100,
    customSlug: true,
  },
};
```

---

## Caching Strategy

### Multi-Layer Cache Architecture

```
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                              CACHE HIERARCHY                                         │
├─────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                      │
│  ┌─────────────────────────────────────────────────────────────────────────────┐    │
│  │  LAYER 1: KV (Global Edge Cache)                                             │    │
│  │  ┌────────────────────────────────────────────────────────────────────────┐ │    │
│  │  │  webhook:{id}     │ Full config + decrypted token  │ TTL: 5 min        │ │    │
│  │  │  channel:{ws}:{n} │ Channel name → ID mapping      │ TTL: 24 hours     │ │    │
│  │  │  session:{token}  │ User session data              │ TTL: 7 days       │ │    │
│  │  │  rl:{ws}:{window} │ Rate limit counter             │ TTL: 60 seconds   │ │    │
│  │  │  oauth:{state}    │ CSRF state token               │ TTL: 5 min        │ │    │
│  │  │  quota:{ws}:{p}   │ Monthly usage snapshot         │ TTL: 60 seconds   │ │    │
│  │  └────────────────────────────────────────────────────────────────────────┘ │    │
│  └─────────────────────────────────────────────────────────────────────────────┘    │
│                                         │                                            │
│                                     [MISS]                                           │
│                                         ▼                                            │
│  ┌─────────────────────────────────────────────────────────────────────────────┐    │
│  │  LAYER 2: D1 (Source of Truth)                                               │    │
│  │  ┌────────────────────────────────────────────────────────────────────────┐ │    │
│  │  │  workspaces       │ OAuth tokens (encrypted), plans, billing           │ │    │
│  │  │  webhooks         │ Webhook configurations                             │ │    │
│  │  │  templates        │ Message templates                                  │ │    │
│  │  │  request_logs     │ Audit trail (metadata only)                        │ │    │
│  │  │  usage            │ Billing counters                                   │ │    │
│  │  └────────────────────────────────────────────────────────────────────────┘ │    │
│  └─────────────────────────────────────────────────────────────────────────────┘    │
│                                                                                      │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

### Cache Invalidation Patterns

```typescript
// Pattern 1: Time-based expiration (most caches)
await KV.put(key, value, { expirationTtl: 300 }); // 5 minutes

// Pattern 2: Explicit invalidation on writes
async function updateWebhook(id: string, updates: Partial<Webhook>) {
  await db.update('webhooks', id, updates);
  await KV.delete(`webhook:${id}`);  // Invalidate cache
}

// Pattern 3: Cascade invalidation (plan changes)
async function handleSubscriptionUpdate(workspaceId: string) {
  // Invalidate all webhook caches for workspace
  const webhooks = await db.listWebhooks(workspaceId);
  await Promise.all(
    webhooks.map(w => KV.delete(`webhook:${w.id}`))
  );
}

// Pattern 4: Short TTL for volatile data
// Quota cache uses 60s TTL because usage changes frequently
await KV.put(`quota:${workspaceId}:${period}`, quota, { expirationTtl: 60 });
```

---

## Queue Architecture

### Message Flow

```
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                            CLOUDFLARE QUEUES                                         │
├─────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                      │
│  SLACK_QUEUE (Primary)                                                               │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │  Config:                                                                      │   │
│  │    max_batch_size: 10                                                         │   │
│  │    max_batch_timeout: 5s                                                      │   │
│  │    max_retries: 3 (Cloudflare-managed)                                        │   │
│  │    dead_letter_queue: slack-dlq                                               │   │
│  │                                                                               │   │
│  │  Message Schema:                                                              │   │
│  │  {                                                                            │   │
│  │    webhookId: string,      // Source webhook                                  │   │
│  │    workspaceId: string,    // For token lookup                                │   │
│  │    channel: string,        // Resolved target channel                         │   │
│  │    message: SlackMessage,  // Full Slack message payload                      │   │
│  │    logId: string           // For status updates                              │   │
│  │  }                                                                            │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                           │                                                          │
│                           │ (after 3 Cloudflare retries + 5 app retries)            │
│                           ▼                                                          │
│  SLACK_DLQ (Dead Letter Queue)                                                       │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │  Purpose:                                                                     │   │
│  │    - Capture permanently failed messages                                      │   │
│  │    - Log failures for debugging                                               │   │
│  │    - Update request_logs with final status                                    │   │
│  │                                                                               │   │
│  │  Processing:                                                                  │   │
│  │    - Mark log as "failed"                                                     │   │
│  │    - Store error details                                                      │   │
│  │    - Acknowledge (remove from DLQ)                                            │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

### Retry Logic (Application Level)

```typescript
// queue.ts - Retry decision tree
async function processMessage(msg: Message<QueueMessage>, env: Env) {
  const result = await sendToSlack(msg.body, env);

  if (result.ok) {
    // Success: update log, increment counter, ack
    await updateLog(msg.body.logId, 'delivered');
    await incrementUsage(msg.body.workspaceId, 'message');
    msg.ack();
    return;
  }

  if (shouldRetry(result.error)) {
    if (msg.attempts < 5) {
      // Retry with exponential backoff
      const delay = Math.min(Math.pow(2, msg.attempts) + Math.random(), 60);
      msg.retry({ delaySeconds: delay });
      return;
    }
  }

  // Permanent failure or max retries: send to DLQ
  await updateLog(msg.body.logId, 'failed', result.error);
  msg.ack();  // Cloudflare will route to DLQ after configured retries
}
```

---

## Security Architecture

### Token Encryption

```
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                          TOKEN ENCRYPTION (AES-256-GCM)                              │
├─────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                      │
│  ENCRYPTION PROCESS                                                                  │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │                                                                               │   │
│  │  plaintext_token                                                              │   │
│  │        │                                                                      │   │
│  │        ▼                                                                      │   │
│  │  ┌─────────────┐                                                              │   │
│  │  │ Generate    │ ─── 16 bytes random salt                                     │   │
│  │  │ Salt        │                                                              │   │
│  │  └──────┬──────┘                                                              │   │
│  │         │                                                                      │   │
│  │         ▼                                                                      │   │
│  │  ┌─────────────┐                                                              │   │
│  │  │   PBKDF2    │ ─── 100,000 iterations                                       │   │
│  │  │  Key Derive │     SHA-256, 256-bit output                                  │   │
│  │  └──────┬──────┘     (ENCRYPTION_KEY + salt)                                  │   │
│  │         │                                                                      │   │
│  │         ▼                                                                      │   │
│  │  ┌─────────────┐                                                              │   │
│  │  │ Generate    │ ─── 12 bytes random IV                                       │   │
│  │  │ IV          │                                                              │   │
│  │  └──────┬──────┘                                                              │   │
│  │         │                                                                      │   │
│  │         ▼                                                                      │   │
│  │  ┌─────────────┐                                                              │   │
│  │  │  AES-GCM    │ ─── Authenticated encryption                                 │   │
│  │  │  Encrypt    │     (includes auth tag)                                      │   │
│  │  └──────┬──────┘                                                              │   │
│  │         │                                                                      │   │
│  │         ▼                                                                      │   │
│  │  ┌─────────────────────────────────────────────────────────────────────────┐ │   │
│  │  │  Output: base64(salt || iv || ciphertext || auth_tag)                   │ │   │
│  │  └─────────────────────────────────────────────────────────────────────────┘ │   │
│  │                                                                               │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

### Security Controls

```
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                            SECURITY CONTROLS                                         │
├─────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                      │
│  INPUT VALIDATION                                                                    │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │  • Body size: max 1MB (checked via Content-Length header + actual size)      │   │
│  │  • Channel ID: /^[CGD][A-Z0-9]{8,}$/i                                         │   │
│  │  • Channel name: /^[a-z0-9_-]{1,80}$/                                         │   │
│  │  • Webhook ID: alphanumeric, 12 chars                                         │   │
│  │  • JSON parsing with size validation                                          │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
│  SQL INJECTION PREVENTION                                                            │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │  • Parameterized queries throughout                                           │   │
│  │  • Column whitelist for dynamic UPDATE:                                       │   │
│  │    const ALLOWED_COLUMNS = ['name', 'slug', 'default_channel', ...];         │   │
│  │    if (!ALLOWED_COLUMNS.includes(column)) throw Error('Invalid column');     │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
│  PROTOTYPE POLLUTION DEFENSE                                                         │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │  // In template interpolation                                                 │   │
│  │  const BLOCKED_KEYS = ['__proto__', 'constructor', 'prototype'];             │   │
│  │  if (BLOCKED_KEYS.includes(key)) return undefined;                           │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
│  TIMING ATTACK PREVENTION                                                            │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │  // Stripe signature verification                                             │   │
│  │  function timingSafeEqual(a: string, b: string): boolean {                   │   │
│  │    const encoder = new TextEncoder();                                         │   │
│  │    const bufA = encoder.encode(a);                                            │   │
│  │    const bufB = encoder.encode(b);                                            │   │
│  │    if (bufA.length !== bufB.length) return false;                            │   │
│  │    return crypto.subtle.timingSafeEqual(bufA, bufB);                         │   │
│  │  }                                                                            │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
│  CORS POLICY                                                                         │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │  Allowed origins (explicit allowlist, no wildcard with credentials):          │   │
│  │  • https://slackpipes.com                                                     │   │
│  │  • https://app.slackpipes.com                                                 │   │
│  │  • https://api.slackpipes.com                                                 │   │
│  │  • http://localhost:5173 (dev)                                                │   │
│  │  • http://localhost:3000 (dev)                                                │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

---

## Error Handling

### Error Classification

```typescript
// Error types by severity and response
enum ErrorType {
  // 4xx Client Errors (don't retry)
  INVALID_WEBHOOK = 'invalid_webhook',      // 404
  WEBHOOK_DISABLED = 'webhook_disabled',    // 404
  INVALID_CHANNEL = 'invalid_channel',      // 400
  INVALID_PAYLOAD = 'invalid_payload',      // 400
  PAYLOAD_TOO_LARGE = 'payload_too_large',  // 413
  RATE_LIMITED = 'rate_limited',            // 429
  QUOTA_EXCEEDED = 'quota_exceeded',        // 429
  UNAUTHORIZED = 'unauthorized',            // 401

  // 5xx Server Errors (may retry)
  INTERNAL_ERROR = 'internal_error',        // 500
  SLACK_ERROR = 'slack_error',              // 502
  DATABASE_ERROR = 'database_error',        // 500
  QUEUE_ERROR = 'queue_error',              // 500
}

// Slack API error classification
const RETRYABLE_SLACK_ERRORS = [
  'rate_limited',
  'service_unavailable',
  'internal_error',
  'request_timeout',
];

const FATAL_SLACK_ERRORS = [
  'channel_not_found',
  'invalid_auth',
  'token_revoked',
  'no_permission',
  'invalid_blocks',
  'message_too_long',
];
```

### Error Response Format

```json
{
  "error": {
    "code": "rate_limited",
    "message": "Rate limit exceeded. Try again in 45 seconds.",
    "details": {
      "limit": 100,
      "remaining": 0,
      "reset_at": "2025-01-15T10:30:00Z"
    }
  }
}
```

---

## Deployment Architecture

### Infrastructure Layout

```
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                         CLOUDFLARE INFRASTRUCTURE                                    │
├─────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                      │
│  WORKERS (api.slackpipes.com)                                                        │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │  Name: slackpipe-api                                                          │   │
│  │  Entry: src/index.ts                                                          │   │
│  │  Handlers: fetch, queue, scheduled                                            │   │
│  │  Route: api.slackpipes.com/*                                                  │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
│  PAGES (slackpipes.com)                                                              │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │  Project: slackpipe-dashboard                                                 │   │
│  │  Content:                                                                     │   │
│  │    /                   → Astro marketing site (SSG)                           │   │
│  │    /blog/*             → Astro blog (Markdown)                                │   │
│  │    /dashboard/*        → React SPA                                            │   │
│  │                                                                               │   │
│  │  _redirects:                                                                  │   │
│  │    /dashboard/*  →  /dashboard/index.html  200                                │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
│  D1 DATABASE                                                                         │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │  Name: slackpipe                                                              │   │
│  │  ID: 2ec3b0a7-5866-4205-85ae-ed19596304fd                                     │   │
│  │  Binding: DB                                                                  │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
│  KV NAMESPACE                                                                        │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │  ID: 5b8dace7f2b4486c8a6316a6e59f6e8b                                         │   │
│  │  Binding: KV                                                                  │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
│  QUEUES                                                                              │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │  slack-messages (SLACK_QUEUE):                                                │   │
│  │    max_batch_size: 10                                                         │   │
│  │    max_batch_timeout: 5s                                                      │   │
│  │    max_retries: 3                                                             │   │
│  │    dead_letter_queue: slack-dlq                                               │   │
│  │                                                                               │   │
│  │  slack-dlq (SLACK_DLQ):                                                       │   │
│  │    (consumed by same worker)                                                  │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
│  R2 BUCKET                                                                           │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │  Binding: PAYLOADS                                                            │   │
│  │  Purpose: Large payload storage (>10KB) - reserved for future use             │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

### CI/CD Pipeline

```
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                           GITHUB ACTIONS WORKFLOWS                                   │
├─────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                      │
│  ci.yml (on: push main, pull_request)                                                │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │  1. Checkout                                                                  │   │
│  │  2. Setup Node 20                                                             │   │
│  │  3. npm ci                                                                    │   │
│  │  4. npm run typecheck                                                         │   │
│  │  5. cd dashboard && npm ci && npm run build                                   │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
│  deploy-pages.yml (on: push changes to marketing/, dashboard/, scripts/)             │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │  1. Checkout                                                                  │   │
│  │  2. Setup Node 20                                                             │   │
│  │  3. Install dependencies (root, marketing, dashboard)                         │   │
│  │  4. Run scripts/build.sh                                                      │   │
│  │  5. Deploy to Cloudflare Pages (wrangler pages deploy)                        │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
│  scripts/build.sh                                                                    │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │  #!/bin/bash                                                                  │   │
│  │  cd marketing && npm run build      # → marketing/dist/                       │   │
│  │  cd ../dashboard && npm run build   # → dashboard/dist/                       │   │
│  │  cd ..                                                                        │   │
│  │  rm -rf dist && mkdir -p dist                                                 │   │
│  │  cp -r marketing/dist/* dist/                                                 │   │
│  │  cp -r dashboard/dist/* dist/dashboard/                                       │   │
│  │  # Creates: dist/ with combined marketing + dashboard                         │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

### Environment Configuration

```
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                          ENVIRONMENT VARIABLES                                       │
├─────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                      │
│  SECRETS (wrangler secret put)                                                       │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │  SLACK_CLIENT_ID           Slack app client ID                                │   │
│  │  SLACK_CLIENT_SECRET       Slack app client secret                            │   │
│  │  SLACK_SIGNING_SECRET      For request verification (future)                  │   │
│  │  ENCRYPTION_KEY            32-byte hex for AES-256                            │   │
│  │  SESSION_SECRET            For session token generation                       │   │
│  │  STRIPE_SECRET_KEY         Stripe API key                                     │   │
│  │  STRIPE_WEBHOOK_SECRET     Stripe webhook signing secret                      │   │
│  │  STRIPE_PRO_PRICE_ID       Price ID for Pro plan                              │   │
│  │  STRIPE_ENTERPRISE_PRICE_ID Price ID for Enterprise plan                      │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
│  VARS (wrangler.toml)                                                                │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │  ENVIRONMENT = "production"                                                   │   │
│  │  APP_URL = "https://slackpipes.com"                                           │   │
│  │  API_URL = "https://api.slackpipes.com"                                       │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
│  LOCAL DEV (.dev.vars)                                                               │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │  SLACK_CLIENT_ID=...                                                          │   │
│  │  SLACK_CLIENT_SECRET=...                                                      │   │
│  │  SLACK_SIGNING_SECRET=...                                                     │   │
│  │  ENCRYPTION_KEY=<openssl rand -hex 32>                                        │   │
│  │  SESSION_SECRET=<openssl rand -hex 32>                                        │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

---

## Appendix: Quick Reference

### API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/webhook/:id` | None | Webhook ingress |
| POST | `/webhook/:id/:channel` | None | Webhook with channel |
| GET | `/auth/slack` | None | Start OAuth |
| GET | `/auth/slack/callback` | None | OAuth callback |
| POST | `/stripe/webhook` | Stripe sig | Billing events |
| GET | `/api/webhooks` | Session | List webhooks |
| POST | `/api/webhooks` | Session | Create webhook |
| GET | `/api/webhooks/:id` | Session | Get webhook |
| PATCH | `/api/webhooks/:id` | Session | Update webhook |
| DELETE | `/api/webhooks/:id` | Session | Delete webhook |
| GET | `/api/webhooks/:id/logs` | Session | Get logs |
| GET | `/api/channels` | Session | List channels |
| GET | `/api/billing/subscription` | Session | Get billing |
| POST | `/api/billing/checkout` | Session | Start checkout |
| POST | `/api/billing/portal` | Session | Billing portal |

### KV Key Patterns

| Pattern | TTL | Content |
|---------|-----|---------|
| `webhook:{id}` | 5 min | Webhook config + decrypted token |
| `channel:{ws}:{name}` | 24 hrs | Channel ID |
| `session:{token}` | 7 days | User session |
| `rl:{ws}:{window}` | 60 sec | Rate limit counter |
| `oauth:{state}` | 5 min | CSRF state |
| `quota:{ws}:{period}` | 60 sec | Usage snapshot |

### Rate Limits

| Plan | Requests/min | Messages/month |
|------|--------------|----------------|
| Free | 100 | 1,000 |
| Pro | 1,000 | 50,000 |
| Enterprise | 10,000 | 500,000 |
