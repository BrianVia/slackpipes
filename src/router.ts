import type { Env, WebhookPayload, QueueMessage, SlackMessage } from './types';
import { PLAN_LIMITS } from './types';
import { SlackClient, SlackOAuth } from './slack';
import * as db from './db';
import { checkQuota, getUsageAndLimits, getEffectivePlan } from './quota';
import { checkRateLimit, rateLimitResponse, rateLimitHeaders } from './ratelimit';
import { StripeClient, verifyStripeSignature, mapStripeStatus, getPlanFromPriceId } from './stripe';
import {
  jsonResponse,
  errorResponse,
  parseJsonBody,
  checkBodySize,
  MAX_BODY_SIZE,
  corsHeaders,
  generateId,
  encryptToken,
  decryptToken,
  isValidChannelId,
  safeStringify,
  deepInterpolate,
} from './utils';

// Simple router
type Handler = (request: Request, env: Env, ctx: ExecutionContext, params: Record<string, string>) => Promise<Response>;

interface Route {
  method: string;
  pattern: RegExp;
  handler: Handler;
  paramNames: string[];
}

const routes: Route[] = [];

function route(method: string, path: string, handler: Handler) {
  const paramNames: string[] = [];
  const pattern = path.replace(/:([^/]+)/g, (_, name) => {
    paramNames.push(name);
    return '([^/]+)';
  });
  routes.push({
    method,
    pattern: new RegExp(`^${pattern}$`),
    handler,
    paramNames,
  });
}

function matchRoute(method: string, path: string): { handler: Handler; params: Record<string, string> } | null {
  for (const r of routes) {
    if (r.method !== method && r.method !== '*') continue;
    const match = path.match(r.pattern);
    if (match) {
      const params: Record<string, string> = {};
      r.paramNames.forEach((name, i) => {
        params[name] = match[i + 1];
      });
      return { handler: r.handler, params };
    }
  }
  return null;
}

// ============================================
// WEBHOOK INGRESS HANDLERS
// ============================================

