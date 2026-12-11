import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  Edit3,
  MapPin,
  MessageSquare,
  Radio,
  ShieldCheck,
  Star,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { AvailabilityBadge } from '../components/AvailabilityBadge';
import { useAuth } from '../context/AuthContext';
import { useRealtimeLotLevels } from '../hooks/useRealtimeLotLevels';
import { ApiClientError, apiRequest } from '../lib/api-client';
import {
  AvailabilityReportType,
  Booking,
  CurrencyCode,
  LotDetail,
  PricePlan,
  ReviewItem,
} from '../types/api';

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const LotDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // Default reservation window: +15 min to +2h15m
  const defaultStart = useMemo(() => new Date(Date.now() + 15 * 60 * 1000), []);
  const defaultEnd = useMemo(
    () => new Date(defaultStart.getTime() + 2 * 60 * 60 * 1000),
    [defaultStart],
  );

  const [startsAt, setStartsAt] = useState(toLocalDateTimeInput(defaultStart));
  const [endsAt, setEndsAt] = useState(toLocalDateTimeInput(defaultEnd));
  const [spotsCount, setSpotsCount] = useState(1);
  const [selectedLevelId, setSelectedLevelId] = useState<string>('');
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingSubmitting, setBookingSubmitting] = useState(false);

  // Crowd report state
  const [reportFeedback, setReportFeedback] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Review state
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [editRating, setEditRating] = useState(5);
  const [editComment, setEditComment] = useState('');

  const {
    data: lot,
    isLoading: lotLoading,
    error: lotError,
  } = useQuery({
    queryKey: ['lot-detail', id],
    enabled: Boolean(id),
    queryFn: () => apiRequest<LotDetail>(`/lots/${id}`, { auth: false }),
  });

  const { data: levelsData } = useRealtimeLotLevels(id);

  const { data: pricingData } = useQuery({
    queryKey: ['lot-pricing', id, startsAt, endsAt, spotsCount],
    enabled: Boolean(id && startsAt && endsAt),
    queryFn: () => {
      const sIso = new Date(startsAt).toISOString();
      const eIso = new Date(endsAt).toISOString();
      return apiRequest<{
        espeesPerNgn: number;
        plans: Array<{
          plan: PricePlan;
          amountNgn: number;
          amountEspees: number;
          isEspeesOverride: boolean;
        }>;
        quote?: {
          durationHours: number;
          appliedPlan: PricePlan;
          totalNgn: number;
          totalEspees: number;
        };
      }>(
        `/lots/${id}/pricing?startsAt=${encodeURIComponent(sIso)}&endsAt=${encodeURIComponent(eIso)}&spotsCount=${spotsCount}`,
        { auth: false },
      );
    },
  });

  const { data: reviewsData } = useQuery({
    queryKey: ['lot-reviews', id],
    enabled: Boolean(id),
    queryFn: () =>
      apiRequest<{
        ratingSummary: { averageRating: number | null; reviewCount: number };
        items: ReviewItem[];
      }>(`/lots/${id}/reviews?limit=20&offset=0`, { auth: false }),
  });

  const handleReport = async (type: AvailabilityReportType) => {
    if (!user) {
      navigate('/login');
      return;
    }
    setReportFeedback(null);
    try {
      await apiRequest(`/lots/${id}/reports`, {
        method: 'POST',
        body: { type },
      });
      setReportFeedback({
        kind: 'ok',
        text: 'Thanks! Your live crowd signal has been recorded.',
      });
      await queryClient.invalidateQueries({ queryKey: ['lot-levels', id] });
    } catch (err) {
      setReportFeedback({
        kind: 'err',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Could not submit report right now.',
      });
    }
  };

  const handleCreateReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      navigate('/login');
      return;
    }
    setReviewError(null);
    try {
      await apiRequest(`/lots/${id}/reviews`, {
        method: 'POST',
        body: { rating, comment: comment.trim() || undefined },
      });
      setComment('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['lot-reviews', id] }),
        queryClient.invalidateQueries({ queryKey: ['lot-detail', id] }),
      ]);
    } catch (err) {
      setReviewError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to submit review.',
      );
    }
  };

  const handleSaveEditReview = async (reviewId: string) => {
    await apiRequest(`/reviews/${reviewId}`, {
      method: 'PATCH',
      body: { rating: editRating, comment: editComment },
    });
    setEditingReviewId(null);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['lot-reviews', id] }),
      queryClient.invalidateQueries({ queryKey: ['lot-detail', id] }),
    ]);
  };

  const handleDeleteReview = async (reviewId: string) => {
    await apiRequest(`/reviews/${reviewId}`, { method: 'DELETE' });
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['lot-reviews', id] }),
      queryClient.invalidateQueries({ queryKey: ['lot-detail', id] }),
    ]);
  };

  const handleReserveSpot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      navigate('/login');
      return;
    }
    setBookingError(null);
    setBookingSubmitting(true);
    try {
      const booking = await apiRequest<Booking>('/bookings', {
        method: 'POST',
        body: {
          lotId: id,
          levelId: selectedLevelId || undefined,
          startsAt: new Date(startsAt).toISOString(),
          endsAt: new Date(endsAt).toISOString(),
          spotsCount,
          currency: (user.preferredCurrency || 'NGN') as CurrencyCode,
        },
      });
      navigate(`/bookings?highlight=${booking.id}`);
    } catch (err) {
      setBookingError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to create spot hold.',
      );
    } finally {
      setBookingSubmitting(false);
    }
  };

  if (lotLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 text-center text-sm text-slate-500">
        Loading parking lot details...
      </div>
    );
  }

  if (lotError || !lot) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <h1 className="text-xl font-bold text-navy">Parking lot not found</h1>
        <Link
          to="/explore"
          className="mt-4 inline-block rounded-xl bg-navy px-4 py-2 text-sm font-semibold text-white"
        >
          Back to Explore Map
        </Link>
      </div>
    );
  }

  const levels = levelsData?.levels ?? lot.levels;
  const featureKeys = Object.entries(lot.features ?? {}).filter(
    ([, val]) => val === true,
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Link
        to="/explore"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-navy"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Aerial Map
      </Link>

      {/* Header */}
      <div className="mt-4 flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-card md:flex-row md:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-navy/5 px-2 py-0.5 text-[11px] font-bold uppercase text-navy">
              {lot.type}
            </span>
            <AvailabilityBadge
              status={levelsData?.availabilityStatus ?? lot.availabilityStatus}
              spotsFree={levelsData?.totalSpotsFree ?? lot.spotsFree}
            />
            {lot.ratingSummary.averageRating !== null && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-navy">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {lot.ratingSummary.averageRating} ({lot.ratingSummary.reviewCount})
              </span>
            )}
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-navy sm:text-3xl">
            {lot.name}
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
            <MapPin className="h-4 w-4 text-emerald-600" />
            {lot.address}, {lot.city}
            {lot.state ? `, ${lot.state}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          {lot.openTime && lot.closeTime && (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-medium">
              <Clock className="h-3.5 w-3.5 text-navy" />
              {lot.openTime.slice(0, 5)} – {lot.closeTime.slice(0, 5)}
            </span>
          )}
          <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-navy tabular-nums">
            Capacity: {lot.capacity} bays
          </span>
        </div>
      </div>

      {/* Photos gallery if uploaded */}
      {lot.photos.length > 0 && (
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {lot.photos.slice(0, 3).map((url, idx) => (
            <img
              key={url}
              src={url}
              alt={`${lot.name} view ${idx + 1}`}
              className="h-44 w-full rounded-2xl border border-slate-200 object-cover"
            />
          ))}
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Left 7 cols: Live Levels, Features, Crowd Reports, Reviews */}
        <div className="space-y-6 lg:col-span-7">
          {/* Live Floor Breakdown */}
          <div className="rounded-2xl bg-navy p-6 text-white shadow-float">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                  <Radio className="h-3.5 w-3.5" />
                  Live Multi-Level Status
                </span>
                <h2 className="mt-0.5 text-lg font-bold">
                  {levels.length > 0
                    ? 'Floor-by-Floor Availability'
                    : 'Facility Availability'}
                </h2>
              </div>
              <span className="text-sm font-bold text-emerald-400 tabular-nums">
                {levelsData?.totalSpotsFree ?? lot.spotsFree ?? '—'} / {lot.capacity} free
              </span>
            </div>

            {levels.length > 0 ? (
              <div className="mt-4 space-y-2.5">
                {levels.map((lvl) => (
                  <div
                    key={lvl.id}
                    className="flex items-center justify-between rounded-xl bg-white/10 px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-semibold">{lvl.name}</p>
                      <p className="text-xs text-slate-300 tabular-nums">
                        {lvl.spotsFree} / {lvl.capacity} open
                      </p>
                    </div>
                    <AvailabilityBadge
                      status={lvl.availabilityStatus}
                      spotsFree={lvl.spotsFree}
                      dark
                    />
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-300">
                Single-level lot — {lot.spotsFree ?? lot.capacity} open bays
                currently reported.
              </p>
            )}
          </div>

          {/* Features */}
          {featureKeys.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
              <h2 className="text-sm font-bold text-navy">
                Facility Amenities & Features
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {featureKeys.map(([key]) => (
                  <span
                    key={key}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium capitalize text-slate-700"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                    {key.replace(/_/g, ' ')}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Crowdsourced Availability Reports */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-navy">
                  Driver Live Signal (Secondary Check)
                </h2>
                <p className="text-xs text-slate-500">
                  Help fellow drivers confirm what you see at the gate.
                </p>
              </div>
              {levelsData?.crowdSignal && (
                <span className="text-[11px] font-medium text-slate-500">
                  Last 30m: {levelsData.crowdSignal.spotsAvailable} open •{' '}
                  {levelsData.crowdSignal.lotFull} full
                </span>
              )}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {(
                [
                  { type: 'found_spot', label: 'Found a Spot' },
                  { type: 'spots_available', label: 'Spots Available' },
                  { type: 'lot_full', label: 'Looks Full' },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.type}
                  type="button"
                  onClick={() => void handleReport(btn.type)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-navy transition hover:border-navy/40 hover:bg-slate-100"
                >
                  <ThumbsUp className="h-3.5 w-3.5 text-emerald-600" />
                  {btn.label}
                </button>
              ))}
            </div>

            {reportFeedback && (
              <p
                className={`mt-3 rounded-xl px-3 py-2 text-xs font-medium ${
                  reportFeedback.kind === 'ok'
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                {reportFeedback.text}
              </p>
            )}
          </div>

          {/* Reviews Section */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
            <h2 className="flex items-center gap-2 text-base font-bold text-navy">
              <MessageSquare className="h-4 w-4 text-emerald-600" />
              Driver Reviews ({reviewsData?.ratingSummary.reviewCount ?? 0})
            </h2>

            {/* Submit Review Form */}
            <form
              onSubmit={handleCreateReview}
              className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Leave a review (1 per driver per lot)
                </span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setRating(num)}
                      className="p-0.5"
                    >
                      <Star
                        className={`h-4 w-4 ${
                          num <= rating
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share your experience with entry, security, and walking distance..."
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs focus:border-navy focus:outline-none"
              />
              {reviewError && (
                <p className="mt-2 text-xs font-medium text-red-600">
                  {reviewError}
                </p>
              )}
              <button
                type="submit"
                className="mt-2 rounded-lg bg-navy px-4 py-2 text-xs font-semibold text-white hover:bg-navy-light"
              >
                {user ? 'Post Review' : 'Log In to Review'}
              </button>
            </form>

            {/* Reviews List */}
            <div className="mt-4 space-y-3">
              {(reviewsData?.items ?? []).length === 0 ? (
                <p className="text-xs text-slate-500">
                  No reviews yet. Be the first driver to review this lot.
                </p>
              ) : (
                (reviewsData?.items ?? []).map((rev) => {
                  const isOwn =
                    user && (user.id === rev.userId || user.role === 'admin');
                  const isEditing = editingReviewId === rev.id;

                  return (
                    <div
                      key={rev.id}
                      className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-navy">
                            {rev.authorName || 'ParkSpot Driver'}
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-amber-600">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                            {rev.rating}
                          </span>
                        </div>
                        {isOwn && !isEditing && (
                          <div className="flex items-center gap-2 text-slate-400">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingReviewId(rev.id);
                                setEditRating(rev.rating);
                                setEditComment(rev.comment || '');
                              }}
                              className="hover:text-navy"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteReview(rev.id)}
                              className="hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {isEditing ? (
                        <div className="mt-2 space-y-2">
                          <input
                            type="number"
                            min={1}
                            max={5}
                            value={editRating}
                            onChange={(e) => setEditRating(Number(e.target.value))}
                            className="w-16 rounded border border-slate-200 px-2 py-1 text-xs"
                          />
                          <textarea
                            rows={2}
                            value={editComment}
                            onChange={(e) => setEditComment(e.target.value)}
                            className="w-full rounded border border-slate-200 p-2 text-xs"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => void handleSaveEditReview(rev.id)}
                              className="rounded bg-navy px-3 py-1 text-xs font-semibold text-white"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingReviewId(null)}
                              className="rounded bg-slate-200 px-3 py-1 text-xs font-semibold text-slate-700"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        rev.comment && (
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                            {rev.comment}
                          </p>
                        )
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right 5 cols: Dual-Currency Pricing & Instant Spot Hold */}
        <div className="lg:col-span-5">
          <div className="sticky top-20 rounded-3xl border border-slate-200 bg-white p-6 shadow-float">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-navy">
              <CalendarClock className="h-5 w-5 text-emerald-600" />
              Reserve a Guaranteed Spot
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Hold a bay now and choose <strong>NGN (Paystack)</strong> or{' '}
              <strong>Espees (ESP)</strong> at checkout.
            </p>

            {/* Rate plans */}
            <div className="mt-4 grid grid-cols-3 gap-2">
              {(pricingData?.plans ?? lot.prices).map((p) => (
                <div
                  key={p.plan}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-center"
                >
                  <p className="text-[10px] font-bold uppercase text-slate-400">
                    {p.plan}
                  </p>
                  <p className="mt-0.5 text-xs font-extrabold text-navy tabular-nums">
                    ₦{p.amountNgn.toLocaleString()}
                  </p>
                  <p className="text-[11px] font-semibold text-emerald-600 tabular-nums">
                    {p.amountEspees} ESP
                  </p>
                </div>
              ))}
            </div>

            <form onSubmit={handleReserveSpot} className="mt-5 space-y-3.5">
              {levels.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Preferred Floor Level (optional)
                  </label>
                  <select
                    value={selectedLevelId}
                    onChange={(e) => setSelectedLevelId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-navy focus:outline-none"
                  >
                    <option value="">Auto-assign best open level</option>
                    {levels.map((lvl) => (
                      <option
                        key={lvl.id}
                        value={lvl.id}
                        disabled={lvl.spotsFree === 0}
                      >
                        {lvl.name} ({lvl.spotsFree} free)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Arrival Time
                </label>
                <input
                  type="datetime-local"
                  required
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-navy focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Departure Time
                </label>
                <input
                  type="datetime-local"
                  required
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-navy focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Number of Spots
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={spotsCount}
                  onChange={(e) => setSpotsCount(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-navy focus:outline-none"
                />
              </div>

              {/* Live Quote */}
              {pricingData?.quote && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>
                      {pricingData.quote.durationHours} hr(s) •{' '}
                      <span className="capitalize">
                        {pricingData.quote.appliedPlan}
                      </span>{' '}
                      rate
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Live Quote
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="text-xl font-extrabold text-navy tabular-nums">
                      ₦{pricingData.quote.totalNgn.toLocaleString()}
                    </span>
                    <span className="text-sm font-bold text-emerald-700 tabular-nums">
                      or {pricingData.quote.totalEspees} ESP
                    </span>
                  </div>
                </div>
              )}

              {bookingError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{bookingError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={bookingSubmitting}
                className="w-full rounded-xl bg-emerald-500 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-600 disabled:opacity-60"
              >
                {bookingSubmitting
                  ? 'Holding Spot...'
                  : user
                    ? 'Hold Spot & Proceed to Checkout'
                    : 'Log In to Reserve Spot'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
