# ParkSpot Mobile App Plan (Flutter — `/mobile`)

This plan defines how to build the **ParkSpot Flutter Driver App** in `/mobile` connected to the single shared NestJS + Supabase/PostGIS backend (`apps/api` + `supabase/migrations`, documented in [docs/API.md](./API.md)), using the uploaded onboarding screens and `mobile/reference/prototype_main.dart` as the visual and UX guide.

**Core Principles**
- **One backend, zero mock data:** Every lot, floor level, price (NGN & Espees), route, booking, payment, QR pass, review, saved place, and vehicle comes from the live NestJS API and Supabase Realtime.
- **No client-side confirmation or simulated hardware:** Bookings confirm only after server-side Paystack/Espees verification (`GET /payments/:id?verify=true` or webhook); the pass screen shows the real `qrToken` (`qr_flutter`) and live booking status instead of a fake gate button.
- **No secrets in the app:** Only `API_BASE_URL`, `SUPABASE_URL`, and `SUPABASE_ANON_KEY` (plus optional public map tile token) are passed via `--dart-define` / `.env`.

---

## 1. Prototype Model → Database Table & API Endpoint Mapping

| Prototype Model (`prototype_main.dart`) | Database Table(s) | Existing API Endpoint(s) | Status & Alignment Notes |
| :--- | :--- | :--- | :--- |
| **`ParkingZone`** | `public.parking_lots`, `public.lot_levels`, `public.lot_prices`, `public.reviews` | `GET /lots/nearest`, `GET /lots/in-bounds`, `GET /lots/:id`, `GET /advice`, `GET /lots/:id/pricing` | **Partial.** Core spatial search, polygons, availability status (`available \| filling_up \| full`), and dual-currency NGN/Espees prices exist. Missing query filters (`type`, `evOnly`, `coveredOnly`), `'driveway'` lot type, and structured EV/covered fields. |
| **`ParkingBay`** | `public.lot_levels` *(existing)* + `public.lot_bays` *(proposed optional)* | `GET /lots/:id/levels` + Supabase Realtime (`lot_levels`) | **Gap (optional bays).** Backend tracks floor-level free spots (`Level 1, 2, 3`), not individual bay IDs (`EV-01`, `A-04`). Adding an optional `lot_bays` table + `GET /lots/:id/bays` supports bay picking where configured, falling back to floor-level selection otherwise. |
| **`Destination`** | `public.saved_places` + geocoding | `GET /geocode?q`, `GET /saved-places`, `POST /saved-places`, `PATCH /saved-places/:id`, `DELETE /saved-places/:id`, `GET /coverage`, `POST /coverage/notify` | **Ready.** Mobile uses GPS (`geolocator`), live address search (`GET /geocode`), map pin drop, and authenticated `saved_places` instead of hardcoded destinations. |
| **`WalkStep`** | Computed via `RoutingProvider` (OpenRouteService / Mapbox) | Summary only inside `GET /lots/nearest` and `GET /advice` (`distanceMeters`, `durationSeconds`, `isApproximate`) | **Gap.** No endpoint returns turn-by-turn walking `steps[]` or route `polyline` coordinates (nor reverse *"Find My Car"* direction). |
| **`Reservation`** | `public.bookings`, `public.payments` | `POST /bookings`, `GET /bookings/me`, `POST /bookings/:id/cancel`, `POST /payments/initiate`, `GET /payments/:id?verify=true` | **Partial.** Hold creation, Paystack (NGN) & Espees (ESP) checkout, server-side verification, cancellation, and `qr_token` exist. Missing `vehicle_id` (and optional `bay_id`), **extend** booking, and **complete/exit** booking endpoints. |
| **`Vehicle`** | *None yet* (`public.vehicles` needed) | *None yet* | **Missing.** Prototype manages saved vehicles (`nickname`, `plate`, `type`) and selects an active vehicle for reservations. |
| **`DriverProfile`** | `public.profiles`, `public.identities` | `GET /auth/providers`, `POST /auth/signup`, `POST /auth/login`, `POST /auth/google`, `POST /auth/refresh`, `POST /auth/kingschat/callback`, `GET /auth/me`, `PATCH /auth/me` | **Ready.** Supports Email, Google, KingsChat (shows "Coming Soon" while `KINGSCHAT_ENABLED=false`), linked identities, and `preferredCurrency` (`NGN \| ESP`). |

