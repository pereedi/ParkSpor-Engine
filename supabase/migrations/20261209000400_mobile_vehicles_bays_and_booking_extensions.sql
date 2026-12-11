-- =============================================================================
-- Migration: 20261209000400_mobile_vehicles_bays_and_booking_extensions.sql
-- Mobile Backend Gaps:
--   1. Add 'driveway' to parking_lots.type
--   2. Create public.vehicles with RLS
--   3. Create optional public.lot_bays with RLS + Supabase Realtime
--   4. Add vehicle_id & bay_id to public.bookings; purpose & metadata to public.payments
-- =============================================================================

-- 1. Expand parking_lots.type constraint to allow 'driveway'
ALTER TABLE public.parking_lots
  DROP CONSTRAINT IF EXISTS parking_lots_type_check;

ALTER TABLE public.parking_lots
  ADD CONSTRAINT parking_lots_type_check
  CHECK (type IN ('lot', 'garage', 'street', 'driveway'));

-- 2. Driver Vehicles table
CREATE TABLE IF NOT EXISTS public.vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  nickname text NOT NULL CHECK (char_length(trim(nickname)) > 0),
  plate_number text NOT NULL CHECK (char_length(trim(plate_number)) > 0),
  vehicle_type text NOT NULL DEFAULT 'sedan'
    CHECK (vehicle_type IN ('ev', 'sedan', 'suv', 'motorcycle', 'van')),
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vehicles_user_id ON public.vehicles(user_id);

DROP TRIGGER IF EXISTS trg_vehicles_updated_at ON public.vehicles;
CREATE TRIGGER trg_vehicles_updated_at
  BEFORE UPDATE ON public.vehicles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;

CREATE POLICY vehicles_select_own_or_admin
  ON public.vehicles FOR SELECT
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY vehicles_insert_own_or_admin
  ON public.vehicles FOR INSERT
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

CREATE POLICY vehicles_update_own_or_admin
  ON public.vehicles FOR UPDATE
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

CREATE POLICY vehicles_delete_own_or_admin
  ON public.vehicles FOR DELETE
  USING (user_id = auth.uid() OR public.is_admin());

-- 3. Optional per-bay inventory table (public.lot_bays)
CREATE TABLE IF NOT EXISTS public.lot_bays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lot_id uuid NOT NULL REFERENCES public.parking_lots(id) ON DELETE CASCADE,
  level_id uuid REFERENCES public.lot_levels(id) ON DELETE SET NULL,
  label text NOT NULL CHECK (char_length(trim(label)) > 0),
  is_ev boolean NOT NULL DEFAULT false,
  ev_power_kw integer CHECK (ev_power_kw IS NULL OR ev_power_kw > 0),
  status text NOT NULL DEFAULT 'available'
    CHECK (status IN ('available', 'occupied', 'reserved')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_lot_bays_lot_label UNIQUE (lot_id, label)
);

CREATE INDEX IF NOT EXISTS idx_lot_bays_lot_id ON public.lot_bays(lot_id);
CREATE INDEX IF NOT EXISTS idx_lot_bays_level_id ON public.lot_bays(level_id);

DROP TRIGGER IF EXISTS trg_lot_bays_updated_at ON public.lot_bays;
CREATE TRIGGER trg_lot_bays_updated_at
  BEFORE UPDATE ON public.lot_bays
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.lot_bays ENABLE ROW LEVEL SECURITY;

CREATE POLICY lot_bays_select_public_active_owner_or_admin
  ON public.lot_bays FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.parking_lots pl
      WHERE pl.id = lot_bays.lot_id
        AND (pl.status = 'active' OR pl.owner_id = auth.uid())
    )
  );

CREATE POLICY lot_bays_manage_owner_or_admin
  ON public.lot_bays FOR ALL
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.parking_lots pl
      WHERE pl.id = lot_bays.lot_id AND pl.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.parking_lots pl
      WHERE pl.id = lot_bays.lot_id AND pl.owner_id = auth.uid()
    )
  );

ALTER TABLE public.lot_bays REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'lot_bays'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.lot_bays;
    END IF;
  END IF;
END
$$;

-- 4. Link bookings to optional vehicle_id & bay_id; add purpose & metadata to payments
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS vehicle_id uuid REFERENCES public.vehicles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS bay_id uuid REFERENCES public.lot_bays(id) ON DELETE SET NULL;

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS purpose text NOT NULL DEFAULT 'booking'
    CHECK (purpose IN ('booking', 'extension')),
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;