async function handleWebhookIngress(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  params: Record<string, string>
): Promise<Response> {
  const webhookId = params.webhookId;
  const pathChannel = params.channel;

  // Get webhook config (with caching)
  const webhook = await db.getWebhookWithCache(env.DB, env.KV, webhookId, env.ENCRYPTION_KEY);

  if (!webhook) {
    return errorResponse('Webhook not found or inactive', 404);
  }

  if (!webhook.isActive) {
    return errorResponse('Webhook is disabled', 403);
  }

  // Get workspace for plan info
  const workspace = await db.getWorkspace(env.DB, webhook.workspaceId);
  const effectivePlan = workspace?.subscription_status === 'active' ? workspace.plan : 'free';

  // Check rate limit
  const rateLimitResult = await checkRateLimit(env.KV, webhook.workspaceId, effectivePlan);
  if (!rateLimitResult.allowed) {
    return rateLimitResponse(rateLimitResult);
  }

  // Check quota
  const quotaResult = await checkQuota(env.DB, env.KV, webhook.workspaceId);
  if (!quotaResult.allowed) {
    return errorResponse(
      `Monthly message quota exceeded (${quotaResult.used}/${quotaResult.limit}). Upgrade your plan at ${env.DASHBOARD_URL}/billing`,
      429,
      'QUOTA_EXCEEDED'
    );
  }

  // Check body size before parsing
  const sizeCheck = checkBodySize(request, MAX_BODY_SIZE);
  if (!sizeCheck.ok) {
    return errorResponse(sizeCheck.error, 413, 'PAYLOAD_TOO_LARGE');
  }

  // Parse payload
  const payload = await parseJsonBody<WebhookPayload>(request);
  if (!payload) {
    return errorResponse('Invalid JSON payload', 400);
  }

  // Resolve channel (priority: header > path > query > body > default)
  let channel = request.headers.get('X-SlackPipes-Channel')
    || pathChannel
    || new URL(request.url).searchParams.get('channel')
    || payload.channel
    || webhook.defaultChannel;

  if (!channel) {
    return errorResponse('No channel specified and no default channel configured', 400);
  }

  // Validate and resolve channel format
  if (isValidChannelId(channel)) {
    // Valid channel ID like C0123ABC - use as-is
  } else if (channel.startsWith('#')) {
    // Channel name with # prefix - try to resolve from cache
    const channelName = channel.slice(1);
    const cachedId = await db.getCachedChannelId(env.KV, webhook.workspaceId, channelName);
    if (cachedId) {
      channel = cachedId;
    }
    // If not cached, Slack will resolve #channel syntax
  } else if (/^[a-z0-9_-]{1,80}$/.test(channel)) {
    // Valid channel name without # - try cache, then let Slack resolve
    const cachedId = await db.getCachedChannelId(env.KV, webhook.workspaceId, channel);
    if (cachedId) {
      channel = cachedId;
    } else {
      // Prepend # for Slack to resolve
      channel = `#${channel}`;
    }
  } else {
    // Invalid format - reject with helpful error
    return errorResponse(
      `Invalid channel format: "${channel}". Use a channel ID (C0123ABC), name (#general), or lowercase name (general).`,
      400,
      'INVALID_CHANNEL'
    );
  }

  // Build Slack message
  let message: SlackMessage;
  
  if (payload.template && webhook.templateId) {
    // Use template
    const template = await db.getTemplate(env.DB, webhook.templateId);
    if (template) {
      try {
        const templateObj = JSON.parse(template.template);
        const interpolated = deepInterpolate(templateObj, payload.data || payload);
        message = { channel, ...interpolated };
      } catch (error) {
        console.error(`Template parse error for template ${webhook.templateId}:`, error);
        return errorResponse('Template is malformed. Please check template JSON syntax.', 500, 'TEMPLATE_PARSE_ERROR');
      }
    } else {
      message = { channel, text: payload.text || safeStringify(payload) };
    }
  } else if (payload.blocks) {
    message = { channel, blocks: payload.blocks, text: payload.text };
  } else if (payload.text) {
    message = { channel, text: payload.text };
  } else {
    // Fallback: stringify the payload
    message = { channel, text: '```\n' + safeStringify(payload) + '\n```' };
  }

  // Create request log (metadata only - no payload content stored for privacy)
  const requestLog = await db.createRequestLog(env.DB, {
    webhook_id: webhookId,
    method: request.method,
    channel,
    status: 'queued',
    duration_ms: null,
    error: null,
  });

  // Increment usage counter (errors logged but not blocking)
  ctx.waitUntil(
    db.incrementUsage(env.DB, webhook.workspaceId, 'request_count')
      .catch(error => console.error('Failed to increment usage:', error))
  );

  // Queue message for delivery (handles rate limiting)
  const queueMessage: QueueMessage = {
    webhookId,
    workspaceId: webhook.workspaceId,
    channel,
    message,
    requestLogId: requestLog.id,
    attempts: 0,
    timestamp: Date.now(),
  };

  await env.SLACK_QUEUE.send(queueMessage);

  // Include rate limit headers on successful responses
  return jsonResponse({
    success: true,
    data: {
      requestId: requestLog.id,
      channel,
      status: 'queued',
    },
  }, 202, rateLimitHeaders(rateLimitResult));
}

// ============================================
// OAUTH HANDLERS
// ============================================

async function handleOAuthStart(
  _request: Request,
  env: Env,
  _ctx: ExecutionContext,
  _params: Record<string, string>
): Promise<Response> {
  const oauth = new SlackOAuth(
    env.SLACK_CLIENT_ID,
    env.SLACK_CLIENT_SECRET,
    `${env.APP_URL}/auth/slack/callback`
  );

  // Generate state for CSRF protection
  const state = generateId(32);
  await env.KV.put(`oauth_state:${state}`, '1', { expirationTtl: 600 });

  const authUrl = oauth.getAuthorizationUrl(state);
  
  return Response.redirect(authUrl, 302);
}

