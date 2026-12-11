import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  KeyRound,
  Layers,
  Plus,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiClientError, apiRequest } from '../lib/api-client';
import {
  LotLevelsResponse,
  LotType,
  OwnerStatsResponse,
  PricePlan,
} from '../types/api';

interface OwnerLotItem {
  id: string;
  name: string;
  type: LotType;
  status: string;
  capacity: number;
  spotsFree: number | null;
  entrance: { lat: number; lng: number };
  address: string;
  city: string;
  state: string | null;
  photos: string[];
}

interface OwnerBookingItem {
  id: string;
  lotId: string;
  lotName: string;
  levelName: string | null;
  driverName: string | null;
  spotsCount: number;
  currency: string;
  startsAt: string;
  endsAt: string;
  status: string;
  totalNgn: number;
  totalEspees: number;
}

export const OwnerPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'lots' | 'new' | 'bookings'>('lots');
  const [selectedLotId, setSelectedLotId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rotatedKey, setRotatedKey] = useState<string | null>(null);

  // Create lot form state
  const [name, setName] = useState('');
  const [type, setType] = useState<LotType>('lot');
  const [lat, setLat] = useState('6.4281');
  const [lng, setLng] = useState('3.4219');
  const [capacity, setCapacity] = useState(80);
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Lagos');
  const [stateName, setStateName] = useState('Lagos');
  const [hourlyNgn, setHourlyNgn] = useState(1000);
  const [polygonText, setPolygonText] = useState('');

  // Quick level upsert form
  const [newLevelName, setNewLevelName] = useState('Level 1');
  const [newLevelCap, setNewLevelCap] = useState(50);
  const [newLevelFree, setNewLevelFree] = useState(50);

  // Quick price update form
  const [pricePlan, setPricePlan] = useState<PricePlan>('hourly');
  const [priceNgn, setPriceNgn] = useState(1200);
  const [priceEsp, setPriceEsp] = useState('');

  const isAuthorized = user && (user.role === 'owner' || user.role === 'admin');

  const { data: stats } = useQuery({
    queryKey: ['owner-stats'],
    enabled: Boolean(isAuthorized),
    queryFn: () => apiRequest<OwnerStatsResponse>('/owner/stats'),
  });

  const { data: lots } = useQuery({
    queryKey: ['owner-lots'],
    enabled: Boolean(isAuthorized),
    queryFn: () => apiRequest<OwnerLotItem[]>('/owner/lots'),
  });

  const { data: bookings } = useQuery({
    queryKey: ['owner-bookings'],
    enabled: Boolean(isAuthorized && tab === 'bookings'),
    queryFn: () => apiRequest<OwnerBookingItem[]>('/owner/bookings'),
  });

  const { data: selectedLevels } = useQuery({
    queryKey: ['owner-lot-levels', selectedLotId],
    enabled: Boolean(isAuthorized && selectedLotId),
    queryFn: () =>
      apiRequest<LotLevelsResponse>(`/lots/${selectedLotId}/levels`, {
        auth: false,
      }),
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-navy">Owner Sign-In Required</h1>
        <p className="mt-2 text-sm text-slate-600">
          Log in with an Owner or Admin account to manage parking facilities.
        </p>
        <Link
          to="/login"
          className="mt-5 inline-block rounded-xl bg-navy px-5 py-2.5 text-sm font-semibold text-white"
        >
          Log In
        </Link>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-navy">Owner Role Required</h1>
        <p className="mt-2 text-sm text-slate-600">
          Your current role is <strong>{user.role}</strong>. Ask an admin to
          upgrade your profile to <strong>owner</strong> to list lots.
        </p>
      </div>
    );
  }

  const handleCreateLot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      let areaPolygon: unknown = undefined;
      if (polygonText.trim()) {
        areaPolygon = JSON.parse(polygonText.trim());
      }
      await apiRequest('/owner/lots', {
        method: 'POST',
        body: {
          name,
          type,
          entrance: { lat: Number(lat), lng: Number(lng) },
          areaPolygon,
          capacity: Number(capacity),
          address,
          city,
          state: stateName,
          prices: [{ plan: 'hourly', amountNgn: Number(hourlyNgn) }],
        },
      });
      setNotice('Lot submitted in pending status for Admin approval.');
      setName('');
      setAddress('');
      setPolygonText('');
      setTab('lots');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['owner-lots'] }),
        queryClient.invalidateQueries({ queryKey: ['owner-stats'] }),
      ]);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to submit lot.',
      );
    }
  };

  const handlePhotoUpload = async (lotId: string, file: File) => {
    setError(null);
    setNotice(null);
    const form = new FormData();
    form.append('file', file);
    try {
      await apiRequest(`/owner/lots/${lotId}/photos`, {
        method: 'POST',
        body: form,
        isMultipart: true,
      });
      setNotice('Photo uploaded to Supabase Storage.');
      await queryClient.invalidateQueries({ queryKey: ['owner-lots'] });
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Photo upload failed.',
      );
    }
  };

  const handleSavePrice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLotId) return;
    setError(null);
    try {
      await apiRequest(`/owner/lots/${selectedLotId}/prices`, {
        method: 'PUT',
        body: {
          prices: [
            {
              plan: pricePlan,
              amountNgn: Number(priceNgn),
              espeesAmount: priceEsp ? Number(priceEsp) : null,
            },
          ],
        },
      });
      setNotice(`Updated ${pricePlan} price for lot.`);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to update price.',
      );
    }
  };

  const handleUpsertLevel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLotId) return;
    setError(null);
    try {
      await apiRequest(`/lots/${selectedLotId}/levels`, {
        method: 'POST',
        body: {
          name: newLevelName,
          capacity: Number(newLevelCap),
          spotsFree: Number(newLevelFree),
        },
      });
      setNotice(`Saved floor level '${newLevelName}'.`);
      await queryClient.invalidateQueries({
        queryKey: ['owner-lot-levels', selectedLotId],
      });
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to save level.',
      );
    }
  };

  const handleAdjustLevelSpots = async (
    lotId: string,
    levelId: string,
    nextSpots: number,
  ) => {
    await apiRequest(`/lots/${lotId}/levels/${levelId}`, {
      method: 'PATCH',
      body: { spotsFree: Math.max(0, nextSpots) },
    });
    await queryClient.invalidateQueries({
      queryKey: ['owner-lot-levels', lotId],
    });
  };

  const handleRotateApiKey = async (lotId: string) => {
    const res = await apiRequest<{ apiKey: string }>(
      `/lots/${lotId}/api-key/rotate`,
      { method: 'POST' },
    );
    setRotatedKey(res.apiKey);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy">
            Lot Owner Dashboard
          </h1>
          <p className="text-sm text-slate-600">
            Monitor occupancy, NGN & Espees earnings, live floor levels, and sensor keys.
          </p>
        </div>
        <div className="flex gap-2">
          {(
            [
              { id: 'lots', label: 'My Lots' },
              { id: 'new', label: '+ Register Lot' },
              { id: 'bookings', label: 'Bookings' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                tab === t.id
                  ? 'bg-navy text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Stats Grid */}
      {stats && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <p className="text-xs font-semibold text-slate-500">
              Portfolio Occupancy
            </p>
            <p className="mt-1 text-2xl font-extrabold text-navy tabular-nums">
              {stats.occupancy.occupancyRatePercent}%
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {stats.occupancy.occupiedSpots} / {stats.occupancy.totalCapacity}{' '}
              occupied ({stats.occupancy.activeLots} active)
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <p className="text-xs font-semibold text-slate-500">
              Verified NGN Earnings
            </p>
            <p className="mt-1 text-2xl font-extrabold text-navy tabular-nums">
              ₦{(stats.earningsByCurrency.NGN ?? 0).toLocaleString()}
            </p>
            <p className="mt-1 text-xs text-emerald-600">Paystack settled</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <p className="text-xs font-semibold text-slate-500">
              Verified Espees Earnings
            </p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-600 tabular-nums">
              {stats.earningsByCurrency.ESP ?? 0} ESP
            </p>
            <p className="mt-1 text-xs text-slate-500">Espees settled</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <p className="flex items-center gap-1 text-xs font-semibold text-slate-500">
              <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
              Bookings & Avg Stay
            </p>
            <p className="mt-1 text-2xl font-extrabold text-navy tabular-nums">
              {stats.bookings.confirmed + stats.bookings.completed}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Avg stay: {stats.averageStay.hours} hrs ({stats.averageStay.minutes}m)
            </p>
          </div>
        </div>
      )}

      {notice && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {rotatedKey && (
        <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs">
          <p className="font-bold text-amber-900">
            New Sensor API Key (copy now — shown once):
          </p>
          <code className="mt-1 block break-all rounded bg-white p-2 font-mono text-navy">
            {rotatedKey}
          </code>
        </div>
      )}

      {/* TAB: MY LOTS */}
      {tab === 'lots' && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-6">
            {(lots ?? []).map((lot) => (
              <div
                key={lot.id}
                onClick={() => setSelectedLotId(lot.id)}
                className={`cursor-pointer rounded-2xl border bg-white p-5 transition ${
                  selectedLotId === lot.id
                    ? 'border-navy ring-1 ring-navy/20'
                    : 'border-slate-200 shadow-card hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                      {lot.status}
                    </span>
                    <h3 className="mt-1 text-base font-bold text-navy">
                      {lot.name}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {lot.address}, {lot.city}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-navy tabular-nums">
                    {lot.spotsFree ?? lot.capacity} / {lot.capacity} free
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-navy hover:bg-slate-100">
                    <Camera className="h-3.5 w-3.5 text-emerald-600" />
                    Upload Photo
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handlePhotoUpload(lot.id, file);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleRotateApiKey(lot.id);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-navy hover:bg-slate-100"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-amber-600" />
                    Rotate Sensor Key
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Selected Lot Controls: Levels + Pricing */}
          <div className="lg:col-span-6">
            {!selectedLotId ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                Select a parking lot on the left to manage live floor levels and pricing.
              </div>
            ) : (
              <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
                <div>
                  <h3 className="flex items-center gap-2 text-base font-bold text-navy">
                    <Layers className="h-4 w-4 text-emerald-600" />
                    Live Floor Levels
                  </h3>
                  <div className="mt-3 space-y-2">
                    {(selectedLevels?.levels ?? []).map((lvl) => (
                      <div
                        key={lvl.id}
                        className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-bold text-navy">{lvl.name}</p>
                          <p className="text-slate-500 tabular-nums">
                            {lvl.spotsFree} / {lvl.capacity} open
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              void handleAdjustLevelSpots(
                                selectedLotId,
                                lvl.id,
                                lvl.spotsFree - 1,
                              )
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-bold text-navy hover:bg-slate-100"
                          >
                            -1
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleAdjustLevelSpots(
                                selectedLotId,
                                lvl.id,
                                Math.min(lvl.capacity, lvl.spotsFree + 1),
                              )
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-bold text-navy hover:bg-slate-100"
                          >
                            +1
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <form
                    onSubmit={handleUpsertLevel}
                    className="mt-3 grid grid-cols-4 gap-2"
                  >
                    <input
                      type="text"
                      required
                      value={newLevelName}
                      onChange={(e) => setNewLevelName(e.target.value)}
                      placeholder="Level name"
                      className="col-span-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      required
                      min={0}
                      value={newLevelCap}
                      onChange={(e) => setNewLevelCap(Number(e.target.value))}
                      placeholder="Cap"
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      required
                      min={0}
                      value={newLevelFree}
                      onChange={(e) => setNewLevelFree(Number(e.target.value))}
                      placeholder="Free"
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      className="col-span-4 inline-flex items-center justify-center gap-1 rounded-lg bg-navy py-2 text-xs font-semibold text-white"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add / Update Level
                    </button>
                  </form>
                </div>

                <hr className="border-slate-100" />

                <form onSubmit={handleSavePrice} className="space-y-3">
                  <h3 className="text-sm font-bold text-navy">
                    Update Pricing Plan
                  </h3>
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={pricePlan}
                      onChange={(e) => setPricePlan(e.target.value as PricePlan)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold"
                    >
                      <option value="hourly">Hourly</option>
                      <option value="daily">Daily</option>
                      <option value="monthly">Monthly</option>
                    </select>
                    <input
                      type="number"
                      required
                      min={0}
                      value={priceNgn}
                      onChange={(e) => setPriceNgn(Number(e.target.value))}
                      placeholder="NGN"
                      className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                    />
                    <input
                      type="number"
                      step="0.0001"
                      min={0}
                      value={priceEsp}
                      onChange={(e) => setPriceEsp(e.target.value)}
                      placeholder="ESP override"
                      className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-600"
                  >
                    Save Price Plan
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: REGISTER NEW LOT */}
      {tab === 'new' && (
        <form
          onSubmit={handleCreateLot}
          className="mt-6 max-w-2xl space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-card"
        >
          <h2 className="text-lg font-bold text-navy">
            Register a New Parking Lot (Pending Review)
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Lot Name"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <select
              value={type}
              onChange={(e) => setType(e.target.value as LotType)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="lot">Surface Lot</option>
              <option value="garage">Multi-Level Garage</option>
              <option value="street">Street Zone</option>
            </select>
            <input
              type="text"
              required
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              placeholder="Entrance Latitude (e.g. 6.4281)"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              placeholder="Entrance Longitude (e.g. 3.4219)"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="number"
              required
              min={1}
              value={capacity}
              onChange={(e) => setCapacity(Number(e.target.value))}
              placeholder="Total Capacity"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="number"
              required
              min={0}
              value={hourlyNgn}
              onChange={(e) => setHourlyNgn(Number(e.target.value))}
              placeholder="Hourly Price (NGN)"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street Address"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm sm:col-span-2"
            />
            <input
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City (e.g. Lagos)"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              placeholder="State (e.g. Lagos / Ogun)"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">
              Optional GeoJSON Boundary Polygon ([lng, lat] closed ring)
            </label>
            <textarea
              rows={3}
              value={polygonText}
              onChange={(e) => setPolygonText(e.target.value)}
              placeholder='{"type":"Polygon","coordinates":[[[3.4215,6.4278],[3.4223,6.4278],[3.4223,6.4284],[3.4215,6.4284],[3.4215,6.4278]]]}'
              className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 font-mono text-xs"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-600"
          >
            Submit Lot for Approval
          </button>
        </form>
      )}

      {/* TAB: OWNER BOOKINGS */}
      {tab === 'bookings' && (
        <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Lot</th>
                <th className="px-4 py-3">Driver</th>
                <th className="px-4 py-3">Window</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(bookings ?? []).map((b) => (
                <tr key={b.id}>
                  <td className="px-4 py-3 font-semibold text-navy">
                    {b.lotName}
                    {b.levelName ? ` (${b.levelName})` : ''}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {b.driverName || 'Driver'}
                  </td>
                  <td className="px-4 py-3 text-slate-600 tabular-nums">
                    {new Date(b.startsAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 font-bold text-navy tabular-nums">
                    {b.currency === 'ESP'
                      ? `${b.totalEspees} ESP`
                      : `₦${b.totalNgn.toLocaleString()}`}
                  </td>
                  <td className="px-4 py-3 font-bold uppercase text-slate-700">
                    {b.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
