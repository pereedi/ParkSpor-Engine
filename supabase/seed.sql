-- =============================================================================
-- ParkSpot Seed Data (supabase/seed.sql)
-- 15 Sample Parking Lots & Multi-Level Garages across Lagos and Ogun State, NG
-- NOTE: PostGIS coordinates are strictly (longitude, latitude) in SRID 4326!
-- =============================================================================

BEGIN;

-- 1. Default Espees conversion rate (1 NGN = 0.001 ESP -> 1,000 NGN = 1.0000 ESP)
INSERT INTO public.app_settings (key, value)
VALUES ('espees_per_ngn', '0.001')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();

-- 2. Seed sample auth users & profiles (1 admin, 2 lot owners, 2 drivers)
INSERT INTO auth.users (id, email, raw_user_meta_data, email_confirmed_at)
VALUES
  ('00000000-0000-4000-8000-000000000001', 'admin@parkspot.ng', '{"display_name":"ParkSpot Admin"}'::jsonb, now()),
  ('00000000-0000-4000-8000-000000000002', 'lagos.owner@parkspot.ng', '{"display_name":"Eko Metro Parking Ltd"}'::jsonb, now()),
  ('00000000-0000-4000-8000-000000000003', 'ogun.owner@parkspot.ng', '{"display_name":"Gateway Transit Garages"}'::jsonb, now()),
  ('00000000-0000-4000-8000-000000000004', 'tunde.driver@example.com', '{"display_name":"Tunde Adeyemi"}'::jsonb, now()),
  ('00000000-0000-4000-8000-000000000005', 'chioma.driver@example.com', '{"display_name":"Chioma Okafor"}'::jsonb, now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, display_name, phone, role, preferred_currency)
VALUES
  ('00000000-0000-4000-8000-000000000001', 'ParkSpot Admin', '+2348000000001', 'admin', 'NGN'),
  ('00000000-0000-4000-8000-000000000002', 'Eko Metro Parking Ltd', '+2348000000002', 'owner', 'NGN'),
  ('00000000-0000-4000-8000-000000000003', 'Gateway Transit Garages', '+2348000000003', 'owner', 'ESP'),
  ('00000000-0000-4000-8000-000000000004', 'Tunde Adeyemi', '+2348000000004', 'driver', 'NGN'),
  ('00000000-0000-4000-8000-000000000005', 'Chioma Okafor', '+2348000000005', 'driver', 'ESP')
ON CONFLICT (id) DO UPDATE
SET display_name = EXCLUDED.display_name,
    phone = EXCLUDED.phone,
    role = EXCLUDED.role,
    preferred_currency = EXCLUDED.preferred_currency;

INSERT INTO public.identities (user_id, provider, provider_user_id, email)
VALUES
  ('00000000-0000-4000-8000-000000000001', 'email', '00000000-0000-4000-8000-000000000001', 'admin@parkspot.ng'),
  ('00000000-0000-4000-8000-000000000002', 'email', '00000000-0000-4000-8000-000000000002', 'lagos.owner@parkspot.ng'),
  ('00000000-0000-4000-8000-000000000003', 'email', '00000000-0000-4000-8000-000000000003', 'ogun.owner@parkspot.ng'),
  ('00000000-0000-4000-8000-000000000004', 'email', '00000000-0000-4000-8000-000000000004', 'tunde.driver@example.com'),
  ('00000000-0000-4000-8000-000000000005', 'google', 'google-oauth2-chioma-005', 'chioma.driver@example.com')
ON CONFLICT (provider, provider_user_id) DO NOTHING;

