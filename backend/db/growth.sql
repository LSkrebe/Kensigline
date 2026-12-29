-- Free pages, weekly email, follows and account links. Safe to run more than once.
-- Apply with the same DATABASE_URL the API uses, after tracker.sql and alerts.sql:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/db/growth.sql
--
-- The server creates the tables below itself on first use. This file exists so a deploy can create them
-- ahead of traffic, and for the two changes the server does not make: the watchlist key and row security
-- on older tables.

BEGIN;

-- Accounts now live in app_users. This key still pointed at Supabase's auth.users, so nobody who
-- signed up since the move could save a watchlist.
ALTER TABLE IF EXISTS tracker_watchlist DROP CONSTRAINT IF EXISTS tracker_watchlist_user_id_fkey;

CREATE TABLE IF NOT EXISTS app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  password_hash text,
  billing_exempt boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS app_users_email_key ON app_users (email);
ALTER TABLE app_users
  ADD COLUMN IF NOT EXISTS email_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS sessions_valid_from timestamptz,
  ADD COLUMN IF NOT EXISTS purchase_claim_hash text,
  ADD COLUMN IF NOT EXISTS purchase_claimed_at timestamptz,
  ADD COLUMN IF NOT EXISTS heard_from text;

CREATE TABLE IF NOT EXISTS auth_links (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);
CREATE INDEX IF NOT EXISTS auth_links_user_idx ON auth_links (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS billing_events (
  membership_id text NOT NULL,
  kind text NOT NULL,
  occurrence text NOT NULL DEFAULT '',
  user_id text NOT NULL,
  email text,
  plan text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (membership_id, kind, occurrence)
);
CREATE INDEX IF NOT EXISTS billing_events_kind_idx ON billing_events (kind, created_at DESC);
CREATE INDEX IF NOT EXISTS billing_events_user_idx ON billing_events (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS email_subscribers (
  email text PRIMARY KEY,
  investors text[] NOT NULL DEFAULT '{}',
  source text,
  ref text,
  visitor_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  asked_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz
);
ALTER TABLE email_subscribers ADD COLUMN IF NOT EXISTS tickers text[] NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS stock_follows (
  user_id text NOT NULL,
  ticker text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, ticker)
);
CREATE INDEX IF NOT EXISTS stock_follows_ticker_idx ON stock_follows (ticker);

CREATE TABLE IF NOT EXISTS investor_follows (
  user_id text NOT NULL,
  investor_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, investor_id)
);
CREATE INDEX IF NOT EXISTS investor_follows_investor_idx ON investor_follows (investor_id);

CREATE TABLE IF NOT EXISTS email_sends (
  dedupe_key text PRIMARY KEY,
  kind text NOT NULL,
  email text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_sends_sent_idx ON email_sends (sent_at DESC);

CREATE TABLE IF NOT EXISTS email_suppressions (
  email text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS follow_alert_log (
  user_id text NOT NULL,
  filing_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, filing_key)
);

ALTER TABLE alert_preferences ADD COLUMN IF NOT EXISTS follow_alerts boolean NOT NULL DEFAULT true;

-- Links a purchase to the browser that opened its checkout, so the buyer gets straight in.
ALTER TABLE billing_accounts ADD COLUMN IF NOT EXISTS purchase_claim_hash text;
CREATE INDEX IF NOT EXISTS billing_accounts_claim_idx ON billing_accounts (purchase_claim_hash)
  WHERE purchase_claim_hash IS NOT NULL;

-- These hold emails and payment state. Without row security, Supabase's public REST roles may read them.
-- The API is not affected: it connects as the table owner, and owners bypass row security. Postgres only
-- lets an owner run these lines, so if this file succeeds with the API's DATABASE_URL, that holds.
ALTER TABLE app_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_subscribers ENABLE ROW LEVEL SECURITY;
ALTER TABLE investor_follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_sends ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_suppressions ENABLE ROW LEVEL SECURITY;
ALTER TABLE follow_alert_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE alert_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE alert_digest_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing_accounts ENABLE ROW LEVEL SECURITY;

COMMIT;
