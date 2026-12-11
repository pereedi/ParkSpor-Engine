import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GeoCoordinates } from '../database/database.types';
import {
  RoutingProvider,
  WalkingDirectionsResult,
  WalkingRouteResult,
} from './routing.provider';

@Injectable()
export class MapboxWalkingRoutingProvider implements RoutingProvider {
  readonly name = 'mapbox';
  private readonly logger = new Logger(MapboxWalkingRoutingProvider.name);

  constructor(private readonly configService: ConfigService) {}

  async getWalkingRoute(
    origin: GeoCoordinates,
    destination: GeoCoordinates,
  ): Promise<WalkingRouteResult> {
    const token = this.configService.get<string>('routing.mapboxAccessToken', '');
    if (!token) {
      throw new Error('MAPBOX_ACCESS_TOKEN is not configured');
    }

    // Mapbox Directions v5 walking profile expects coordinates as {lng},{lat};{lng},{lat}
    const coords = `${origin.lng},${origin.lat};${destination.lng},${destination.lat}`;
    const url = `https://api.mapbox.com/directions/v5/mapbox/walking/${coords}?overview=false&access_token=${encodeURIComponent(token)}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4000),
    });

    if (!response.ok) {
      throw new Error(`Mapbox Directions HTTP ${response.status}`);
    }

    const body = (await response.json()) as {
      routes?: Array<{ distance?: number; duration?: number }>;
    };
    const route = body.routes?.[0];
    if (
      !route ||
      typeof route.distance !== 'number' ||
      typeof route.duration !== 'number'
    ) {
      this.logger.warn('Mapbox Directions returned no walking route');
      throw new Error('No walking route returned by Mapbox');
    }

    return {
      distanceMeters: Math.round(route.distance),
      durationSeconds: Math.round(route.duration),
      isApproximate: false,
      provider: this.name,
    };
  }

  async getWalkingDirections(
    origin: GeoCoordinates,
    destination: GeoCoordinates,
  ): Promise<WalkingDirectionsResult> {
    const token = this.configService.get<string>('routing.mapboxAccessToken', '');
    if (!token) {
      throw new Error('MAPBOX_ACCESS_TOKEN is not configured');
    }

    const coords = `${origin.lng},${origin.lat};${destination.lng},${destination.lat}`;
    const url = `https://api.mapbox.com/directions/v5/mapbox/walking/${coords}?steps=true&geometries=geojson&overview=full&access_token=${encodeURIComponent(token)}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      throw new Error(`Mapbox Directions HTTP ${response.status}`);
    }

    const body = (await response.json()) as {
      routes?: Array<{
        distance?: number;
        duration?: number;
        geometry?: { coordinates?: Array<[number, number]> };
        legs?: Array<{
          steps?: Array<{
            name?: string;
            distance?: number;
            duration?: number;
            maneuver?: { instruction?: string; type?: string };
          }>;
        }>;
      }>;
    };

    const route = body.routes?.[0];
    if (!route || typeof route.distance !== 'number' || typeof route.duration !== 'number') {
      throw new Error('No walking directions returned by Mapbox');
    }

    const polyline = (route.geometry?.coordinates ?? []).map(([lng, lat]) => ({
      lat,
      lng,
    }));
    const steps = (route.legs?.[0]?.steps ?? []).map((s) => ({
      instruction: s.maneuver?.instruction || 'Continue walking',
      detail: s.name ? `Along ${s.name}` : 'Follow pedestrian path',
      distanceMeters: Math.round(s.distance ?? 0),
      durationSeconds: Math.round(s.duration ?? 0),
      maneuver: s.maneuver?.type || 'continue',
    }));

    return {
      distanceMeters: Math.round(route.distance),
      durationSeconds: Math.round(route.duration),
      isApproximate: false,
      provider: this.name,
      polyline: polyline.length > 0 ? polyline : [origin, destination],
      steps,
    };
  }
}

