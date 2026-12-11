import React from 'react';
import { Smartphone, Store } from 'lucide-react';

interface StoreBadgesProps {
  compact?: boolean;
  onUnavailableClick?: (storeName: string) => void;
}

interface StoreConfig {
  id: string;
  labelTop: string;
  labelMain: string;
  url?: string;
  icon: 'apple' | 'play' | 'lwapp';
}

const STORES: StoreConfig[] = [
  {
    id: 'app-store',
    labelTop: 'Download on the',
    labelMain: 'App Store',
    url: import.meta.env.VITE_APP_STORE_URL as string | undefined,
    icon: 'apple',
  },
  {
    id: 'google-play',
    labelTop: 'GET IT ON',
    labelMain: 'Google Play',
    url: import.meta.env.VITE_PLAY_STORE_URL as string | undefined,
    icon: 'play',
  },
  {
    id: 'lwapp-store',
    labelTop: 'AVAILABLE ON',
    labelMain: 'LW App Store',
    url: import.meta.env.VITE_LWAPP_STORE_URL as string | undefined,
    icon: 'lwapp',
  },
];

const StoreIcon: React.FC<{ kind: StoreConfig['icon'] }> = ({ kind }) => {
  if (kind === 'apple') {
    return (
      <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="currentColor">
        <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.79-.96 2.84 1.04.08 2.08-.52 2.72-1.3z" />
      </svg>
    );
  }
  if (kind === 'play') {
    return (
      <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="currentColor">
        <path d="M3.61 1.814L13.793 12 3.61 22.186a1.75 1.75 0 0 1-.61-1.335V3.149c0-.517.224-.995.61-1.335zm11.244 11.247l2.536 2.536-10.97 6.306 8.434-8.842zm3.57-1.995l2.74 1.575c.78.448.78 1.57 0 2.018l-2.74 1.575-2.805-2.804 2.805-2.364zM6.42 2.097l10.97 6.306-2.536 2.536L6.42 2.097z" />
      </svg>
    );
  }
  return <Store className="h-5 w-5 shrink-0 text-emerald-400" />;
};

export const StoreBadges: React.FC<StoreBadgesProps> = ({
  compact = false,
  onUnavailableClick,
}) => {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {STORES.map((store) => {
        const hasUrl = Boolean(store.url && store.url.trim().length > 0);
        const commonClasses = compact
          ? 'inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-left text-slate-900 shadow-sm transition hover:border-navy/40 hover:bg-slate-50'
          : 'inline-flex items-center gap-2.5 rounded-xl bg-navy px-3.5 py-2 text-left text-white shadow-sm transition hover:bg-navy-light';

        if (hasUrl) {
          return (
            <a
              key={store.id}
              href={store.url}
              target="_blank"
              rel="noreferrer"
              className={commonClasses}
            >
              <StoreIcon kind={store.icon} />
              <span className="leading-tight">
                <span className="block text-[9px] font-medium uppercase tracking-wider opacity-75">
                  {store.labelTop}
                </span>
                <span className="block text-xs font-semibold">
                  {store.labelMain}
                </span>
              </span>
            </a>
          );
        }

        return (
          <button
            key={store.id}
            type="button"
            onClick={() => onUnavailableClick?.(store.labelMain)}
            className={commonClasses}
            title={`${store.labelMain} build`}
          >
            <StoreIcon kind={store.icon} />
            <span className="leading-tight">
              <span className="block text-[9px] font-medium uppercase tracking-wider opacity-75">
                {store.labelTop}
              </span>
              <span className="flex items-center gap-1.5 text-xs font-semibold">
                {store.labelMain}
                {!compact && (
                  <Smartphone className="h-3 w-3 text-emerald-400" />
                )}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
};
