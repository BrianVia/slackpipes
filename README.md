# SlackPipes

**One webhook URL. Any Slack channel.**

SlackPipes is a webhook routing SaaS that solves a fundamental limitation of Slack's native Incoming Webhooks: each webhook URL is hardcoded to a single channel. SlackPipes provides unlimited webhook endpoints per workspace that can dynamically route messages to any channel via URL path (`/webhook/:id/:channel`), query parameter (`?channel=C0123`), header (`X-SlackPipes-Channel`), or payload field.

The product is distributed as a public Slack App using OAuth—users click "Add to Slack," grant permissions (`chat:write`, `chat:write.public`, `channels:read`, `groups:read`), and receive workspace-specific webhook URLs they can use from any service (CI/CD, monitoring, custom apps).

## Architecture

The implementation is entirely on Cloudflare's serverless stack:

- **Workers** — HTTP routing (webhook ingress, OAuth flow, dashboard API)
- **D1** — Relational data (workspaces with encrypted bot tokens, webhooks, request logs, usage tracking)
- **KV** — Sub-millisecond caching for hot-path lookups (webhook configs, session tokens, channel name→ID mappings)
- **Queues** — Buffer messages to handle Slack's aggressive rate limits (~1 msg/sec per channel) with exponential backoff and dead-letter queue
- **R2** — Large payload storage (>10KB) for replay functionality
- **Pages** — React dashboard for webhook management, request logs, and message replay

```
Incoming Request
      │
      ▼
┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│   Worker     │───▶│     KV       │    │     D1       │
│  (Router)    │    │   (Cache)    │    │  (Database)  │
└──────┬───────┘    └──────────────┘    └──────────────┘
       │
       ▼
┌──────────────┐
│    Queue     │◀── Rate limit buffer
└──────┬───────┘
       │
       ▼
┌──────────────┐
│ Queue Worker │───▶ Slack API (chat.postMessage)
└──────────────┘
```

## Key Files

| File | Purpose |
|------|---------|
| `src/router.ts` | All HTTP handlers (webhook ingress, OAuth, dashboard API) |
| `src/queue.ts` | Slack delivery with retry logic |
| `src/db.ts` | D1 operations + KV caching |
| `src/slack.ts` | Slack API client + OAuth |
| `src/types.ts` | TypeScript types for Slack API, queue messages, database models |
| `schema.sql` | D1 database schema |
| `wrangler.toml` | Cloudflare bindings |

## Quick Start

### Prerequisites