async function handleOAuthCallback(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  _params: Record<string, string>
): Promise<Response> {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const error = url.searchParams.get('error');

  if (error) {
    return Response.redirect(`${env.DASHBOARD_URL}/install?error=${error}`, 302);
  }

  if (!code || !state) {
    return Response.redirect(`${env.DASHBOARD_URL}/install?error=missing_params`, 302);
  }

  // Verify state
  const validState = await env.KV.get(`oauth_state:${state}`);
  if (!validState) {
    return Response.redirect(`${env.DASHBOARD_URL}/install?error=invalid_state`, 302);
  }
  // Delete state in background - not critical for the flow
  ctx.waitUntil(env.KV.delete(`oauth_state:${state}`));

  // Exchange code for token
  const oauth = new SlackOAuth(
    env.SLACK_CLIENT_ID,
    env.SLACK_CLIENT_SECRET,
    `${env.APP_URL}/auth/slack/callback`
  );

  const tokenResponse = await oauth.exchangeCode(code);

  if (!tokenResponse.ok) {
    return Response.redirect(`${env.DASHBOARD_URL}/install?error=${tokenResponse.error}`, 302);
  }

  // Parallelize token encryption and workspace lookup
  const [encryptedToken, existingWorkspace] = await Promise.all([
    encryptToken(tokenResponse.access_token, env.ENCRYPTION_KEY),
    db.getWorkspace(env.DB, tokenResponse.team.id),
  ]);
  
  if (existingWorkspace) {
    await db.updateWorkspace(env.DB, tokenResponse.team.id, {
      name: tokenResponse.team.name,
      access_token: encryptedToken,
      bot_user_id: tokenResponse.bot_user_id,
      installing_user_id: tokenResponse.authed_user.id,
      scopes: tokenResponse.scope,
    });
  } else {
    await db.createWorkspace(env.DB, {
      id: tokenResponse.team.id,
      name: tokenResponse.team.name,
      domain: null,
      access_token: encryptedToken,
      bot_user_id: tokenResponse.bot_user_id,
      installing_user_id: tokenResponse.authed_user.id,
      scopes: tokenResponse.scope,
      plan: 'free',
    });

    // Create default webhook for new workspaces
    await db.createWebhook(env.DB, {
      workspace_id: tokenResponse.team.id,
      name: 'Default Webhook',
      slug: null,
      default_channel: null,
      template_id: null,
    });
  }

  // Create session token
  const sessionToken = generateId(32);
  await env.KV.put(`session:${sessionToken}`, JSON.stringify({
    workspaceId: tokenResponse.team.id,
    workspaceName: tokenResponse.team.name,
    userId: tokenResponse.authed_user.id,
    expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 days
  }), { expirationTtl: 7 * 24 * 60 * 60 });

  // Pre-fetch and cache channels list to speed up dashboard load
  // This runs in the background and doesn't block the redirect
  ctx.waitUntil((async () => {
    try {
      const slack = new SlackClient(tokenResponse.access_token);
      const result = await slack.listConversations();
      if (result.ok) {
        const channelData = result.channels.map(c => ({
          id: c.id,
          name: c.name,
          is_private: c.is_private,
          is_member: c.is_member,
        }));
        await env.KV.put(
          `channels_list:${tokenResponse.team.id}`,
          JSON.stringify(channelData),
          { expirationTtl: 300 }
        );
        // Also cache individual channel name → ID mappings
        await Promise.all(
          result.channels.map(channel =>
            db.cacheChannelId(env.KV, tokenResponse.team.id, channel.name, channel.id)
              .catch(() => {})
          )
        );
      }
    } catch (error) {
      console.error('Failed to pre-fetch channels:', error);
    }
  })());

  return Response.redirect(`${env.DASHBOARD_URL}/dashboard?token=${sessionToken}`, 302);
}

// ============================================
// DASHBOARD API HANDLERS
// ============================================

// Auth middleware
async function getSession(request: Request, env: Env): Promise<{ workspaceId: string; userId: string } | null> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;

  const token = authHeader.slice(7);
  const sessionData = await env.KV.get(`session:${token}`);
  if (!sessionData) return null;

  let session;
  try {
    session = JSON.parse(sessionData);
  } catch (error) {
    // Corrupted session data - delete and prompt re-auth
    console.error('Corrupted session data, deleting:', error);
    await env.KV.delete(`session:${token}`);
    return null;
  }

  if (session.expiresAt < Date.now()) {
    await env.KV.delete(`session:${token}`);
    return null;
  }
  
  return { workspaceId: session.workspaceId, userId: session.userId };
}

async function handleListWebhooks(
  request: Request,
  env: Env,
  _ctx: ExecutionContext,
  _params: Record<string, string>
): Promise<Response> {
  const session = await getSession(request, env);
  if (!session) return errorResponse('Unauthorized', 401);

  const webhooks = await db.listWebhooks(env.DB, session.workspaceId);
  
  return jsonResponse({
    success: true,
    data: webhooks.map(w => ({
      ...w,
      webhook_url: `${env.APP_URL}/webhook/${w.id}`,
    })),
  });
}

