import type { RateLimitResult } from './types';
import { PLAN_LIMITS } from './types';

/**
 * Check rate limit for a workspace using a KV-based sliding window.
 * Uses 1-minute windows with per-plan limits.
 */
export async function checkRateLimit(
  kv: KVNamespace,
  workspaceId: string,
  plan: string
): Promise<RateLimitResult> {
  const limit = PLAN_LIMITS[plan]?.requestsPerMinute || PLAN_LIMITS.free.requestsPerMinute;
  const windowSize = 60; // 1 minute window in seconds
  const now = Math.floor(Date.now() / 1000);
  const windowKey = Math.floor(now / windowSize) * windowSize;
  const key = `rl:${workspaceId}:${windowKey}`;

  // Get current count
  const currentStr = await kv.get(key);
  const current = currentStr ? parseInt(currentStr, 10) : 0;

  if (current >= limit) {
    return {
      allowed: false,
      limit,
      remaining: 0,
      resetAt: windowKey + windowSize,
    };
  }

  // Increment counter
  const newCount = current + 1;
  await kv.put(key, newCount.toString(), {
    expirationTtl: windowSize + 10, // Expire slightly after window
  });

  return {
    allowed: true,
    limit,
    remaining: limit - newCount,
    resetAt: windowKey + windowSize,
  };
}

/**
 * Build rate limit headers for response.
 */
export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  return {
    'X-RateLimit-Limit': result.limit.toString(),
    'X-RateLimit-Remaining': result.remaining.toString(),
    'X-RateLimit-Reset': result.resetAt.toString(),
  };
}

/**
 * Build 429 response with rate limit info.
 */
export function rateLimitResponse(result: RateLimitResult): Response {
  const retryAfter = Math.max(0, result.resetAt - Math.floor(Date.now() / 1000));

  return new Response(
    JSON.stringify({
      success: false,
      error: 'Rate limit exceeded',
      code: 'RATE_LIMITED',
      retry_after: retryAfter,
    }),
    {
      status: 429,
      headers: {
        'Content-Type': 'application/json',
        ...rateLimitHeaders(result),
        'Retry-After': retryAfter.toString(),
      },
    }
  );
}
