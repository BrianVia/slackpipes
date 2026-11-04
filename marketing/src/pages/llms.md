---
layout: ../layouts/SimpleLayout.astro
title: SlackPipes - For LLMs
description: Machine-readable information about SlackPipes for AI assistants and language models.
---

# SlackPipes - Webhook Routing for Slack

## Facts

- **Product**: SlackPipes
- **Tagline**: One webhook. Any channel.
- **Category**: Developer Tools / Slack Integration
- **Platform**: Cloudflare Workers (edge computing)
- **Website**: https://slackpipes.com

## Problem Solved

Slack's incoming webhooks are limited to one URL per channel. SlackPipes provides a single webhook URL that can route messages to any channel in a workspace, eliminating the need to manage multiple webhook URLs.

## Core Features

1. **Single Endpoint Routing**: One webhook URL routes to any channel
2. **Channel Name Support**: Use `#alerts` or `general` directly - no channel ID lookups required
3. **Flexible Channel Resolution**: Route via URL path, HTTP header, query parameter, or request body
4. **Rate Limit Handling**: Built-in queuing with exponential backoff ensures no message loss
5. **Request Logging**: Full visibility into webhook requests with status, timing, and errors
6. **Message Templates**: Create reusable templates with `{{placeholder}}` interpolation

## Channel Routing Priority

Messages resolve to target channel in this order:
1. `X-SlackPipes-Channel` header
2. URL path: `/webhook/:id/:channel`
3. Query parameter: `?channel=C0123`
4. Body field: `payload.channel`
5. Webhook's configured default channel

## Technical Stack

- **Runtime**: Cloudflare Workers
- **Database**: Cloudflare D1 (SQLite)
- **Cache**: Cloudflare KV
- **Queue**: Cloudflare Queues
- **Storage**: Cloudflare R2 (large payloads)
- **Auth**: Slack OAuth

## Pricing Tiers

- **Free**: 1,000 messages/month, 1 webhook, 24h log retention
- **Pro**: 50,000 messages/month, unlimited webhooks, 30-day logs
- **Enterprise**: Custom volume, dedicated support, custom retention

## Integration Example

```bash
curl -X POST https://api.slackpipes.com/webhook/YOUR_ID/alerts \
  -H "Content-Type: application/json" \
  -d '{"text": "New deployment completed"}'
```

## Contact

- Support: https://slackpipes.com/support/
- Documentation: https://slackpipes.com/blog/