@Injectable()
export class OpenRouteServiceWalkingProvider implements RoutingProvider {
  readonly name = 'openrouteservice';
  private readonly logger = new Logger(OpenRouteServiceWalkingProvider.name);

  constructor(private readonly configService: ConfigService) {}

  async getWalkingRoute(
    origin: GeoCoordinates,
    destination: GeoCoordinates,
  ): Promise<WalkingRouteResult> {
    const apiKey = this.configService.get<string>(
      'routing.openRouteServiceApiKey',
      '',
    );
    if (!apiKey) {
      throw new Error('OPENROUTESERVICE_API_KEY is not configured');
    }

    // OpenRouteService v2 foot-walking expects start & end as {lng},{lat}
    const params = new URLSearchParams({
      api_key: apiKey,
      start: `${origin.lng},${origin.lat}`,
      end: `${destination.lng},${destination.lat}`,
    });
    const url = `https://api.openrouteservice.org/v2/directions/foot-walking?${params.toString()}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json, application/geo+json' },
      signal: AbortSignal.timeout(4000),
    });

    if (!response.ok) {
      throw new Error(`OpenRouteService HTTP ${response.status}`);
    }

    const body = (await response.json()) as {
      features?: Array<{
        properties?: {
          summary?: { distance?: number; duration?: number };
        };
      }>;
    };
    const summary = body.features?.[0]?.properties?.summary;
    if (
      !summary ||
      typeof summary.distance !== 'number' ||
      typeof summary.duration !== 'number'
    ) {
      this.logger.warn('OpenRouteService returned no walking summary');
      throw new Error('No walking route returned by OpenRouteService');
    }

    return {
      distanceMeters: Math.round(summary.distance),
      durationSeconds: Math.round(summary.duration),
      isApproximate: false,
      provider: this.name,
    };
  }

  async getWalkingDirections(
    origin: GeoCoordinates,
    destination: GeoCoordinates,
  ): Promise<WalkingDirectionsResult> {
    const apiKey = this.configService.get<string>(
      'routing.openRouteServiceApiKey',
      '',
    );
    if (!apiKey) {
      throw new Error('OPENROUTESERVICE_API_KEY is not configured');
    }

    const params = new URLSearchParams({
      api_key: apiKey,
      start: `${origin.lng},${origin.lat}`,
      end: `${destination.lng},${destination.lat}`,
    });
    const url = `https://api.openrouteservice.org/v2/directions/foot-walking?${params.toString()}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json, application/geo+json' },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      throw new Error(`OpenRouteService HTTP ${response.status}`);
    }

    const body = (await response.json()) as {
      features?: Array<{
        geometry?: { coordinates?: Array<[number, number]> };
        properties?: {
          summary?: { distance?: number; duration?: number };
          segments?: Array<{
            steps?: Array<{
              instruction?: string;
              name?: string;
              distance?: number;
              duration?: number;
              type?: number;
            }>;
          }>;
        };
      }>;
    };

    const feature = body.features?.[0];
    const summary = feature?.properties?.summary;
    if (!summary || typeof summary.distance !== 'number' || typeof summary.duration !== 'number') {
      throw new Error('No walking directions returned by OpenRouteService');
    }

    const polyline = (feature?.geometry?.coordinates ?? []).map(([lng, lat]) => ({
      lat,
      lng,
    }));
    const steps = (feature?.properties?.segments?.[0]?.steps ?? []).map((s) => ({
      instruction: s.instruction || 'Continue walking',
      detail: s.name && s.name !== '-' ? `Along ${s.name}` : 'Follow pedestrian walkway',
      distanceMeters: Math.round(s.distance ?? 0),
      durationSeconds: Math.round(s.duration ?? 0),
      maneuver: String(s.type ?? 'continue'),
    }));

    return {
      distanceMeters: Math.round(summary.distance),
      durationSeconds: Math.round(summary.duration),
      isApproximate: false,
      provider: this.name,
      polyline: polyline.length > 0 ? polyline : [origin, destination],
      steps,
    };
  }
}
