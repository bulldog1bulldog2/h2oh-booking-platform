-- Performance indexes for the Sales CRM dashboard and task queue.
CREATE INDEX IF NOT EXISTS idx_bookings_departure_status
  ON bookings (departure_at, status);

CREATE INDEX IF NOT EXISTS idx_leads_status_assigned
  ON leads (status, assigned_to);

CREATE INDEX IF NOT EXISTS idx_sales_tasks_status_due
  ON sales_tasks (status, due_at);

CREATE INDEX IF NOT EXISTS idx_activity_events_created
  ON activity_events (created_at DESC);
