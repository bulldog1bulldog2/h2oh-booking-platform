ALTER TABLE quotes
  ADD COLUMN IF NOT EXISTS sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_follow_up_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS next_follow_up_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS follow_up_stage INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS follow_up_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS customer_replied_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_quotes_next_follow_up
  ON quotes(next_follow_up_at)
  WHERE follow_up_enabled = TRUE;

CREATE INDEX IF NOT EXISTS idx_quotes_follow_up_status
  ON quotes(status, follow_up_enabled);
