import type {
  Workspace,
  Webhook,
  Template,
  RequestLog,
  Usage,
  CachedWebhook
} from './types';
import { generateId, generateWebhookId, decryptToken, getCurrentPeriod } from './utils';

// Allowlists for permitted column names to prevent SQL injection
const WORKSPACE_UPDATE_FIELDS = new Set([
  'name', 'domain', 'access_token', 'bot_user_id', 'installing_user_id',
  'scopes', 'plan', 'stripe_customer_id', 'stripe_subscription_id',
  'subscription_status', 'subscription_period_end', 'auth_status',
  'auth_error', 'updated_at'
]);

const WEBHOOK_UPDATE_FIELDS = new Set([
  'name', 'slug', 'default_channel', 'template_id', 'is_active', 'updated_at'
]);

const TEMPLATE_UPDATE_FIELDS = new Set([
  'name', 'description', 'template', 'updated_at'
]);

const REQUEST_LOG_UPDATE_FIELDS = new Set([
  'method', 'channel', 'status', 'duration_ms', 'error'
]);

// Workspace operations
export async function createWorkspace(
  db: D1Database,
  workspace: Omit<Workspace, 'created_at' | 'updated_at' | 'stripe_customer_id' | 'stripe_subscription_id' | 'subscription_status' | 'subscription_period_end' | 'auth_status' | 'auth_error'>
): Promise<Workspace> {
  const now = new Date().toISOString();

  await db.prepare(`
    INSERT INTO workspaces (id, name, domain, access_token, bot_user_id, installing_user_id, scopes, plan, stripe_customer_id, stripe_subscription_id, subscription_status, subscription_period_end, auth_status, auth_error, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 'none', NULL, 'valid', NULL, ?, ?)
  `).bind(
    workspace.id,
    workspace.name,
    workspace.domain,
    workspace.access_token,
    workspace.bot_user_id,
    workspace.installing_user_id,
    workspace.scopes,
    workspace.plan || 'free',
    now,
    now
  ).run();

  return {
    ...workspace,
    stripe_customer_id: null,
    stripe_subscription_id: null,
    subscription_status: 'none',
    subscription_period_end: null,
    auth_status: 'valid',
    auth_error: null,
    created_at: now,
    updated_at: now,
  } as Workspace;
}

export async function getWorkspace(db: D1Database, id: string): Promise<Workspace | null> {
  const result = await db.prepare('SELECT * FROM workspaces WHERE id = ?').bind(id).first<Workspace>();
  return result || null;
}

export async function updateWorkspace(
  db: D1Database,
  id: string,
  updates: Partial<Workspace>
): Promise<void> {
  const fields: string[] = [];
  const values: any[] = [];

  for (const [key, value] of Object.entries(updates)) {
    // Only allow whitelisted fields to prevent SQL injection
    if (WORKSPACE_UPDATE_FIELDS.has(key)) {
      fields.push(`${key} = ?`);
      values.push(value);
    }
  }

  if (fields.length === 0) return;

  values.push(id);
  await db.prepare(`UPDATE workspaces SET ${fields.join(', ')} WHERE id = ?`).bind(...values).run();
}

export async function deleteWorkspace(db: D1Database, id: string): Promise<void> {
  await db.prepare('DELETE FROM workspaces WHERE id = ?').bind(id).run();
}

// Webhook operations
export async function createWebhook(
  db: D1Database,
  webhook: Omit<Webhook, 'id' | 'created_at' | 'updated_at' | 'is_active'>
): Promise<Webhook> {
  const id = generateWebhookId();
  const now = new Date().toISOString();

  await db.prepare(`
    INSERT INTO webhooks (id, workspace_id, name, slug, default_channel, template_id, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
  `).bind(
    id,
    webhook.workspace_id,
    webhook.name,
    webhook.slug || null,
    webhook.default_channel || null,
    webhook.template_id || null,
    now,
    now
  ).run();

  return {
    id,
    ...webhook,
    is_active: 1,
    created_at: now,
    updated_at: now,
  } as Webhook;
}

export async function getWebhook(db: D1Database, id: string): Promise<Webhook | null> {
  const result = await db.prepare('SELECT * FROM webhooks WHERE id = ?').bind(id).first<Webhook>();
  return result || null;
}

export async function getWebhookBySlug(
  db: D1Database,
  workspaceId: string,
  slug: string
): Promise<Webhook | null> {
  const result = await db.prepare(
    'SELECT * FROM webhooks WHERE workspace_id = ? AND slug = ?'
  ).bind(workspaceId, slug).first<Webhook>();
  return result || null;
}

export async function listWebhooks(db: D1Database, workspaceId: string): Promise<Webhook[]> {
  const result = await db.prepare(
    'SELECT * FROM webhooks WHERE workspace_id = ? ORDER BY created_at DESC'
  ).bind(workspaceId).all<Webhook>();
  return result.results || [];
}

