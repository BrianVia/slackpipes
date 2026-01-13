import type { Workspace, QuotaCheckResult } from './types';
import { PLAN_LIMITS } from './types';
import { getCurrentPeriod } from './utils';

/**
 * Check if a workspace has quota remaining for the current billing period.
 * Uses KV cache for fast path with 60s TTL.
 */
export async function checkQuota(
  db: D1Database,
  kv: KVNamespace,
  workspaceId: string
): Promise<QuotaCheckResult> {
  const period = getCurrentPeriod();
  const cacheKey = `quota:${workspaceId}:${period}`;

  // Try KV cache first for fast path
  const cached = await kv.get(cacheKey);
  if (cached) {
    try {
      const data = JSON.parse(cached) as { used: number; limit: number };
      return {
        allowed: data.used < data.limit,
        used: data.used,
        limit: data.limit,
        remaining: Math.max(0, data.limit - data.used),
      };
    } catch (error) {
      // Corrupted cache data - delete and continue to fetch fresh data
      console.error(`Corrupted quota cache for ${workspaceId}, deleting:`, error);
      await kv.delete(cacheKey);
    }
  }

  // Fetch workspace to determine effective plan
  const workspace = await db.prepare(
    'SELECT plan, subscription_status FROM workspaces WHERE id = ?'
  ).bind(workspaceId).first<Pick<Workspace, 'plan' | 'subscription_status'>>();

  const effectivePlan = getEffectivePlan(workspace);
  const limit = PLAN_LIMITS[effectivePlan].messagesPerMonth;

  // Fetch current usage
  const usage = await db.prepare(
    'SELECT message_count FROM usage WHERE workspace_id = ? AND period = ?'
  ).bind(workspaceId, period).first<{ message_count: number }>();

  const used = usage?.message_count || 0;

  // Cache for 60 seconds (short TTL since usage changes frequently)
  await kv.put(cacheKey, JSON.stringify({ used, limit }), { expirationTtl: 60 });

  return {
    allowed: used < limit,
    used,
    limit,
    remaining: Math.max(0, limit - used),
  };
}

/**
 * Determine the effective plan based on subscription status.
 * If subscription is not active, downgrade to free.
 * Exported for use in other modules that need plan-based limits.
 */
export function getEffectivePlan(
  workspace: Pick<Workspace, 'plan' | 'subscription_status'> | null
): Workspace['plan'] {
  if (!workspace) return 'free';

  // If on a paid plan but subscription is not active, downgrade to free
  if (workspace.plan !== 'free' && workspace.subscription_status !== 'active') {
    return 'free';
  }

  return workspace.plan;
}

/**
 * Invalidate quota cache after successful message delivery.
 * Call this after incrementing message_count.
 */
export async function invalidateQuotaCache(
  kv: KVNamespace,
  workspaceId: string
): Promise<void> {
  const period = getCurrentPeriod();
  await kv.delete(`quota:${workspaceId}:${period}`);
}

/**
 * Get current usage and limits for billing display.
 */
export async function getUsageAndLimits(
  db: D1Database,
  workspaceId: string
): Promise<{
  plan: string;
  limits: typeof PLAN_LIMITS.free;
  usage: { messages: number; webhooks: number };
}> {
  const period = getCurrentPeriod();

  // Get workspace
  const workspace = await db.prepare(
    'SELECT plan, subscription_status FROM workspaces WHERE id = ?'
  ).bind(workspaceId).first<Pick<Workspace, 'plan' | 'subscription_status'>>();

  const effectivePlan = getEffectivePlan(workspace);
  const limits = PLAN_LIMITS[effectivePlan];

  // Get usage
  const usage = await db.prepare(
    'SELECT message_count FROM usage WHERE workspace_id = ? AND period = ?'
  ).bind(workspaceId, period).first<{ message_count: number }>();

  // Count webhooks
  const webhookCount = await db.prepare(
    'SELECT COUNT(*) as count FROM webhooks WHERE workspace_id = ?'
  ).bind(workspaceId).first<{ count: number }>();

  return {
    plan: effectivePlan,
    limits,
    usage: {
      messages: usage?.message_count || 0,
      webhooks: webhookCount?.count || 0,
    },
  };
}
