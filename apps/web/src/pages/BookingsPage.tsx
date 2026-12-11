import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Clock,
  CreditCard,
  QrCode,
  Ticket,
  XCircle,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '../context/AuthContext';
import { ApiClientError, apiRequest } from '../lib/api-client';
import {
  Booking,
  BookingStatus,
  CurrencyCode,
  InitiatePaymentResponse,
} from '../types/api';

const PENDING_PAYMENT_KEY = 'parkspot_pending_payment_id';

const STATUS_BADGE: Record<BookingStatus, string> = {
  pending_payment: 'bg-amber-50 text-amber-800 border-amber-200',
  confirmed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
  expired: 'bg-red-50 text-red-700 border-red-200',
  completed: 'bg-blue-50 text-blue-700 border-blue-200',
};

const HoldCountdown: React.FC<{ expiresAt: string | null }> = ({ expiresAt }) => {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!expiresAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);

  if (!expiresAt) return null;
  const remainingSec = Math.max(
    0,
    Math.floor((new Date(expiresAt).getTime() - now) / 1000),
  );
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;

  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 tabular-nums">
      <Clock className="h-3.5 w-3.5" />
      {remainingSec > 0
        ? `Hold expires in ${mins}:${String(secs).padStart(2, '0')}`
        : 'Hold expired'}
    </span>
  );
};

export const BookingsPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const highlightId = searchParams.get('highlight');

  const [payingId, setPayingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data: bookings, isLoading } = useQuery({
    queryKey: ['my-bookings'],
    enabled: Boolean(user),
    queryFn: () => apiRequest<Booking[]>('/bookings/me'),
    refetchInterval: 15_000,
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-navy">Sign in to view bookings</h1>
        <p className="mt-2 text-sm text-slate-600">
          Log in to manage your spot holds, payments, and QR entry passes.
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

  const handlePay = async (bookingId: string, currency: CurrencyCode) => {
    setActionError(null);
    setPayingId(bookingId);
    try {
      const res = await apiRequest<InitiatePaymentResponse>('/payments/initiate', {
        method: 'POST',
        body: {
          bookingId,
          currency,
          callbackUrl: `${window.location.origin}/checkout/verify`,
        },
      });
      localStorage.setItem(PENDING_PAYMENT_KEY, res.paymentId);
      window.location.href = res.authorizationUrl;
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to start checkout.',
      );
      setPayingId(null);
    }
  };

  const handleCancel = async (bookingId: string) => {
    setActionError(null);
    setCancellingId(bookingId);
    try {
      await apiRequest(`/bookings/${bookingId}/cancel`, { method: 'POST' });
      await queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to cancel booking.',
      );
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy">
            My Reservations & QR Passes
          </h1>
          <p className="text-sm text-slate-600">
            Complete pending holds in NGN or Espees, or show your QR token at the gate.
          </p>
        </div>
        <Link
          to="/explore"
          className="rounded-xl bg-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-light"
        >
          Find Another Spot
        </Link>
      </div>

      {actionError && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      <div className="mt-6 space-y-4">
        {isLoading ? (
          <p className="py-12 text-center text-sm text-slate-500">
            Loading your reservations...
          </p>
        ) : (bookings ?? []).length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-card">
            <Ticket className="mx-auto h-10 w-10 text-slate-300" />
            <h2 className="mt-3 text-base font-bold text-navy">
              No reservations yet
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Search the aerial map to reserve a guaranteed parking bay.
            </p>
            <Link
              to="/explore"
              className="mt-4 inline-block rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-white"
            >
              Explore Map
            </Link>
          </div>
        ) : (
          (bookings ?? []).map((b) => {
            const isHighlighted = b.id === highlightId;
            return (
              <div
                key={b.id}
                className={`rounded-2xl border bg-white p-5 shadow-card ${
                  isHighlighted
                    ? 'border-emerald-500 ring-2 ring-emerald-500/20'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col justify-between gap-4 md:flex-row">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${STATUS_BADGE[b.status]}`}
                      >
                        {b.status.replace('_', ' ')}
                      </span>
                      {b.status === 'pending_payment' && (
                        <HoldCountdown expiresAt={b.holdExpiresAt} />
                      )}
                    </div>

                    <h2 className="text-base font-bold text-navy">
                      {b.lotName || 'Parking Reservation'}
                    </h2>
                    {b.lotAddress && (
                      <p className="text-xs text-slate-500">
                        {b.lotAddress}
                        {b.levelName ? ` • ${b.levelName}` : ''}
                      </p>
                    )}

                    <p className="text-xs text-slate-600 tabular-nums">
                      <strong>Window:</strong>{' '}
                      {new Date(b.startsAt).toLocaleString()} →{' '}
                      {new Date(b.endsAt).toLocaleString()} ({b.spotsCount} spot
                      {b.spotsCount > 1 ? 's' : ''})
                    </p>

                    <p className="text-sm font-extrabold text-navy tabular-nums">
                      ₦{b.totalNgn.toLocaleString()}{' '}
                      <span className="text-xs font-semibold text-emerald-700">
                        ({b.totalEspees} ESP)
                      </span>
                    </p>
                  </div>

                  {/* Right actions: Checkout OR QR Entry Pass */}
                  <div className="flex flex-col items-start justify-between gap-3 md:items-end">
                    {b.status === 'confirmed' && b.qrToken && (
                      <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                        <div className="rounded-lg bg-white p-1.5 shadow-sm">
                          <QRCodeSVG
                            value={b.qrToken}
                            size={72}
                            fgColor="#0A2540"
                          />
                        </div>
                        <div className="text-xs">
                          <p className="flex items-center gap-1 font-bold text-emerald-800">
                            <QrCode className="h-3.5 w-3.5" />
                            Gate QR Pass
                          </p>
                          <p className="mt-1 max-w-[160px] break-all font-mono text-[10px] text-slate-600">
                            {b.qrToken}
                          </p>
                        </div>
                      </div>
                    )}

                    {b.status === 'pending_payment' && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={payingId === b.id}
                          onClick={() => void handlePay(b.id, 'NGN')}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-navy-light disabled:opacity-60"
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          Pay ₦{b.totalNgn.toLocaleString()} (Paystack)
                        </button>
                        <button
                          type="button"
                          disabled={payingId === b.id}
                          onClick={() => void handlePay(b.id, 'ESP')}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-600 disabled:opacity-60"
                        >
                          Pay {b.totalEspees} ESP (Espees)
                        </button>
                      </div>
                    )}

                    {(b.status === 'pending_payment' ||
                      b.status === 'confirmed') && (
                      <button
                        type="button"
                        disabled={cancellingId === b.id}
                        onClick={() => void handleCancel(b.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        {cancellingId === b.id
                          ? 'Cancelling...'
                          : 'Cancel Booking'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