---

## 2. Backend Gaps to Close in Step 2 (Requires Your Approval)

Only the items below are missing from `apps/api` and `supabase/migrations`:

1. **Vehicles Table & CRUD (`/vehicles`)**
   - **Migration:** `public.vehicles (id, user_id, nickname, plate_number, vehicle_type CHECK ('ev' | 'sedan' | 'suv' | 'motorcycle' | 'van'), is_default, created_at, updated_at)` with RLS (`user_id = auth.uid()` or admin).
   - **Endpoints:** `GET /vehicles`, `POST /vehicles`, `PATCH /vehicles/:id`, `DELETE /vehicles/:id`.
   - **Booking link:** Add nullable `vehicle_id uuid REFERENCES public.vehicles(id) ON DELETE SET NULL` to `public.bookings` and return `vehicleNickname` / `vehiclePlate` in `GET /bookings/me`.

2. **Optional Individual Bays (`public.lot_bays`)**
   - **Migration:** `public.lot_bays (id, lot_id, level_id nullable, label, is_ev, ev_power_kw nullable, status CHECK ('available' | 'occupied' | 'reserved'), updated_at)` with `UNIQUE (lot_id, label)`, RLS, and `supabase_realtime` publication.
   - **Endpoints:** `GET /lots/:id/bays` (returns bays grouped by level; empty array if the lot only tracks level counts), plus optional `bayId` on `POST /bookings` (locks bay atomically during hold/confirmation and releases on cancel/expire/complete).
   - **Seed:** Add sample bays for at least 2 seeded Lagos garages so bay selection can be tested end-to-end.

3. **EV & Category Filtering on Lot Discovery**
   - **Migration:** Expand `parking_lots.type` check constraint to `('lot', 'garage', 'street', 'driveway')`.
   - **API:** Add optional query parameters to `GET /lots/nearest` and `GET /lots/in-bounds`: `type` (`lot | garage | street | driveway`), `evOnly=true`, `coveredOnly=true`. Expose normalized convenience fields (`hasEvChargers`, `evPowerKw`, `isCovered`) derived from `features` JSONB in lot responses.

4. **Booking Extend & Complete Endpoints**
   - **`POST /bookings/:id/extend`**: Accepts `{ extraHours: number }` (1–12) on a `confirmed` booking belonging to the caller. Calculates incremental `extraNgn` and `extraEspees`, creates a pending extension record / payment (or extends after verified payment—never extending unpaid).
   - **`POST /bookings/:id/complete`**: Marks the caller's `confirmed` booking as `completed` and atomically releases the held spot (and `bay_id` if present) back to `lot_levels` / `parking_lots` / `lot_bays`.

5. **Walking Route with Turn-by-Turn Steps (`GET /lots/:id/walk-route`)**
   - **API:** `GET /lots/:id/walk-route?destLat&destLng&reverse=false`
   - Extends `RoutingProvider` (OpenRouteService & Mapbox walking profiles) to return `{ distanceMeters, durationSeconds, isApproximate, provider, polyline: [{ lat, lng }], steps: [{ instruction, detail, distanceMeters, durationSeconds, maneuver }] }`.
   - When `reverse=true`, routes from `(destLat, destLng)` back to the lot entrance (*"Find My Car"*). Falls back cleanly to a 2-point straight-line segment with `isApproximate: true` if no routing API key is configured.

---

## 3. Flutter App Architecture & Folder Structure (`/mobile`)

