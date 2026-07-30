ALTER TABLE business_rules
ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_business_rules_active
ON business_rules(active);