-- 3. Seed 15 Parking Lots (10 in Lagos State, 5 in Ogun State)
--    Includes multi-level garages, surface lots, and street zones with polygons.
INSERT INTO public.parking_lots (
  id, owner_id, name, type, entrance, area, capacity, spots_free,
  address, city, state, country_code, timezone, open_time, close_time,
  features, status, source, verified_at
)
VALUES
  -- LAGOS 1: Victoria Island Multi-Level Garage
  (
    '10000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000002',
    'Adeola Odeku Plaza Multi-Storey Garage',
    'garage',
    ST_SetSRID(ST_MakePoint(3.4219, 6.4281), 4326)::geography,
    ST_GeogFromText('SRID=4326;POLYGON((3.4215 6.4278, 3.4223 6.4278, 3.4223 6.4284, 3.4215 6.4284, 3.4215 6.4278))'),
    300, 114,
    '42 Adeola Odeku Street, Victoria Island',
    'Lagos', 'Lagos', 'NG', 'Africa/Lagos', '00:00', '23:59',
    '{"covered": true, "cctv": true, "ev_charging": true, "security_24_7": true, "elevator": true}'::jsonb,
    'active', 'seed', now()
  ),
  -- LAGOS 2: Marina / CMS Multi-Level Parkade
  (
    '10000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000002',
    'Marina Waterfront Civic Parkade',
    'garage',
    ST_SetSRID(ST_MakePoint(3.3903, 6.4511), 4326)::geography,
    ST_GeogFromText('SRID=4326;POLYGON((3.3899 6.4508, 3.3907 6.4508, 3.3907 6.4515, 3.3899 6.4515, 3.3899 6.4508))'),
    240, 28,
    '18 Broad Street, Marina, Lagos Island',
    'Lagos', 'Lagos', 'NG', 'Africa/Lagos', '06:00', '22:00',
    '{"covered": true, "cctv": true, "security_24_7": true, "accessible": true}'::jsonb,
    'active', 'seed', now()
  ),
  -- LAGOS 3: Ikeja Alausa Mall Multi-Level Deck
  (
    '10000000-0000-4000-8000-000000000003',
    '00000000-0000-4000-8000-000000000002',
    'Alausa Secretariat & Mall Parking Deck',
    'garage',
    ST_SetSRID(ST_MakePoint(3.3515, 6.6143), 4326)::geography,
    ST_GeogFromText('SRID=4326;POLYGON((3.3510 6.6139, 3.3520 6.6139, 3.3520 6.6147, 3.3510 6.6147, 3.3510 6.6139))'),
    360, 195,
    '174 Obafemi Awolowo Way, Alausa, Ikeja',
    'Lagos', 'Lagos', 'NG', 'Africa/Lagos', '06:00', '23:00',
    '{"covered": true, "cctv": true, "car_wash": true, "security_24_7": true}'::jsonb,
    'active', 'seed', now()
  ),
  -- LAGOS 4: Lekki Phase 1 Admiralty Surface Lot
  (
    '10000000-0000-4000-8000-000000000004',
    '00000000-0000-4000-8000-000000000002',
    'Admiralty Way Express Surface Lot',
    'lot',
    ST_SetSRID(ST_MakePoint(3.4736, 6.4478), 4326)::geography,
    ST_GeogFromText('SRID=4326;POLYGON((3.4732 6.4475, 3.4740 6.4475, 3.4740 6.4481, 3.4732 6.4481, 3.4732 6.4475))'),
    120, 46,
    '15 Admiralty Way, Lekki Phase 1',
    'Lagos', 'Lagos', 'NG', 'Africa/Lagos', '00:00', '23:59',
    '{"cctv": true, "ev_charging": true, "valet": true, "lighting": true}'::jsonb,
    'active', 'seed', now()
  ),
  -- LAGOS 5: Murtala Muhammed Airport Terminal Garage
  (
    '10000000-0000-4000-8000-000000000005',
    '00000000-0000-4000-8000-000000000002',
    'MMA2 Ikeja Long-Stay Multi-Level Garage',
    'garage',
    ST_SetSRID(ST_MakePoint(3.3212, 6.5774), 4326)::geography,
    ST_GeogFromText('SRID=4326;POLYGON((3.3207 6.5770, 3.3217 6.5770, 3.3217 6.5779, 3.3207 6.5779, 3.3207 6.5770))'),
    450, 210,
    'Domestic Airport Road, Ikeja',
    'Lagos', 'Lagos', 'NG', 'Africa/Lagos', '00:00', '23:59',
    '{"covered": true, "cctv": true, "shuttle": true, "security_24_7": true, "luggage_cart": true}'::jsonb,
    'active', 'seed', now()
  ),
  -- LAGOS 6: Ikoyi Falomo Square Lot
  (
    '10000000-0000-4000-8000-000000000006',
    '00000000-0000-4000-8000-000000000002',
    'Falomo Roundabout Commuter Lot',
    'lot',
    ST_SetSRID(ST_MakePoint(3.4392, 6.4452), 4326)::geography,
    NULL,
    80, 0,
    'Awolowo Road, Falomo, Ikoyi',
    'Lagos', 'Lagos', 'NG', 'Africa/Lagos', '06:30', '22:30',
    '{"cctv": true, "security_24_7": true}'::jsonb,
    'active', 'seed', now()
  ),
  -- LAGOS 7: Yaba Tech Hub Street Bay
  (
    '10000000-0000-4000-8000-000000000007',
    '00000000-0000-4000-8000-000000000002',
    'Herbert Macaulay Tech Corridor Street Zone',
    'street',
    ST_SetSRID(ST_MakePoint(3.3792, 6.5158), 4326)::geography,
    NULL,
    55, 19,
    '296 Herbert Macaulay Way, Sabo, Yaba',
    'Lagos', 'Lagos', 'NG', 'Africa/Lagos', '07:00', '21:00',
    '{"metered": true, "lighting": true}'::jsonb,
    'active', 'seed', now()
  ),
  -- LAGOS 8: Surulere Stadium Event Lot
  (
    '10000000-0000-4000-8000-000000000008',
    '00000000-0000-4000-8000-000000000002',
    'Surulere Bode Thomas Event & Retail Lot',
    'lot',
    ST_SetSRID(ST_MakePoint(3.3568, 6.4926), 4326)::geography,
    ST_GeogFromText('SRID=4326;POLYGON((3.3564 6.4923, 3.3572 6.4923, 3.3572 6.4929, 3.3564 6.4929, 3.3564 6.4923))'),
    150, 88,
    '58 Bode Thomas Street, Surulere',
    'Lagos', 'Lagos', 'NG', 'Africa/Lagos', '06:00', '23:00',
    '{"cctv": true, "oversize_vehicles": true, "lighting": true}'::jsonb,
    'active', 'seed', now()
  ),
  -- LAGOS 9: Oniru / Landmark Beachfront Lot
  (
    '10000000-0000-4000-8000-000000000009',
    '00000000-0000-4000-8000-000000000002',
    'Oniru Water Corporation Event Park',
    'lot',
    ST_SetSRID(ST_MakePoint(3.4475, 6.4253), 4326)::geography,
    ST_GeogFromText('SRID=4326;POLYGON((3.4470 6.4249, 3.4480 6.4249, 3.4480 6.4257, 3.4470 6.4257, 3.4470 6.4249))'),
    200, 14,
    'Water Corporation Drive, Oniru, Victoria Island',
    'Lagos', 'Lagos', 'NG', 'Africa/Lagos', '00:00', '23:59',
    '{"cctv": true, "valet": true, "security_24_7": true, "lighting": true}'::jsonb,
    'active', 'seed', now()
  ),
  -- LAGOS 10: Maryland / Mobolaji Bank Anthony Park & Ride
  (
    '10000000-0000-4000-8000-000000000010',
    '00000000-0000-4000-8000-000000000002',
    'Maryland BRT Interchange Park & Ride',
    'lot',
    ST_SetSRID(ST_MakePoint(3.3679, 6.5718), 4326)::geography,
    NULL,
    110, 62,
    'Ikorodu Road by Maryland Mall, Maryland',
    'Lagos', 'Lagos', 'NG', 'Africa/Lagos', '05:30', '22:30',
    '{"cctv": true, "brt_access": true, "security_24_7": true}'::jsonb,
    'active', 'seed', now()
  ),
  -- OGUN 11: Abeokuta Oke-Ilewo Multi-Level Civic Garage
  (
    '10000000-0000-4000-8000-000000000011',
    '00000000-0000-4000-8000-000000000003',
    'Oke-Ilewo Financial District Multi-Level Garage',
    'garage',
    ST_SetSRID(ST_MakePoint(3.3421, 7.1452), 4326)::geography,
    ST_GeogFromText('SRID=4326;POLYGON((3.3417 7.1449, 3.3425 7.1449, 3.3425 7.1455, 3.3417 7.1455, 3.3417 7.1449))'),
    180, 96,
    'Lalubu Street, Oke-Ilewo, Abeokuta',
    'Abeokuta', 'Ogun', 'NG', 'Africa/Lagos', '06:00', '22:00',
    '{"covered": true, "cctv": true, "security_24_7": true, "accessible": true}'::jsonb,
    'active', 'seed', now()
  ),
  -- OGUN 12: Abeokuta Presidential Boulevard OOPL Lot
  (
    '10000000-0000-4000-8000-000000000012',
    '00000000-0000-4000-8000-000000000003',
    'Presidential Boulevard Conference Surface Lot',
    'lot',
    ST_SetSRID(ST_MakePoint(3.3665, 7.1394), 4326)::geography,
    ST_GeogFromText('SRID=4326;POLYGON((3.3661 7.1390, 3.3670 7.1390, 3.3670 7.1398, 3.3661 7.1398, 3.3661 7.1390))'),
    160, 118,
    'Presidential Boulevard, Kuto, Abeokuta',
    'Abeokuta', 'Ogun', 'NG', 'Africa/Lagos', '06:00', '23:00',
    '{"cctv": true, "oversize_vehicles": true, "security_24_7": true}'::jsonb,
    'active', 'seed', now()
  ),
  -- OGUN 13: Ota Canaanland / Idiroko Corridor Garage
  (
    '10000000-0000-4000-8000-000000000013',
    '00000000-0000-4000-8000-000000000003',
    'Ota Gateway Industrial & Campus Garage',
    'garage',
    ST_SetSRID(ST_MakePoint(3.1653, 6.6789), 4326)::geography,
    ST_GeogFromText('SRID=4326;POLYGON((3.1649 6.6785, 3.1657 6.6785, 3.1657 6.6793, 3.1649 6.6793, 3.1649 6.6785))'),
    210, 84,
    'Km 10 Idiroko Road, Ota',
    'Ota', 'Ogun', 'NG', 'Africa/Lagos', '00:00', '23:59',
    '{"covered": true, "cctv": true, "security_24_7": true, "ev_charging": true}'::jsonb,
    'active', 'seed', now()
  ),
  -- OGUN 14: Mowe / Lagos-Ibadan Expressway Commuter Hub
  (
    '10000000-0000-4000-8000-000000000014',
    '00000000-0000-4000-8000-000000000003',
    'Mowe Expressway Park & Ride Hub',
    'lot',
    ST_SetSRID(ST_MakePoint(3.4428, 6.8012), 4326)::geography,
    ST_GeogFromText('SRID=4326;POLYGON((3.4423 6.8008, 3.4433 6.8008, 3.4433 6.8016, 3.4423 6.8016, 3.4423 6.8008))'),
    250, 142,
    'Lagos-Ibadan Expressway, Mowe, Obafemi Owode',
    'Mowe', 'Ogun', 'NG', 'Africa/Lagos', '00:00', '23:59',
    '{"cctv": true, "security_24_7": true, "restrooms": true, "lighting": true}'::jsonb,
    'active', 'seed', now()
  ),
  -- OGUN 15: Ijebu-Ode Central Market Street & Surface Zone
  (
    '10000000-0000-4000-8000-000000000015',
    '00000000-0000-4000-8000-000000000003',
    'Ijebu-Ode Folagbade Commercial Street Bays',
    'street',
    ST_SetSRID(ST_MakePoint(3.9167, 6.8194), 4326)::geography,
    NULL,
    65, 23,
    'Folagbade Road, Ijebu-Ode',
    'Ijebu-Ode', 'Ogun', 'NG', 'Africa/Lagos', '07:00', '20:00',
    '{"metered": true, "attendant": true}'::jsonb,
    'active', 'seed', now()
  )
