import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Link2, MapPin, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api-client';
import { CurrencyCode, MeResponse, UserProfile } from '../types/api';

export const AccountPage: React.FC = () => {
  const { user, refreshProfile } = useAuth();

  const { data: me } = useQuery({
    queryKey: ['auth-me'],
    enabled: Boolean(user),
    queryFn: () => apiRequest<MeResponse>('/auth/me'),
  });

  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredCurrency, setPreferredCurrency] = useState<CurrencyCode>('NGN');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (me?.profile) {
      setDisplayName(me.profile.displayName || '');
      setPhone(me.profile.phone || '');
      setPreferredCurrency(me.profile.preferredCurrency);
    }
  }, [me]);

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-navy">Sign in required</h1>
        <p className="mt-2 text-sm text-slate-600">
          Log in to view your ParkSpot profile and linked sign-in methods.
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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await apiRequest<UserProfile>('/auth/me', {
        method: 'PATCH',
        body: {
          displayName: displayName || undefined,
          phone: phone || undefined,
          preferredCurrency,
        },
      });
      await refreshProfile();
      setSavedMsg('Profile preferences updated.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy">Account Settings</h1>
          <p className="text-sm text-slate-600">
            Manage your profile, preferred checkout currency, and linked identities.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-navy/5 px-3 py-1 text-xs font-bold uppercase text-navy">
          <Shield className="h-3.5 w-3.5 text-emerald-600" />
          Role: {user.role}
        </span>
      </div>

      <div className="mt-8 grid gap-6 md:grid-cols-12">
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-card md:col-span-7"
        >
          <h2 className="text-base font-bold text-navy">Profile & Currency</h2>
          {savedMsg && (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              {savedMsg}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Display Name
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-navy focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Phone
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-navy focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Default Checkout Currency
            </label>
            <select
              value={preferredCurrency}
              onChange={(e) =>
                setPreferredCurrency(e.target.value as CurrencyCode)
              }
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-navy focus:outline-none"
            >
              <option value="NGN">NGN — Nigerian Naira (Paystack)</option>
              <option value="ESP">ESP — Espees</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-navy px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-light disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>

        <div className="space-y-4 md:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
            <h2 className="flex items-center gap-2 text-base font-bold text-navy">
              <Link2 className="h-4 w-4 text-emerald-600" />
              Linked Sign-In Methods
            </h2>
            <ul className="mt-3 space-y-2">
              {(me?.identities ?? []).map((id) => (
                <li
                  key={`${id.provider}-${id.providerUserId}`}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs"
                >
                  <span className="font-semibold uppercase text-navy">
                    {id.provider}
                  </span>
                  <span className="truncate text-slate-500">
                    {id.email || id.providerUserId}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
            <h2 className="flex items-center gap-2 text-base font-bold text-navy">
              <MapPin className="h-4 w-4 text-emerald-600" />
              Quick Links
            </h2>
            <div className="mt-3 flex flex-col gap-2 text-sm font-semibold text-navy">
              <Link to="/bookings" className="hover:underline">
                View My Bookings & QR Passes →
              </Link>
              <Link to="/explore" className="hover:underline">
                Open Aerial Map & Saved Places →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
