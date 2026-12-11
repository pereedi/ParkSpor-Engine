# ParkSpot Backend — Deployment Guide & Environment Variable Checklist

This document covers deploying the **ParkSpot** NestJS API (`apps/api`) and **Supabase (Postgres + PostGIS, Auth, Storage, Realtime)** to production (e.g., Render, Railway, Fly.io, AWS, or a Linux/Windows VM with PM2) — without requiring Docker.

---

## 1. Supabase Production Setup

1. **Create a Supabase Project** in your target region.
2. **Apply SQL Migrations** (in order):
   - Link the Supabase CLI to your project and push migrations:
     ```bash
     npx supabase link --project-ref <your-project-ref>
     npx supabase db push
     ```
   - Or execute the three migration files sequentially in the Supabase SQL Editor:
     1. `supabase/migrations/20261202000100_enable_postgis_and_core_schema.sql`
     2. `supabase/migrations/20261202000200_rls_policies_and_realtime.sql`
     3. `supabase/migrations/20261202000300_occupancy_ingest_idempotency.sql`
3. **Seed Initial Lagos & Ogun State Lots** (optional in staging/initial launch):
   - Run `supabase/seed.sql` in the Supabase SQL Editor (update or remove sample test emails before running in production).
4. **Verify Supabase Realtime & Storage**:
   - Confirm `public.lot_levels` is enabled under **Database → Publications → `supabase_realtime`**.
   - Confirm the public bucket `lot-photos` exists under **Storage**.
5. **Configure Supabase Auth Providers**:
   - Enable **Email** and **Google OAuth** in **Authentication → Providers**.
   - Add your React web domain and Flutter mobile deep-link redirect URLs (`parkspot://auth-callback`) to **Authentication → URL Configuration**.

---

## 2. Building & Running the NestJS API in Production

```bash
# 1. Install dependencies from monorepo root
npm ci

# 2. Compile TypeScript API to apps/api/dist
npm run build:api

# 3. Start production server
NODE_ENV=production npm run start:api
```

### Webhook Endpoints to Register
- **Paystack Dashboard → Settings → API Keys & Webhooks**:
  - Webhook URL: `https://<your-api-domain>/webhooks/paystack`
- **Espees Developer Console** (`https://developers.espees.org/`):
  - Configure `ESPEES_SUCCESS_URL` and `ESPEES_FAIL_URL` to your frontend checkout verification screen, which then calls `GET /payments/:id?verify=true` (and/or point push notifications to `https://<your-api-domain>/webhooks/espees`).

---

## 3. Complete Environment Variable Checklist

Verify every applicable variable below before going live. Never commit real secrets to Git.

