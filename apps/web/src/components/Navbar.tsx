import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  ShieldCheck,
  Smartphone,
  Ticket,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface NavbarProps {
  onOpenGetApp: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onOpenGetApp }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (path: string) => location.pathname === path;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <Link to="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy text-sm font-extrabold text-white shadow-sm">
            P
          </span>
          <span className="text-lg font-bold tracking-tight text-navy">
            ParkSpot
          </span>
        </Link>

        {/* Center nav */}
        <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
          <Link
            to="/explore"
            className={`transition hover:text-navy ${
              isActive('/explore') ? 'font-semibold text-navy' : ''
            }`}
          >
            Explore Map
          </Link>
          <a href="/#how-it-works" className="transition hover:text-navy">
            How It Works
          </a>
          <a href="/#features" className="transition hover:text-navy">
            Features
          </a>
          <Link
            to="/owner"
            className={`transition hover:text-navy ${
              location.pathname.startsWith('/owner')
                ? 'font-semibold text-navy'
                : ''
            }`}
          >
            For Lot Owners
          </Link>
          {user && (
            <Link
              to="/bookings"
              className={`transition hover:text-navy ${
                isActive('/bookings') ? 'font-semibold text-navy' : ''
              }`}
            >
              My Bookings
            </Link>
          )}
          {user?.role === 'admin' && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1 font-semibold text-emerald-600 hover:text-emerald-700"
            >
              <ShieldCheck className="h-4 w-4" />
              Admin
            </Link>
          )}
        </nav>

        {/* Right actions */}
        <div className="hidden items-center gap-3 md:flex">
          <button
            type="button"
            onClick={onOpenGetApp}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-navy transition hover:border-navy/30 hover:bg-slate-50"
          >
            <Smartphone className="h-3.5 w-3.5 text-emerald-500" />
            Get App
          </button>

          {!user ? (
            <>
              <Link
                to="/login"
                className="px-3 py-2 text-sm font-semibold text-slate-700 transition hover:text-navy"
              >
                Log In
              </Link>
              <Link
                to="/signup"
                className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-navy-light"
              >
                Sign Up
              </Link>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/account"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-navy transition hover:bg-slate-100"
              >
                <User className="h-3.5 w-3.5 text-emerald-600" />
                <span>{user.displayName || user.email || 'Account'}</span>
                <span className="rounded bg-navy/10 px-1.5 py-0.5 text-[10px] uppercase text-navy">
                  {user.preferredCurrency}
                </span>
              </Link>
              <button
                type="button"
                onClick={logout}
                title="Log out"
                className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Mobile menu toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-3 text-sm font-medium text-slate-700">
            <Link
              to="/explore"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 py-1"
            >
              <MapPin className="h-4 w-4 text-emerald-500" />
              Explore Map
            </Link>
            <Link
              to="/owner"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 py-1"
            >
              <LayoutDashboard className="h-4 w-4 text-navy" />
              For Lot Owners
            </Link>
            {user && (
              <Link
                to="/bookings"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2 py-1"
              >
                <Ticket className="h-4 w-4 text-navy" />
                My Bookings
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenGetApp();
              }}
              className="flex items-center gap-2 py-1 text-left font-semibold text-emerald-600"
            >
              <Smartphone className="h-4 w-4" />
              Download Mobile App
            </button>
            <hr className="border-slate-200" />
            {!user ? (
              <div className="flex gap-2">
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-lg border border-slate-200 py-2 text-center font-semibold text-navy"
                >
                  Log In
                </Link>
                <Link
                  to="/signup"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-lg bg-navy py-2 text-center font-semibold text-white"
                >
                  Sign Up
                </Link>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <Link
                  to="/account"
                  onClick={() => setMobileOpen(false)}
                  className="font-semibold text-navy"
                >
                  {user.displayName || user.email}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setMobileOpen(false);
                  }}
                  className="text-xs font-semibold text-red-600"
                >
                  Log Out
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
