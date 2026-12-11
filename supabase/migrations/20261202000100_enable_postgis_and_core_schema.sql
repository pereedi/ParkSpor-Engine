-- =============================================================================
-- Migration: 20261202000100_enable_postgis_and_core_schema.sql
-- Stage 2: Enable PostGIS and create ParkSpot core tables, constraints & indexes
-- =============================================================================

-- Ensure required extensions are enabled
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

-- Fallback minimal auth schema ONLY when running against standalone PostGIS in CI
-- (On Supabase Local / Cloud, the `auth` schema and `auth.uid()` already exist.)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth') THEN
    EXECUTE 'CREATE SCHEMA auth';
    EXECUTE '
      CREATE TABLE auth.users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        email text UNIQUE,
        raw_user_meta_data jsonb DEFAULT ''{}''::jsonb,
        email_confirmed_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    ';
    EXECUTE '
      CREATE FUNCTION auth.uid() RETURNS uuid
      LANGUAGE sql STABLE AS $fn$
        SELECT NULLIF(current_setting(''request.jwt.claim.sub'', true), '''')::uuid;
      $fn$
    ';
    EXECUTE '
      CREATE FUNCTION auth.role() RETURNS text
      LANGUAGE sql STABLE AS $fn$
        SELECT COALESCE(NULLIF(current_setting(''request.jwt.claim.role'', true), ''''), ''anon'');
      $fn$
    ';
  END IF;
END
$$;

-- Shared updated_at trigger helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. profiles
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text,
  phone text,
  role text NOT NULL DEFAULT 'driver'
    CHECK (role IN ('driver', 'owner', 'admin')),
  preferred_currency text NOT NULL DEFAULT 'NGN'
    CHECK (preferred_currency IN ('NGN', 'ESP')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Automatically provision a profile row when a new Supabase Auth user is created
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, phone)
  VALUES (
    NEW.id,
    COALESCE(
      NEW.raw_user_meta_data ->> 'display_name',
      NEW.raw_user_meta_data ->> 'full_name',
      split_part(COALESCE(NEW.email, ''), '@', 1)
    ),
    NEW.raw_user_meta_data ->> 'phone'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- -----------------------------------------------------------------------------
-- 2. identities (account linking across email, google, kingschat)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider text NOT NULL
    CHECK (provider IN ('email', 'google', 'kingschat')),
  provider_user_id text NOT NULL,
  email text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_identities_provider_user UNIQUE (provider, provider_user_id)
);

CREATE INDEX IF NOT EXISTS idx_identities_user_id ON public.identities(user_id);
CREATE INDEX IF NOT EXISTS idx_identities_email ON public.identities(lower(email))
  WHERE email IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 3. parking_lots (PostGIS Point entrance + nullable Polygon area)
--    IMPORTANT: PostGIS coordinates are (longitude, latitude) in SRID 4326.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.parking_lots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  type text NOT NULL
    CHECK (type IN ('lot', 'garage', 'street')),
  entrance geography(Point, 4326) NOT NULL,
  area geography(Polygon, 4326),
  capacity integer NOT NULL CHECK (capacity >= 0),
  spots_free integer CHECK (spots_free IS NULL OR (spots_free >= 0 AND spots_free <= capacity)),
  address text NOT NULL,
  city text NOT NULL,
  state text,
  country_code char(2) NOT NULL DEFAULT 'NG',
  timezone text NOT NULL DEFAULT 'Africa/Lagos',
  open_time time,
  close_time time,
  features jsonb NOT NULL DEFAULT '{}'::jsonb,
  photos text[] NOT NULL DEFAULT '{}',
  api_key_hash text,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'rejected')),
  source text NOT NULL DEFAULT 'owner',
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Required GiST spatial indexes on entrance and area
CREATE INDEX IF NOT EXISTS idx_parking_lots_entrance_gist
  ON public.parking_lots USING GIST (entrance);

CREATE INDEX IF NOT EXISTS idx_parking_lots_area_gist
  ON public.parking_lots USING GIST (area);

CREATE INDEX IF NOT EXISTS idx_parking_lots_status
  ON public.parking_lots(status);

CREATE INDEX IF NOT EXISTS idx_parking_lots_owner_id
  ON public.parking_lots(owner_id);

CREATE INDEX IF NOT EXISTS idx_parking_lots_city_country
  ON public.parking_lots(lower(city), country_code);

DROP TRIGGER IF EXISTS trg_parking_lots_updated_at ON public.parking_lots;
CREATE TRIGGER trg_parking_lots_updated_at
  BEFORE UPDATE ON public.parking_lots
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. lot_levels (per-level occupancy state: Level 1, Level 2, Rooftop, etc.)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.lot_levels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lot_id uuid NOT NULL REFERENCES public.parking_lots(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  capacity integer NOT NULL CHECK (capacity >= 0),
  spots_free integer NOT NULL CHECK (spots_free >= 0 AND spots_free <= capacity),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_lot_levels_lot_name UNIQUE (lot_id, name)
);