ON CONFLICT (id) DO NOTHING;

-- 4. Seed per-level occupancy rows for multi-level garages (and single-level lots)
INSERT INTO public.lot_levels (lot_id, name, capacity, spots_free)
VALUES
  -- LAGOS 1: Adeola Odeku Plaza (300 total -> 114 free)
  ('10000000-0000-4000-8000-000000000001', 'Level 1 (Ground)', 100, 18),
  ('10000000-0000-4000-8000-000000000001', 'Level 2 (Express Deck)', 100, 42),
  ('10000000-0000-4000-8000-000000000001', 'Level 3 (Rooftop)', 100, 54),

  -- LAGOS 2: Marina Waterfront Civic Parkade (240 total -> 28 free)
  ('10000000-0000-4000-8000-000000000002', 'Level 1', 80, 0),
  ('10000000-0000-4000-8000-000000000002', 'Level 2', 80, 9),
  ('10000000-0000-4000-8000-000000000002', 'Level 3', 80, 19),

  -- LAGOS 3: Alausa Secretariat Deck (360 total -> 195 free)
  ('10000000-0000-4000-8000-000000000003', 'Level 1', 120, 35),
  ('10000000-0000-4000-8000-000000000003', 'Level 2', 120, 75),
  ('10000000-0000-4000-8000-000000000003', 'Level 3', 120, 85),

  -- LAGOS 5: MMA2 Ikeja Airport Garage (450 total -> 210 free)
  ('10000000-0000-4000-8000-000000000005', 'Level 1 (Short Stay)', 150, 30),
  ('10000000-0000-4000-8000-000000000005', 'Level 2 (Long Stay)', 150, 82),
  ('10000000-0000-4000-8000-000000000005', 'Level 3 (Rooftop Economy)', 150, 98),

  -- OGUN 11: Oke-Ilewo Abeokuta Garage (180 total -> 96 free)
  ('10000000-0000-4000-8000-000000000011', 'Level 1', 60, 16),
  ('10000000-0000-4000-8000-000000000011', 'Level 2', 60, 38),
  ('10000000-0000-4000-8000-000000000011', 'Level 3', 60, 42),

  -- OGUN 13: Ota Gateway Garage (210 total -> 84 free)
  ('10000000-0000-4000-8000-000000000013', 'Level 1', 70, 14),
  ('10000000-0000-4000-8000-000000000013', 'Level 2', 70, 31),
  ('10000000-0000-4000-8000-000000000013', 'Level 3', 70, 39)