Feature-first layout so every screen, state provider, and repository is easy to find and maintain:

```text
mobile/
├── pubspec.yaml
├── reference/
│   └── prototype_main.dart          # Saved original visual/UX reference
├── android/                         # Android manifest (GPS permissions + parkspot:// deep links)
├── ios/                             # iOS Info.plist (GPS + deep links)
└── lib/
    ├── main.dart                    # Entrypoint: Supabase init + ProviderScope
    ├── app.dart                     # MaterialApp.router + ParkSpotTheme + deep-link listener
    ├── core/
    │   ├── config/
    │   │   └── app_config.dart      # --dart-define API_BASE_URL, SUPABASE_URL, SUPABASE_ANON_KEY
    │   ├── theme/
    │   │   ├── app_colors.dart      # Exact ParkSpotColors tokens from prototype & onboarding
    │   │   └── app_theme.dart       # Material 3 ThemeData, typography, chips, buttons
    │   ├── network/
    │   │   ├── dio_client.dart      # Dio + Bearer JWT interceptor + 401 /auth/refresh retry
    │   │   └── api_exception.dart   # Parses NestJS ErrorResponseDto cleanly
    │   ├── storage/
    │   │   └── token_storage.dart   # flutter_secure_storage + SharedPreferences flags
    │   ├── router/
    │   │   └── app_router.dart      # go_router routes + auth redirect + ShellRoute bottom nav
    │   └── widgets/
    │       ├── availability_badge.dart
    │       ├── currency_toggle.dart # NGN / ESP switcher synced with user preference
    │       └── error_retry_view.dart
    └── features/
        ├── onboarding/
        │   └── onboarding_screen.dart        # 3-step aerial/sensor/routes carousel matching designs
        ├── auth/
        │   ├── data/auth_repository.dart     # /auth/providers, /signup, /login, /google, /kingschat, /me
        │   ├── providers/auth_provider.dart  # Riverpod AuthNotifier + session restore
        │   └── presentation/
        │       ├── login_screen.dart         # Email, Google, KingsChat ("Coming Soon" when disabled)
        │       └── signup_screen.dart        # Full validation matching backend DTO rules
        ├── explore/
        │   ├── data/lots_repository.dart     # /lots/nearest, /in-bounds, /advice, /geocode, /coverage
        │   ├── providers/explore_provider.dart
        │   └── presentation/
        │       ├── explore_map_screen.dart   # flutter_map satellite/street + GeoJSON polygons + pins
        │       ├── location_picker_sheet.dart# Current GPS, /geocode search, map pin, saved places
        │       └── widgets/
        │           ├── lot_card.dart
        │           └── coverage_banner.dart  # /coverage + /coverage/notify form
        ├── lot_detail/
        │   ├── data/lot_detail_repository.dart # /lots/:id, /levels, /bays, /reports, /reviews, /pricing
        │   ├── providers/lot_detail_provider.dart # + Supabase Realtime on lot_levels & lot_bays
        │   └── presentation/
        │       └── lot_detail_screen.dart    # Live floor/bay grid, crowd reports, reviews, quote CTA
        ├── booking/
        │   ├── data/booking_repository.dart  # /bookings, /payments/initiate, /payments/:id?verify=true
        │   ├── providers/booking_provider.dart
        │   └── presentation/
        │       ├── booking_checkout_screen.dart # Vehicle picker, time window, NGN/ESP checkout launch
        │       └── payment_verify_screen.dart   # Server-side ?verify=true polling (never client-only)
        ├── passes/
        │   └── presentation/
        │       └── passes_screen.dart        # Active & past bookings, real qr_flutter pass, extend/complete/cancel
        ├── walk_nav/
        │   ├── data/walk_route_repository.dart # GET /lots/:id/walk-route
        │   └── presentation/
        │       └── walk_nav_screen.dart      # flutter_map polyline + real turn-by-turn steps + Find My Car
        ├── vehicles/
        │   ├── data/vehicles_repository.dart # CRUD /vehicles
        │   └── providers/vehicles_provider.dart
        └── account/
            └── presentation/
                └── account_screen.dart       # Profile, currency toggle, linked identities, vehicles & saved places
```

