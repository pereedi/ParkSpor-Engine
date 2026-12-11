# ParkSpot Mobile (Flutter Driver App)

Cross-platform Flutter app (Android & iOS) connected directly to the shared ParkSpot NestJS API (`apps/api`) and Supabase Realtime.

## Features
- **3-Step Aerial Onboarding** (`lib/features/onboarding`)
- **Unified Auth** (`lib/features/auth`): Email, Google OAuth (`parkspot://auth-callback`), and KingsChat (driven dynamically by `/auth/providers`, showing *Coming Soon* while disabled)
- **Aerial Map Explore & Location Picker** (`lib/features/explore`): `flutter_map` Satellite/Street toggle, PostGIS GeoJSON lot polygons, GPS (`geolocator`), `/geocode` search, long-press pin drop, Saved Places, EV/category filters, Top-3 `/advice`, and `/coverage/notify`
- **Lot Detail & Live Realtime** (`lib/features/lot_detail`): Per-level occupancy bars, optional individual bay picker, Supabase Realtime on `lot_levels` & `lot_bays`, crowd reports, and driver reviews CRUD
- **Reservations, Payments & Verified QR Passes** (`lib/features/booking`, `lib/features/passes`): Timed spot hold, Paystack (`NGN`) & Espees (`ESP`) checkout, server-verified `GET /payments/:id?verify=true`, scannable `qr_flutter` gate passes, paid extensions (`+1h`–`+4h`), cancel & complete
- **Turn-by-Turn Walk Navigation** (`lib/features/walk_nav`): `GET /lots/:id/walk-route` polyline, step-by-step instructions, and *Find My Car* (`reverse=true`)
- **Account & Vehicles** (`lib/features/account`, `lib/features/vehicles`): Profile editing, `NGN`/`ESP` preference, Vehicles CRUD (`/vehicles`), Saved Places, and linked sign-in methods

## Prerequisites
1. **Run the latest Supabase migration** in your Supabase SQL Editor:
   - `supabase/migrations/20261209000400_mobile_vehicles_bays_and_booking_extensions.sql`
2. **Start the ParkSpot backend** from the repo root:
   ```powershell
   npm.cmd run dev:api
   ```
3. **Install Android SDK** (required to build `.apk` files):
   - Install [Android Studio](https://developer.android.com/studio) and complete its first-run SDK setup.
   - Run `flutter doctor --android-licenses` and accept the licenses.

## Build Android APK

Replace `<YOUR_PC_LAN_IP>` with your computer's local IPv4 address (e.g., `192.168.1.50` for testing on a physical Android phone on the same Wi-Fi, or `10.0.2.2` for the Android Emulator, or your deployed HTTPS API URL):

```powershell
cd mobile
flutter build apk --release `
  --dart-define=API_BASE_URL=http://<YOUR_PC_LAN_IP>:3000 `
  --dart-define=SUPABASE_URL=https://feohasmqvkoakjtucaxe.supabase.co `
  --dart-define=SUPABASE_ANON_KEY=<YOUR_SUPABASE_PUBLISHABLE_KEY>
```

The generated APK will be at:
`mobile/build/app/outputs/flutter-apk/app-release.apk`

## Run Tests & Static Analysis
```powershell
cd mobile
dart analyze
flutter test
```