async function handleCreateWebhook(
  request: Request,
  env: Env,
  _ctx: ExecutionContext,
  _params: Record<string, string>
): Promise<Response> {
  const session = await getSession(request, env);
  if (!session) return errorResponse('Unauthorized', 401);

  const body = await parseJsonBody<{ name: string; slug?: string; default_channel?: string }>(request);
  if (!body?.name) {
    return errorResponse('Name is required', 400);
  }

  // Validate name length and characters
  if (body.name.length > 100) {
    return errorResponse('Name must be 100 characters or less', 400);
  }
  if (!/^[\w\s\-_.]+$/u.test(body.name)) {
    return errorResponse('Name contains invalid characters', 400);
  }

  // Validate slug format if provided
  if (body.slug) {
    if (body.slug.length > 50) {
      return errorResponse('Slug must be 50 characters or less', 400);
    }
    if (!/^[a-z0-9_-]+$/.test(body.slug)) {
      return errorResponse('Slug must contain only lowercase letters, numbers, hyphens, and underscores', 400);
    }
  }

  // Check plan limits using centralized PLAN_LIMITS and effective plan logic
  const workspace = await db.getWorkspace(env.DB, session.workspaceId);
  const webhookCount = await db.countWebhooks(env.DB, session.workspaceId);
  const effectivePlan = getEffectivePlan(workspace);
  const limit = PLAN_LIMITS[effectivePlan]?.webhooks ?? PLAN_LIMITS.free.webhooks;

  if (webhookCount >= limit) {
    return errorResponse(`Webhook limit reached (${limit}). Upgrade your plan.`, 403);
  }

  const webhook = await db.createWebhook(env.DB, {
    workspace_id: session.workspaceId,
    name: body.name,
    slug: body.slug || null,
    default_channel: body.default_channel || null,
    template_id: null,
  });

  return jsonResponse({
    success: true,
    data: {
      ...webhook,
      webhook_url: `${env.APP_URL}/webhook/${webhook.id}`,
    },
  }, 201);
}

async function handleGetWebhook(
  request: Request,
  env: Env,
  _ctx: ExecutionContext,
  params: Record<string, string>
): Promise<Response> {
  const session = await getSession(request, env);
  if (!session) return errorResponse('Unauthorized', 401);

  const webhook = await db.getWebhook(env.DB, params.id);
  if (!webhook || webhook.workspace_id !== session.workspaceId) {
    return errorResponse('Webhook not found', 404);
  }

  return jsonResponse({
    success: true,
    data: {
      ...webhook,
      webhook_url: `${env.APP_URL}/webhook/${webhook.id}`,
    },
  });
}

async function handleUpdateWebhook(
  request: Request,
  env: Env,
  _ctx: ExecutionContext,
  params: Record<string, string>
): Promise<Response> {
  const session = await getSession(request, env);
  if (!session) return errorResponse('Unauthorized', 401);

  const webhook = await db.getWebhook(env.DB, params.id);
  if (!webhook || webhook.workspace_id !== session.workspaceId) {
    return errorResponse('Webhook not found', 404);
  }

  const body = await parseJsonBody<Partial<{ name: string; slug: string; default_channel: string; is_active: boolean }>>(request);
  if (!body) return errorResponse('Invalid request body', 400);

  await db.updateWebhook(env.DB, params.id, {
    name: body.name,
    slug: body.slug,
    default_channel: body.default_channel,
    is_active: body.is_active !== undefined ? (body.is_active ? 1 : 0) : undefined,
  });

  // Invalidate cache
  await db.invalidateWebhookCache(env.KV, params.id);

  const updated = await db.getWebhook(env.DB, params.id);
  return jsonResponse({ success: true, data: updated });
}

async function handleDeleteWebhook(
  request: Request,
  env: Env,
  _ctx: ExecutionContext,
  params: Record<string, string>
): Promise<Response> {
  const session = await getSession(request, env);
  if (!session) return errorResponse('Unauthorized', 401);

  const webhook = await db.getWebhook(env.DB, params.id);
  if (!webhook || webhook.workspace_id !== session.workspaceId) {
    return errorResponse('Webhook not found', 404);
  }

  await db.deleteWebhook(env.DB, params.id);
  await db.invalidateWebhookCache(env.KV, params.id);

  return jsonResponse({ success: true });
}

