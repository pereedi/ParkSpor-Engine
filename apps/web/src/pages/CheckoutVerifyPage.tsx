import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { ApiClientError, apiRequest } from '../lib/api-client';
import { PaymentStatusResponse } from '../types/api';

const PENDING_PAYMENT_KEY = 'parkspot_pending_payment_id';

export const CheckoutVerifyPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const paymentId =
    searchParams.get('paymentId') || localStorage.getItem(PENDING_PAYMENT_KEY);

  const [payment, setPayment] = useState<PaymentStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const verifyNow = async () => {
    if (!paymentId) {
      setLoading(false);
      setError('No payment reference found to verify.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      // Never confirm from client redirect alone: pass ?verify=true so the API checks Paystack/Espees server-side
      const res = await apiRequest<PaymentStatusResponse>(
        `/payments/${paymentId}?verify=true`,
      );
      setPayment(res);
      if (res.status === 'success') {
        localStorage.removeItem(PENDING_PAYMENT_KEY);
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to verify payment status right now.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void verifyNow();
  }, [paymentId]);

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-lg items-center px-4 py-12">
      <div className="w-full rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-card">
        {loading ? (
          <>
            <Loader2 className="mx-auto h-10 w-10 animate-spin text-navy" />
            <h1 className="mt-4 text-xl font-bold text-navy">
              Verifying payment with gateway...
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Confirming server-side before issuing your gate QR pass.
            </p>
          </>
        ) : error ? (
          <>
            <AlertCircle className="mx-auto h-10 w-10 text-red-500" />
            <h1 className="mt-4 text-xl font-bold text-navy">
              Verification Issue
            </h1>
            <p className="mt-2 text-sm text-slate-600">{error}</p>
            <div className="mt-5 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => void verifyNow()}
                className="rounded-xl bg-navy px-4 py-2 text-xs font-semibold text-white"
              >
                Retry Verification
              </button>
              <Link
                to="/bookings"
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-navy"
              >
                My Bookings
              </Link>
            </div>
          </>
        ) : payment?.status === 'success' ? (
          <>
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
            <h1 className="mt-3 text-2xl font-extrabold text-navy">
              Reservation Confirmed!
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Paid {payment.amount} {payment.currency} via{' '}
              <span className="font-semibold uppercase">{payment.provider}</span>
            </p>

            {payment.qrToken && (
              <div className="mt-6 inline-flex flex-col items-center rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
                <div className="rounded-xl bg-white p-3 shadow-sm">
                  <QRCodeSVG
                    value={payment.qrToken}
                    size={148}
                    fgColor="#0A2540"
                  />
                </div>
                <p className="mt-3 font-mono text-[11px] font-semibold text-navy">
                  {payment.qrToken}
                </p>
              </div>
            )}

            <div className="mt-6">
              <Link
                to="/bookings"
                className="inline-block rounded-xl bg-navy px-6 py-2.5 text-sm font-semibold text-white"
              >
                View My Bookings
              </Link>
            </div>
          </>
        ) : (
          <>
            <AlertCircle className="mx-auto h-10 w-10 text-amber-500" />
            <h1 className="mt-4 text-xl font-bold text-navy">
              Payment Status: {payment?.status.toUpperCase()}
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              If you just completed checkout, click refresh to re-query the
              gateway.
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => void verifyNow()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-4 py-2 text-xs font-semibold text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Re-check Status
              </button>
              <Link
                to="/bookings"
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-navy"
              >
                Back to Bookings
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