---

## 4. Flutter Packages (`mobile/pubspec.yaml`)

| Package | Purpose |
| :--- | :--- |
| `flutter_riverpod` | Clean reactive state management & dependency injection |
| `go_router` | Route navigation, bottom-nav `ShellRoute`, and deep links |
| `dio` | HTTP client for NestJS API with interceptors & token refresh |
| `supabase_flutter` | Supabase Auth session helpers & Realtime (`lot_levels`, `lot_bays`) |
| `flutter_map` + `latlong2` | Interactive aerial satellite & street map with GeoJSON polygons & route polylines |
| `geolocator` | Device GPS location & permissions |
| `qr_flutter` | Renders real backend-issued `qrToken` entry passes |
| `flutter_secure_storage` | Encrypted storage for JWT access & refresh tokens |
| `shared_preferences` | Onboarding seen flag & UI currency preference cache |
| `url_launcher` | Opens Paystack & Espees checkout URLs and OAuth flows cleanly |
| `app_links` | Captures `parkspot://auth-callback` and `parkspot://checkout/verify` deep links |
| `intl` | Clean NGN (`₦`) and Espees (`ESP`) number & date/time formatting |

---

## 5. Phased Build Order

1. **Step 2 — Backend Gaps** (`apps/api` + `supabase/migrations` + `docs/API.md` + Jest tests):
   - Add approved migrations (`vehicles`, optional `lot_bays`, `driveway` type, `bookings.vehicle_id` & `bay_id`), implement `/vehicles`, `/lots/:id/bays`, EV/category filters, `/bookings/:id/extend` & `/complete`, and `/lots/:id/walk-route`.
   - Run full NestJS build + unit & e2e tests.
2. **Mobile Stage 1 — Scaffold, Theme, Networking & Auth**:
   - Create `/mobile` Flutter project, archive `mobile/reference/prototype_main.dart`, configure `AppConfig`, `ParkSpotColors`/`Theme`, `DioClient`, `Supabase`, `go_router`, **Onboarding (3-step aerial/sensor/routes)**, **Login/Signup** (Email, Google, KingsChat via `/auth/providers` + deep links).
   - Run `flutter analyze` and widget/unit tests.
3. **Mobile Stage 2 — Location Picker, Aerial Map Explore & Smart Advice**:
   - Real `flutter_map` with satellite/street toggle, `geolocator` GPS, `/geocode` search + pin drop, `/lots/nearest`, `/lots/in-bounds`, EV/category filters, `/advice` Top 3, `/coverage` + `/coverage/notify`, and `saved_places`.
   - Run `flutter analyze` and tests.
4. **Mobile Stage 3 — Lot Detail, Live Realtime Levels/Bays, Crowd Reports & Reviews**:
   - `/lots/:id`, live Supabase Realtime on `lot_levels` & `lot_bays`, `/lots/:id/reports`, `/lots/:id/reviews` CRUD, and live NGN/ESP currency toggle.
   - Run `flutter analyze` and tests.
5. **Mobile Stage 4 — Booking Hold, Paystack & Espees Checkout, Passes (Real QR) & Walk Navigation**:
   - `/bookings` hold with vehicle & optional bay, `/payments/initiate` (NGN Paystack / ESP Espees), server-verified `/payments/:id?verify=true`, real `qr_flutter` pass + extend/complete/cancel, and `/lots/:id/walk-route` turn-by-turn + *"Find My Car"*.
   - Run `flutter analyze` and tests.
6. **Mobile Stage 5 — Account, Vehicles & Android APK Build**:
   - Profile & currency settings (`/auth/me`), linked identities, `/vehicles` CRUD, end-to-end verification, and `flutter build apk` for device testing.
