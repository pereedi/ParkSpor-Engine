import React from 'react';
import { Link } from 'react-router-dom';
import { StoreBadges } from './StoreBadges';

interface FooterProps {
  onOpenGetApp: () => void;
}

export const Footer: React.FC<FooterProps> = ({ onOpenGetApp }) => {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12">
          {/* Brand + Store Badges (App Store, Google Play, LW App Store) */}
          <div className="lg:col-span-5">
            <Link to="/" className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy text-sm font-extrabold text-white">
                P
              </span>
              <span className="text-lg font-bold text-navy">ParkSpot</span>
            </Link>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-600">
              Next-generation smart parking intelligence across Lagos & Ogun
              State. Live aerial discovery, floor-level availability, and
              dual-currency NGN & Espees checkout.
            </p>
            <div className="mt-5">
              <StoreBadges compact onUnavailableClick={() => onOpenGetApp()} />
            </div>
          </div>

          {/* Navigation columns */}
          <div className="grid grid-cols-2 gap-8 text-sm sm:grid-cols-3 lg:col-span-7">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Drivers
              </h3>
              <ul className="mt-3 space-y-2.5 text-slate-600">
                <li>
                  <Link to="/explore" className="hover:text-navy">
                    Explore Aerial Map
                  </Link>
                </li>
                <li>
                  <Link to="/bookings" className="hover:text-navy">
                    My Reservations
                  </Link>
                </li>
                <li>
                  <Link to="/account" className="hover:text-navy">
                    Saved Places
                  </Link>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={onOpenGetApp}
                    className="hover:text-navy"
                  >
                    Download Mobile App
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Lot Owners
              </h3>
              <ul className="mt-3 space-y-2.5 text-slate-600">
                <li>
                  <Link to="/owner" className="hover:text-navy">
                    Owner Dashboard
                  </Link>
                </li>
                <li>
                  <Link to="/owner" className="hover:text-navy">
                    List Your Garage
                  </Link>
                </li>
                <li>
                  <Link to="/owner" className="hover:text-navy">
                    Sensor & Staff Keys
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Platform
              </h3>
              <ul className="mt-3 space-y-2.5 text-slate-600">
                <li>
                  <a href="/#how-it-works" className="hover:text-navy">
                    How It Works
                  </a>
                </li>
                <li>
                  <a href="/#features" className="hover:text-navy">
                    Features
                  </a>
                </li>
                <li>
                  <a href="/#faq" className="hover:text-navy">
                    FAQ
                  </a>
                </li>
                <li>
                  <Link to="/admin" className="hover:text-navy">
                    Admin Console
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-slate-100 pt-6 text-xs text-slate-500 sm:flex-row">
          <p>© {new Date().getFullYear()} ParkSpot Technologies. All rights reserved.</p>
          <div className="flex gap-5">
            <span>Lagos & Ogun State Network</span>
            <span>NGN & Espees Supported</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
