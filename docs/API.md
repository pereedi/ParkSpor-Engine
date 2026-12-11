# ParkSpot API Documentation

Unified REST API serving the **ParkSpot React Web App** and **Flutter Mobile App**.

- **Base URL (Local)**: `http://localhost:3000`
- **Interactive Swagger Docs**: `http://localhost:3000/docs`

---

## 1. Authentication & Security Schemes

| Scheme | Header | Description |
| :--- | :--- | :--- |
| **Supabase JWT** | `Authorization: Bearer <access_token>` | Unified JWT issued by Supabase Auth (Email, Google, and KingsChat once enabled). Verified by `SupabaseJwtGuard`; user role (`driver \| owner \| admin`) is enforced by `RolesGuard`. |
| **Per-Lot Sensor Key** | `X-Lot-Api-Key: pk_lot_<secret>` | Per-lot API key for `POST /ingest/occupancy`. Only the SHA-256 digest is stored in `parking_lots.api_key_hash`. |
| **Paystack Webhook HMAC** | `x-paystack-signature: <hmac_sha512>` | HMAC-SHA512 signature computed over raw request bytes using `PAYSTACK_SECRET_KEY`. |

---

## 2. Standard Error Format

All validation, authentication, authorization, not-found, rate-limit, and server errors return a consistent JSON envelope from `AllExceptionsFilter`:

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": [
    "lat must be a latitude string or number"
  ],
  "path": "/lots/nearest?lat=999&lng=3.42",
  "timestamp": "2026-12-02T14:00:00.000Z",
  "requestId": "6f2b9d44-1e8c-4b90-883a-2d4f0190c111"
}
```

Every HTTP response also includes an `X-Request-Id` header for log correlation.

---

## 3. Complete Endpoint Reference

### Health

| Method | Path | Auth | Note |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Returns service readiness (`ok \| degraded`), uptime, environment, and PostgreSQL/PostGIS pool ping latency. |

### Auth (`/auth`)

| Method | Path | Auth | Note |
| :--- | :--- | :--- | :--- |
| `GET` | `/auth/providers` | Public | Lists active sign-in providers (`email`, `google`) and returns `status: "coming_soon"` for `kingschat` while `KINGSCHAT_ENABLED=false`. |
| `POST` | `/auth/signup` | Public | Registers a user via Supabase Auth (`email`, `password`, `displayName?`, `phone?`, `preferredCurrency?`), provisions `profiles`, and links `identities`. |
| `POST` | `/auth/login` | Public | Signs in with email & password via Supabase Auth and returns `accessToken`, `refreshToken`, and `user` profile. |
| `POST` | `/auth/google` | Public | Generates a Supabase Google OAuth redirect URL (`redirectTo`) for web or mobile deep links. |
| `POST` | `/auth/refresh` | Public | Exchanges a Supabase `refreshToken` for a fresh JWT session. |
| `POST` | `/auth/kingschat/callback` | Public | Exchanges a KingsChat OAuth `code` for a unified Supabase session, falling back to KingsChat user ID if `username` is absent and matching verified emails. Returns `501 Coming Soon` while `KINGSCHAT_ENABLED=false`. |
| `GET` | `/auth/me` | Bearer JWT | Returns the authenticated user's profile (`role`, `preferredCurrency`) and all linked rows in `identities`. |
| `PATCH` | `/auth/me` | Bearer JWT | Updates the caller's `displayName`, `phone`, or `preferredCurrency` (`NGN \| ESP`). |

### Core Lot Discovery (`/lots` & Discovery)

| Method | Path | Auth | Note |
| :--- | :--- | :--- | :--- |
| `GET` | `/lots/nearest` | Public | Query `?lat&lng&radius=3000&limit=20&type&evOnly&coveredOnly`. Uses PostGIS `ST_DWithin` + GiST `<->` ordering on active lots; returns straight-line meters, walking route for top 5 lots (cached, approximate fallback), availability badge (`available \| filling_up \| full`), EV/covered flags (`hasEvChargers`, `evPowerKw`, `isCovered`), and NGN + Espees prices. |
| `GET` | `/lots/in-bounds` | Public | Query `?north&south&east&west&limit=100&type&evOnly&coveredOnly`. Loads active lots inside aerial map viewport bounds (`ST_MakeEnvelope`) with GeoJSON boundary polygons. |
| `GET` | `/lots/:id` | Public | Returns full lot details: `levels`, dual-currency `prices`, `features`, `photos`, EV/covered flags, and `ratingSummary`. |
| `GET` | `/lots/:id/bays` | Public | Lists optional individual parking bays (`EV-01`, `A-04`, EV power kW, `available \| occupied \| reserved`) and Supabase Realtime filter (`public.lot_bays`, `lot_id=eq.<id>`). |
| `GET` | `/lots/:id/walk-route` | Public | Query `?destLat&destLng&reverse=false`. Returns walking `polyline` and turn-by-turn `steps[]` between lot entrance and destination (`reverse=true` for *"Find My Car"*), with straight-line fallback (`isApproximate: true`). |
| `GET` | `/lots/:id/pricing` | Public | Returns all lot plans (`hourly \| daily \| monthly`) in both `NGN` and `ESP`, plus an optional reservation quote when `?startsAt&endsAt&spotsCount` are provided. |
| `GET` | `/advice` | Public | Query `?lat&lng&destLat&destLng&radius=3000`. Routes top 5 candidate lots to destination and ranks the **top 3** by walking time (45%), hourly price (30%), and availability (25%) with a short human-readable `reason` for each. |
| `GET` | `/geocode` | Public | Query `?q&limit=5`. Forward-geocodes addresses/landmarks via `GeocodingProvider` with TTL caching. |
| `GET` | `/coverage` | Public | Query `?lat&lng&radius=15000`. Checks whether active parking lots exist near the user's location and reports the nearest covered city. |
| `POST` | `/coverage/notify` | Public | Stores a city launch notification request (`emailOrUser`, `city`, `countryCode`, `lat?`, `lng?`) in `coverage_requests`. |

### Multi-Level Realtime, Crowd Reports & Sensor Ingestion

| Method | Path | Auth | Note |
| :--- | :--- | :--- | :--- |
| `GET` | `/lots/:id/levels` | Public | Returns floor-by-floor `capacity`, `spotsFree`, `availabilityStatus`, recent 30-min crowd signal summary, and Supabase Realtime subscription filter (`lot_id=eq.<id>`). |
| `POST` | `/lots/:id/levels` | Owner / Admin | Creates or upserts a floor level (`name`, `capacity`, `spotsFree`) on an owned garage and syncs lot rollup. |
| `PATCH` | `/lots/:id/levels/:levelId` | Owner / Admin | Updates `spotsFree` (and optional `capacity`) for a floor level; changes broadcast live over Supabase Realtime (`public.lot_levels`). |
| `POST` | `/lots/:id/api-key/rotate` | Owner / Admin | Generates a new `pk_lot_*` sensor/staff API key, stores only its SHA-256 hash in `parking_lots.api_key_hash`, and returns plaintext once. |
| `POST` | `/lots/:id/reports` | Bearer JWT | Rate-limited (`5/min` + per-lot cooldown) crowdsourced report (`found_spot \| spots_available \| lot_full`). Used strictly as a secondary signal, never overwriting verified `spots_free`. |
| `POST` | `/ingest/occupancy` | `X-Lot-Api-Key` | Idempotent (`idempotencyKey`) sensor or staff occupancy update (`spotsFree` or `levels[]`) verified in constant time against hashed per-lot API key. |

#### Subscribing to Live Level Updates (Web & Flutter)
`public.lot_levels` has `REPLICA IDENTITY FULL` and is published to `supabase_realtime`. Subscribe with:
- **Schema**: `public`
- **Table**: `lot_levels`
- **Filter**: `lot_id=eq.<LOT_UUID>`

### Reservations & Dual-Currency Payments

| Method | Path | Auth | Note |
| :--- | :--- | :--- | :--- |
| `POST` | `/bookings` | Bearer JWT | Holds `spotsCount` (and optional `bayId`, `vehicleId`) atomically (`FOR UPDATE`), creates a `pending_payment` booking with `hold_expires_at` (`BOOKING_HOLD_MINUTES`), and computes `totalNgn` + `totalEspees`. `qrToken` remains `null` until verified payment. |
| `GET` | `/bookings/me` | Bearer JWT | Lists the authenticated driver's bookings ordered newest-first (including `bayLabel`, `vehicleNickname`, `vehiclePlate`). |
| `POST` | `/bookings/:id/cancel` | Bearer JWT | Cancels the caller's `pending_payment` or `confirmed` booking and releases held spots and bay back to the level/lot. |
| `POST` | `/bookings/:id/extend` | Bearer JWT | Initiates a paid extension (`extraHours: 1..12`, `currency: NGN \| ESP`) on a `confirmed` booking; `ends_at` updates only after verified Paystack/Espees payment. |
| `POST` | `/bookings/:id/complete` | Bearer JWT | Marks the caller's `confirmed` booking as `completed` and releases reserved spots and optional bay. |
| `POST` | `/payments/initiate` | Bearer JWT | Initiates checkout in `NGN` (**Paystack**) or `ESP` (**Espees Merchant Web API v2** `/v2/payment/product`) and returns `authorizationUrl` + `providerReference`. |
| `GET` | `/payments/:id` | Bearer JWT | Returns payment and booking confirmation status (`qrToken`). Pass `?verify=true` to trigger server-side gateway verification (`/transaction/verify/:ref` or `/v2/payment/confirm/`). Never confirms from client redirects alone. |
| `POST` | `/webhooks/paystack` | Paystack HMAC | Verifies `x-paystack-signature` HMAC-SHA512 over raw body, stores `raw_payload`, idempotently confirms booking, and issues `qr_token` (`pk_qr_*`). |
| `POST` | `/webhooks/espees` | Server Confirm | Extracts `payment_ref`, performs authoritative server-side `POST /v2/payment/confirm/` check against Espees, stores `raw_payload`, and idempotently confirms booking. |

*Background Jobs*:
- **Hold Expiry Job** (`EVERY_MINUTE`): Expires overdue `pending_payment` holds and releases held spots.
- **Daily Reconciliation Job** (`EVERY_DAY_AT_MIDNIGHT`): Verifies stale pending payments against live gateways and flags payment/booking mismatches in `payments.reconciliation_flag`.

### Owner Dashboard (`/owner`)

| Method | Path | Auth | Note |
| :--- | :--- | :--- | :--- |
| `GET` | `/owner/lots` | Owner / Admin | Lists all parking lots owned by the caller (`pending`, `active`, `rejected`). |
| `POST` | `/owner/lots` | Owner / Admin | Submits a new lot in `pending` status with PostGIS entrance `(lng, lat)`, optional closed GeoJSON `areaPolygon`, levels, and prices. |
| `PATCH` | `/owner/lots/:id` | Owner / Admin | Updates lot metadata, entrance coordinates, GeoJSON boundary polygon, hours, or `features`. |
| `PUT` | `/owner/lots/:id/prices` | Owner / Admin | Upserts `hourly`, `daily`, and/or `monthly` NGN prices with optional Espees overrides. |
| `POST` | `/owner/lots/:id/photos` | Owner / Admin | Multipart `file` upload (`jpeg \| png \| webp`, max 5 MB) to Supabase Storage (`lot-photos` bucket), appending public URL to `parking_lots.photos`. |
| `GET` | `/owner/stats` | Owner / Admin | Returns portfolio occupancy rate, booking counts, verified earnings by currency (`NGN` & `ESP`), and average stay duration. |
| `GET` | `/owner/bookings` | Owner / Admin | Lists reservations across all lots owned by caller (`?lotId&status`). |

### Admin Moderation, CSV Bulk Import & Settings (`/admin`)

| Method | Path | Auth | Note |
| :--- | :--- | :--- | :--- |
| `GET` | `/admin/lots` | Admin | Lists lots across the platform with optional `?status=pending\|active\|rejected` filter. |
| `POST` | `/admin/lots/:id/approve` | Admin | Approves a lot (`status = 'active'`, `verified_at = now()`). |
| `POST` | `/admin/lots/:id/reject` | Admin | Rejects a lot (`status = 'rejected'`) with optional moderation reason. |
| `PATCH` | `/admin/lots/:id/status` | Admin | Updates lot status (`active \| rejected`). |
| `POST` | `/admin/lots/import/preview` | Admin | Validate-then-confirm step 1: parses CSV (`file` upload or `{ csv }`), returns row validation errors and **same-name duplicates within 50 m** (both intra-CSV and via PostGIS `ST_DWithin`). Writes nothing to DB. |
| `POST` | `/admin/lots/import/confirm` | Admin | Validate-then-confirm step 2: re-validates CSV and inserts all valid unique lots + prices in **one atomic database transaction** (`skipDuplicates` optional). |
| `GET` | `/admin/settings/espees-rate` | Admin | Reads current `app_settings.espees_per_ngn` conversion rate. |
| `PUT` | `/admin/settings/espees-rate` | Admin | Updates `app_settings.espees_per_ngn` conversion rate. |

### Reviews & Saved Places

| Method | Path | Auth | Note |
| :--- | :--- | :--- | :--- |
| `GET` | `/lots/:id/reviews` | Public | Paginated reviews (`?limit&offset`) and `ratingSummary` for an active lot. |
| `POST` | `/lots/:id/reviews` | Bearer JWT | Submits a `1–5` star review + comment. Enforces **one review per user per lot** (`409 Conflict` on duplicate). |
| `PATCH` | `/reviews/:id` | Bearer JWT | Updates caller's own review (or Admin). |
| `DELETE` | `/reviews/:id` | Bearer JWT | Deletes caller's own review (or Admin). |
| `GET` | `/saved-places` | Bearer JWT | Lists caller's saved places (`label`, `{ lat, lng }`). |
| `GET` | `/saved-places/:id` | Bearer JWT | Fetches a single saved place owned by caller. |
| `POST` | `/saved-places` | Bearer JWT | Creates a saved place stored as PostGIS `geography(Point, 4326)`. |
| `PATCH` | `/saved-places/:id` | Bearer JWT | Updates label and/or coordinates (`lat` + `lng`) on caller's saved place. |
| `DELETE` | `/saved-places/:id` | Bearer JWT | Deletes caller's saved place. |

### Vehicles (`/vehicles`)

| Method | Path | Auth | Note |
| :--- | :--- | :--- | :--- |
| `GET` | `/vehicles` | Bearer JWT | Lists all saved vehicles belonging to the authenticated driver (default vehicle first). |
| `POST` | `/vehicles` | Bearer JWT | Registers a vehicle (`nickname`, `plateNumber`, `vehicleType: ev \| sedan \| suv \| motorcycle \| van`, `isDefault?`). |
| `PATCH` | `/vehicles/:id` | Bearer JWT | Updates vehicle details or sets it as the driver's default vehicle. |
| `DELETE` | `/vehicles/:id` | Bearer JWT | Deletes caller's saved vehicle. |
