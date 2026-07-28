# H2OH Sun Cruises Booking Platform

A single clean codebase for managing yachts, experiences, packages, add-ons, customers, bookings, pricing, and Rezdy mappings.

## Included in this release

- Administrator login and protected API routes
- Operations dashboard
- Fleet CRUD and legal-capacity filtering
- Experience CRUD
- Package CRUD with included guests, extra-guest pricing, and configurable deposits
- Universal add-on catalog with yacht restrictions
- Customer-linked booking records and booking status pipeline
- PostgreSQL schema seeded with the nine-yacht H2OH fleet
- Docker Compose for local PostgreSQL
- Render Blueprint configuration
- Automated booking-pricing and capacity tests

## Run locally

Requirements: Node.js 20+ and Docker Desktop.

```bash
cp .env.example .env
docker compose up -d
npm install
npm test
npm run dev
```

Open `http://localhost:8787`.

Default development login values come from `.env`. Change the password before deployment.

## Environment variables

```env
DATABASE_URL=postgres://h2oh:h2oh@localhost:5432/h2oh_booking
SESSION_SECRET=replace-with-a-long-random-secret
ADMIN_EMAIL=mack@h2ohcruises.com
ADMIN_PASSWORD=replace-this-password
REZDY_API_KEY=
```

## Deploy to Render

1. Push the contents of this folder to the root of the GitHub repository.
2. In Render, create a new Blueprint and select the repository.
3. Render reads `render.yaml` and creates the web service and PostgreSQL database.
4. Set `ADMIN_PASSWORD` in Render before the first login.
5. Run `sql/init.sql` against the Render database once to create and seed tables.

## Repository rule

Keep only this one application at the repository root. Do not upload future release folders inside it. Future work should replace or modify these files in normal Git commits.