ON CONFLICT (lot_id, name) DO UPDATE
SET capacity = EXCLUDED.capacity,
    spots_free = EXCLUDED.spots_free,
    updated_at = now();

-- 5. Seed pricing plans (NGN base + explicit Espees overrides on selected plans)
INSERT INTO public.lot_prices (lot_id, plan, amount_ngn, espees_amount)
VALUES
  ('10000000-0000-4000-8000-000000000001', 'hourly', 1500.00, 1.4000),
  ('10000000-0000-4000-8000-000000000001', 'daily', 8000.00, 7.5000),
  ('10000000-0000-4000-8000-000000000001', 'monthly', 120000.00, 110.0000),

  ('10000000-0000-4000-8000-000000000002', 'hourly', 1200.00, NULL),
  ('10000000-0000-4000-8000-000000000002', 'daily', 6500.00, NULL),
  ('10000000-0000-4000-8000-000000000002', 'monthly', 95000.00, NULL),

  ('10000000-0000-4000-8000-000000000003', 'hourly', 800.00, NULL),
  ('10000000-0000-4000-8000-000000000003', 'daily', 4500.00, 4.2000),

  ('10000000-0000-4000-8000-000000000004', 'hourly', 1500.00, 1.5000),
  ('10000000-0000-4000-8000-000000000004', 'daily', 9000.00, 8.5000),

  ('10000000-0000-4000-8000-000000000005', 'hourly', 2000.00, 1.9000),
  ('10000000-0000-4000-8000-000000000005', 'daily', 10000.00, 9.5000),
  ('10000000-0000-4000-8000-000000000005', 'monthly', 150000.00, 140.0000),

  ('10000000-0000-4000-8000-000000000006', 'hourly', 1000.00, NULL),
  ('10000000-0000-4000-8000-000000000006', 'daily', 5500.00, NULL),

  ('10000000-0000-4000-8000-000000000007', 'hourly', 500.00, NULL),
  ('10000000-0000-4000-8000-000000000007', 'daily', 2500.00, NULL),

  ('10000000-0000-4000-8000-000000000008', 'hourly', 700.00, NULL),
  ('10000000-0000-4000-8000-000000000008', 'daily', 3500.00, NULL),

  ('10000000-0000-4000-8000-000000000009', 'hourly', 2000.00, 1.8500),
  ('10000000-0000-4000-8000-000000000009', 'daily', 10000.00, 9.2500),

  ('10000000-0000-4000-8000-000000000010', 'hourly', 600.00, NULL),
  ('10000000-0000-4000-8000-000000000010', 'daily', 3000.00, NULL),

  ('10000000-0000-4000-8000-000000000011', 'hourly', 500.00, 0.4500),
  ('10000000-0000-4000-8000-000000000011', 'daily', 2500.00, 2.2500),
  ('10000000-0000-4000-8000-000000000011', 'monthly', 40000.00, 36.0000),

  ('10000000-0000-4000-8000-000000000012', 'hourly', 500.00, NULL),
  ('10000000-0000-4000-8000-000000000012', 'daily', 2500.00, NULL),

  ('10000000-0000-4000-8000-000000000013', 'hourly', 600.00, 0.5500),
  ('10000000-0000-4000-8000-000000000013', 'daily', 3000.00, 2.8000),

  ('10000000-0000-4000-8000-000000000014', 'hourly', 500.00, 0.4500),
  ('10000000-0000-4000-8000-000000000014', 'daily', 2200.00, 2.0000),
  ('10000000-0000-4000-8000-000000000014', 'monthly', 35000.00, 32.0000),

  ('10000000-0000-4000-8000-000000000015', 'hourly', 300.00, NULL),
  ('10000000-0000-4000-8000-000000000015', 'daily', 1500.00, NULL)