export async function updateWebhook(
  db: D1Database,
  id: string,
  updates: Partial<Webhook>
): Promise<void> {
  const fields: string[] = [];
  const values: any[] = [];

  for (const [key, value] of Object.entries(updates)) {
    // Only allow whitelisted fields to prevent SQL injection
    if (WEBHOOK_UPDATE_FIELDS.has(key)) {
      fields.push(`${key} = ?`);
      values.push(value);
    }
  }

  if (fields.length === 0) return;

  values.push(id);
  await db.prepare(`UPDATE webhooks SET ${fields.join(', ')} WHERE id = ?`).bind(...values).run();
}

export async function deleteWebhook(db: D1Database, id: string): Promise<void> {
  await db.prepare('DELETE FROM webhooks WHERE id = ?').bind(id).run();
}

export async function countWebhooks(db: D1Database, workspaceId: string): Promise<number> {
  const result = await db.prepare(
    'SELECT COUNT(*) as count FROM webhooks WHERE workspace_id = ?'
  ).bind(workspaceId).first<{ count: number }>();
  return result?.count || 0;
}

// Template operations
export async function createTemplate(
  db: D1Database,
  template: Omit<Template, 'id' | 'created_at' | 'updated_at'>
): Promise<Template> {
  const id = generateId(12);
  const now = new Date().toISOString();

  await db.prepare(`
    INSERT INTO templates (id, workspace_id, name, description, template, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).bind(
    id,
    template.workspace_id,
    template.name,
    template.description || null,
    template.template,
    now,
    now
  ).run();

  return {
    id,
    ...template,
    created_at: now,
    updated_at: now,
  } as Template;
}

export async function getTemplate(db: D1Database, id: string): Promise<Template | null> {
  const result = await db.prepare('SELECT * FROM templates WHERE id = ?').bind(id).first<Template>();
  return result || null;
}

export async function listTemplates(db: D1Database, workspaceId: string): Promise<Template[]> {
  const result = await db.prepare(
    'SELECT * FROM templates WHERE workspace_id = ? ORDER BY created_at DESC'
  ).bind(workspaceId).all<Template>();
  return result.results || [];
}

export async function updateTemplate(
  db: D1Database,
  id: string,
  updates: Partial<Template>
): Promise<void> {
  const fields: string[] = [];
  const values: any[] = [];

  for (const [key, value] of Object.entries(updates)) {
    // Only allow whitelisted fields to prevent SQL injection
    if (TEMPLATE_UPDATE_FIELDS.has(key)) {
      fields.push(`${key} = ?`);
      values.push(value);
    }
  }

  if (fields.length === 0) return;

  values.push(id);
  await db.prepare(`UPDATE templates SET ${fields.join(', ')} WHERE id = ?`).bind(...values).run();
}

export async function deleteTemplate(db: D1Database, id: string): Promise<void> {
  await db.prepare('DELETE FROM templates WHERE id = ?').bind(id).run();
}

// Request log operations (metadata only - no payload content stored for privacy)
// Maximum logs per webhook as a failsafe if scheduled cleanup fails
const MAX_LOGS_PER_WEBHOOK = 10000;

export async function createRequestLog(
  db: D1Database,
  log: Omit<RequestLog, 'id' | 'timestamp'>
): Promise<RequestLog> {
  const id = generateId(16);
  const timestamp = new Date().toISOString();

  await db.prepare(`
    INSERT INTO request_logs (id, webhook_id, timestamp, method, channel, status, duration_ms, error)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    id,
    log.webhook_id,
    timestamp,
    log.method || null,
    log.channel || null,
    log.status,
    log.duration_ms || null,
    log.error || null
  ).run();

  return { id, timestamp, ...log } as RequestLog;
}

/**
 * Cleanup excess logs for a webhook. Called periodically to enforce max log limit.
 * This is a failsafe in case scheduled cleanup fails.
 */
export async function cleanupExcessLogs(db: D1Database, webhookId: string): Promise<number> {
  // Delete oldest logs beyond the limit
  const result = await db.prepare(`
    DELETE FROM request_logs
    WHERE webhook_id = ?
    AND id NOT IN (
      SELECT id FROM request_logs
      WHERE webhook_id = ?
      ORDER BY timestamp DESC
      LIMIT ?
    )
  `).bind(webhookId, webhookId, MAX_LOGS_PER_WEBHOOK).run();

  return result.meta.changes || 0;
}

export async function getRequestLog(db: D1Database, id: string): Promise<RequestLog | null> {
  const result = await db.prepare('SELECT * FROM request_logs WHERE id = ?').bind(id).first<RequestLog>();
  return result || null;
}