| Variable | Required | Default | Purpose |
| :--- | :---: | :--- | :--- |
| `NODE_ENV` | Yes | `development` | Set to `production` in live environments (`development \| production \| test`). |
| `PORT` | Yes | `3000` | HTTP port bound by NestJS. |
| `LOG_LEVEL` | No | `debug` | Set to `info` or `warn` in production (`error \| warn \| info \| debug \| verbose`). |
| `CORS_ORIGINS` | Yes | `http://localhost:5173,...` | Comma-separated allowlist of React web & mobile WebView origins (native Flutter HTTP requests without `Origin` are allowed automatically). |
| `DATABASE_URL` | Yes | Local `54322` URL | Direct/Session Postgres connection string with PostGIS enabled. |
| `DATABASE_SSL` | Yes (Prod) | `false` | Set to `true` when connecting to Supabase Cloud / managed Postgres over TLS. |
| `DATABASE_POOL_MAX` | No | `10` | Max concurrent connections in the `pg` pool. |
| `SUPABASE_URL` | Yes | `http://127.0.0.1:54321` | Supabase project URL (`https://<project-ref>.supabase.co`). |
| `SUPABASE_ANON_KEY` | Yes | — | Supabase public `anon` key (used for standard Auth flows). |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | — | Supabase `service_role` secret key (server-only: Storage uploads & admin account linking). |
| `SUPABASE_JWT_SECRET` | Yes | — | Supabase project JWT secret (HS256 token verification in `SupabaseJwtGuard`). |
| `SUPABASE_STORAGE_BUCKET` | No | `lot-photos` | Storage bucket name for parking lot photo uploads. |
| `KINGSCHAT_ENABLED` | No | `false` | Keep `false` while KingsChat login shows **Coming Soon**; set `true` once KingsChat OAuth credentials and docs are wired. |
| `KINGSCHAT_CLIENT_ID` | When KC on | — | KingsChat OAuth Client ID. |
| `KINGSCHAT_CLIENT_SECRET` | When KC on | — | KingsChat OAuth Client Secret. |
| `KINGSCHAT_REDIRECT_URL` | When KC on | — | Registered OAuth callback URL (`https://<api-domain>/auth/kingschat/callback`). |
| `KINGSCHAT_API_KEY` | When KC on | — | KingsChat developer `api-key` header value. |
| `ROUTING_PROVIDER` | No | `openrouteservice` | Walking route provider (`openrouteservice` or `mapbox`). Falls back to straight-line (`isApproximate: true`) if unconfigured or unreachable. |
| `OPENROUTESERVICE_API_KEY` | Conditional | — | Required when `ROUTING_PROVIDER=openrouteservice`. |
| `MAPBOX_ACCESS_TOKEN` | Conditional | — | Required when `ROUTING_PROVIDER=mapbox` or `GEOCODING_PROVIDER=mapbox`. |
| `ROUTING_CACHE_TTL_SECONDS` | No | `900` | In-memory TTL (seconds) for cached walking route results. |
| `GEOCODING_PROVIDER` | No | `mapbox` | Forward geocoding provider (`mapbox`). |
| `BOOKING_HOLD_MINUTES` | No | `10` | Minutes a `pending_payment` booking holds a spot before the background expiry cron releases it. |
| `PAYSTACK_SECRET_KEY` | Yes (NGN) | — | Paystack secret key (`sk_live_...` / `sk_test_...`) for NGN checkout & `x-paystack-signature` HMAC-SHA512 verification. |
| `PAYSTACK_PUBLIC_KEY` | No | — | Paystack public key (`pk_live_...` / `pk_test_...`). |
| `PAYSTACK_CALLBACK_URL` | No | — | Frontend URL Paystack redirects to after checkout. |
| `ESPEES_ENABLED` | No | `true` | Enables Espees (`ESP`) checkout option. |
| `ESPEES_API_URL` | Yes (ESP) | `https://api.espees.org` | Espees Merchant Web API v2 base URL. |
| `ESPEES_PORTAL_URL` | Yes (ESP) | `https://payment.espees.org/pay` | Espees customer payment portal base URL. |
| `ESPEES_API_KEY` | Yes (ESP) | — | Espees developer console `x-api-key` token. |
| `ESPEES_MERCHANT_WALLET` | Yes (ESP) | — | Merchant Espees wallet address (`0x...`) receiving ESP payments. |
| `ESPEES_SUCCESS_URL` | Yes (ESP) | — | Redirect URL after successful Espees portal payment. |
| `ESPEES_FAIL_URL` | Yes (ESP) | — | Redirect URL after failed/cancelled Espees portal payment. |
| `ESPEES_WEBHOOK_SECRET` | No | — | Optional HMAC-SHA256 secret if Espees push webhook signing is configured (server-side `/v2/payment/confirm/` is always enforced regardless). |

---

## 4. Production Readiness Verification

1. `GET /health` returns HTTP `200` with `"status": "ok"` and `"database": { "connected": true }`.
2. `GET /auth/providers` shows `"email"`, `"google"`, and `"kingschat": { "status": "coming_soon" }`.
3. `GET /lots/nearest?lat=6.4281&lng=3.4219&radius=5000` returns active Lagos lots with dual NGN/Espees pricing.
4. `POST /webhooks/paystack` rejects unsigned requests with HTTP `401`.
