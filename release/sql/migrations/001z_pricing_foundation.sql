CREATE TABLE IF NOT EXISTS business_rules (
  id SERIAL PRIMARY KEY,
  rule_key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  value_numeric NUMERIC(12,2) NOT NULL DEFAULT 0,
  description TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS holiday_rules (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  day INTEGER NOT NULL CHECK (day BETWEEN 1 AND 31),
  markup_percent NUMERIC(6,2) NOT NULL DEFAULT 50
    CHECK (markup_percent >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (month, day)
);

CREATE TABLE IF NOT EXISTS payment_methods (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  fee_type TEXT NOT NULL DEFAULT 'percentage'
    CHECK (fee_type IN ('percentage', 'fixed')),
  fee_value NUMERIC(8,2) NOT NULL DEFAULT 0
    CHECK (fee_value >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS adults INTEGER NOT NULL DEFAULT 0
  CHECK (adults >= 0);

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS children_5_plus INTEGER NOT NULL DEFAULT 0
  CHECK (children_5_plus >= 0);

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS children_under_5 INTEGER NOT NULL DEFAULT 0
  CHECK (children_under_5 >= 0);

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS payment_method_id INTEGER
  REFERENCES payment_methods(id);

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS holiday_markup NUMERIC(10,2) NOT NULL DEFAULT 0;

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS marina_fee NUMERIC(10,2) NOT NULL DEFAULT 0;

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS processing_fee NUMERIC(10,2) NOT NULL DEFAULT 0;

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS add_on_total NUMERIC(10,2) NOT NULL DEFAULT 0;

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS pricing_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb;

INSERT INTO business_rules (
  rule_key,
  label,
  value_numeric,
  description
)
VALUES
(
  'marina_fee_per_guest',
  'Marina fee per guest age 5+',
  20,
  'Applied to adults and children age five or older.'
),
(
  'default_follow_up_hours',
  'Default inquiry follow-up hours',
  24,
  'Creates a sales follow-up task after a new inquiry.'
)
ON CONFLICT (rule_key) DO NOTHING;

INSERT INTO holiday_rules (
  name,
  month,
  day,
  markup_percent
)
VALUES
  ('Christmas Eve', 12, 24, 50),
  ('Christmas Day', 12, 25, 50),
  ('New Year''s Eve', 12, 31, 50),
  ('New Year''s Day', 1, 1, 50)
ON CONFLICT DO NOTHING;

INSERT INTO payment_methods (
  name,
  fee_type,
  fee_value
)
VALUES
  ('Credit Card', 'percentage', 3.5),
  ('PayPal', 'percentage', 3.5),
  ('Zelle', 'percentage', 0),
  ('Cash', 'percentage', 0)
ON CONFLICT (name) DO NOTHING;