ON CONFLICT (lot_id, plan) DO UPDATE
SET amount_ngn = EXCLUDED.amount_ngn,
    espees_amount = EXCLUDED.espees_amount,
    updated_at = now();

-- 6. Seed sample reviews & saved places
INSERT INTO public.reviews (lot_id, user_id, rating, comment)
VALUES
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000004', 5, 'Clean multi-level deck right on Adeola Odeku. Level 2 indicator matched open bays.'),
  ('10000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000005', 4, 'Easy QR entry at Alausa Secretariat and smooth Espees checkout.'),
  ('10000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000004', 5, 'Best covered parking in Oke-Ilewo Abeokuta.')
ON CONFLICT (lot_id, user_id) DO NOTHING;

INSERT INTO public.saved_places (id, user_id, label, location)
VALUES
  (
    '20000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000004',
    'VI Office',
    ST_SetSRID(ST_MakePoint(3.4235, 6.4289), 4326)::geography
  ),
  (
    '20000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000005',
    'Abeokuta Branch',
    ST_SetSRID(ST_MakePoint(3.3430, 7.1458), 4326)::geography
  )
ON CONFLICT (id) DO NOTHING;

-- 7. Seed sample optional bays for Adeola Odeku Plaza & Alausa Secretariat Garage
INSERT INTO public.lot_bays (lot_id, level_id, label, is_ev, ev_power_kw, status)
SELECT
  ll.lot_id,
  ll.id,
  bay.label,
  bay.is_ev,
  bay.ev_power_kw,
  bay.status
