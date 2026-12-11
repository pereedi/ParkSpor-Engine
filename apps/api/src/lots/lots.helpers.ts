import { AvailabilityBadge, PricePlan } from '../database/database.types';
import { WalkingRouteResult } from '../routing/routing.provider';

export interface DualCurrencyPriceItem {
  plan: PricePlan;
  amountNgn: number;
  amountEspees: number;
  isEspeesOverride: boolean;
}

export interface AdviceCandidate {
  id: string;
  name: string;
  capacity: number;
  spotsFree: number | null;
  availabilityStatus: AvailabilityBadge;
  hourlyPriceNgn: number | null;
  hourlyPriceEspees: number | null;
  walkingRoute: WalkingRouteResult;
  straightLineToDestMeters: number;
}

export interface RankedAdviceResult<T extends AdviceCandidate = AdviceCandidate> {
  lot: T;
  score: number;
  reason: string;
}

/**
 * Computes lot availability status (`available | filling_up | full`) from free spots.
 * Optional `recentFullReportCount` acts strictly as a secondary nudge (never the sole truth):
 * e.g., >= 2 recent "lot_full" user reports can nudge `available` -> `filling_up`,
 * but will NEVER mark a lot `full` when verified sensor/level `spotsFree > 0`.
 */
export function computeAvailabilityStatus(
  capacity: number,
  spotsFree: number | null | undefined,
  recentFullReportCount = 0,
): AvailabilityBadge {
  if (capacity <= 0) {
    return AvailabilityBadge.Full;
  }

  if (spotsFree === null || spotsFree === undefined) {
    return recentFullReportCount >= 2
      ? AvailabilityBadge.FillingUp
      : AvailabilityBadge.Available;
  }

  if (spotsFree <= 0) {
    return AvailabilityBadge.Full;
  }

  const freeRatio = spotsFree / capacity;
  if (freeRatio <= 0.2) {
    return AvailabilityBadge.FillingUp;
  }

  if (recentFullReportCount >= 2 && freeRatio <= 0.5) {
    return AvailabilityBadge.FillingUp;
  }

  return AvailabilityBadge.Available;
}

/**
 * Computes both NGN and Espees prices:
 * Espees = NGN * espeesPerNgn unless an explicit `espeesOverride` is set.
 */
export function computeDualCurrencyPrice(
  plan: PricePlan,
  amountNgnRaw: number | string,
  espeesOverrideRaw: number | string | null | undefined,
  espeesPerNgn: number,
): DualCurrencyPriceItem {
  const amountNgn = Math.round(Number(amountNgnRaw) * 100) / 100;
  const hasOverride =
    espeesOverrideRaw !== null &&
    espeesOverrideRaw !== undefined &&
    espeesOverrideRaw !== '';

  const rawEspees = hasOverride
    ? Number(espeesOverrideRaw)
    : amountNgn * espeesPerNgn;

  const amountEspees = Math.round(rawEspees * 10000) / 10000;

  return {
    plan,
    amountNgn,
    amountEspees,
    isEspeesOverride: hasOverride,
  };
}

/**
 * Ranks candidate parking lots by walking time to destination, hourly price, and availability,
 * returning the top 3 recommendations with a short human-readable reason for each.
 */
export function rankLotsForAdvice<T extends AdviceCandidate>(
  candidates: T[],
  limit = 3,
): RankedAdviceResult<T>[] {
  if (candidates.length === 0) {
    return [];
  }

  // Prefer lots that are not full; only include full lots if fewer than `limit` open lots exist
  const openCandidates = candidates.filter(
    (c) => c.availabilityStatus !== AvailabilityBadge.Full,
  );
  const pool = openCandidates.length >= 1 ? openCandidates : candidates;

  const walkTimes = pool.map((c) => c.walkingRoute.durationSeconds);
  const minWalk = Math.min(...walkTimes);
  const maxWalk = Math.max(...walkTimes);

  const knownPrices = pool
    .map((c) => c.hourlyPriceNgn)
    .filter((p): p is number => p !== null && p >= 0);
  const minPrice = knownPrices.length > 0 ? Math.min(...knownPrices) : 0;
  const maxPrice = knownPrices.length > 0 ? Math.max(...knownPrices) : 1;

  const normalizeInverse = (val: number, min: number, max: number): number => {
    if (max <= min) return 1;
    return Math.max(0, Math.min(1, 1 - (val - min) / (max - min)));
  };

  const scored = pool.map((lot) => {
    const walkScore = normalizeInverse(
      lot.walkingRoute.durationSeconds,
      minWalk,
      maxWalk,
    );

    const priceScore =
      lot.hourlyPriceNgn !== null
        ? normalizeInverse(lot.hourlyPriceNgn, minPrice, maxPrice)
        : 0.5;

    let availabilityScore = 0.5;
    if (lot.availabilityStatus === AvailabilityBadge.Full) {
      availabilityScore = 0;
    } else if (lot.spotsFree !== null && lot.capacity > 0) {
      const ratio = Math.min(1, lot.spotsFree / lot.capacity);
      availabilityScore =
        lot.availabilityStatus === AvailabilityBadge.Available
          ? 0.6 + 0.4 * ratio
          : 0.3 + 0.3 * ratio;
    } else if (lot.availabilityStatus === AvailabilityBadge.Available) {
      availabilityScore = 0.8;
    }

    // Weighted composite score: 45% walking time, 30% price, 25% availability
    const totalScore =
      Math.round(
        (walkScore * 0.45 + priceScore * 0.3 + availabilityScore * 0.25) * 1000,
      ) / 1000;

    const walkMinutes = Math.max(
      1,
      Math.round(lot.walkingRoute.durationSeconds / 60),
    );
    const approxSuffix = lot.walkingRoute.isApproximate ? ' (approx.)' : '';
    const spotsLabel =
      lot.spotsFree !== null ? `${lot.spotsFree} spots free` : 'open availability';

    let reason: string;
    if (lot.walkingRoute.durationSeconds === minWalk && pool.length > 1) {
      reason = `Shortest walk (${walkMinutes} min${approxSuffix}) with ${spotsLabel}`;
    } else if (
      lot.hourlyPriceNgn !== null &&
      lot.hourlyPriceNgn === minPrice &&
      knownPrices.length > 1
    ) {
      reason = `Best hourly rate (NGN ${lot.hourlyPriceNgn.toLocaleString('en-US')}/hr) and ${walkMinutes} min walk${approxSuffix}`;
    } else if (lot.availabilityStatus === AvailabilityBadge.Available) {
      reason = `High availability (${spotsLabel}) within a ${walkMinutes} min walk${approxSuffix}`;
    } else {
      reason = `${walkMinutes} min walk${approxSuffix} to destination (${lot.availabilityStatus.replace('_', ' ')})`;
    }

    return {
      lot,
      score: totalScore,
      reason,
    };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.lot.walkingRoute.durationSeconds - b.lot.walkingRoute.durationSeconds;
  });

  return scored.slice(0, limit);
}
