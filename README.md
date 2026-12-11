# ParkSpot

Backend platform for **ParkSpot** — aerial parking discovery, live multi-level availability, walking-distance ranking, timed spot reservations, and dual-currency (**NGN** via Paystack & **Espees**) checkout serving both **React Web** and **Flutter Mobile** clients.

---

## Monorepo Structure

```text
ParkSpot-project/
├── apps/
│   └── api/                  # NestJS + TypeScript backend API (pg / PostGIS, Swagger /docs)
├── packages/                 # Shared workspace packages (reserved for web/mobile/api shared types)
├── supabase/
│   ├── config.toml           # Supabase CLI project configuration
│   ├── migrations/           # PostGIS schema, GiST indexes, RLS, Realtime & idempotency migrations
│   └── seed.sql              # 15 sample parking lots & multi-level garages across Lagos & Ogun State
├── docs/
│   ├── API.md                # Complete endpoint & Realtime subscription reference
│   └── DEPLOYMENT.md         # Production deployment notes & full env variable checklist
├── .env.example              # Documented environment variables template (zero secrets)
└── package.json              # npm workspaces root scripts
```

---

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

*(Note: On Windows PowerShell where script execution policy blocks `npm.ps1`, use `npm.cmd`.)*

### 2. Configure Environment Variables

Copy `.env.example` to `.env` at the repository root and populate your Supabase, routing, Paystack, and Espees values:

```powershell
Copy-Item .env.example .env
```

See [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) for the complete checklist of every environment variable.

### 3. Apply Database Migrations & Seed Data

Using a Supabase Cloud project (or local Supabase CLI):

```bash
# Push migrations to linked Supabase project
npx supabase db push

# Or reset local Supabase database and apply migrations + Lagos/Ogun seed.sql
npm run db:reset
```

### 4. Run the NestJS API

```bash
# Development mode (watch)
npm run dev:api

# Production build & start
npm run build:api
npm run start:api
```

Live URLs when running locally:
- **Health Check**: `http://localhost:3000/health`
- **Swagger UI**: `http://localhost:3000/docs`
- **Endpoint Reference**: [docs/API.md](./docs/API.md)

---

## Running Tests

```bash
# Unit tests (config, CORS, PostGIS schema/seed, auth/linking, routing, pricing, ranking, occupancy, payments, CSV import, reviews)
npm test

# End-to-end HTTP integration tests (health, auth/roles, nearest/bounds/advice/coverage, levels/reports/ingest, bookings/Paystack/Espees webhooks, owner/admin, reviews/saved-places)
npm run test:e2e
```
