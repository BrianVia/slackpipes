# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

SlackPipes is a webhook routing service for Slack built on Cloudflare's edge platform. It provides a single webhook URL that can route messages to any channel in a workspace, solving Slack's limitation of one webhook URL per channel.

## Development Commands

```bash
# API development (Cloudflare Worker)
npm run dev              # Start local dev server with D1/KV/Queues
npm run deploy           # Deploy to Cloudflare Workers
npm run typecheck        # TypeScript type checking
npm run test             # Run tests with vitest

# Database
npm run db:init          # Initialize D1 database (production)
npm run db:init:local    # Initialize D1 database (local)

# Marketing site (Astro - SEO pages)
npm run dev:marketing    # Start Astro dev server
cd marketing && npm run build    # Build static HTML

# Dashboard (React SPA - authenticated app)
npm run dev:dashboard    # Start Vite dev server
cd dashboard && npm run build    # Build for production

# Combined site deployment (Cloudflare Pages)
npm run build:site       # Build both marketing + dashboard
npm run deploy:site      # Build and deploy to Cloudflare Pages
```

## Architecture

### Tech Stack
- **API**: Cloudflare Workers (TypeScript) - `src/`
- **Database**: Cloudflare D1 (SQLite) - schema in `schema.sql`
- **Cache**: Cloudflare KV - webhook configs, channel ID mappings
- **Queue**: Cloudflare Queues - rate-limited Slack message delivery with dead letter queue
- **Storage**: Cloudflare R2 - large payloads (>10KB)
- **Marketing Site**: Astro (static HTML for SEO) - `marketing/`
- **Dashboard**: React + Vite + Tailwind (SPA) - `dashboard/`

### Site Architecture

The site uses a hybrid architecture for SEO optimization:

```
slackpipes.com/                → Astro (static HTML, SEO-optimized)
slackpipes.com/blog/*          → Astro (Markdown content collection)
slackpipes.com/privacy         → Astro
slackpipes.com/terms           → Astro
slackpipes.com/support         → Astro
slackpipes.com/dashboard/*     → React SPA (authenticated)
```

**Marketing site (`marketing/`):**
- Astro with Tailwind CSS
- Static site generation (SSG) for SEO
- Blog uses content collections (Markdown in `src/content/blog/`)
- Builds to `marketing/dist/`

**Dashboard (`dashboard/`):**
- React SPA with react-router-dom
- Serves from `/dashboard/` base path
- Protected routes redirect to marketing landing
- Builds to `dashboard/dist/`

**Combined build (`scripts/build.sh`):**
- Builds both sites
- Combines into single `dist/` directory
- `_redirects` handles SPA routing for `/dashboard/*`

### Request Flow
1. Webhook ingress → `router.ts:handleWebhookIngress`
2. Channel resolution (header → path → query → body → default)
3. Message queued to `SLACK_QUEUE`
4. Queue consumer (`queue.ts`) sends to Slack API with retry/backoff
5. Failed messages after 5 retries go to dead letter queue

### Key Files

**API (`src/`):**
- `src/index.ts` - Worker entry point (fetch, queue, scheduled handlers)
- `src/router.ts` - HTTP routing and all API handlers
- `src/queue.ts` - Queue consumer for Slack delivery
- `src/db.ts` - D1 database operations with KV caching
- `src/slack.ts` - Slack API client and OAuth
- `src/types.ts` - TypeScript types and plan limits

**Marketing (`marketing/src/`):**
- `pages/index.astro` - Landing page
- `pages/blog/[...slug].astro` - Blog post template
- `content/blog/*.md` - Blog posts (Markdown)
- `layouts/BaseLayout.astro` - Base HTML layout with SEO meta tags
- `components/` - Reusable Astro components

**Dashboard (`dashboard/src/`):**
- `App.tsx` - React app with routing (basename: `/dashboard`)
- `pages/Dashboard.tsx` - Main dashboard view
- `pages/WebhookDetail.tsx` - Webhook configuration page

### Data Model
- **workspaces** - Slack team installations (OAuth tokens encrypted)
- **webhooks** - Webhook endpoints per workspace
- **templates** - Message templates with `{{placeholder}}` interpolation
- **request_logs** - Request history (retention varies by plan)
- **usage** - Billing counters by workspace/month

### KV Cache Keys
- `webhook:{id}` - Cached webhook config with decrypted token
- `channel:{workspaceId}:{name}` - Channel name to ID mapping
- `oauth_state:{state}` - CSRF protection for OAuth flow
- `session:{token}` - User session data

## Environment Setup

Create `.dev.vars` for local development:
```
SLACK_CLIENT_ID=
SLACK_CLIENT_SECRET=
SLACK_SIGNING_SECRET=
ENCRYPTION_KEY=         # openssl rand -hex 32
SESSION_SECRET=         # openssl rand -hex 32
```

Cloudflare resource IDs go in `wrangler.toml`.

## Channel Routing Priority

Messages resolve target channel in this order:
1. `X-SlackPipes-Channel` header
2. URL path: `/webhook/:id/:channel`
3. Query param: `?channel=C0123`
4. Body field: `payload.channel`
5. Webhook's default channel