- Node.js 18+
- [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/install-and-update/)
- Cloudflare account
- Slack App (see [Create Slack App](#create-slack-app))

### 1. Clone and Install

```bash
git clone https://github.com/yourusername/slackpipe.git
cd slackpipe
npm install
cd dashboard && npm install && cd ..
```

### 2. Create Cloudflare Resources

```bash
# Create D1 database
wrangler d1 create slackpipe

# Create KV namespace
wrangler kv:namespace create KV

# Create Queue
wrangler queues create slack-messages
wrangler queues create slack-dlq

# Create R2 bucket
wrangler r2 bucket create slackpipe-payloads
```

Update `wrangler.toml` with the IDs from the commands above.

### 3. Initialize Database

```bash
wrangler d1 execute slackpipe --file=./schema.sql
```

### 4. Create Slack App

1. Go to [api.slack.com/apps](https://api.slack.com/apps)
2. Click **Create New App** → **From scratch**
3. Name it "SlackPipes" and select your workspace
4. Under **OAuth & Permissions**, add these Bot Token Scopes:
   - `chat:write`
   - `chat:write.public`
   - `channels:read`
   - `groups:read`
5. Under **OAuth & Permissions**, add Redirect URL:
   - `https://api.slackpipe.dev/auth/slack/callback` (or your domain)
6. Copy **Client ID**, **Client Secret**, and **Signing Secret**

### 5. Set Secrets

```bash
wrangler secret put SLACK_CLIENT_ID
wrangler secret put SLACK_CLIENT_SECRET
wrangler secret put SLACK_SIGNING_SECRET
wrangler secret put ENCRYPTION_KEY      # Generate: openssl rand -hex 32
wrangler secret put SESSION_SECRET      # Generate: openssl rand -hex 32
```

### 6. Deploy

```bash
# Deploy API
npm run deploy

# Deploy Dashboard
cd dashboard
npm run deploy
```

## Usage

### Basic Message

```bash
curl -X POST https://api.slackpipe.dev/webhook/YOUR_WEBHOOK_ID \
  -H "Content-Type: application/json" \
  -d '{"text": "Hello from SlackPipes!", "channel": "C0123456789"}'
```

### Channel in URL Path

```bash
curl -X POST https://api.slackpipe.dev/webhook/YOUR_WEBHOOK_ID/C0123456789 \
  -d '{"text": "Deploy complete!"}'
```

### Channel in Header

```bash
curl -X POST https://api.slackpipe.dev/webhook/YOUR_WEBHOOK_ID \
  -H "X-SlackPipes-Channel: C0123456789" \
  -d '{"text": "Build passed!"}'
```

### Rich Messages (Block Kit)

```bash
curl -X POST https://api.slackpipe.dev/webhook/YOUR_WEBHOOK_ID \
  -H "Content-Type: application/json" \
  -d '{
    "channel": "C0123456789",
    "blocks": [
      {
        "type": "header",
        "text": {"type": "plain_text", "text": "🚀 Deployment Complete"}
      },
      {
        "type": "section",
        "text": {"type": "mrkdwn", "text": "*Environment:* Production\n*Version:* v2.1.0"}
      }
    ]
  }'
```

## Channel Routing Priority

SlackPipes resolves the target channel in this order:

1. `X-SlackPipes-Channel` header
2. URL path: `/webhook/:id/:channel`
3. Query parameter: `?channel=C0123`
4. Body field: `payload.channel`
5. Webhook's default channel

## API Reference

### Webhook Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/webhook/:id` | Send message (channel from body/default) |
| POST | `/webhook/:id/:channel` | Send message to specific channel |

### Dashboard API

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/webhooks` | List all webhooks |
| POST | `/api/webhooks` | Create webhook |
| GET | `/api/webhooks/:id` | Get webhook details |
| PATCH | `/api/webhooks/:id` | Update webhook |
| DELETE | `/api/webhooks/:id` | Delete webhook |
| GET | `/api/webhooks/:id/logs` | Get request logs |
| POST | `/api/webhooks/:id/logs/:logId/replay` | Replay a request |
| GET | `/api/channels` | List Slack channels |

## Development

### Local Development

```bash
# Start API (with local D1/KV/Queues)
npm run dev

# Start Dashboard
cd dashboard && npm run dev
```

### Environment Variables

Create `.dev.vars` for local development:

```
SLACK_CLIENT_ID=your_client_id
SLACK_CLIENT_SECRET=your_client_secret
SLACK_SIGNING_SECRET=your_signing_secret
ENCRYPTION_KEY=your_encryption_key
SESSION_SECRET=your_session_secret
```

## Pricing

Pricing is based on actual cost drivers—message volume and log retention—not artificial webhook limits.

| Feature | Free | Pro ($15/mo) | Enterprise ($49/mo) |
|---------|------|--------------|---------------------|
| Messages/month | 1,000 | 50,000 | 500,000 |
| Log retention | 24 hours | 30 days | 90 days |
| Templates | — | ✓ | ✓ |
| Replay | — | ✓ | ✓ |
| Custom domains | — | — | ✓ |

## License

MIT

## Support

- 📧 Email: support@slackpipe.dev
- 🐛 Issues: github.com/yourusername/slackpipe/issues

### Marketing link checks

Run `npm ci --prefix marketing`, `npm run build --prefix marketing`, then
`python3 scripts/check-marketing.py` to check built links, fragment targets,
Cloudflare email opt-out markers, and sitemap indexing eligibility. CI runs the
same check. Use trailing slashes for directory routes. Keep the `email_off`
comments in `BaseLayout.astro`: Cloudflare otherwise rewrites public support
links to `/cdn-cgi/l/email-protection`, which returns 404 to crawlers. The LLM
reference remains accessible at `/llms/` but is intentionally excluded from the
sitemap because its layout declares `noindex`.
