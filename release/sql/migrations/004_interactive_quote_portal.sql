ALTER TABLE quotes
  ADD COLUMN IF NOT EXISTS guest_token UUID NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS guest_access_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS guest_editing_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS guest_last_viewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS guest_last_edited_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'not_required',
  ADD COLUMN IF NOT EXISTS current_version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS idx_quotes_guest_token
  ON quotes(guest_token);

CREATE INDEX IF NOT EXISTS idx_quotes_approval_status
  ON quotes(approval_status);

CREATE TABLE IF NOT EXISTS quote_versions (
  id BIGSERIAL PRIMARY KEY,
  quote_id INTEGER NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  source TEXT NOT NULL DEFAULT 'staff',
  created_by TEXT NOT NULL DEFAULT '',
  change_summary TEXT NOT NULL DEFAULT '',
  quote_snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (quote_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_quote_versions_quote
  ON quote_versions(quote_id, version_number DESC);

CREATE TABLE IF NOT EXISTS quote_change_requests (
  id BIGSERIAL PRIMARY KEY,
  quote_id INTEGER NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  requested_by TEXT NOT NULL DEFAULT 'guest',
  requested_changes JSONB NOT NULL DEFAULT '{}'::jsonb,
  pricing_preview JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending',
  staff_notes TEXT NOT NULL DEFAULT '',
  reviewed_by TEXT NOT NULL DEFAULT '',
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quote_change_requests_pending
  ON quote_change_requests(quote_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS quote_portal_events (
  id BIGSERIAL PRIMARY KEY,
  quote_id INTEGER NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  actor_type TEXT NOT NULL DEFAULT 'guest',
  actor_identifier TEXT NOT NULL DEFAULT '',
  event_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quote_portal_events_quote
  ON quote_portal_events(quote_id, created_at DESC);

INSERT INTO quote_versions (
  quote_id,
  version_number,
  source,
  created_by,
  change_summary,
  quote_snapshot
)
SELECT
  q.id,
  1,
  'system',
  q.created_by,
  'Initial quote version',
  to_jsonb(q)
FROM quotes q
ON CONFLICT (quote_id, version_number) DO NOTHING;
