CREATE TABLE IF NOT EXISTS quotes (
  id SERIAL PRIMARY KEY,
  quote_code TEXT NOT NULL UNIQUE,
  lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL DEFAULT '',
  customer_phone TEXT NOT NULL DEFAULT '',
  experience_id INTEGER NOT NULL REFERENCES experiences(id),
  package_id INTEGER REFERENCES packages(id),
  yacht_id INTEGER NOT NULL REFERENCES yachts(id),
  guest_count INTEGER NOT NULL CHECK (guest_count > 0),
  adults INTEGER NOT NULL DEFAULT 0 CHECK (adults >= 0),
  children_5_plus INTEGER NOT NULL DEFAULT 0 CHECK (children_5_plus >= 0),
  children_under_5 INTEGER NOT NULL DEFAULT 0 CHECK (children_under_5 >= 0),
  payment_method_id INTEGER REFERENCES payment_methods(id),
  charter_at TIMESTAMPTZ NOT NULL,
  valid_until DATE NOT NULL DEFAULT (CURRENT_DATE + 7),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','viewed','accepted','declined','expired','converted')),
  subtotal NUMERIC(12,2) NOT NULL DEFAULT 0,
  deposit_due NUMERIC(12,2) NOT NULL DEFAULT 0,
  balance_due NUMERIC(12,2) NOT NULL DEFAULT 0,
  pricing_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quote_add_ons (
  quote_id INTEGER NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  add_on_id INTEGER NOT NULL REFERENCES add_ons(id),
  quantity NUMERIC(10,2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  line_total NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (line_total >= 0),
  PRIMARY KEY (quote_id, add_on_id)
);

CREATE INDEX IF NOT EXISTS idx_quotes_status ON quotes(status);
CREATE INDEX IF NOT EXISTS idx_quotes_lead_id ON quotes(lead_id);
CREATE INDEX IF NOT EXISTS idx_quotes_charter_at ON quotes(charter_at);
