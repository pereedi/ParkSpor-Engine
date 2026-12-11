import React, { useState } from 'react';
import { CheckCircle2, Smartphone, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { StoreBadges } from './StoreBadges';

interface GetAppModalProps {
  open: boolean;
  onClose: () => void;
}

export const GetAppModal: React.FC<GetAppModalProps> = ({ open, onClose }) => {
  const [notice, setNotice] = useState<string | null>(null);

  if (!open) return null;

  const mobileLandingUrl = `${window.location.origin}/explore`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-float">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-600">
          <Smartphone className="h-3.5 w-3.5" />
          ParkSpot Mobile App
        </div>

        <h2 className="mt-3 text-2xl font-bold text-navy">
          Take live parking availability on the road
        </h2>
        <p className="mt-1.5 text-sm text-slate-600">
          Get turn-by-turn walking guidance, instant QR entry passes, and live
          multi-level bay updates on iOS, Android, and Loveworld App Store.
        </p>

        <div className="mt-5 flex flex-col items-center gap-5 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row">
          <div className="shrink-0 rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
            <QRCodeSVG value={mobileLandingUrl} size={96} fgColor="#0A2540" />
          </div>
          <div className="space-y-2 text-xs text-slate-600">
            <div className="flex items-center gap-2 font-medium text-slate-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              Same ParkSpot account & bookings synced
            </div>
            <div className="flex items-center gap-2 font-medium text-slate-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              Pay with NGN (Paystack) or Espees (ESP)
            </div>
            <div className="flex items-center gap-2 font-medium text-slate-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              Available for Apple App Store, Google Play & LW App Store
            </div>
          </div>
        </div>

        <div className="mt-5">
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Choose your store
          </p>
          <StoreBadges
            onUnavailableClick={(storeName) =>
              setNotice(
                `${storeName} download link is not configured yet—use the web app meanwhile or set VITE_*_STORE_URL in apps/web/.env.`,
              )
            }
          />
        </div>

        {notice && (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            {notice}
          </p>
        )}
      </div>
    </div>
  );
};
