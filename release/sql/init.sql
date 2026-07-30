CREATE TABLE IF NOT EXISTS yachts (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  home_marina TEXT NOT NULL DEFAULT '',
  rezdy_product_id TEXT NOT NULL DEFAULT '',
  rezdy_booking_url TEXT NOT NULL DEFAULT '',
  amenities JSONB NOT NULL DEFAULT '[]'::jsonb,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS experiences (
  id SERIAL PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('private','wedding','bachelorette','bachelor','corporate','celebration')),
  name TEXT NOT NULL UNIQUE,
  duration_hours NUMERIC(4,1),
  description TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS add_ons (
  id SERIAL PRIMARY KEY,
  category TEXT NOT NULL,
  name TEXT NOT NULL UNIQUE,
  pricing_type TEXT NOT NULL DEFAULT 'flat' CHECK (pricing_type IN ('flat','per_person','per_hour','quote')),
  price NUMERIC(10,2),
  all_charters BOOLEAN NOT NULL DEFAULT TRUE,
  yacht_restrictions JSONB NOT NULL DEFAULT '[]'::jsonb,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS packages (
  id SERIAL PRIMARY KEY,
  experience_id INTEGER NOT NULL REFERENCES experiences(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  base_price NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (base_price >= 0),
  included_guests INTEGER NOT NULL DEFAULT 1 CHECK (included_guests > 0),
  additional_guest_price NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (additional_guest_price >= 0),
  deposit_type TEXT NOT NULL DEFAULT 'percentage' CHECK (deposit_type IN ('percentage','fixed','full')),
  deposit_value NUMERIC(10,2) NOT NULL DEFAULT 25 CHECK (deposit_value >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (experience_id, name)
);

CREATE TABLE IF NOT EXISTS bookings (
  id SERIAL PRIMARY KEY,
  confirmation_code TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT NOT NULL DEFAULT '',
  experience_id INTEGER NOT NULL REFERENCES experiences(id),
  package_id INTEGER REFERENCES packages(id),
  yacht_id INTEGER NOT NULL REFERENCES yachts(id),
  guest_count INTEGER NOT NULL CHECK (guest_count > 0),
  departure_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'inquiry' CHECK (status IN ('inquiry','quote_sent','awaiting_deposit','deposit_paid','confirmed','waivers_pending','ready_to_sail','completed','cancelled','refunded','rescheduled','no_show')),
  subtotal NUMERIC(10,2) NOT NULL DEFAULT 0,
  deposit_due NUMERIC(10,2) NOT NULL DEFAULT 0,
  balance_due NUMERIC(10,2) NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  rezdy_order_number TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS booking_add_ons (
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  add_on_id INTEGER NOT NULL REFERENCES add_ons(id),
  quantity NUMERIC(8,2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price NUMERIC(10,2),
  PRIMARY KEY (booking_id, add_on_id)
);

CREATE TABLE IF NOT EXISTS rezdy_mappings (
  id SERIAL PRIMARY KEY,
  yacht_id INTEGER REFERENCES yachts(id) ON DELETE CASCADE,
  experience_id INTEGER REFERENCES experiences(id) ON DELETE CASCADE,
  rezdy_product_code TEXT NOT NULL DEFAULT '',
  parent_inventory_code TEXT NOT NULL DEFAULT '',
  last_synced_at TIMESTAMPTZ,
  UNIQUE (yacht_id, experience_id)
);

INSERT INTO yachts (name, capacity, amenities) VALUES
('Texas',55,'["Upper deck","Bluetooth audio","Restroom","Bar area","Starlink available","Livestream capable"]'),
('Dos Piratas',48,'["Bluetooth audio","Restroom","Bar area"]'),
('Piratas de Tejas',80,'["Upper deck","Bluetooth audio","Restroom","Bar area"]'),
('Pura Vida',80,'["Upper deck","Bluetooth audio","Restroom","Bar area"]'),
('Última Pirata',28,'["Bluetooth audio","Restroom","Bar area"]'),
('Los Tres Piratas',23,'["Bluetooth audio","Restroom","Bar area"]'),
('4 Piratas',28,'["Bluetooth audio","Restroom","Bar area"]'),
('4.5 Piratas',28,'["Bluetooth audio","Restroom","Bar area"]'),
('Piratas TOO',24,'["Bluetooth audio","Restroom","Bar area"]')
ON CONFLICT (name) DO UPDATE SET capacity=EXCLUDED.capacity;

INSERT INTO experiences (category,name,duration_hours,description) VALUES
('private','Twilight Night Cocktail Cruise',2,'Evening cocktail cruise.'),
('private','Xpu-Ha & Party Cove',3,'Swimming and party-cove charter.'),
('private','InHa Reef Morning Snorkel Cruise',4,'Morning reef and snorkeling charter.'),
('private','InHa Reef Afternoon Snorkel Cruise',4,'Afternoon reef and snorkeling charter.'),
('wedding','Wedding Ceremony Cruise',NULL,'Wedding ceremony cruise package.'),
('wedding','Wedding Reception Cruise',NULL,'Wedding reception cruise package.'),
('wedding','Sunset Wedding Cocktail Cruise',2,'Sunset wedding cocktail experience.'),
('bachelorette','Bachelorette Cruise',NULL,'Customizable bachelorette charter.')
ON CONFLICT (name) DO NOTHING;

INSERT INTO add_ons (category,name,pricing_type,all_charters,yacht_restrictions) VALUES
('Entertainment','DJ','quote',TRUE,'[]'),('Media','Photography','quote',TRUE,'[]'),
('Media','Videography','quote',TRUE,'[]'),('Media','Drone coverage','quote',TRUE,'[]'),
('Media','Content creator','quote',TRUE,'[]'),('Entertainment','Mariachi','quote',TRUE,'[]'),
('Entertainment','Karaoke','quote',TRUE,'[]'),('Entertainment','Live musicians','quote',TRUE,'[]'),
('Transportation','Private transportation','quote',TRUE,'[]'),
('Food & Beverage','Premium bar upgrade','quote',TRUE,'[]'),
('Food & Beverage','Champagne service','quote',TRUE,'[]'),
('Decor','Celebration decorations','quote',TRUE,'[]'),
('Connectivity','Starlink','quote',TRUE,'["Texas"]'),
('Connectivity','Livestream','quote',TRUE,'["Texas"]')
ON CONFLICT (name) DO NOTHING;

INSERT INTO packages (experience_id,name,description,base_price,included_guests,additional_guest_price,deposit_type,deposit_value)
SELECT id,'Standard Charter','Core charter package. Pricing can be updated in the Package Manager.',0,1,0,'percentage',25
FROM experiences
ON CONFLICT (experience_id,name) DO NOTHING;

-- H2OH Command Center foundation
CREATE TABLE IF NOT EXISTS business_rules (
  id SERIAL PRIMARY KEY,
  rule_key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  value_numeric NUMERIC(12,2),
  value_text TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS holiday_rules (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  day INTEGER NOT NULL CHECK (day BETWEEN 1 AND 31),
  markup_percent NUMERIC(6,2) NOT NULL DEFAULT 50 CHECK (markup_percent >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(month, day)
);

CREATE TABLE IF NOT EXISTS payment_methods (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  fee_type TEXT NOT NULL DEFAULT 'percentage' CHECK (fee_type IN ('percentage','fixed')),
  fee_value NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK (fee_value >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sales_tasks (
  id SERIAL PRIMARY KEY,
  booking_id INTEGER REFERENCES bookings(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  task_type TEXT NOT NULL DEFAULT 'follow_up' CHECK (task_type IN ('follow_up','call','email','payment','operations','other')),
  assigned_to TEXT NOT NULL DEFAULT '',
  due_at TIMESTAMPTZ NOT NULL,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','completed','cancelled')),
  notes TEXT NOT NULL DEFAULT '',
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE bookings ADD COLUMN IF NOT EXISTS adults INTEGER NOT NULL DEFAULT 0 CHECK (adults >= 0);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS children_5_plus INTEGER NOT NULL DEFAULT 0 CHECK (children_5_plus >= 0);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS children_under_5 INTEGER NOT NULL DEFAULT 0 CHECK (children_under_5 >= 0);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_method_id INTEGER REFERENCES payment_methods(id);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS holiday_markup NUMERIC(10,2) NOT NULL DEFAULT 0;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS marina_fee NUMERIC(10,2) NOT NULL DEFAULT 0;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS processing_fee NUMERIC(10,2) NOT NULL DEFAULT 0;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS add_on_total NUMERIC(10,2) NOT NULL DEFAULT 0;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS pricing_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb;

INSERT INTO business_rules(rule_key,label,value_numeric,description) VALUES
('marina_fee_per_guest','Marina fee per guest age 5+',20,'Applied to adults and children age five or older.'),
('default_follow_up_hours','Default inquiry follow-up hours',24,'Creates a sales follow-up task after a new inquiry.')
ON CONFLICT (rule_key) DO NOTHING;

INSERT INTO holiday_rules(name,month,day,markup_percent) VALUES
('Christmas Eve',12,24,50),
('Christmas Day',12,25,50),
('New Year''s Eve',12,31,50),
('New Year''s Day',1,1,50)
ON CONFLICT DO NOTHING;

INSERT INTO payment_methods(name,fee_type,fee_value) VALUES
('Credit Card','percentage',3.5),
('PayPal','percentage',3.5),
('Zelle','percentage',0),
('Cash','percentage',0)
ON CONFLICT (name) DO NOTHING;

-- Sprint 2: Sales CRM
CREATE TABLE IF NOT EXISTS leads (
  id SERIAL PRIMARY KEY,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL DEFAULT '',
  customer_phone TEXT NOT NULL DEFAULT '',
  event_type TEXT NOT NULL DEFAULT 'private_charter',
  requested_date DATE,
  guest_count INTEGER CHECK (guest_count IS NULL OR guest_count > 0),
  source TEXT NOT NULL DEFAULT 'website',
  assigned_to TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','qualified','quote_sent','follow_up','deposit_pending','won','lost')),
  estimated_value NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (estimated_value >= 0),
  lost_reason TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS activity_events (
  id SERIAL PRIMARY KEY,
  lead_id INTEGER REFERENCES leads(id) ON DELETE CASCADE,
  booking_id INTEGER REFERENCES bookings(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL DEFAULT 'note' CHECK (event_type IN ('inquiry','note','call','email','status_change','quote','payment','task','booking')),
  title TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  actor TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE sales_tasks ADD COLUMN IF NOT EXISTS lead_id INTEGER REFERENCES leads(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
CREATE INDEX IF NOT EXISTS idx_leads_assigned_to ON leads(assigned_to);
CREATE INDEX IF NOT EXISTS idx_sales_tasks_due ON sales_tasks(status,due_at);
CREATE INDEX IF NOT EXISTS idx_activity_events_created ON activity_events(created_at DESC);
