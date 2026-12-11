import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GeoCoordinates } from '../database/database.types';
import {
  estimateApproximateWalkingDirections,
  estimateApproximateWalkingRoute,
  haversineDistanceMeters,
  MAX_ROUTED_CANDIDATES,
  ROUTING_PROVIDER,
  RoutingProvider,
  WalkingDirectionsResult,
  WalkingRouteResult,
} from './routing.provider';

interface CacheEntry {
  value: WalkingRouteResult;
  expiresAt: number;
}

export interface RouteCandidateInput {
  id: string;
  coordinates: GeoCoordinates;
  straightLineMeters?: number;
}

@Injectable()
export class RoutingService {
  private readonly logger = new Logger(RoutingService.name);
  private readonly cache = new Map<string, CacheEntry>();

  constructor(
    @Inject(ROUTING_PROVIDER)
    private readonly provider: RoutingProvider,
    private readonly configService: ConfigService,
  ) {}

  private buildCacheKey(origin: GeoCoordinates, dest: GeoCoordinates): string {
    return `${origin.lng.toFixed(4)},${origin.lat.toFixed(4)}->${dest.lng.toFixed(4)},${dest.lat.toFixed(4)}`;
  }

  async getWalkingRouteWithFallback(
    origin: GeoCoordinates,
    destination: GeoCoordinates,
    straightLineMeters?: number,
  ): Promise<WalkingRouteResult> {
    const key = this.buildCacheKey(origin, destination);
    const now = Date.now();
    const cached = this.cache.get(key);

    if (cached && cached.expiresAt > now) {
      return cached.value;
    }

    const ttlSeconds = this.configService.get<number>(
      'routing.cacheTtlSeconds',
      900,
    );

    try {
      const result = await this.provider.getWalkingRoute(origin, destination);
      if (ttlSeconds > 0) {
        this.cache.set(key, {
          value: result,
          expiresAt: now + ttlSeconds * 1000,
        });
      }
      return result;
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      this.logger.debug(
        `Routing provider '${this.provider.name}' unavailable (${reason}); using approximate straight-line fallback.`,
      );
      const fallbackMeters =
        straightLineMeters ?? haversineDistanceMeters(origin, destination);
      return estimateApproximateWalkingRoute(fallbackMeters);
    }
  }

  /**
   * Routes ONLY the top 5 candidates through the external walking provider;
   * remaining candidates receive approximate straight-line walking estimates.
   */
  async routeTopCandidates(
    candidates: RouteCandidateInput[],
    targetPoint: GeoCoordinates,
    direction: 'from_target_to_lot' | 'from_lot_to_target' = 'from_lot_to_target',
  ): Promise<Map<string, WalkingRouteResult>> {
    const results = new Map<string, WalkingRouteResult>();
    const topSlice = candidates.slice(0, MAX_ROUTED_CANDIDATES);
    const restSlice = candidates.slice(MAX_ROUTED_CANDIDATES);

    await Promise.all(
      topSlice.map(async (candidate) => {
        const origin =
          direction === 'from_lot_to_target'
            ? candidate.coordinates
            : targetPoint;
        const destination =
          direction === 'from_lot_to_target'
            ? targetPoint
            : candidate.coordinates;

        const route = await this.getWalkingRouteWithFallback(
          origin,
          destination,
          candidate.straightLineMeters,
        );
        results.set(candidate.id, route);
      }),
    );

    for (const candidate of restSlice) {
      const straightMeters =
        candidate.straightLineMeters ??
        haversineDistanceMeters(candidate.coordinates, targetPoint);
      results.set(candidate.id, estimateApproximateWalkingRoute(straightMeters));
    }

    return results;
  }

  clearCache(): void {
    this.cache.clear();
  }

  async getWalkingDirectionsWithFallback(
    origin: GeoCoordinates,
    destination: GeoCoordinates,
    originLabel?: string,
    destinationLabel?: string,
  ): Promise<WalkingDirectionsResult> {
    if (this.provider.getWalkingDirections) {
      try {
        return await this.provider.getWalkingDirections(origin, destination);
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        this.logger.debug(
          `Walking directions provider '${this.provider.name}' unavailable (${reason}); returning approximate straight-line steps.`,
        );
      }
    }

    return estimateApproximateWalkingDirections(
      origin,
      destination,
      originLabel,
      destinationLabel,
    );
  }
}
