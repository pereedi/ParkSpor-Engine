import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  ChevronDown,
  Cpu,
  LocateFixed,
  MapPin,
  Navigation,
  QrCode,
  Radio,
  Satellite,
  Search,
  Star,
} from 'lucide-react';
import { AvailabilityBadge } from '../components/AvailabilityBadge';
import { useRealtimeLotLevels } from '../hooks/useRealtimeLotLevels';
import { apiRequest } from '../lib/api-client';
import { GeocodeResultItem, LotSummary } from '../types/api';

const FEATURED_GARAGE_ID = '10000000-0000-4000-8000-000000000001';

const QUICK_HUBS = [
  { label: 'Victoria Island', lat: 6.4281, lng: 3.4219 },
  { label: 'Alausa Ikeja', lat: 6.6143, lng: 3.3515 },
  { label: 'Lekki Phase 1', lat: 6.4478, lng: 3.4736 },
  { label: 'MMA2 Airport', lat: 6.5774, lng: 3.3212 },
  { label: 'Abeokuta Oke-Ilewo', lat: 7.1452, lng: 3.3421 },
];

const FAQS = [
  {
    q: 'How does ParkSpot detect open parking spots in real-time?',
    a: 'We combine live garage floor sensors and staff/gate ingestion keys with Supabase Realtime updates and rate-limited driver crowd signals to keep bay counts accurate.',
  },
  {
    q: 'Can I reserve spots in advance or only on-demand?',
    a: 'Both. Pick your arrival and departure window to hold a spot immediately, then confirm your QR entry pass with Paystack (NGN) or Espees (ESP).',
  },
  {
    q: 'What do the green, amber, and red availability lights mean?',
    a: 'Green (Available) means >20% of bays are open, Amber (Filling Up) means 20% or fewer bays remain, and Red (Full) means zero open spots.',
  },
  {
    q: 'Where is ParkSpot currently available?',
    a: 'We are live across 15+ hubs in Lagos State (Victoria Island, Marina, Ikeja, Lekki, Ikoyi, Yaba, Surulere, Maryland) and Ogun State (Abeokuta, Ota, Mowe, Ijebu-Ode).',
  },
  {
    q: 'How do lot owners connect their garages?',
    a: 'Register a lot from the Owner Dashboard with your entrance coordinates, aerial boundary polygon, and pricing plans. Once approved, manage levels manually or connect gate sensors via a per-lot API key.',
  },
];

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchText, setSearchText] = useState('');
  const [geocodeResults, setGeocodeResults] = useState<GeocodeResultItem[]>([]);
  const [selectedLevelId, setSelectedLevelId] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Hydrate hero aerial preview card from real backend PostGIS /lots/nearest
  const { data: nearestPreview } = useQuery({
    queryKey: ['landing-nearest-preview'],
    queryFn: () =>
      apiRequest<{ count: number; items: LotSummary[] }>(
        '/lots/nearest?lat=6.4281&lng=3.4219&radius=5000&limit=3',
        { auth: false },
      ),
  });

  // Hydrate Interactive Floor State widget from /lots/:id/levels + Supabase Realtime
  const { data: featuredLevels } = useRealtimeLotLevels(FEATURED_GARAGE_ID);

  const heroLot = nearestPreview?.items?.[0];
  const levels = featuredLevels?.levels ?? [
    {
      id: 'fallback-l1',
      name: 'Level 1 (Ground)',
      capacity: 100,
      spotsFree: 18,
      availabilityStatus: 'filling_up' as const,
      updatedAt: '',
    },
    {
      id: 'fallback-l2',
      name: 'Level 2 (Express Deck)',
      capacity: 100,
      spotsFree: 42,
      availabilityStatus: 'available' as const,
      updatedAt: '',
    },
    {
      id: 'fallback-l3',
      name: 'Level 3 (Rooftop)',
      capacity: 100,
      spotsFree: 54,
      availabilityStatus: 'available' as const,
      updatedAt: '',
    },
  ];

  const activeLevel =
    levels.find((l) => l.id === selectedLevelId) ?? levels[0];

  const handleSearchInput = async (value: string) => {
    setSearchText(value);
    if (value.trim().length < 2) {
      setGeocodeResults([]);
      return;
    }
    try {
      const res = await apiRequest<{ results: GeocodeResultItem[] }>(
        `/geocode?q=${encodeURIComponent(value.trim())}&limit=4`,
        { auth: false },
      );
      setGeocodeResults(res.results);
    } catch {
      setGeocodeResults([]);
    }
  };

  const handleFindNearby = (e: React.FormEvent) => {
    e.preventDefault();
    if (geocodeResults.length > 0) {
      const top = geocodeResults[0];
      navigate(`/explore?lat=${top.lat}&lng=${top.lng}&q=${encodeURIComponent(top.placeName)}`);
      return;
    }
    const hub = QUICK_HUBS.find((h) =>
      h.label.toLowerCase().includes(searchText.trim().toLowerCase()),
    );
    const target = hub ?? QUICK_HUBS[0];
    navigate(`/explore?lat=${target.lat}&lng=${target.lng}&q=${encodeURIComponent(searchText || target.label)}`);
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      navigate(`/explore?lat=${QUICK_HUBS[0].lat}&lng=${QUICK_HUBS[0].lng}`);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        navigate(`/explore?lat=${pos.coords.latitude}&lng=${pos.coords.longitude}`);
      },
      () => {
        navigate(`/explore?lat=${QUICK_HUBS[0].lat}&lng=${QUICK_HUBS[0].lng}`);
      },
    );
  };

  return (
    <div className="bg-[#F8FAFC]">
      {/* 1. HERO SECTION */}
      <section className="mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6 lg:px-8 lg:pt-16">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          {/* Left copy + search */}
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              Real-Time Satellite & Sensor Network
            </div>

            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-navy sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
              Stop circling.
              <br />
              Start parking.
            </h1>

            <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
              Find guaranteed parking spots in seconds with live aerial mapping,
              floor-by-floor occupancy sensors, and walking distance
              recommendations straight to your door.
            </p>

            {/* Search bar */}
            <form
              onSubmit={handleFindNearby}
              className="relative mt-7 flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-card sm:flex-row sm:items-center"
            >
              <div className="flex flex-1 items-center gap-2.5 px-3">
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => void handleSearchInput(e.target.value)}
                  placeholder="Search Lagos, Ogun, landmark, or venue address"
                  className="w-full bg-transparent py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleUseGps}
                  title="Use current GPS location"
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-navy"
                >
                  <LocateFixed className="h-4 w-4" />
                </button>
              </div>
              <button
                type="submit"
                className="rounded-xl bg-navy px-5 py-3 text-sm font-semibold text-white transition hover:bg-navy-light"
              >
                Find Parking Nearby
              </button>

              {/* Geocode autocomplete dropdown */}
              {geocodeResults.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-20 mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-float">
                  {geocodeResults.map((item) => (
                    <button
                      key={`${item.lat}-${item.lng}-${item.placeName}`}
                      type="button"
                      onClick={() =>
                        navigate(
                          `/explore?lat=${item.lat}&lng=${item.lng}&q=${encodeURIComponent(item.placeName)}`,
                        )
                      }
                      className="flex w-full items-center gap-2.5 border-b border-slate-100 px-4 py-2.5 text-left text-sm text-slate-700 last:border-none hover:bg-slate-50"
                    >
                      <MapPin className="h-4 w-4 shrink-0 text-emerald-500" />
                      <span className="truncate">{item.placeName}</span>
                    </button>
                  ))}
                </div>
              )}
            </form>

            {/* Quick-pick Lagos & Ogun hubs */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Popular:
              </span>
              {QUICK_HUBS.map((hub) => (
                <Link
                  key={hub.label}
                  to={`/explore?lat=${hub.lat}&lng=${hub.lng}&q=${encodeURIComponent(hub.label)}`}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 transition hover:border-navy/30 hover:text-navy"
                >
                  {hub.label}
                </Link>
              ))}
            </div>
          </div>

          {/* Right Aerial Map Preview Card */}
          <div className="lg:col-span-6">
            <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-[#DCE8F2] via-[#E8F1F5] to-[#D4EBE2] p-5 shadow-float">
              {/* Top floating badges */}
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-navy shadow-sm">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  LIVE AERIAL MAP VIEW
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/95 px-3 py-1.5 text-xs font-semibold text-navy shadow-sm">
                  <Navigation className="h-3.5 w-3.5 text-emerald-600" />
                  {heroLot?.walking
                    ? `${Math.max(1, Math.round(heroLot.walking.durationSeconds / 60))} min walk`
                    : '3 min walk'}
                </span>
              </div>

              {/* Stylized aerial grid with live pins */}
              <div className="relative mt-4 h-72 overflow-hidden rounded-2xl border border-white/60 bg-[#0A2540]/[0.06] sm:h-80">
                <svg
                  className="h-full w-full opacity-35"
                  viewBox="0 0 400 300"
                  fill="none"
                >
                  <path d="M0 70H400M0 150H400M0 230H400" stroke="#64748B" strokeWidth="1.5" />
                  <path d="M80 0V300M200 0V300M320 0V300" stroke="#64748B" strokeWidth="1.5" />
                  <rect x="95" y="85" width="90" height="50" rx="6" fill="#10B981" fillOpacity="0.25" stroke="#10B981" strokeWidth="1.5" />
                  <rect x="215" y="165" width="90" height="50" rx="6" fill="#0A2540" fillOpacity="0.15" stroke="#0A2540" strokeWidth="1.2" />
                </svg>

                {/* Live pins */}
                <Link
                  to={heroLot ? `/lots/${heroLot.id}` : '/explore'}
                  className="absolute left-[26%] top-[30%] flex items-center gap-1.5 rounded-full bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white shadow-lg transition hover:scale-105"
                >
                  <span className="h-2 w-2 rounded-full bg-white" />
                  {heroLot?.spotsFree ?? 114} open
                </Link>

                <Link
                  to="/explore?lat=6.4511&lng=3.3903"
                  className="absolute right-[18%] top-[56%] flex items-center gap-1.5 rounded-full bg-amber-500 px-3 py-1.5 text-xs font-bold text-white shadow-lg transition hover:scale-105"
                >
                  28 left
                </Link>

                <Link
                  to="/explore?lat=6.4452&lng=3.4392"
                  className="absolute left-[14%] bottom-[22%] flex items-center gap-1.5 rounded-full bg-red-500 px-2.5 py-1 text-[11px] font-bold text-white shadow-md"
                >
                  Full
                </Link>
              </div>

              {/* Bottom live lot card */}
              <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl bg-white/95 p-3.5 shadow-sm">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-sm font-extrabold text-white">
                    P
                  </span>
                  <div>
                    <p className="text-sm font-bold text-navy tabular-nums">
                      {heroLot
                        ? `${heroLot.spotsFree ?? heroLot.capacity} / ${heroLot.capacity} Spots`
                        : '114 / 300 Spots'}
                    </p>
                    <p className="text-xs text-slate-500">
                      {heroLot?.name ?? 'Adeola Odeku Plaza Multi-Storey Garage'}
                    </p>
                  </div>
                </div>
                <Link
                  to={heroLot ? `/lots/${heroLot.id}` : '/explore'}
                  className="inline-flex items-center gap-1 rounded-xl bg-navy px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-navy-light"
                >
                  Reserve <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. METRICS BAR */}
      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 py-8 sm:px-6 lg:grid-cols-4 lg:px-8">
          <div className="text-center">
            <p className="text-2xl font-extrabold text-navy sm:text-3xl">99.4%</p>
            <p className="mt-1 text-xs font-semibold text-slate-600">
              Sensor & Level Accuracy
            </p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-extrabold text-navy sm:text-3xl">15+ Hubs</p>
            <p className="mt-1 text-xs font-semibold text-slate-600">
              Lagos & Ogun Coverage
            </p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-extrabold text-navy sm:text-3xl">NGN + ESP</p>
            <p className="mt-1 text-xs font-semibold text-slate-600">
              Paystack & Espees Checkout
            </p>
          </div>
          <div className="text-center">
            <p className="flex items-center justify-center gap-1.5 text-2xl font-extrabold text-navy sm:text-3xl">
              4.9 <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
            </p>
            <p className="mt-1 text-xs font-semibold text-slate-600">
              Verified Driver Rating
            </p>
          </div>
        </div>
      </section>

      {/* 3. HOW IT WORKS (3 SMART STEPS) */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="text-center">
          <span className="inline-block rounded-full bg-navy/5 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-navy">
            From Satellite To Door
          </span>
          <h2 className="mt-3 text-3xl font-extrabold text-navy">
            How ParkSpot guides you in 3 smart steps
          </h2>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-600">
            Engineered to eliminate circling blocks, guesswork, and frantic meter
            searching before major meetings.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {[
            {
              step: '1',
              title: 'See Real-Time Availability',
              desc: 'PostGIS spatial search and live garage sensors highlight open bays in green, filling lots in amber, and full lots in red.',
              cta: 'Explore the live map',
              to: '/explore',
            },
            {
              step: '2',
              title: 'Know Before You Go',
              desc: 'Inspect exact floor-level availability (Level 1, 2, 3) and dual-currency NGN & Espees rates before pulling into the entrance.',
              cta: 'Check floor status',
              to: `/lots/${FEATURED_GARAGE_ID}`,
            },
            {
              step: '3',
              title: 'Walk Less, Park Smarter',
              desc: 'Compare top 3 AI-ranked lots by walking time, price, and open spots, then lock your bay with an instant QR pass.',
              cta: 'Get smart advice',
              to: '/explore',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-card"
            >
              <div>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-navy text-xs font-bold text-white">
                  {item.step}
                </span>
                <h3 className="mt-4 text-lg font-bold text-navy">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {item.desc}
                </p>
              </div>
              <Link
                to={item.to}
                className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 hover:text-emerald-700"
              >
                {item.cta} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* 4. 4-CARD FEATURE GRID */}
      <section id="features" className="bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">
                Cutting-Edge Infrastructure
              </span>
              <h2 className="mt-2 text-3xl font-extrabold text-navy">
                Engineered for frictionless urban mobility
              </h2>
            </div>
            <p className="max-w-md text-sm text-slate-600">
              Combining aerial boundary polygons, live floor telemetry, and
              instant dual-currency reservations.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Satellite,
                tint: 'bg-blue-50 text-blue-600',
                title: 'Aerial Boundary Mapping',
                desc: 'PostGIS entrance points and polygon footprints show exact entry gates and lot layouts.',
                foot: 'SUB-METER PRECISION',
              },
              {
                icon: Navigation,
                tint: 'bg-emerald-50 text-emerald-600',
                title: 'Door-to-Door Match',
                desc: 'Smart Advice ranks the top 3 lots by real walking time, price, and free spots.',
                foot: 'STREET WALKING ROUTES',
              },
              {
                icon: QrCode,
                tint: 'bg-indigo-50 text-indigo-600',
                title: 'Instant Reservation',
                desc: 'Lock your spot with a timed hold and confirm with Paystack or Espees for a QR gate pass.',
                foot: 'GUARANTEED ENTRY',
              },
              {
                icon: Cpu,
                tint: 'bg-amber-50 text-amber-600',
                title: 'Sensor Integration',
                desc: 'Idempotent gate & sensor ingestion streams floor updates live via Supabase Realtime.',
                foot: 'LIVE TELEMETRY',
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5"
                >
                  <div>
                    <span
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${feat.tint}`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <h3 className="mt-4 text-base font-bold text-navy">
                      {feat.title}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600">
                      {feat.desc}
                    </p>
                  </div>
                  <p className="mt-5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {feat.foot}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. INTERACTIVE PARKING FLOOR STATE WIDGET (REALTIME) */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid items-center gap-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-card lg:grid-cols-12 lg:p-10">
          <div className="lg:col-span-6">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
              <Radio className="h-3.5 w-3.5" />
              Live Floor Telemetry (Supabase Realtime)
            </span>
            <h2 className="mt-2 text-2xl font-extrabold text-navy sm:text-3xl">
              Interactive Parking Floor State
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Toggle between Adeola Odeku Plaza levels to inspect live open bays
              before you drive up the ramp.
            </p>

            <div className="mt-5 flex flex-wrap gap-2">
              {levels.map((lvl) => {
                const selected = lvl.id === activeLevel?.id;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => setSelectedLevelId(lvl.id)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      selected
                        ? 'bg-navy text-white shadow-sm'
                        : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {lvl.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dark Navy Status Card */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl bg-navy p-5 text-white shadow-float">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Adeola Odeku Plaza • Live Bay Status
                </span>
                <span className="text-xs font-semibold text-emerald-400 tabular-nums">
                  {featuredLevels?.totalSpotsFree ?? 114} open total
                </span>
              </div>

              <div className="mt-3 space-y-2.5">
                {levels.map((lvl) => {
                  const isSelected = lvl.id === activeLevel?.id;
                  return (
                    <div
                      key={lvl.id}
                      onClick={() => setSelectedLevelId(lvl.id)}
                      className={`flex cursor-pointer items-center justify-between rounded-xl px-3.5 py-2.5 transition ${
                        isSelected
                          ? 'bg-white/15 ring-1 ring-emerald-400/50'
                          : 'bg-white/5 hover:bg-white/10'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-semibold">{lvl.name}</p>
                        <p className="text-[11px] text-slate-300 tabular-nums">
                          {lvl.spotsFree} / {lvl.capacity} spots free
                        </p>
                      </div>
                      <AvailabilityBadge
                        status={lvl.availabilityStatus}
                        spotsFree={lvl.spotsFree}
                        dark
                      />
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                <span className="text-xs text-slate-300">
                  Selected: <strong className="text-white">{activeLevel?.name}</strong>
                </span>
                <Link
                  to={`/lots/${FEATURED_GARAGE_ID}`}
                  className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-600"
                >
                  Book Now
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. OWNER CTA BANNER */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-gradient-to-r from-[#06182B] via-[#0A2540] to-[#113A63] p-8 text-white shadow-float sm:p-12">
          <span className="inline-block rounded-full bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
            Commercial & Municipal Partners
          </span>
          <h2 className="mt-3 text-3xl font-extrabold sm:text-4xl">
            Own a parking lot or garage?
            <br />
            Monetize unused capacity.
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-300">
            List your facility in minutes, draw your aerial entrance & polygon,
            accept NGN and Espees reservations, and track live occupancy and
            earnings from your Owner Dashboard.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to="/owner"
              className="rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-600"
            >
              Register Your Lot
            </Link>
            <Link
              to="/owner"
              className="rounded-xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
            >
              View Owner Dashboard
            </Link>
          </div>
        </div>
      </section>

      {/* 7. FAQ ACCORDION */}
      <section id="faq" className="mx-auto max-w-3xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="text-center">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Got Questions?
          </span>
          <h2 className="mt-2 text-2xl font-extrabold text-navy sm:text-3xl">
            Frequently Asked Questions
          </h2>
        </div>

        <div className="mt-8 space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={item.q}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-semibold text-navy"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-slate-100 px-5 py-3.5 text-sm leading-relaxed text-slate-600">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
