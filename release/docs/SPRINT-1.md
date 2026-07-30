# H2OH Command Center — Sprint 1

## Included

- H2OH Command Center branding
- Configurable business rules
- $20 marina fee for each guest age five or older
- Christmas Eve, Christmas Day, New Year's Eve, and New Year's Day holiday rules
- 50% default holiday markup
- Credit Card and PayPal 3.5% fees
- Zelle and Cash 0% fees
- Reusable pricing engine
- Live pricing preview while creating a booking
- Permanent JSON pricing snapshot on each booking
- Adults, children age 5+, and children under 5 guest breakdown
- Follow-ups and task center
- Automatic follow-up task for each new inquiry
- Dashboard task counts

## Upgrade

Back up the current project and database first. Copy this release over the existing local release folder, then run:

```bash
cd /Users/mackjones/h2oh-booking-platform/release
npm install
psql "$DATABASE_URL" -f sql/init.sql
npm test
npm start
```

The SQL file is designed to be rerunnable. It adds missing tables and columns without deleting existing booking records.
