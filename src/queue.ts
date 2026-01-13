import type { Env, QueueMessage } from './types';
import { SlackClient, shouldRetry, calculateBackoff } from './slack';
import * as db from './db';
import { invalidateQuotaCache } from './quota';
import { Timer } from './utils';

// Auth errors that indicate token needs to be refreshed
const AUTH_ERRORS = ['token_revoked', 'invalid_auth', 'account_inactive', 'missing_scope', 'token_expired'];

// Timeout for Slack API calls (30 seconds)
const SLACK_TIMEOUT_MS = 30000;

// Wrap a promise with a timeout
async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, errorMessage: string): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout>;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(errorMessage)), timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    clearTimeout(timeoutId!);
  }
}

// Queue consumer for Slack message delivery
export async function handleQueue(
  batch: MessageBatch<QueueMessage>,
  env: Env
): Promise<void> {
  // Process messages in the batch
  for (const message of batch.messages) {
    const queueMsg = message.body;
    const timer = new Timer();

    try {
      // Get the token (should be cached, but verify)
      const webhookData = await db.getWebhookWithCache(
        env.DB,
        env.KV,
        queueMsg.webhookId,
        env.ENCRYPTION_KEY
      );

      if (!webhookData) {
        // Webhook was deleted or disabled, ack without retry
        await db.updateRequestLog(env.DB, queueMsg.requestLogId, {
          status: 'failed',
          error: 'Webhook not found or disabled',
          duration_ms: timer.elapsed(),
        });
        message.ack();
        continue;
      }

      // Send to Slack with timeout to prevent indefinite hangs
      const slack = new SlackClient(webhookData.token);
      const result = await withTimeout(
        slack.postMessage(queueMsg.message),
        SLACK_TIMEOUT_MS,
        'Slack API timeout after 30s'
      );

      if (result.ok) {
        // Success!
        await db.updateRequestLog(env.DB, queueMsg.requestLogId, {
          status: 'delivered',
          duration_ms: timer.elapsed(),
        });

        // Increment message count for billing
        await db.incrementUsage(env.DB, queueMsg.workspaceId, 'message_count');

        // Invalidate quota cache since usage changed
        await invalidateQuotaCache(env.KV, queueMsg.workspaceId);

        message.ack();
      } else if (result.error && shouldRetry(result.error)) {
        // Retryable error (rate limit, temporary failure)
        // Use message.attempts from Cloudflare Queues, not our own counter
        const attempts = message.attempts;

        if (attempts >= 5) {
          // Max retries reached
          await db.updateRequestLog(env.DB, queueMsg.requestLogId, {
            status: 'failed',
            error: `Max retries exceeded (${attempts} attempts): ${result.error}`,
            duration_ms: timer.elapsed(),
          });
          message.ack();
        } else {
          // Update log status
          await db.updateRequestLog(env.DB, queueMsg.requestLogId, {
            status: 'rate_limited',
          });

          // Retry with exponential backoff
          const delay = calculateBackoff(attempts);
          message.retry({ delaySeconds: Math.ceil(delay / 1000) });
        }
      } else {
        // Permanent failure (invalid channel, no permission, etc.)

        // Check for auth errors that require re-authentication
        if (result.error && AUTH_ERRORS.includes(result.error)) {
          await db.updateWorkspace(env.DB, queueMsg.workspaceId, {
            auth_status: 'needs_reauth',
            auth_error: result.error,
          });

          // Invalidate all webhook caches for this workspace
          const webhooks = await db.listWebhooks(env.DB, queueMsg.workspaceId);
          for (const webhook of webhooks) {
            await db.invalidateWebhookCache(env.KV, webhook.id);
          }
        }

        await db.updateRequestLog(env.DB, queueMsg.requestLogId, {
          status: 'failed',
          error: result.error || 'Unknown Slack error',
          duration_ms: timer.elapsed(),
        });
        message.ack();
      }
    } catch (error) {
      // Unexpected error - differentiate retriable vs non-retriable
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      const isTransient = isTransientError(error);

      if (isTransient && message.attempts < 5) {
        // Retry transient errors (network issues, D1 connection problems, etc.)
        console.warn(`Transient error (attempt ${message.attempts}), retrying:`, errorMessage);
        await db.updateRequestLog(env.DB, queueMsg.requestLogId, {
          status: 'rate_limited', // Using rate_limited as "pending retry" status
          error: `Transient error (will retry): ${errorMessage}`,
        }).catch(() => {}); // Best effort log update
        message.retry({ delaySeconds: Math.min(30 * message.attempts, 300) });
      } else {
        // Non-retriable or max retries reached
        await db.updateRequestLog(env.DB, queueMsg.requestLogId, {
          status: 'failed',
          error: errorMessage,
          duration_ms: timer.elapsed(),
        });
        message.ack();
      }
    }
  }
}

// Check if an error is transient and should be retried
function isTransientError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;

  const transientPatterns = [
    /network/i,
    /timeout/i,
    /ECONNRESET/i,
    /ENOTFOUND/i,
    /ETIMEDOUT/i,
    /D1_ERROR/i,
    /temporarily unavailable/i,
    /service unavailable/i,
    /503/,
    /502/,
    /504/,
  ];

  return transientPatterns.some(pattern => pattern.test(error.message));
}

// Dead letter queue handler - just log for now
export async function handleDeadLetterQueue(
  batch: MessageBatch<QueueMessage>,
  env: Env
): Promise<void> {
  for (const message of batch.messages) {
    const queueMsg = message.body;

    // Use message.attempts from Cloudflare Queues for accurate attempt count
    console.error('Dead letter message:', {
      webhookId: queueMsg.webhookId,
      requestLogId: queueMsg.requestLogId,
      attempts: message.attempts,
      channel: queueMsg.channel,
    });

    // Update the request log
    await db.updateRequestLog(env.DB, queueMsg.requestLogId, {
      status: 'failed',
      error: `Message moved to dead letter queue after ${message.attempts} attempts`,
    });

    message.ack();
  }
}
