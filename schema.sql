-- SlackPipe D1 Database Schema
-- Run with: wrangler d1 execute slackpipe --file=./schema.sql

-- Workspaces installed via OAuth
CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,                    -- Slack team_id (T0123...)
  name TEXT NOT NULL,
  domain TEXT,                            -- workspace.slack.com
  access_token TEXT NOT NULL,             -- xoxb-... (encrypted)
  bot_user_id TEXT,                       -- Bot's user ID
  installing_user_id TEXT,                -- Who installed
  scopes TEXT,                            -- Comma-separated scopes
  plan TEXT DEFAULT 'free',               -- free, pro, enterprise
  -- Stripe billing
  stripe_customer_id TEXT,                -- cus_xxx
  stripe_subscription_id TEXT,            -- sub_xxx
  subscription_status TEXT DEFAULT 'none', -- none, active, past_due, canceled, trialing
  subscription_period_end TEXT,           -- ISO timestamp
  -- Auth validation
  auth_status TEXT DEFAULT 'valid',       -- valid, invalid, needs_reauth
  auth_error TEXT,                        -- Last auth error message
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Webhook endpoints
CREATE TABLE IF NOT EXISTS webhooks (
  id TEXT PRIMARY KEY,                    -- nanoid
  workspace_id TEXT NOT NULL,
  name TEXT NOT NULL,                     -- "Production Alerts"
  slug TEXT,                              -- Custom path: /webhook/{slug}
  default_channel TEXT,                   -- Fallback channel ID
  template_id TEXT,                       -- Optional message template
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  UNIQUE(workspace_id, slug)
);

-- Message templates
CREATE TABLE IF NOT EXISTS templates (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  template TEXT NOT NULL,                 -- JSON template with {{placeholders}}
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);

-- Request log (rolling window)
CREATE TABLE IF NOT EXISTS request_logs (
  id TEXT PRIMARY KEY,
  webhook_id TEXT NOT NULL,
  timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
  method TEXT,
  headers TEXT,                           -- JSON
  payload TEXT,                           -- JSON (or R2 key for large payloads)
  payload_r2_key TEXT,                    -- If payload > 10KB
  channel TEXT,                           -- Resolved channel
  status TEXT DEFAULT 'pending',          -- pending, queued, delivered, failed, rate_limited
  slack_response TEXT,                    -- JSON response from Slack
  duration_ms INTEGER,
  error TEXT,
  FOREIGN KEY (webhook_id) REFERENCES webhooks(id) ON DELETE CASCADE
);

-- Usage tracking for billing
CREATE TABLE IF NOT EXISTS usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id TEXT NOT NULL,
  period TEXT NOT NULL,                   -- YYYY-MM
  webhook_count INTEGER DEFAULT 0,
  request_count INTEGER DEFAULT 0,
  message_count INTEGER DEFAULT 0,
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  UNIQUE(workspace_id, period)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_webhooks_workspace ON webhooks(workspace_id);
CREATE INDEX IF NOT EXISTS idx_webhooks_slug ON webhooks(slug) WHERE slug IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_templates_workspace ON templates(workspace_id);
CREATE INDEX IF NOT EXISTS idx_request_logs_webhook ON request_logs(webhook_id);
CREATE INDEX IF NOT EXISTS idx_request_logs_timestamp ON request_logs(timestamp);
CREATE INDEX IF NOT EXISTS idx_request_logs_status ON request_logs(status);
CREATE INDEX IF NOT EXISTS idx_usage_workspace_period ON usage(workspace_id, period);
CREATE INDEX IF NOT EXISTS idx_workspaces_stripe_customer ON workspaces(stripe_customer_id);
CREATE INDEX IF NOT EXISTS idx_workspaces_subscription ON workspaces(stripe_subscription_id);

-- Trigger to update updated_at on workspaces
CREATE TRIGGER IF NOT EXISTS update_workspace_timestamp 
AFTER UPDATE ON workspaces
BEGIN
  UPDATE workspaces SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

-- Trigger to update updated_at on webhooks
CREATE TRIGGER IF NOT EXISTS update_webhook_timestamp 
AFTER UPDATE ON webhooks
BEGIN
  UPDATE webhooks SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

-- Trigger to update updated_at on templates
CREATE TRIGGER IF NOT EXISTS update_template_timestamp 
AFTER UPDATE ON templates
BEGIN
  UPDATE templates SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;
