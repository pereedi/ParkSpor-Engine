-- =============================================================================
-- Migration: 20261202000200_rls_policies_and_realtime.sql
-- Stage 2: Row-Level Security (RLS), Supabase Realtime on lot_levels, & Storage
-- =============================================================================

-- Helper function to inspect the caller's role without triggering RLS recursion
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT role = 'admin' FROM public.profiles WHERE id = auth.uid()), false);
$$;

-- Enable Row-Level Security across all 12 tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parking_lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lot_levels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lot_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coverage_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_places ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 1. profiles policies
-- -----------------------------------------------------------------------------
CREATE POLICY profiles_select_own_or_admin
  ON public.profiles FOR SELECT
  USING (id = auth.uid() OR public.is_admin());

CREATE POLICY profiles_insert_own_or_admin
  ON public.profiles FOR INSERT
  WITH CHECK (id = auth.uid() OR public.is_admin());

CREATE POLICY profiles_update_own_or_admin
  ON public.profiles FOR UPDATE
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (
    public.is_admin()
    OR (id = auth.uid() AND role = public.current_user_role())
  );

CREATE POLICY profiles_delete_admin
  ON public.profiles FOR DELETE
  USING (public.is_admin());

-- -----------------------------------------------------------------------------
-- 2. identities policies (users view own linked accounts; admins see all)
-- -----------------------------------------------------------------------------
CREATE POLICY identities_select_own_or_admin
  ON public.identities FOR SELECT
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY identities_admin_manage
  ON public.identities FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- 3. parking_lots policies
--    - Active lots are publicly readable
--    - Owners manage only their own lots (submitted as pending unless admin)
--    - Admins see and manage all lots
-- -----------------------------------------------------------------------------
CREATE POLICY parking_lots_select_public_active_owner_or_admin
  ON public.parking_lots FOR SELECT
  USING (
    status = 'active'
    OR owner_id = auth.uid()
    OR public.is_admin()
  );

CREATE POLICY parking_lots_insert_owner_or_admin
  ON public.parking_lots FOR INSERT
  WITH CHECK (
    public.is_admin()
    OR (
      owner_id = auth.uid()
      AND public.current_user_role() IN ('owner', 'admin')
      AND status = 'pending'
    )
  );

CREATE POLICY parking_lots_update_owner_or_admin
  ON public.parking_lots FOR UPDATE
  USING (owner_id = auth.uid() OR public.is_admin())
  WITH CHECK (owner_id = auth.uid() OR public.is_admin());

CREATE POLICY parking_lots_delete_owner_or_admin
  ON public.parking_lots FOR DELETE
  USING (owner_id = auth.uid() OR public.is_admin());

-- -----------------------------------------------------------------------------
-- 4. lot_levels policies
-- -----------------------------------------------------------------------------
CREATE POLICY lot_levels_select_public_active_owner_or_admin
  ON public.lot_levels FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.parking_lots pl
      WHERE pl.id = lot_levels.lot_id
        AND (pl.status = 'active' OR pl.owner_id = auth.uid())
    )
  );

CREATE POLICY lot_levels_manage_owner_or_admin
  ON public.lot_levels FOR ALL
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.parking_lots pl
      WHERE pl.id = lot_levels.lot_id AND pl.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.parking_lots pl
      WHERE pl.id = lot_levels.lot_id AND pl.owner_id = auth.uid()
    )
  );

-- -----------------------------------------------------------------------------
-- 5. lot_prices policies
-- -----------------------------------------------------------------------------
CREATE POLICY lot_prices_select_public_active_owner_or_admin
  ON public.lot_prices FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.parking_lots pl
      WHERE pl.id = lot_prices.lot_id
        AND (pl.status = 'active' OR pl.owner_id = auth.uid())
    )
  );

CREATE POLICY lot_prices_manage_owner_or_admin
  ON public.lot_prices FOR ALL
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.parking_lots pl
      WHERE pl.id = lot_prices.lot_id AND pl.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.parking_lots pl
      WHERE pl.id = lot_prices.lot_id AND pl.owner_id = auth.uid()
    )
  );

