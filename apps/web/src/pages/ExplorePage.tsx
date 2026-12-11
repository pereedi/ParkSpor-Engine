import React, { useCallback, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Bookmark,
  BookmarkPlus,
  Compass,
  Footprints,
  LocateFixed,
  MapPin,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { AerialMap } from '../components/AerialMap';
import { AvailabilityBadge } from '../components/AvailabilityBadge';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api-client';
import {
  AdviceRecommendation,
  CoverageResponse,
  GeocodeResultItem,
  LotSummary,
  SavedPlace,
} from '../types/api';

const DEFAULT_LAGOS = { lat: 6.4281, lng: 3.4219 };

export const ExplorePage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialLat = Number(searchParams.get('lat')) || DEFAULT_LAGOS.lat;
  const initialLng = Number(searchParams.get('lng')) || DEFAULT_LAGOS.lng;

  const [center, setCenter] = useState({ lat: initialLat, lng: initialLng });
  const [bounds, setBounds] = useState<{
    north: number;
    south: number;
    east: number;
    west: number;
  } | null>(null);
  const [radius, setRadius] = useState(5000);
  const [activeTab, setActiveTab] = useState<'nearest' | 'advice'>('nearest');
  const [selectedLotId, setSelectedLotId] = useState<string | null>(null);

  const [searchText, setSearchText] = useState(searchParams.get('q') || '');
  const [geocodeItems, setGeocodeItems] = useState<GeocodeResultItem[]>([]);

  // Coverage notification state
  const [notifyEmail, setNotifyEmail] = useState(user?.email || '');
  const [notifyCity, setNotifyCity] = useState('');
  const [notifyCountry, setNotifyCountry] = useState('NG');
  const [notifySent, setNotifySent] = useState<string | null>(null);

  // Save place modal state
  const [placeLabel, setPlaceLabel] = useState('');
  const [savingPlace, setSavingPlace] = useState(false);

  const selectCenter = useCallback(
    (lat: number, lng: number, label?: string) => {
      setCenter({ lat, lng });
      const next = new URLSearchParams();
      next.set('lat', String(lat));
      next.set('lng', String(lng));
      if (label) next.set('q', label);
      setSearchParams(next, { replace: true });
      setGeocodeItems([]);
    },
    [setSearchParams],
  );

  // 1. Nearest Lots (with straight-line + top-5 walking routes + NGN/ESP prices)
  const { data: nearestData, isLoading: nearestLoading } = useQuery({
    queryKey: ['lots-nearest', center.lat, center.lng, radius],
    queryFn: () =>
      apiRequest<{ espeesPerNgn: number; count: number; items: LotSummary[] }>(
        `/lots/nearest?lat=${center.lat}&lng=${center.lng}&radius=${radius}&limit=20`,
        { auth: false },
      ),
  });

  // 2. Viewport In-Bounds Lots for Aerial Map
  const { data: boundsData } = useQuery({
    queryKey: ['lots-in-bounds', bounds],
    enabled: Boolean(bounds),
    queryFn: () =>
      apiRequest<{ count: number; items: LotSummary[] }>(
        `/lots/in-bounds?north=${bounds!.north}&south=${bounds!.south}&east=${bounds!.east}&west=${bounds!.west}&limit=100`,
        { auth: false },
      ),
  });

  // 3. Smart Advice (Top 3 ranked by walking time, price, availability)
  const { data: adviceData, isLoading: adviceLoading } = useQuery({
    queryKey: ['lots-advice', center.lat, center.lng, radius],
    enabled: activeTab === 'advice',
    queryFn: () =>
      apiRequest<{ recommendations: AdviceRecommendation[] }>(
        `/advice?lat=${center.lat}&lng=${center.lng}&destLat=${center.lat}&destLng=${center.lng}&radius=${radius}`,
        { auth: false },
      ),
  });

  // 4. Coverage check
  const { data: coverageData } = useQuery({
    queryKey: ['coverage', center.lat, center.lng],
    queryFn: () =>
      apiRequest<CoverageResponse>(
        `/coverage?lat=${center.lat}&lng=${center.lng}&radius=15000`,
        { auth: false },
      ),
  });

  // 5. Saved Places (when authenticated)
  const { data: savedPlaces } = useQuery({
    queryKey: ['saved-places'],
    enabled: Boolean(user),
    queryFn: () => apiRequest<SavedPlace[]>('/saved-places'),
  });

  const mapLots = useMemo(() => {
    const map = new Map<string, LotSummary>();
    for (const l of boundsData?.items ?? []) map.set(l.id, l);
    for (const l of nearestData?.items ?? []) map.set(l.id, l);
    return Array.from(map.values());
  }, [boundsData, nearestData]);

  const handleGeocodeChange = async (value: string) => {
    setSearchText(value);
    if (value.trim().length < 2) {
      setGeocodeItems([]);
      return;
    }
    try {
      const res = await apiRequest<{ results: GeocodeResultItem[] }>(
        `/geocode?q=${encodeURIComponent(value.trim())}&limit=5`,
        { auth: false },
      );
      setGeocodeItems(res.results);
    } catch {
      setGeocodeItems([]);
    }
  };

  const handleGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      selectCenter(pos.coords.latitude, pos.coords.longitude, 'Current GPS');
    });
  };

  const handleSavePlace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!placeLabel.trim()) return;
    setSavingPlace(true);
    try {
      await apiRequest('/saved-places', {
        method: 'POST',
        body: {
          label: placeLabel.trim(),
          lat: center.lat,
          lng: center.lng,
        },
      });
      setPlaceLabel('');
      await queryClient.invalidateQueries({ queryKey: ['saved-places'] });
    } finally {
      setSavingPlace(false);
    }
  };

  const handleDeletePlace = async (id: string) => {
    await apiRequest(`/saved-places/${id}`, { method: 'DELETE' });
    await queryClient.invalidateQueries({ queryKey: ['saved-places'] });
  };

  const handleCoverageNotify = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest<{ message: string }>('/coverage/notify', {
      method: 'POST',
      auth: false,
      body: {
        emailOrUser: notifyEmail || user?.email || 'driver@parkspot.ng',
        city: notifyCity || 'Uncovered City',
        countryCode: notifyCountry || 'NG',
        lat: center.lat,
        lng: center.lng,
      },
    });
    setNotifySent(res.message);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Top search & controls */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-card lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => void handleGeocodeChange(e.target.value)}
              placeholder="Search address, venue, or city (e.g. Victoria Island, Abeokuta)"
              className="w-full bg-transparent text-sm text-slate-900 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleGps}
              title="Use GPS"
              className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-navy"
            >
              <LocateFixed className="h-4 w-4" />
            </button>
          </div>
          {geocodeItems.length > 0 && (
            <div className="absolute left-0 right-0 top-full z-[500] mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-float">
              {geocodeItems.map((item) => (
                <button
                  key={`${item.lat}-${item.lng}-${item.placeName}`}
                  type="button"
                  onClick={() => {
                    setSearchText(item.placeName);
                    selectCenter(item.lat, item.lng, item.placeName);
                  }}
                  className="flex w-full items-center gap-2 border-b border-slate-100 px-3.5 py-2.5 text-left text-xs text-slate-700 last:border-none hover:bg-slate-50"
                >
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  <span className="truncate">{item.placeName}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={radius}
            onChange={(e) => setRadius(Number(e.target.value))}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-navy"
          >
            <option value={2000}>Within 2 km</option>
            <option value={5000}>Within 5 km</option>
            <option value={15000}>Within 15 km</option>
            <option value={40000}>Within 40 km</option>
          </select>

          <button
            type="button"
            onClick={() => selectCenter(6.4281, 3.4219, 'Victoria Island')}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:text-navy"
          >
            Lagos VI
          </button>
          <button
            type="button"
            onClick={() => selectCenter(6.6143, 3.3515, 'Alausa Ikeja')}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:text-navy"
          >
            Ikeja
          </button>
          <button
            type="button"
            onClick={() => selectCenter(7.1452, 3.3421, 'Abeokuta')}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:text-navy"
          >
            Abeokuta
          </button>
        </div>
      </div>

      {/* Saved Places bar (for logged-in drivers) */}
      {user && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1 font-bold text-navy">
            <Bookmark className="h-3.5 w-3.5 text-emerald-600" />
            Saved Places:
          </span>
          {(savedPlaces ?? []).map((sp) => (
            <div
              key={sp.id}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 pl-3 pr-1.5 py-1"
            >
              <button
                type="button"
                onClick={() =>
                  selectCenter(sp.location.lat, sp.location.lng, sp.label)
                }
                className="font-semibold text-navy hover:underline"
              >
                {sp.label}
              </button>
              <button
                type="button"
                onClick={() => void handleDeletePlace(sp.id)}
                className="rounded-full p-0.5 text-slate-400 hover:text-red-500"
                title="Remove saved place"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
          <form onSubmit={handleSavePlace} className="ml-auto flex items-center gap-1.5">
            <input
              type="text"
              value={placeLabel}
              onChange={(e) => setPlaceLabel(e.target.value)}
              placeholder="Label (e.g. Office)"
              className="w-32 rounded-lg border border-slate-200 px-2.5 py-1 text-xs focus:border-navy focus:outline-none"
            />
            <button
              type="submit"
              disabled={savingPlace || !placeLabel.trim()}
              className="inline-flex items-center gap-1 rounded-lg bg-navy px-2.5 py-1 font-semibold text-white disabled:opacity-50"
            >
              <BookmarkPlus className="h-3 w-3" />
              Save Pin
            </button>
          </form>
        </div>
      )}

      {/* Uncovered area notice + notify form */}
      {coverageData && !coverageData.covered && (
        <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
            <div>
              <p className="text-sm font-bold text-amber-900">
                No ParkSpot hubs in this area yet
              </p>
              <p className="text-xs text-amber-800">
                Nearest covered hub: <strong>{coverageData.nearestCoveredCity || 'Lagos'}</strong>
                {coverageData.nearestLotDistanceMeters
                  ? ` (~${Math.round(coverageData.nearestLotDistanceMeters / 1000)} km away)`
                  : ''}
                . Leave your email to get notified when we launch here.
              </p>
            </div>
            {notifySent ? (
              <span className="rounded-xl bg-emerald-100 px-3 py-2 text-xs font-semibold text-emerald-800">
                {notifySent}
              </span>
            ) : (
              <form
                onSubmit={handleCoverageNotify}
                className="flex flex-wrap items-center gap-2"
              >
                <input
                  type="text"
                  required
                  value={notifyCity}
                  onChange={(e) => setNotifyCity(e.target.value)}
                  placeholder="City"
                  className="w-28 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  required
                  maxLength={2}
                  value={notifyCountry}
                  onChange={(e) => setNotifyCountry(e.target.value.toUpperCase())}
                  placeholder="NG"
                  className="w-14 rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-center text-xs uppercase"
                />
                <input
                  type="email"
                  required
                  value={notifyEmail}
                  onChange={(e) => setNotifyEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-44 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Notify Me
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Main Split: List/Advice + Interactive Aerial Map */}
      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        {/* Left column: Tabs (Nearest vs Smart Advice) */}
        <div className="flex flex-col gap-3 lg:col-span-5">
          <div className="grid grid-cols-2 rounded-xl border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setActiveTab('nearest')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                activeTab === 'nearest'
                  ? 'bg-navy text-white'
                  : 'text-slate-600 hover:text-navy'
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              Nearest ({nearestData?.count ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('advice')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                activeTab === 'advice'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 hover:text-navy'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Smart Advice (Top 3)
            </button>
          </div>

          <div className="max-h-[600px] space-y-3 overflow-y-auto pr-1">
            {activeTab === 'nearest' &&
              (nearestLoading ? (
                <p className="p-6 text-center text-sm text-slate-500">
                  Searching nearby parking lots...
                </p>
              ) : (nearestData?.items ?? []).length === 0 ? (
                <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
                  No active lots within {radius / 1000} km. Try expanding the radius.
                </p>
              ) : (
                (nearestData?.items ?? []).map((lot) => (
                  <LotCard
                    key={lot.id}
                    lot={lot}
                    selected={lot.id === selectedLotId}
                    onHover={() => setSelectedLotId(lot.id)}
                  />
                ))
              ))}

            {activeTab === 'advice' &&
              (adviceLoading ? (
                <p className="p-6 text-center text-sm text-slate-500">
                  Ranking top 3 lots by walking time, price & availability...
                </p>
              ) : (adviceData?.recommendations ?? []).length === 0 ? (
                <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
                  No recommendations found for this area.
                </p>
              ) : (
                (adviceData?.recommendations ?? []).map((rec) => (
                  <LotCard
                    key={rec.lot.id}
                    lot={rec.lot}
                    rank={rec.rank}
                    reason={rec.reason}
                    selected={rec.lot.id === selectedLotId}
                    onHover={() => setSelectedLotId(rec.lot.id)}
                  />
                ))
              ))}
          </div>
        </div>

        {/* Right column: Aerial Satellite Map */}
        <div className="h-[440px] lg:col-span-7 lg:h-[650px]">
          <AerialMap
            center={center}
            lots={mapLots}
            selectedLotId={selectedLotId}
            onSelectLot={(lot) => setSelectedLotId(lot.id)}
            onBoundsChange={setBounds}
          />
        </div>
      </div>
    </div>
  );
};

const LotCard: React.FC<{
  lot: LotSummary;
  rank?: number;
  reason?: string;
  selected?: boolean;
  onHover: () => void;
}> = ({ lot, rank, reason, selected, onHover }) => {
  const hourly = lot.prices.find((p) => p.plan === 'hourly') ?? lot.prices[0];
  const walkMin = lot.walking
    ? Math.max(1, Math.round(lot.walking.durationSeconds / 60))
    : null;

  return (
    <div
      onMouseEnter={onHover}
      className={`rounded-2xl border bg-white p-4 transition ${
        selected
          ? 'border-navy shadow-float ring-1 ring-navy/20'
          : 'border-slate-200 shadow-card hover:border-slate-300'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            {rank && (
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-[11px] font-bold text-white">
                #{rank}
              </span>
            )}
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600">
              {lot.type}
            </span>
            <h3 className="text-sm font-bold text-navy">{lot.name}</h3>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {lot.address}, {lot.city}
          </p>
        </div>
        <AvailabilityBadge
          status={lot.availabilityStatus}
          spotsFree={lot.spotsFree}
        />
      </div>

      {reason && (
        <p className="mt-2 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800">
          {reason}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <div className="flex items-center gap-3 text-xs text-slate-600 tabular-nums">
          {walkMin !== null && (
            <span className="inline-flex items-center gap-1 font-medium text-navy">
              <Footprints className="h-3.5 w-3.5 text-emerald-600" />
              {walkMin} min ({lot.walking?.distanceMeters}m)
              {lot.walking?.isApproximate && (
                <span className="text-[10px] text-slate-400">~approx</span>
              )}
            </span>
          )}
          {hourly && (
            <span className="font-semibold text-navy">
              ₦{hourly.amountNgn.toLocaleString()} / {hourly.amountEspees} ESP
            </span>
          )}
        </div>

        <Link
          to={`/lots/${lot.id}`}
          className="inline-flex items-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-navy-light"
        >
          Details & Book <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
};
