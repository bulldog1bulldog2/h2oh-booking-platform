CREATE TABLE IF NOT EXISTS sales_tasks (
  id SERIAL PRIMARY KEY,
  booking_id INTEGER REFERENCES bookings(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  task_type TEXT NOT NULL DEFAULT 'follow_up'
    CHECK (task_type IN ('follow_up','call','email','payment','operations','other')),
  assigned_to TEXT NOT NULL DEFAULT '',
  due_at TIMESTAMPTZ NOT NULL,
  priority TEXT NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low','normal','high','urgent')),
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open','completed','cancelled')),
  notes TEXT NOT NULL DEFAULT '',
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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
  status TEXT NOT NULL DEFAULT 'new'
    CHECK (status IN (
      'new',
      'contacted',
      'qualified',
      'quote_sent',
      'follow_up',
      'deposit_pending',
      'won',
      'lost'
    )),
  estimated_value NUMERIC(12,2) NOT NULL DEFAULT 0
    CHECK (estimated_value >= 0),
  lost_reason TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS activity_events (
  id SERIAL PRIMARY KEY,
  lead_id INTEGER REFERENCES leads(id) ON DELETE CASCADE,
  booking_id INTEGER REFERENCES bookings(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL DEFAULT 'note'
    CHECK (event_type IN (
      'inquiry',
      'note',
      'call',
      'email',
      'status_change',
      'quote',
      'payment',
      'task',
      'booking'
    )),
  title TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  actor TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE sales_tasks
  ADD COLUMN IF NOT EXISTS lead_id INTEGER
  REFERENCES leads(id) ON DELETE CASCADE;