CREATE INDEX IF NOT EXISTS idx_lot_levels_lot_id ON public.lot_levels(lot_id);

DROP TRIGGER IF EXISTS trg_lot_levels_updated_at ON public.lot_levels;
CREATE TRIGGER trg_lot_levels_updated_at
  BEFORE UPDATE ON public.lot_levels
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. lot_prices (NGN base amount + optional Espees override per plan)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.lot_prices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lot_id uuid NOT NULL REFERENCES public.parking_lots(id) ON DELETE CASCADE,
  plan text NOT NULL
    CHECK (plan IN ('hourly', 'daily', 'monthly')),
  amount_ngn numeric(12, 2) NOT NULL CHECK (amount_ngn >= 0),
  espees_amount numeric(12, 4) CHECK (espees_amount IS NULL OR espees_amount >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_lot_prices_lot_plan UNIQUE (lot_id, plan)
);

CREATE INDEX IF NOT EXISTS idx_lot_prices_lot_id ON public.lot_prices(lot_id);

DROP TRIGGER IF EXISTS trg_lot_prices_updated_at ON public.lot_prices;
CREATE TRIGGER trg_lot_prices_updated_at
  BEFORE UPDATE ON public.lot_prices
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. app_settings (global settings including espees_per_ngn conversion rate)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.app_settings (key, value)
VALUES ('espees_per_ngn', '0.001')
ON CONFLICT (key) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 7. bookings
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  lot_id uuid NOT NULL REFERENCES public.parking_lots(id) ON DELETE RESTRICT,
  level_id uuid REFERENCES public.lot_levels(id) ON DELETE SET NULL,
  spots_count integer NOT NULL DEFAULT 1 CHECK (spots_count >= 1),
  currency text NOT NULL DEFAULT 'NGN'
    CHECK (currency IN ('NGN', 'ESP')),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending_payment'
    CHECK (status IN ('pending_payment', 'confirmed', 'cancelled', 'expired', 'completed')),
  qr_token text UNIQUE,
  hold_expires_at timestamptz,
  total_ngn numeric(12, 2) NOT NULL CHECK (total_ngn >= 0),
  total_espees numeric(12, 4) NOT NULL CHECK (total_espees >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_bookings_time_window CHECK (ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_bookings_user_id ON public.bookings(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_lot_id ON public.bookings(lot_id, starts_at, ends_at);
CREATE INDEX IF NOT EXISTS idx_bookings_pending_hold
  ON public.bookings(hold_expires_at)
  WHERE status = 'pending_payment';

DROP TRIGGER IF EXISTS trg_bookings_updated_at ON public.bookings;
CREATE TRIGGER trg_bookings_updated_at
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 8. payments
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  provider text NOT NULL
    CHECK (provider IN ('paystack', 'espees')),
  currency text NOT NULL
    CHECK (currency IN ('NGN', 'ESP')),
  amount numeric(12, 4) NOT NULL CHECK (amount >= 0),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'success', 'failed')),
  provider_reference text NOT NULL UNIQUE,
  raw_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  reconciliation_flag text,
  created_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_payments_booking_id ON public.payments(booking_id);
CREATE INDEX IF NOT EXISTS idx_payments_user_id ON public.payments(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_status ON public.payments(status);

-- -----------------------------------------------------------------------------
-- 9. reviews (rating 1-5, one review per user per lot)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lot_id uuid NOT NULL REFERENCES public.parking_lots(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_reviews_lot_user UNIQUE (lot_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_reviews_lot_id ON public.reviews(lot_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_user_id ON public.reviews(user_id);

DROP TRIGGER IF EXISTS trg_reviews_updated_at ON public.reviews;
CREATE TRIGGER trg_reviews_updated_at
  BEFORE UPDATE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 10. availability_reports (crowdsourced secondary availability signals)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.availability_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lot_id uuid NOT NULL REFERENCES public.parking_lots(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL
    CHECK (type IN ('found_spot', 'spots_available', 'lot_full')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_availability_reports_lot_recent
  ON public.availability_reports(lot_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_availability_reports_user_recent
  ON public.availability_reports(user_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 11. coverage_requests (user demand tracking in uncovered cities/areas)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.coverage_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email_or_user text NOT NULL CHECK (char_length(trim(email_or_user)) > 0),
  city text NOT NULL CHECK (char_length(trim(city)) > 0),
  country_code char(2) NOT NULL,
  latitude double precision,
  longitude double precision,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_coverage_requests_city_country
  ON public.coverage_requests(lower(city), country_code);

-- -----------------------------------------------------------------------------
-- 12. saved_places (driver bookmarks such as Home, Work, Favourite Venue)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.saved_places (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  label text NOT NULL CHECK (char_length(trim(label)) > 0),
  location geography(Point, 4326) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_saved_places_user_id
  ON public.saved_places(user_id);

CREATE INDEX IF NOT EXISTS idx_saved_places_location_gist
  ON public.saved_places USING GIST (location);