async function handleListLogs(
  request: Request,
  env: Env,
  _ctx: ExecutionContext,
  params: Record<string, string>
): Promise<Response> {
  const session = await getSession(request, env);
  if (!session) return errorResponse('Unauthorized', 401);

  const webhook = await db.getWebhook(env.DB, params.id);
  if (!webhook || webhook.workspace_id !== session.workspaceId) {
    return errorResponse('Webhook not found', 404);
  }

  const url = new URL(request.url);
  const limit = Math.min(parseInt(url.searchParams.get('limit') || '50'), 100);
  const offset = parseInt(url.searchParams.get('offset') || '0');

  const logs = await db.listRequestLogs(env.DB, params.id, limit, offset);

  return jsonResponse({ success: true, data: logs });
}


async function handleListChannels(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  _params: Record<string, string>
): Promise<Response> {
  const session = await getSession(request, env);
  if (!session) return errorResponse('Unauthorized', 401);

  const cacheKey = `channels_list:${session.workspaceId}`;

  // Check cache first (5-minute TTL)
  const cached = await env.KV.get(cacheKey);
  if (cached) {
    return jsonResponse({
      success: true,
      data: JSON.parse(cached),
    });
  }

  const workspace = await db.getWorkspace(env.DB, session.workspaceId);
  if (!workspace) return errorResponse('Workspace not found', 404);

  const token = await decryptToken(workspace.access_token, env.ENCRYPTION_KEY);
  const slack = new SlackClient(token);

  const result = await slack.listConversations();
  if (!result.ok) {
    return errorResponse('Failed to fetch channels', 500);
  }

  const channelData = result.channels.map(c => ({
    id: c.id,
    name: c.name,
    is_private: c.is_private,
    is_member: c.is_member,
  }));

  // Cache the channels list (5 minutes)
  ctx.waitUntil(env.KV.put(cacheKey, JSON.stringify(channelData), { expirationTtl: 300 }));

  // Cache individual channel IDs in parallel (best-effort, don't block response)
  ctx.waitUntil(
    Promise.all(
      result.channels.map(channel =>
        db.cacheChannelId(env.KV, session.workspaceId, channel.name, channel.id)
          .catch(error => console.error(`Failed to cache channel ${channel.name}:`, error))
      )
    )
  );

  return jsonResponse({
    success: true,
    data: channelData,
  });
}

// ============================================
// BILLING API HANDLERS
// ============================================

async function handleGetSubscription(
  request: Request,
  env: Env,
  _ctx: ExecutionContext,
  _params: Record<string, string>
): Promise<Response> {
  const session = await getSession(request, env);
  if (!session) return errorResponse('Unauthorized', 401);

  const workspace = await db.getWorkspace(env.DB, session.workspaceId);
  if (!workspace) return errorResponse('Workspace not found', 404);

  const { plan, limits, usage } = await getUsageAndLimits(env.DB, session.workspaceId);

  return jsonResponse({
    success: true,
    data: {
      plan,
      subscription_status: workspace.subscription_status,
      subscription_period_end: workspace.subscription_period_end,
      auth_status: workspace.auth_status,
      auth_error: workspace.auth_error,
      limits,
      usage,
    },
  });
}

async function handleCreateCheckoutSession(
  request: Request,
  env: Env,
  _ctx: ExecutionContext,
  _params: Record<string, string>
): Promise<Response> {
  const session = await getSession(request, env);
  if (!session) return errorResponse('Unauthorized', 401);

  const body = await parseJsonBody<{ plan: 'pro' | 'enterprise' }>(request);
  if (!body?.plan || !['pro', 'enterprise'].includes(body.plan)) {
    return errorResponse('Invalid plan. Must be "pro" or "enterprise".', 400);
  }

  const workspace = await db.getWorkspace(env.DB, session.workspaceId);
  if (!workspace) return errorResponse('Workspace not found', 404);

  const stripe = new StripeClient(env.STRIPE_SECRET_KEY);

  // Create or get Stripe customer
  let customerId = workspace.stripe_customer_id;
  if (!customerId) {
    const customer = await stripe.createCustomer({
      name: workspace.name,
      metadata: { workspace_id: workspace.id },
    });
    customerId = customer.id;
    await db.updateWorkspace(env.DB, workspace.id, { stripe_customer_id: customerId });
  }

  // Get price ID for plan
  const priceId = body.plan === 'enterprise'
    ? env.STRIPE_ENTERPRISE_PRICE_ID
    : env.STRIPE_PRO_PRICE_ID;

  const checkoutSession = await stripe.createCheckoutSession({
    customer: customerId,
    priceId,
    successUrl: `${env.DASHBOARD_URL}/billing?success=true`,
    cancelUrl: `${env.DASHBOARD_URL}/billing?canceled=true`,
    metadata: { workspace_id: workspace.id },
  });

  return jsonResponse({
    success: true,
    data: { url: checkoutSession.url },
  });
}

