# SlackPipe — Technical Specification

**Version:** 1.0  
**Last Updated:** December 2024  
**Author:** Brian Via

---

## Executive Summary

SlackPipe is a webhook routing service for Slack that solves the fundamental limitation of Slack's native Incoming Webhooks: one URL per channel. SlackPipe provides a single webhook endpoint per workspace with dynamic channel routing, message transformation, request logging, and replay capabilities.

**Core Value Proposition:**  
One webhook URL → Any channel in your workspace

---

## Product Requirements

### Must Have (MVP)
- [ ] Slack OAuth app installation flow
- [ ] Single webhook URL per workspace
- [ ] Channel routing via payload field, query param, or path
- [ ] Basic message formatting (text, blocks passthrough)
- [ ] Request logging (last 100 requests per webhook)
- [ ] Dashboard: webhook management, logs viewer
- [ ] Rate limit handling with queuing

### Should Have (v1.1)
- [ ] Message templates (transform JSON → Slack Block Kit)
- [ ] Multiple webhooks per workspace (for different projects/environments)
- [ ] Request replay from dashboard
- [ ] Filtering rules (only forward if condition matches)
- [ ] Custom webhook paths (e.g., `/webhook/my-project`)

### Could Have (v1.2+)
- [ ] Slack App Directory listing
- [ ] Team/org management
- [ ] API keys for programmatic webhook management
- [ ] Webhook analytics (volume, latency, error rates)
- [ ] Custom domains
- [ ] Outbound webhook forwarding (Slack → your service)

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              SlackPipe                                       │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌──────────────┐     ┌──────────────┐     ┌──────────────┐                 │
│  │  Cloudflare  │     │  Cloudflare  │     │  Cloudflare  │                 │
│  │    Pages     │     │   Workers    │     │    Queues    │                 │
│  │  (Dashboard) │     │   (API)      │     │  (Buffer)    │                 │
│  └──────┬───────┘     └──────┬───────┘     └──────┬───────┘                 │
│         │                    │                    │                          │
│         │     ┌──────────────┴──────────────┐    │                          │
│         │     │                             │    │                          │
│         ▼     ▼                             ▼    ▼                          │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐             │
│  │  Cloudflare D1  │  │  Cloudflare KV  │  │  Cloudflare R2  │             │
│  │  (Relational)   │  │  (Fast Lookup)  │  │  (Payload Store)│             │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘             │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
                          ┌─────────────────┐
                          │    Slack API    │
                          │ chat.postMessage│
                          └─────────────────┘
