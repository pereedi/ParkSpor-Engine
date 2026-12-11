-- =============================================================================
-- Migration: 20261202000300_occupancy_ingest_idempotency.sql
-- Stage 5: Idempotent sensor/staff occupancy ingestion log & API key hash index
-- =============================================================================

CREATE INDEX IF NOT EXISTS idx_parking_lots_api_key_hash
  ON public.parking_lots(api_key_hash)
  WHERE api_key_hash IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.occupancy_ingest_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lot_id uuid NOT NULL REFERENCES public.parking_lots(id) ON DELETE CASCADE,
  idempotency_key text NOT NULL CHECK (char_length(trim(idempotency_key)) >= 4),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  response_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_occupancy_ingest_lot_key UNIQUE (lot_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_occupancy_ingest_lot_created
  ON public.occupancy_ingest_events(lot_id, created_at DESC);

ALTER TABLE public.occupancy_ingest_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY occupancy_ingest_events_admin_all
  ON public.occupancy_ingest_events FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
