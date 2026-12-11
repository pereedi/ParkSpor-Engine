import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiClientError } from '../lib/api-client';
import { CurrencyCode } from '../types/api';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^\+?[0-9\s\-()]{7,20}$/;
const PASSWORD_COMPLEXITY_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

export const LoginPage: React.FC = () => {
  const { loginWithEmail, startGoogleLogin, providers } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const validateLogin = (): boolean => {
    const errs: { email?: string; password?: string } = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      errs.email = 'Email address is required.';
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      errs.email = 'Please enter a valid email address.';
    }
    if (!password) {
      errs.password = 'Password is required.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!validateLogin()) return;

    setSubmitting(true);
    try {
      await loginWithEmail(email.trim().toLowerCase(), password);
      navigate('/explore');
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to sign in.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-md items-center px-4 py-12">
      <div className="w-full rounded-3xl border border-slate-200 bg-white p-7 shadow-card">
        <h1 className="text-2xl font-extrabold text-navy">Welcome back</h1>
        <p className="mt-1 text-sm text-slate-600">
          Sign in to manage bookings, saved places, and your QR passes.
        </p>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Email address
            </label>
            <div
              className={`mt-1 flex items-center gap-2 rounded-xl border px-3 py-2.5 focus-within:border-navy ${
                fieldErrors.email ? 'border-red-400 bg-red-50/40' : 'border-slate-200'
              }`}
            >
              <Mail className="h-4 w-4 text-slate-400" />
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((p) => ({ ...p, email: undefined }));
                  }
                }}
                placeholder="you@example.com"
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>
            {fieldErrors.email && (
              <p className="mt-1 text-[11px] font-medium text-red-600">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Password
            </label>
            <div
              className={`mt-1 flex items-center gap-2 rounded-xl border px-3 py-2.5 focus-within:border-navy ${
                fieldErrors.password
                  ? 'border-red-400 bg-red-50/40'
                  : 'border-slate-200'
              }`}
            >
              <Lock className="h-4 w-4 text-slate-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((p) => ({ ...p, password: undefined }));
                  }
                }}
                placeholder="••••••••"
                className="w-full bg-transparent text-sm focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="text-slate-400 hover:text-slate-600"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            {fieldErrors.password && (
              <p className="mt-1 text-[11px] font-medium text-red-600">
                {fieldErrors.password}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-navy py-3 text-sm font-semibold text-white transition hover:bg-navy-light disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Log In'}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
          <div className="h-px flex-1 bg-slate-200" />
          <span>OR CONTINUE WITH</span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => void startGoogleLogin()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <span>Continue with Google</span>
          </button>

          <button
            type="button"
            disabled={providers.kingschat.status === 'coming_soon'}
            className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-400 disabled:cursor-not-allowed"
          >
            <span className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4" />
              Login with KingsChat
            </span>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-700">
              Coming Soon
            </span>
          </button>
        </div>

        <p className="mt-6 text-center text-xs text-slate-600">
          New to ParkSpot?{' '}
          <Link to="/signup" className="font-semibold text-navy hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
};

