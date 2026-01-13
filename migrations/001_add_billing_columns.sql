-- Migration: Add billing and auth columns to workspaces
-- Run with: wrangler d1 execute slackpipe --file=./migrations/001_add_billing_columns.sql

-- Stripe billing columns
ALTER TABLE workspaces ADD COLUMN stripe_customer_id TEXT;
ALTER TABLE workspaces ADD COLUMN stripe_subscription_id TEXT;
ALTER TABLE workspaces ADD COLUMN subscription_status TEXT DEFAULT 'none';
ALTER TABLE workspaces ADD COLUMN subscription_period_end TEXT;

-- Auth validation columns
ALTER TABLE workspaces ADD COLUMN auth_status TEXT DEFAULT 'valid';
ALTER TABLE workspaces ADD COLUMN auth_error TEXT;

-- Indexes for Stripe lookups
CREATE INDEX IF NOT EXISTS idx_workspaces_stripe_customer ON workspaces(stripe_customer_id);
CREATE INDEX IF NOT EXISTS idx_workspaces_subscription ON workspaces(stripe_subscription_id);
