import { BadRequestException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PricePlan } from '../database/database.types';
import {
  computeDualCurrencyPrice,
  DualCurrencyPriceItem,
} from '../lots/lots.helpers';

export interface RawLotPriceInput {
  plan: PricePlan;
  amount_ngn: number | string;
  espees_amount: number | string | null;
}

export interface BookingQuote {
  durationHours: number;
  spotsCount: number;
  appliedPlan: PricePlan;
  totalNgn: number;
  totalEspees: number;
  espeesPerNgn: number;
}

/**
 * Computes deterministic dual-currency totals (`totalNgn` and `totalEspees`) for a reservation window:
 * - Rounds duration up to the nearest whole hour (minimum 1 hour).
 * - Compares applicable hourly, daily (24h blocks), and monthly (720h blocks) plans on the lot
 *   and selects the lowest-cost plan for the driver's stay duration.
 * - Multiplies by `spotsCount`.
 */
export function calculateBookingQuote(params: {
  startsAt: Date;
  endsAt: Date;
  spotsCount: number;
  rawPrices: RawLotPriceInput[];
  espeesPerNgn: number;
}): BookingQuote {
  const { startsAt, endsAt, spotsCount, rawPrices, espeesPerNgn } = params;

  if (
    !(startsAt instanceof Date) ||
    !(endsAt instanceof Date) ||
    Number.isNaN(startsAt.getTime()) ||
    Number.isNaN(endsAt.getTime())
  ) {
    throw new BadRequestException('Invalid `startsAt` or `endsAt` timestamp.');
  }

  const diffMs = endsAt.getTime() - startsAt.getTime();
  if (diffMs <= 0) {
    throw new BadRequestException('`endsAt` must be strictly after `startsAt`.');
  }

  if (spotsCount < 1) {
    throw new BadRequestException('`spotsCount` must be at least 1.');
  }

  if (!rawPrices || rawPrices.length === 0) {
    throw new BadRequestException(
      'This parking lot does not have active pricing plans configured yet.',
    );
  }

  const dualPrices: DualCurrencyPriceItem[] = rawPrices.map((p) =>
    computeDualCurrencyPrice(
      p.plan,
      p.amount_ngn,
      p.espees_amount,
      espeesPerNgn,
    ),
  );

  const durationHours = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60)));
  const candidates: Array<{
    plan: PricePlan;
    unitNgn: number;
    unitEspees: number;
  }> = [];

  const hourly = dualPrices.find((p) => p.plan === PricePlan.Hourly);
  if (hourly) {
    candidates.push({
      plan: PricePlan.Hourly,
      unitNgn: hourly.amountNgn * durationHours,
      unitEspees: hourly.amountEspees * durationHours,
    });
  }

  const daily = dualPrices.find((p) => p.plan === PricePlan.Daily);
  if (daily) {
    const days = Math.max(1, Math.ceil(durationHours / 24));
    candidates.push({
      plan: PricePlan.Daily,
      unitNgn: daily.amountNgn * days,
      unitEspees: daily.amountEspees * days,
    });
  }

  const monthly = dualPrices.find((p) => p.plan === PricePlan.Monthly);
  if (monthly && (durationHours >= 24 * 15 || candidates.length === 0)) {
    const months = Math.max(1, Math.ceil(durationHours / (24 * 30)));
    candidates.push({
      plan: PricePlan.Monthly,
      unitNgn: monthly.amountNgn * months,
      unitEspees: monthly.amountEspees * months,
    });
  }

  candidates.sort((a, b) => a.unitNgn - b.unitNgn);
  const best = candidates[0];

  return {
    durationHours,
    spotsCount,
    appliedPlan: best.plan,
    totalNgn: Math.round(best.unitNgn * spotsCount * 100) / 100,
    totalEspees: Math.round(best.unitEspees * spotsCount * 10000) / 10000,
    espeesPerNgn,
  };
}

export function generateBookingQrToken(bookingId: string): string {
  const shortPrefix = bookingId.replace(/-/g, '').slice(0, 8);
  return `pk_qr_${shortPrefix}_${randomBytes(16).toString('hex')}`;
}
