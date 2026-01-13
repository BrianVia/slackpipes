import type { Env, QueueMessage } from './types';
import { handleRequest } from './router';
import { handleQueue, handleDeadLetterQueue } from './queue';
import { cleanupExcessLogs } from './db';

export default {
  // HTTP request handler
  async fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext
  ): Promise<Response> {
    return handleRequest(request, env, ctx);
  },

  // Queue consumer handler
  async queue(
    batch: MessageBatch<QueueMessage>,
    env: Env,
    _ctx: ExecutionContext
  ): Promise<void> {
    // Check which queue this is
    // The queue name is available in batch.queue
    if (batch.queue === 'slack-dlq') {
      await handleDeadLetterQueue(batch, env);
    } else {
      await handleQueue(batch, env);
    }
  },

  // Scheduled handler (for cleanup tasks)
  async scheduled(
    _event: ScheduledEvent,
    env: Env,
    _ctx: ExecutionContext
  ): Promise<void> {
    // Run log cleanup based on cron trigger
    // Configure in wrangler.toml: [triggers] crons = ["0 0 * * *"]

    let workspacesProcessed = 0;
    let logsDeleted = 0;
    let errors = 0;

    try {
      // Clean up old logs based on plan
      // Free: 1 day, Pro: 30 days, Enterprise: 90 days
      const { results: workspaces } = await env.DB.prepare(
        'SELECT id, plan FROM workspaces'
      ).all<{ id: string; plan: string }>();

      const retentionDays: Record<string, number> = {
        free: 1,
        pro: 30,
        enterprise: 90,
      };

      for (const workspace of workspaces || []) {
        try {
          const days = retentionDays[workspace.plan] || 1;

          // Get webhooks for this workspace
          const { results: webhooks } = await env.DB.prepare(
            'SELECT id FROM webhooks WHERE workspace_id = ?'
          ).bind(workspace.id).all<{ id: string }>();

          for (const webhook of webhooks || []) {
            try {
              const cutoff = new Date();
              cutoff.setDate(cutoff.getDate() - days);

              // Delete old logs
              const result = await env.DB.prepare(
                'DELETE FROM request_logs WHERE webhook_id = ? AND timestamp < ?'
              ).bind(webhook.id, cutoff.toISOString()).run();

              logsDeleted += result.meta.changes || 0;

              // Also enforce absolute max log limit as failsafe
              const excessDeleted = await cleanupExcessLogs(env.DB, webhook.id);
              if (excessDeleted > 0) {
                console.log(`Failsafe cleanup: deleted ${excessDeleted} excess logs for webhook ${webhook.id}`);
                logsDeleted += excessDeleted;
              }
            } catch (webhookError) {
              console.error(`Error cleaning logs for webhook ${webhook.id}:`, webhookError);
              errors++;
            }
          }

          workspacesProcessed++;
        } catch (workspaceError) {
          console.error(`Error processing workspace ${workspace.id}:`, workspaceError);
          errors++;
        }
      }

      console.log(`Scheduled cleanup completed: ${workspacesProcessed} workspaces, ${logsDeleted} logs deleted, ${errors} errors`);
    } catch (error) {
      console.error('Scheduled cleanup failed:', error);
      throw error; // Re-throw to signal failure to Cloudflare
    }
  },
};

// Re-export types for consumers
export type { Env, QueueMessage } from './types';