```

### Component Responsibilities

| Component | Purpose | Data |
|-----------|---------|------|
| **Workers** | API endpoints, OAuth, webhook ingress | Stateless |
| **D1** | Users, workspaces, webhooks, usage tracking | Relational |
| **KV** | Hot path lookups (token → workspace) | Key-value cache |
| **Queues** | Rate limit buffer, retry handling | Transient |
| **R2** | Request payload storage for replay | Blob storage |
| **Pages** | Dashboard SPA | Static |

---

## Database Schema (D1)

### Tables

```sql
-- Workspaces installed via OAuth
CREATE TABLE workspaces (
  id TEXT PRIMARY KEY,                    -- Slack team_id (T0123...)
  name TEXT NOT NULL,
  domain TEXT,                            -- workspace.slack.com
  access_token TEXT NOT NULL,             -- xoxb-... (encrypted)
  bot_user_id TEXT,                       -- Bot's user ID
  installing_user_id TEXT,                -- Who installed
  scopes TEXT,                            -- Comma-separated scopes
  plan TEXT DEFAULT 'free',               -- free, pro, enterprise
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Webhook endpoints
CREATE TABLE webhooks (
  id TEXT PRIMARY KEY,                    -- nanoid
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  name TEXT NOT NULL,                     -- "Production Alerts"
  slug TEXT,                              -- Custom path: /webhook/{slug}
  default_channel TEXT,                   -- Fallback channel ID
  template_id TEXT,                       -- Optional message template
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(workspace_id, slug)
);

-- Message templates
CREATE TABLE templates (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  name TEXT NOT NULL,
  description TEXT,
  template TEXT NOT NULL,                 -- JSON template with {{placeholders}}
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Request log (rolling window)
CREATE TABLE request_logs (
  id TEXT PRIMARY KEY,
  webhook_id TEXT NOT NULL REFERENCES webhooks(id),
  timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
  method TEXT,
  headers TEXT,                           -- JSON
  payload TEXT,                           -- JSON (or R2 key for large payloads)
  payload_r2_key TEXT,                    -- If payload > 10KB
  channel TEXT,                           -- Resolved channel
  status TEXT,                            -- pending, delivered, failed, rate_limited
  slack_response TEXT,                    -- JSON response from Slack
  duration_ms INTEGER,
  error TEXT
);

-- Usage tracking for billing
CREATE TABLE usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  period TEXT NOT NULL,                   -- YYYY-MM
  webhook_count INTEGER DEFAULT 0,
  request_count INTEGER DEFAULT 0,
  message_count INTEGER DEFAULT 0,
  UNIQUE(workspace_id, period)
);

-- Indexes
CREATE INDEX idx_webhooks_workspace ON webhooks(workspace_id);
CREATE INDEX idx_request_logs_webhook ON request_logs(webhook_id);
CREATE INDEX idx_request_logs_timestamp ON request_logs(timestamp);
CREATE INDEX idx_usage_workspace_period ON usage(workspace_id, period);
```

### KV Namespace Structure

```
# Fast token lookups (webhook → workspace token)
webhook:{webhook_id} → { workspaceId, token, defaultChannel, templateId, isActive }

# Rate limit state
ratelimit:{workspace_id}:{channel} → { count, windowStart }

# Channel name → ID cache
channel:{workspace_id}:{channel_name} → channel_id
```

---

## API Design

### Public Endpoints

#### Webhook Ingress
```
POST /webhook/:webhookId
POST /webhook/:webhookId/:channel
POST /w/:slug                           # Custom slug

Headers:
  X-SlackPipe-Channel: C0123456789      # Override channel
  Content-Type: application/json

Body:
  {
    "text": "Hello world",              # Simple message
    "channel": "C0123456789",           # Or channel override in body
    "blocks": [...],                    # Slack Block Kit
    "template": "alert",                # Use named template
    "data": { ... }                     # Data for template interpolation
  }
```

#### OAuth Flow
```
GET  /auth/slack                        # Redirect to Slack OAuth
GET  /auth/slack/callback               # OAuth callback
POST /auth/logout                       # Revoke token, cleanup
```

#### Dashboard API (authenticated)
```
GET    /api/workspaces                  # List user's workspaces
GET    /api/workspaces/:id              # Get workspace details
DELETE /api/workspaces/:id              # Uninstall from workspace

GET    /api/webhooks                    # List webhooks
POST   /api/webhooks                    # Create webhook
GET    /api/webhooks/:id                # Get webhook details
PATCH  /api/webhooks/:id                # Update webhook
DELETE /api/webhooks/:id                # Delete webhook

GET    /api/webhooks/:id/logs           # Get request logs
POST   /api/webhooks/:id/logs/:logId/replay  # Replay request

GET    /api/templates                   # List templates
POST   /api/templates                   # Create template
PATCH  /api/templates/:id               # Update template
DELETE /api/templates/:id               # Delete template

GET    /api/channels                    # List workspace channels (for picker)
```

---

## Message Routing Logic

```typescript
function resolveChannel(request: Request, webhook: Webhook, payload: any): string {
  // Priority order:
  // 1. X-SlackPipe-Channel header
  // 2. Path parameter: /webhook/:id/:channel
  // 3. Query parameter: ?channel=C0123
  // 4. Body field: payload.channel
  // 5. Webhook default channel
  
  const header = request.headers.get('X-SlackPipe-Channel');
  if (header) return header;
  
  const pathChannel = extractPathChannel(request.url);
  if (pathChannel) return pathChannel;
  
  const queryChannel = new URL(request.url).searchParams.get('channel');
  if (queryChannel) return queryChannel;
  
  if (payload.channel) return payload.channel;
  
  return webhook.defaultChannel;
}
```

---

## Rate Limiting Strategy

Slack's rate limits:
- `chat.postMessage`: Tier 2 (~20 req/min burstable)
- Per-channel: ~1 msg/sec sustained

### Implementation

```typescript
// Use Cloudflare Queues as a buffer
// Queue consumer processes at safe rate

interface QueueMessage {
  webhookId: string;
  workspaceId: string;
  channel: string;
  message: SlackMessage;
  requestLogId: string;
  attempts: number;
}

// Producer (webhook ingress)
await env.SLACK_QUEUE.send(queueMessage);

// Consumer (queue handler)
export default {
  async queue(batch: MessageBatch<QueueMessage>, env: Env) {
    for (const msg of batch.messages) {
      const result = await sendToSlack(msg.body, env);
      
      if (result.ok) {
        msg.ack();
        await updateRequestLog(msg.body.requestLogId, 'delivered', result);
      } else if (result.error === 'rate_limited') {
        // Retry with backoff
        msg.retry({ delaySeconds: Math.pow(2, msg.body.attempts) * 10 });
      } else {
        msg.ack(); // Don't retry permanent failures
        await updateRequestLog(msg.body.requestLogId, 'failed', result);
      }
    }
  }
};
```

---

## Security Considerations

### Token Storage
- Bot tokens encrypted at rest in D1
- KV stores encrypted tokens for hot path
- Tokens never logged or exposed in responses

### Webhook Authentication (optional feature)
```
# HMAC signature verification
X-SlackPipe-Signature: sha256=abc123...
X-SlackPipe-Timestamp: 1234567890

signature = HMAC-SHA256(webhook_secret, timestamp + "." + body)
```

### Input Validation
- Payload size limit: 100KB
- Channel ID format validation
- Template injection prevention
- Rate limiting per source IP

---

## Template System

Templates allow transforming arbitrary JSON into Slack Block Kit messages.

### Template Format
```json
{
  "id": "github-pr",
  "name": "GitHub PR Notification", 
  "template": {
    "blocks": [
      {
        "type": "header",
        "text": {
          "type": "plain_text",
          "text": "{{action}} Pull Request: {{pull_request.title}}"
        }
      },
      {
        "type": "section",
        "text": {
          "type": "mrkdwn",
          "text": "*Repository:* {{repository.full_name}}\n*Author:* {{pull_request.user.login}}"
        }
      },
      {
        "type": "actions",
        "elements": [
          {
            "type": "button",
            "text": { "type": "plain_text", "text": "View PR" },
            "url": "{{pull_request.html_url}}"
          }
        ]
      }
    ]
  }
}
```

### Template Interpolation
- `{{field}}` — Simple field access
- `{{nested.field}}` — Nested access
- `{{field | upper}}` — Filters (upper, lower, truncate, default)
- `{{#if field}}...{{/if}}` — Conditionals
- `{{#each items}}...{{/each}}` — Iteration

---

## Billing Model

### Free Tier
- 1 workspace
- 1 webhook
- 1,000 messages/month
- 24-hour log retention

### Pro ($15/month)
- Unlimited workspaces
- 10 webhooks per workspace
- 50,000 messages/month
- 30-day log retention
- Custom templates
- Request replay

### Enterprise ($49/month)
- Everything in Pro
- Unlimited webhooks
- 500,000 messages/month
- 90-day log retention
- Custom domains
- Priority support
- SSO/SAML

---

## Deployment Configuration

### wrangler.toml
```toml
name = "slackpipe-api"
main = "src/index.ts"
compatibility_date = "2024-01-01"

[vars]
ENVIRONMENT = "production"

[[kv_namespaces]]
binding = "KV"
id = "xxx"

[[d1_databases]]
binding = "DB"
database_name = "slackpipe"
database_id = "xxx"

[[queues.producers]]
binding = "SLACK_QUEUE"
queue = "slack-messages"

[[queues.consumers]]
queue = "slack-messages"
max_batch_size = 10
max_batch_timeout = 5
max_retries = 3
dead_letter_queue = "slack-dlq"

[[r2_buckets]]
binding = "PAYLOADS"
bucket_name = "slackpipe-payloads"

[env.production]
routes = [
  { pattern = "api.slackpipe.dev/*", zone_name = "slackpipe.dev" }
]
```

---

## Monitoring & Observability

### Metrics (via Workers Analytics)
- Webhook requests/min
- Message delivery success rate
- Queue depth
- P50/P95/P99 latency
- Error rate by type

### Alerts
- Queue depth > 1000
- Error rate > 5%
- Slack API errors spike
- Token revocation events

---

## Launch Checklist

### Pre-Launch
- [ ] Slack App created and configured
- [ ] OAuth scopes finalized
- [ ] D1 database provisioned
- [ ] KV namespace created
- [ ] Queue configured
- [ ] R2 bucket created
- [ ] Domain configured (slackpipe.dev)
- [ ] SSL certificates
- [ ] Error tracking (Sentry)
- [ ] Analytics (Plausible/Fathom)

### Slack App Directory Submission
- [ ] Privacy policy URL
- [ ] Terms of service URL
- [ ] Support email/URL
- [ ] App icon (512x512)
- [ ] App description
- [ ] Screenshots
- [ ] Security questionnaire
- [ ] Redirect URL whitelist
- [ ] Scopes justification

---

## Future Considerations

### Scalability
- Current architecture handles ~10K msg/sec
- Beyond that: consider Durable Objects for per-workspace coordination
- Geographic routing for latency-sensitive workspaces

### Multi-Region
- Cloudflare Workers already edge-deployed
- D1 read replicas (when available)
- R2 is already globally distributed

### Compliance
- SOC 2 Type II (enterprise feature)
- GDPR data handling
- Token encryption audit
- Penetration testing