FROM public.lot_levels ll
CROSS JOIN (
  VALUES
    ('EV-01', true, 150, 'available'),
    ('EV-02', true, 150, 'available'),
    ('A-01', false, NULL, 'available'),
    ('A-02', false, NULL, 'occupied'),
    ('A-03', false, NULL, 'available'),
    ('A-04', false, NULL, 'available')
) AS bay(label, is_ev, ev_power_kw, status)
WHERE ll.lot_id = '10000000-0000-4000-8000-000000000001'
  AND ll.name = 'Level 1 (Ground)'
ON CONFLICT (lot_id, label) DO NOTHING;

INSERT INTO public.lot_bays (lot_id, level_id, label, is_ev, ev_power_kw, status)
SELECT
  ll.lot_id,
  ll.id,
  bay.label,
  bay.is_ev,
  bay.ev_power_kw,
  bay.status
FROM public.lot_levels ll
CROSS JOIN (
  VALUES
    ('B-01', false, NULL, 'available'),
    ('B-02', false, NULL, 'available'),
    ('B-03', false, NULL, 'occupied'),
    ('EV-05', true, 50, 'available')
) AS bay(label, is_ev, ev_power_kw, status)
WHERE ll.lot_id = '10000000-0000-4000-8000-000000000003'
  AND ll.name = 'Level 1'
ON CONFLICT (lot_id, label) DO NOTHING;

COMMIT;
