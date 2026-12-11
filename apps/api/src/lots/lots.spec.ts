import { ConfigService } from '@nestjs/config';
import { AvailabilityBadge, PricePlan } from '../database/database.types';
import { RoutingProvider } from '../routing/routing.provider';
import { RoutingService } from '../routing/routing.service';
import {
  AdviceCandidate,
  computeAvailabilityStatus,
  computeDualCurrencyPrice,
  rankLotsForAdvice,
} from './lots.helpers';

describe('Stage 4: Availability, Dual-Currency Pricing, Routing & Advice Ranking', () => {
  describe('computeAvailabilityStatus', () => {
    it('computes available, filling_up, and full accurately from free spots', () => {
      expect(computeAvailabilityStatus(100, 55)).toBe(
        AvailabilityBadge.Available,
      );
      expect(computeAvailabilityStatus(100, 20)).toBe(
        AvailabilityBadge.FillingUp,
      );
      expect(computeAvailabilityStatus(100, 0)).toBe(AvailabilityBadge.Full);
    });

    it('uses crowd reports only as a secondary signal, never overriding verified open spots to full', () => {
      // 40/100 free + 3 recent "lot_full" user reports -> nudged to filling_up, NOT full
      expect(computeAvailabilityStatus(100, 40, 3)).toBe(
        AvailabilityBadge.FillingUp,
      );
      // 80/100 free + 3 reports -> stays available
      expect(computeAvailabilityStatus(100, 80, 3)).toBe(
        AvailabilityBadge.Available,
      );
    });
  });

  describe('computeDualCurrencyPrice', () => {
    it('calculates Espees from NGN * espees_per_ngn when override is null', () => {
      const price = computeDualCurrencyPrice(
        PricePlan.Hourly,
        1500,
        null,
        0.001,
      );
      expect(price).toEqual({
        plan: PricePlan.Hourly,
        amountNgn: 1500,
        amountEspees: 1.5,
        isEspeesOverride: false,
      });
    });

    it('uses explicit espees_amount override when provided', () => {
      const price = computeDualCurrencyPrice(
        PricePlan.Hourly,
        1500,
        '1.3500',
        0.001,
      );
      expect(price).toEqual({
        plan: PricePlan.Hourly,
        amountNgn: 1500,
        amountEspees: 1.35,
        isEspeesOverride: true,
      });
    });
  });

  describe('rankLotsForAdvice', () => {
    it('excludes full lots when open lots exist and returns top 3 ranked with reasons', () => {
      const candidates: AdviceCandidate[] = [
        {
          id: 'lot-full',
          name: 'Full Closest Lot',
          capacity: 50,
          spotsFree: 0,
          availabilityStatus: AvailabilityBadge.Full,
          hourlyPriceNgn: 500,
          hourlyPriceEspees: 0.5,
          straightLineToDestMeters: 50,
          walkingRoute: {
            distanceMeters: 60,
            durationSeconds: 45,
            isApproximate: false,
            provider: 'mapbox',
          },
        },
        {
          id: 'lot-1',
          name: 'VI Express Deck',
          capacity: 200,
          spotsFree: 120,
          availabilityStatus: AvailabilityBadge.Available,
          hourlyPriceNgn: 1200,
          hourlyPriceEspees: 1.2,
          straightLineToDestMeters: 150,
          walkingRoute: {
            distanceMeters: 180,
            durationSeconds: 135,
            isApproximate: false,
            provider: 'mapbox',
          },
        },
        {
          id: 'lot-2',
          name: 'Marina Budget Lot',
          capacity: 100,
          spotsFree: 40,
          availabilityStatus: AvailabilityBadge.Available,
          hourlyPriceNgn: 500,
          hourlyPriceEspees: 0.5,
          straightLineToDestMeters: 300,
          walkingRoute: {
            distanceMeters: 390,
            durationSeconds: 290,
            isApproximate: false,
            provider: 'mapbox',
          },
        },
        {
          id: 'lot-3',
          name: 'Falomo Overflow',
          capacity: 80,
          spotsFree: 10,
          availabilityStatus: AvailabilityBadge.FillingUp,
          hourlyPriceNgn: 2000,
          hourlyPriceEspees: 2.0,
          straightLineToDestMeters: 600,
          walkingRoute: {
            distanceMeters: 780,
            durationSeconds: 580,
            isApproximate: true,
            provider: 'straight_line_fallback',
          },
        },
      ];

      const top3 = rankLotsForAdvice(candidates, 3);
      expect(top3).toHaveLength(3);
      expect(top3.map((r) => r.lot.id)).not.toContain('lot-full');
      expect(top3[0].lot.id).toBe('lot-1');
      expect(top3[0].reason).toMatch(/Shortest walk/i);
      expect(top3[1].lot.id).toBe('lot-2');
      expect(top3[1].reason).toMatch(/Best hourly rate/i);
    });
  });

  describe('RoutingService top-5 limit, caching, and fallback', () => {
    const mockConfig = {
      get: jest.fn().mockReturnValue(900),
    } as unknown as ConfigService;

    it('routes at most 5 candidates externally and uses approximate fallback for the rest', async () => {
      const getWalkingRoute = jest.fn().mockResolvedValue({
        distanceMeters: 250,
        durationSeconds: 190,
        isApproximate: false,
        provider: 'openrouteservice',
      });
      const provider: RoutingProvider = {
        name: 'openrouteservice',
        getWalkingRoute,
      };

      const service = new RoutingService(provider, mockConfig);
      const candidates = Array.from({ length: 8 }, (_, idx) => ({
        id: `lot-${idx + 1}`,
        coordinates: { lat: 6.42 + idx * 0.01, lng: 3.42 + idx * 0.01 },
        straightLineMeters: 200 + idx * 50,
      }));

      const map = await service.routeTopCandidates(candidates, {
        lat: 6.4281,
        lng: 3.4219,
      });

      expect(getWalkingRoute).toHaveBeenCalledTimes(5);
      expect(map.get('lot-1')?.isApproximate).toBe(false);
      expect(map.get('lot-6')?.isApproximate).toBe(true);
      expect(map.get('lot-8')?.provider).toBe('straight_line_fallback');
    });

    it('caches identical coordinate pairs and falls back cleanly on provider failure', async () => {
      const getWalkingRoute = jest
        .fn()
        .mockResolvedValueOnce({
          distanceMeters: 310,
          durationSeconds: 225,
          isApproximate: false,
          provider: 'mapbox',
        })
        .mockRejectedValueOnce(new Error('HTTP 503'));

      const service = new RoutingService(
        { name: 'mapbox', getWalkingRoute },
        mockConfig,
      );

      const first = await service.getWalkingRouteWithFallback(
        { lat: 6.4281, lng: 3.4219 },
        { lat: 6.4295, lng: 3.4235 },
        220,
      );
      const secondCached = await service.getWalkingRouteWithFallback(
        { lat: 6.4281, lng: 3.4219 },
        { lat: 6.4295, lng: 3.4235 },
        220,
      );
      expect(first.isApproximate).toBe(false);
      expect(secondCached).toEqual(first);
      expect(getWalkingRoute).toHaveBeenCalledTimes(1);

      // Different destination triggers provider failure -> fallback
      const fallback = await service.getWalkingRouteWithFallback(
        { lat: 6.51, lng: 3.37 },
        { lat: 6.52, lng: 3.38 },
        400,
      );
      expect(fallback.isApproximate).toBe(true);
      expect(fallback.provider).toBe('straight_line_fallback');
    });
  });
});