export const SignupPage: React.FC = () => {
  const { signUpWithEmail, startGoogleLogin, providers } = useAuth();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [preferredCurrency, setPreferredCurrency] = useState<CurrencyCode>('NGN');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const hasMinLen = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /\d/.test(password);

  const validateSignup = (): boolean => {
    const errs: Record<string, string> = {};

    if (!displayName.trim() || displayName.trim().length < 2) {
      errs.displayName = 'Full name must be at least 2 characters.';
    }
    if (phone.trim() && !PHONE_REGEX.test(phone.trim())) {
      errs.phone = 'Enter a valid phone number (e.g. +2348012345678).';
    }
    if (!email.trim() || !EMAIL_REGEX.test(email.trim())) {
      errs.email = 'Please enter a valid email address.';
    }
    if (!PASSWORD_COMPLEXITY_REGEX.test(password)) {
      errs.password =
        'Password must be at least 8 characters with uppercase, lowercase, and a number.';
    }
    if (confirmPassword !== password) {
      errs.confirmPassword = 'Passwords do not match.';
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!validateSignup()) return;

    setSubmitting(true);
    try {
      const res = await signUpWithEmail({
        email: email.trim().toLowerCase(),
        password,
        displayName: displayName.trim(),
        phone: phone.trim() || undefined,
        preferredCurrency,
      });
      if (res.accessToken) {
        navigate('/explore');
      } else {
        setNotice(
          'Account created! Please check your email to confirm your address before signing in.',
        );
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to sign up.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-md items-center px-4 py-12">
      <div className="w-full rounded-3xl border border-slate-200 bg-white p-7 shadow-card">
        <h1 className="text-2xl font-extrabold text-navy">
          Create your ParkSpot account
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          One unified account for web & mobile across Lagos and Ogun State.
        </p>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Full Name
            </label>
            <div
              className={`mt-1 flex items-center gap-2 rounded-xl border px-3 py-2 ${
                fieldErrors.displayName
                  ? 'border-red-400 bg-red-50/40'
                  : 'border-slate-200'
              }`}
            >
              <User className="h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Tunde Adeyemi"
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>
            {fieldErrors.displayName && (
              <p className="mt-1 text-[11px] font-medium text-red-600">
                {fieldErrors.displayName}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Phone Number (optional)
            </label>
            <div
              className={`mt-1 flex items-center gap-2 rounded-xl border px-3 py-2 ${
                fieldErrors.phone
                  ? 'border-red-400 bg-red-50/40'
                  : 'border-slate-200'
              }`}
            >
              <Phone className="h-4 w-4 text-slate-400" />
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+2348012345678"
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>
            {fieldErrors.phone && (
              <p className="mt-1 text-[11px] font-medium text-red-600">
                {fieldErrors.phone}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Email address
            </label>
            <div
              className={`mt-1 flex items-center gap-2 rounded-xl border px-3 py-2 ${
                fieldErrors.email
                  ? 'border-red-400 bg-red-50/40'
                  : 'border-slate-200'
              }`}
            >
              <Mail className="h-4 w-4 text-slate-400" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>
            {fieldErrors.email && (
              <p className="mt-1 text-[11px] font-medium text-red-600">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Password
            </label>
            <div
              className={`mt-1 flex items-center gap-2 rounded-xl border px-3 py-2 ${
                fieldErrors.password
                  ? 'border-red-400 bg-red-50/40'
                  : 'border-slate-200'
              }`}
            >
              <Lock className="h-4 w-4 text-slate-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-transparent text-sm focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="text-slate-400 hover:text-slate-600"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-2 text-[10px] font-semibold">
              <span className={hasMinLen ? 'text-emerald-600' : 'text-slate-400'}>
                ✓ 8+ chars
              </span>
              <span className={hasUpper ? 'text-emerald-600' : 'text-slate-400'}>
                ✓ Uppercase
              </span>
              <span className={hasLower ? 'text-emerald-600' : 'text-slate-400'}>
                ✓ Lowercase
              </span>
              <span className={hasNumber ? 'text-emerald-600' : 'text-slate-400'}>
                ✓ Number
              </span>
            </div>
            {fieldErrors.password && (
              <p className="mt-1 text-[11px] font-medium text-red-600">
                {fieldErrors.password}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Confirm Password
            </label>
            <div
              className={`mt-1 flex items-center gap-2 rounded-xl border px-3 py-2 ${
                fieldErrors.confirmPassword
                  ? 'border-red-400 bg-red-50/40'
                  : 'border-slate-200'
              }`}
            >
              <Lock className="h-4 w-4 text-slate-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>
            {fieldErrors.confirmPassword && (
              <p className="mt-1 text-[11px] font-medium text-red-600">
                {fieldErrors.confirmPassword}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Preferred Checkout Currency
            </label>
            <div className="mt-1 grid grid-cols-2 gap-2">
              {(['NGN', 'ESP'] as CurrencyCode[]).map((curr) => (
                <button
                  key={curr}
                  type="button"
                  onClick={() => setPreferredCurrency(curr)}
                  className={`rounded-xl border py-2 text-xs font-bold transition ${
                    preferredCurrency === curr
                      ? 'border-navy bg-navy text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-600'
                  }`}
                >
                  {curr === 'NGN' ? 'NGN (Paystack)' : 'ESP (Espees)'}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-navy py-3 text-sm font-semibold text-white transition hover:bg-navy-light disabled:opacity-60"
          >
            {submitting ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <div className="mt-4 space-y-2">
          <button
            type="button"
            onClick={() => void startGoogleLogin()}
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Sign up with Google
          </button>
          <button
            type="button"
            disabled={providers.kingschat.status === 'coming_soon'}
            className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-400"
          >
            <span>Sign up with KingsChat</span>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-700">
              Coming Soon
            </span>
          </button>
        </div>

        <p className="mt-5 text-center text-xs text-slate-600">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-navy hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
};

export const AuthCallbackPage: React.FC = () => {
  const { setSessionTokens } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const queryParams = new URLSearchParams(window.location.search);
    const accessToken =
      hashParams.get('access_token') || queryParams.get('access_token');
    const refreshToken =
      hashParams.get('refresh_token') || queryParams.get('refresh_token');

    if (accessToken) {
      void setSessionTokens(accessToken, refreshToken).then(() => {
        navigate('/explore', { replace: true });
      });
    } else {
      navigate('/login', { replace: true });
    }
  }, [navigate, setSessionTokens]);

  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <p className="text-sm font-semibold text-navy">
        Completing Google sign-in...
      </p>
    </div>
  );
};
