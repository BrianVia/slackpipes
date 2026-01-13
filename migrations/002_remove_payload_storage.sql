-- Migration: Remove payload storage for privacy
-- This removes message content storage from request_logs
-- Only metadata (status, channel, timing, errors) is retained

-- SQLite doesn't support DROP COLUMN directly, so we need to recreate the table
-- Step 1: Create new table without payload columns
CREATE TABLE request_logs_new (
  id TEXT PRIMARY KEY,
  webhook_id TEXT NOT NULL,
  timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
  method TEXT,
  channel TEXT,
  status TEXT DEFAULT 'pending',
  duration_ms INTEGER,
  error TEXT,
  FOREIGN KEY (webhook_id) REFERENCES webhooks(id) ON DELETE CASCADE
);

-- Step 2: Copy data (excluding payload columns)
INSERT INTO request_logs_new (id, webhook_id, timestamp, method, channel, status, duration_ms, error)
SELECT id, webhook_id, timestamp, method, channel, status, duration_ms, error
FROM request_logs;

-- Step 3: Drop old table
DROP TABLE request_logs;

-- Step 4: Rename new table
ALTER TABLE request_logs_new RENAME TO request_logs;

-- Step 5: Recreate indexes
CREATE INDEX idx_request_logs_webhook ON request_logs(webhook_id);
CREATE INDEX idx_request_logs_timestamp ON request_logs(timestamp);
CREATE INDEX idx_request_logs_status ON request_logs(status);