-- -----------------------------------------------------------------------------
-- 6. app_settings policies (publicly readable conversion rate; admin writable)
-- -----------------------------------------------------------------------------
CREATE POLICY app_settings_select_public
  ON public.app_settings FOR SELECT
  USING (true);

CREATE POLICY app_settings_manage_admin
  ON public.app_settings FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- 7. bookings policies
--    - Drivers see/create/cancel only their own bookings
--    - Lot owners can read bookings on their own lots
--    - Admins see and manage all bookings
-- -----------------------------------------------------------------------------
CREATE POLICY bookings_select_driver_owner_or_admin
  ON public.bookings FOR SELECT
  USING (
    user_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.parking_lots pl
      WHERE pl.id = bookings.lot_id AND pl.owner_id = auth.uid()
    )
  );

CREATE POLICY bookings_insert_own_or_admin
  ON public.bookings FOR INSERT
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

CREATE POLICY bookings_update_own_or_admin
  ON public.bookings FOR UPDATE
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

CREATE POLICY bookings_delete_admin
  ON public.bookings FOR DELETE
  USING (public.is_admin());

-- -----------------------------------------------------------------------------
-- 8. payments policies (drivers see only their own payments; admins see all)
-- -----------------------------------------------------------------------------
CREATE POLICY payments_select_own_or_admin
  ON public.payments FOR SELECT
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY payments_manage_admin
  ON public.payments FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- 9. reviews policies (publicly readable; one review per user per lot)
-- -----------------------------------------------------------------------------
CREATE POLICY reviews_select_public
  ON public.reviews FOR SELECT
  USING (true);

CREATE POLICY reviews_insert_own
  ON public.reviews FOR INSERT
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

CREATE POLICY reviews_update_own_or_admin
  ON public.reviews FOR UPDATE
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

CREATE POLICY reviews_delete_own_or_admin
  ON public.reviews FOR DELETE
  USING (user_id = auth.uid() OR public.is_admin());

-- -----------------------------------------------------------------------------
-- 10. availability_reports policies
-- -----------------------------------------------------------------------------
CREATE POLICY availability_reports_select_public
  ON public.availability_reports FOR SELECT
  USING (true);

CREATE POLICY availability_reports_insert_authenticated
  ON public.availability_reports FOR INSERT
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

CREATE POLICY availability_reports_manage_admin
  ON public.availability_reports FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- 11. coverage_requests policies
-- -----------------------------------------------------------------------------
CREATE POLICY coverage_requests_insert_any
  ON public.coverage_requests FOR INSERT
  WITH CHECK (true);

CREATE POLICY coverage_requests_select_admin
  ON public.coverage_requests FOR SELECT
  USING (public.is_admin());

CREATE POLICY coverage_requests_manage_admin
  ON public.coverage_requests FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- 12. saved_places policies (drivers manage only their own saved places)
-- -----------------------------------------------------------------------------
CREATE POLICY saved_places_select_own_or_admin
  ON public.saved_places FOR SELECT
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY saved_places_insert_own_or_admin
  ON public.saved_places FOR INSERT
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

CREATE POLICY saved_places_update_own_or_admin
  ON public.saved_places FOR UPDATE
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

CREATE POLICY saved_places_delete_own_or_admin
  ON public.saved_places FOR DELETE
  USING (user_id = auth.uid() OR public.is_admin());

-- -----------------------------------------------------------------------------
-- Supabase Realtime publication on lot_levels (live floor availability updates)
-- -----------------------------------------------------------------------------
ALTER TABLE public.lot_levels REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'lot_levels'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.lot_levels;
    END IF;
  END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- Supabase Storage bucket for owner lot photos (when storage schema is present)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'buckets'
  ) THEN
    INSERT INTO storage.buckets (id, name, public)
    VALUES ('lot-photos', 'lot-photos', true)
    ON CONFLICT (id) DO NOTHING;
  END IF;
END
$$;
