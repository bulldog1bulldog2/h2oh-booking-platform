# Sprint 2 — Sales CRM

## Added

- Leads and opportunities pipeline
- Lead assignment, source, requested date, guest count, estimated value, and lost reason
- Automatic 24-hour follow-up task for each new lead
- Lead-linked sales tasks
- Activity timeline records for inquiry creation and status changes
- Dashboard KPIs for monthly revenue, today's charters, open leads, due tasks, and overdue follow-ups
- Dashboard panels for today's charters, sales pipeline, tasks requiring attention, and recent activity

## Database update

Run `psql "$DATABASE_URL" -f sql/init.sql` before restarting the app.

## Validation

- `npm test` — 5 tests passing
- `npm run check` — server and browser JavaScript syntax passing