async function handleCreatePortalSession(
  request: Request,
  env: Env,
  _ctx: ExecutionContext,
  _params: Record<string, string>
): Promise<Response> {
  const session = await getSession(request, env);
  if (!session) return errorResponse('Unauthorized', 401);

  const workspace = await db.getWorkspace(env.DB, session.workspaceId);
  if (!workspace?.stripe_customer_id) {
    return errorResponse('No billing account found. Subscribe to a plan first.', 404);
  }

  const stripe = new StripeClient(env.STRIPE_SECRET_KEY);
  const portalSession = await stripe.createPortalSession({
    customer: workspace.stripe_customer_id,
    returnUrl: `${env.DASHBOARD_URL}/billing`,
  });

  return jsonResponse({
    success: true,
    data: { url: portalSession.url },
  });
}

// ============================================
// STRIPE WEBHOOK HANDLER
// ============================================

async function handleStripeWebhook(
  request: Request,
  env: Env,
  _ctx: ExecutionContext,
  _params: Record<string, string>
): Promise<Response> {
  const signature = request.headers.get('Stripe-Signature');
  if (!signature) {
    return errorResponse('Missing Stripe signature', 400);
  }

  const payload = await request.text();
  const isValid = await verifyStripeSignature(payload, signature, env.STRIPE_WEBHOOK_SECRET);

  if (!isValid) {
    return errorResponse('Invalid Stripe signature', 401);
  }

  const event = JSON.parse(payload) as { type: string; data: { object: any } };

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        const workspaceId = session.metadata?.workspace_id;

        if (workspaceId && session.subscription) {
          // Defense-in-depth: Verify workspace exists before updating
          const workspace = await db.getWorkspace(env.DB, workspaceId);
          if (!workspace) {
            console.error(`Stripe checkout for unknown workspace: ${workspaceId}`);
            break;
          }

          // Determine plan from price
          const stripe = new StripeClient(env.STRIPE_SECRET_KEY);
          const subscription = await stripe.getSubscription(session.subscription);
          const priceId = subscription.items.data[0]?.price?.id;
          const plan = getPlanFromPriceId(
            priceId,
            env.STRIPE_PRO_PRICE_ID,
            env.STRIPE_ENTERPRISE_PRICE_ID
          );

          await db.updateWorkspace(env.DB, workspaceId, {
            stripe_customer_id: session.customer,
            stripe_subscription_id: session.subscription,
            subscription_status: 'active',
            subscription_period_end: subscription.current_period_end
              ? new Date(subscription.current_period_end * 1000).toISOString()
              : null,
            plan,
          });

          // Invalidate cached webhooks for this workspace (best-effort)
          const webhooks = await db.listWebhooks(env.DB, workspaceId);
          for (const webhook of webhooks) {
            await db.invalidateWebhookCache(env.KV, webhook.id)
              .catch(error => console.error(`Failed to invalidate webhook cache ${webhook.id}:`, error));
          }
        }
        break;
      }

    case 'customer.subscription.updated':
    case 'customer.subscription.deleted': {
      const subscription = event.data.object;

      // Find workspace by subscription ID
      const workspace = await env.DB.prepare(
        'SELECT id FROM workspaces WHERE stripe_subscription_id = ?'
      ).bind(subscription.id).first<{ id: string }>();

      if (workspace) {
        const status = mapStripeStatus(subscription.status);
        const isActive = status === 'active';

        // Determine plan from price if still active
        let plan: 'free' | 'pro' | 'enterprise' = 'free';
        if (isActive && subscription.items?.data?.[0]?.price?.id) {
          plan = getPlanFromPriceId(
            subscription.items.data[0].price.id,
            env.STRIPE_PRO_PRICE_ID,
            env.STRIPE_ENTERPRISE_PRICE_ID
          );
        }

        await db.updateWorkspace(env.DB, workspace.id, {
          subscription_status: status as any,
          subscription_period_end: subscription.current_period_end
            ? new Date(subscription.current_period_end * 1000).toISOString()
            : null,
          plan,
        });

        // Invalidate cached webhooks (best-effort)
        const webhooks = await db.listWebhooks(env.DB, workspace.id);
        for (const webhook of webhooks) {
          await db.invalidateWebhookCache(env.KV, webhook.id)
            .catch(error => console.error(`Failed to invalidate webhook cache ${webhook.id}:`, error));
        }
      }
      break;
    }

    case 'invoice.payment_failed': {
      const invoice = event.data.object;

      const workspace = await env.DB.prepare(
        'SELECT id FROM workspaces WHERE stripe_customer_id = ?'
      ).bind(invoice.customer).first<{ id: string }>();

      if (workspace) {
        await db.updateWorkspace(env.DB, workspace.id, {
          subscription_status: 'past_due',
        });
      }
      break;
    }
    }
  } catch (error) {
    console.error(`Stripe webhook error for event ${event.type}:`, error);
    return errorResponse(
      `Webhook processing failed for ${event.type}: ${error instanceof Error ? error.message : 'Unknown error'}`,
      500
    );
  }

  return jsonResponse({ received: true });
}

