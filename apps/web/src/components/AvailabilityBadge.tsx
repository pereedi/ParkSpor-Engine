import React from 'react';
import { AvailabilityStatus } from '../types/api';

interface AvailabilityBadgeProps {
  status: AvailabilityStatus;
  spotsFree?: number | null;
  dark?: boolean;
}

export const AvailabilityBadge: React.FC<AvailabilityBadgeProps> = ({
  status,
  spotsFree,
  dark = false,
}) => {
  const styles: Record<AvailabilityStatus, { bg: string; dot: string; text: string; label: string }> = {
    available: {
      bg: dark ? 'bg-emerald-500/20 border-emerald-400/30' : 'bg-emerald-50 border-emerald-200',
      dot: 'bg-emerald-500',
      text: dark ? 'text-emerald-300' : 'text-emerald-700',
      label: 'Available',
    },
    filling_up: {
      bg: dark ? 'bg-amber-500/20 border-amber-400/30' : 'bg-amber-50 border-amber-200',
      dot: 'bg-amber-500',
      text: dark ? 'text-amber-300' : 'text-amber-700',
      label: 'Filling Up',
    },
    full: {
      bg: dark ? 'bg-red-500/20 border-red-400/30' : 'bg-red-50 border-red-200',
      dot: 'bg-red-500',
      text: dark ? 'text-red-300' : 'text-red-700',
      label: 'Full',
    },
  };

  const s = styles[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${s.bg} ${s.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {spotsFree !== undefined && spotsFree !== null ? `${spotsFree} ` : ''}
      {s.label}
    </span>
  );
};
