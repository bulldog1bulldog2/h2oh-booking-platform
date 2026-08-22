-- Command Center 2.0: separate reusable package definitions from yacht-specific sellable pricing.

CREATE TABLE IF NOT EXISTS yacht_package_pricing (
  id SERIAL PRIMARY KEY,
  package_id INTEGER NOT NULL REFERENCES packages(id) ON DELETE CASCADE,
  yacht_id INTEGER NOT NULL REFERENCES yachts(id) ON DELETE CASCADE,
  base_price NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (base_price >= 0),
  included_guests INTEGER NOT NULL DEFAULT 1 CHECK (included_guests > 0),
  additional_guest_price NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (additional_guest_price >= 0),
  additional_hour_price NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (additional_hour_price >= 0),
  deposit_type TEXT NOT NULL DEFAULT 'percentage' CHECK (deposit_type IN ('percentage','fixed','full')),
  deposit_value NUMERIC(10,2) NOT NULL DEFAULT 50 CHECK (deposit_value >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (package_id, yacht_id)
);

CREATE INDEX IF NOT EXISTS idx_yacht_package_pricing_package
  ON yacht_package_pricing(package_id);

CREATE INDEX IF NOT EXISTS idx_yacht_package_pricing_yacht
  ON yacht_package_pricing(yacht_id);
