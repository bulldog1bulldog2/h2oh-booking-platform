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
  operational_status TEXT NOT NULL DEFAULT 'available' CHECK (operational_status IN ('available','on_charter','cleaning','maintenance','out_of_service')),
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