// ============================================
// ROUTE DEFINITIONS
// ============================================

// Webhook ingress
route('POST', '/webhook/:webhookId', handleWebhookIngress);
route('POST', '/webhook/:webhookId/:channel', handleWebhookIngress);

// OAuth
route('GET', '/auth/slack', handleOAuthStart);
route('GET', '/auth/slack/callback', handleOAuthCallback);

// Dashboard API
route('GET', '/api/webhooks', handleListWebhooks);
route('POST', '/api/webhooks', handleCreateWebhook);
route('GET', '/api/webhooks/:id', handleGetWebhook);
route('PATCH', '/api/webhooks/:id', handleUpdateWebhook);
route('DELETE', '/api/webhooks/:id', handleDeleteWebhook);
route('GET', '/api/webhooks/:id/logs', handleListLogs);
route('GET', '/api/channels', handleListChannels);

// Billing
route('GET', '/api/billing/subscription', handleGetSubscription);
route('POST', '/api/billing/checkout', handleCreateCheckoutSession);
route('POST', '/api/billing/portal', handleCreatePortalSession);

// Stripe webhook
route('POST', '/stripe/webhook', handleStripeWebhook);

// ============================================
// MAIN HANDLER
// ============================================

export async function handleRequest(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  // Handle CORS preflight
  if (request.method === 'OPTIONS') {
    const origin = request.headers.get('Origin');
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  const url = new URL(request.url);
  const path = url.pathname;

  // Health check
  if (path === '/health') {
    return jsonResponse({ status: 'ok', timestamp: new Date().toISOString() });
  }

  // Route matching
  const matched = matchRoute(request.method, path);
  if (!matched) {
    return errorResponse('Not found', 404);
  }

  try {
    return await matched.handler(request, env, ctx, matched.params);
  } catch (error) {
    console.error('Request error:', error);

    // Differentiate error types for better error responses
    if (error instanceof SyntaxError) {
      return errorResponse('Invalid request format', 400, 'SYNTAX_ERROR');
    }
    if (error instanceof TypeError) {
      return errorResponse('Invalid request data', 400, 'TYPE_ERROR');
    }

    // Check for known error patterns
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';

    if (errorMessage.includes('D1') || errorMessage.includes('database')) {
      return errorResponse('Database temporarily unavailable. Please retry.', 503, 'DATABASE_ERROR');
    }
    if (errorMessage.includes('KV')) {
      return errorResponse('Cache temporarily unavailable. Please retry.', 503, 'CACHE_ERROR');
    }
    if (errorMessage.includes('network') || errorMessage.includes('timeout')) {
      return errorResponse('Service temporarily unavailable. Please retry.', 503, 'NETWORK_ERROR');
    }

    // Default: internal server error with request ID for debugging
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
