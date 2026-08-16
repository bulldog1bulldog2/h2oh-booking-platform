-- Quote pricing overrides and reusable guest discount codes.

ALTER TABLE quote_add_ons
  ADD COLUMN IF NOT EXISTS calculated_unit_price numeric,
  ADD COLUMN IF NOT EXISTS price_overridden boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS override_reason text;

ALTER TABLE quotes
  ADD COLUMN IF NOT EXISTS discount_type text,
  ADD COLUMN IF NOT EXISTS discount_value numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_reason text,
  ADD COLUMN IF NOT EXISTS discount_targets jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS discount_total numeric NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS discount_codes (
  id serial PRIMARY KEY,
  code text NOT NULL UNIQUE,
  discount_percent numeric NOT NULL
    CHECK (discount_percent > 0 AND discount_percent <= 100),
  discount_targets jsonb NOT NULL DEFAULT '[]'::jsonb,
  max_uses integer
    CHECK (max_uses IS NULL OR max_uses > 0),
  valid_from timestamptz,
  valid_until timestamptz,
  active boolean NOT NULL DEFAULT true,
  description text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS discount_code_redemptions (
  id serial PRIMARY KEY,
  discount_code_id integer NOT NULL
    REFERENCES discount_codes(id),
  quote_id integer
    REFERENCES quotes(id),
  booking_id integer
    REFERENCES bookings(id),
  customer_email text,
  discount_amount numeric NOT NULL DEFAULT 0,
  redeemed_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE quotes
  ADD COLUMN IF NOT EXISTS discount_code_id integer
    REFERENCES discount_codes(id);

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS discount_code_id integer
    REFERENCES discount_codes(id);

CREATE INDEX IF NOT EXISTS idx_discount_redemptions_code
  ON discount_code_redemptions(discount_code_id);