export async function listRequestLogs(
  db: D1Database,
  webhookId: string,
  limit = 100,
  offset = 0
): Promise<RequestLog[]> {
  const result = await db.prepare(`
    SELECT * FROM request_logs 
    WHERE webhook_id = ? 
    ORDER BY timestamp DESC 
    LIMIT ? OFFSET ?
  `).bind(webhookId, limit, offset).all<RequestLog>();
  return result.results || [];
}

export async function updateRequestLog(
  db: D1Database,
  id: string,
  updates: Partial<RequestLog>
): Promise<void> {
  const fields: string[] = [];
  const values: any[] = [];

  for (const [key, value] of Object.entries(updates)) {
    // Only allow whitelisted fields to prevent SQL injection
    if (REQUEST_LOG_UPDATE_FIELDS.has(key)) {
      fields.push(`${key} = ?`);
      values.push(value);
    }
  }

  if (fields.length === 0) return;

  values.push(id);
  await db.prepare(`UPDATE request_logs SET ${fields.join(', ')} WHERE id = ?`).bind(...values).run();
}

// Cleanup old logs (call periodically)
export async function cleanupOldLogs(db: D1Database, retentionDays: number): Promise<number> {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - retentionDays);
  
  const result = await db.prepare(
    'DELETE FROM request_logs WHERE timestamp < ?'
  ).bind(cutoff.toISOString()).run();
  
  return result.meta.changes || 0;
}

// Usage tracking
export async function incrementUsage(
  db: D1Database,
  workspaceId: string,
  field: 'request_count' | 'message_count'
): Promise<void> {
  const period = getCurrentPeriod();
  
  await db.prepare(`
    INSERT INTO usage (workspace_id, period, ${field})
    VALUES (?, ?, 1)
    ON CONFLICT(workspace_id, period)
    DO UPDATE SET ${field} = ${field} + 1
  `).bind(workspaceId, period).run();
}

export async function getUsage(
  db: D1Database,
  workspaceId: string,
  period?: string
): Promise<Usage | null> {
  const targetPeriod = period || getCurrentPeriod();
  const result = await db.prepare(
    'SELECT * FROM usage WHERE workspace_id = ? AND period = ?'
  ).bind(workspaceId, targetPeriod).first<Usage>();
  return result || null;
}

// KV cache operations
// Note: Decrypted tokens are cached for performance. TTL kept short (5 min)
// to limit exposure window. For higher security, consider encrypting tokens
// in cache and decrypting on use, at the cost of CPU overhead per request.
export async function cacheWebhook(
  kv: KVNamespace,
  webhookId: string,
  data: CachedWebhook,
  ttl = 300  // 5 minutes - short TTL to limit token exposure
): Promise<void> {
  await kv.put(`webhook:${webhookId}`, JSON.stringify(data), { expirationTtl: ttl });
}

export async function getCachedWebhook(
  kv: KVNamespace,
  webhookId: string
): Promise<CachedWebhook | null> {
  const data = await kv.get(`webhook:${webhookId}`);
  if (!data) return null;
  try {
    return JSON.parse(data) as CachedWebhook;
  } catch (error) {
    // Corrupted cache data - delete and return null to trigger fresh fetch
    console.error(`Corrupted webhook cache for ${webhookId}, deleting:`, error);
    await kv.delete(`webhook:${webhookId}`);
    return null;
  }
}

export async function invalidateWebhookCache(kv: KVNamespace, webhookId: string): Promise<void> {
  await kv.delete(`webhook:${webhookId}`);
}

// Get webhook with caching
export async function getWebhookWithCache(
  db: D1Database,
  kv: KVNamespace,
  webhookId: string,
  encryptionKey: string
): Promise<CachedWebhook | null> {
  // Try cache first
  const cached = await getCachedWebhook(kv, webhookId);
  if (cached) return cached;

  // Fetch from DB
  const webhook = await getWebhook(db, webhookId);
  if (!webhook || !webhook.is_active) return null;

  const workspace = await getWorkspace(db, webhook.workspace_id);
  if (!workspace) return null;

  // Decrypt token
  const token = await decryptToken(workspace.access_token, encryptionKey);

  const cachedData: CachedWebhook = {
    workspaceId: workspace.id,
    token,
    defaultChannel: webhook.default_channel,
    templateId: webhook.template_id,
    isActive: webhook.is_active === 1,
  };

  // Cache with short TTL to limit token exposure
  await cacheWebhook(kv, webhookId, cachedData);

  return cachedData;
}

// Channel name → ID cache
export async function cacheChannelId(
  kv: KVNamespace,
  workspaceId: string,
  channelName: string,
  channelId: string
): Promise<void> {
  await kv.put(`channel:${workspaceId}:${channelName}`, channelId, { expirationTtl: 86400 });
}

export async function getCachedChannelId(
  kv: KVNamespace,
  workspaceId: string,
  channelName: string
): Promise<string | null> {
  return kv.get(`channel:${workspaceId}:${channelName}`);
}
