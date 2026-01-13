import type { Env, QueueMessage } from './types';
import { SlackClient, shouldRetry, calculateBackoff } from './slack';
import * as db from './db';
import { invalidateQuotaCache } from './quota';
import { safeStringify, Timer } from './utils';

// Auth errors that indicate token needs to be refreshed
const AUTH_ERRORS = ['token_revoked', 'invalid_auth', 'account_inactive', 'missing_scope', 'token_expired'];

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

      // Send to Slack
      const slack = new SlackClient(webhookData.token);
      const result = await slack.postMessage(queueMsg.message);

      if (result.ok) {
        // Success!
        await db.updateRequestLog(env.DB, queueMsg.requestLogId, {
          status: 'delivered',
          slack_response: safeStringify(result),
          duration_ms: timer.elapsed(),
        });

        // Increment message count for billing
        await db.incrementUsage(env.DB, queueMsg.workspaceId, 'message_count');

        // Invalidate quota cache since usage changed
        await invalidateQuotaCache(env.KV, queueMsg.workspaceId);

        message.ack();
      } else if (result.error && shouldRetry(result.error)) {
        // Retryable error (rate limit, temporary failure)
        const newAttempts = queueMsg.attempts + 1;
        
        if (newAttempts >= 5) {
          // Max retries reached
          await db.updateRequestLog(env.DB, queueMsg.requestLogId, {
            status: 'failed',
            slack_response: safeStringify(result),
            error: `Max retries exceeded: ${result.error}`,
            duration_ms: timer.elapsed(),
          });
          message.ack();
        } else {
          // Update log status
          await db.updateRequestLog(env.DB, queueMsg.requestLogId, {
            status: 'rate_limited',
            slack_response: safeStringify(result),
          });
          
          // Retry with exponential backoff
          const delay = calculateBackoff(newAttempts);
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
          slack_response: safeStringify(result),
          error: result.error || 'Unknown Slack error',
          duration_ms: timer.elapsed(),
        });
        message.ack();
      }
    } catch (error) {
      // Unexpected error
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      
      await db.updateRequestLog(env.DB, queueMsg.requestLogId, {
        status: 'failed',
        error: errorMessage,
        duration_ms: timer.elapsed(),
      });
      
      // Don't retry on unexpected errors
      message.ack();
    }
  }
}

// Dead letter queue handler - just log for now
export async function handleDeadLetterQueue(
  batch: MessageBatch<QueueMessage>,
  env: Env
): Promise<void> {
  for (const message of batch.messages) {
    const queueMsg = message.body;
    
    console.error('Dead letter message:', {
      webhookId: queueMsg.webhookId,
      requestLogId: queueMsg.requestLogId,
      attempts: queueMsg.attempts,
      channel: queueMsg.channel,
    });

    // Update the request log
    await db.updateRequestLog(env.DB, queueMsg.requestLogId, {
      status: 'failed',
      error: 'Message moved to dead letter queue after max retries',
    });

    message.ack();
  }
}
