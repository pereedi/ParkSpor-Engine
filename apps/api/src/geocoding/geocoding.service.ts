import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export const GEOCODING_PROVIDER = Symbol('GEOCODING_PROVIDER');

export interface GeocodeResultItem {
  placeName: string;
  lat: number;
  lng: number;
  city?: string | null;
  countryCode?: string | null;
}

export interface GeocodingProvider {
  readonly name: string;
  search(query: string, limit?: number): Promise<GeocodeResultItem[]>;
}

@Injectable()
export class MapboxGeocodingProvider implements GeocodingProvider {
  readonly name = 'mapbox';
  private readonly logger = new Logger(MapboxGeocodingProvider.name);

  constructor(private readonly configService: ConfigService) {}

  async search(query: string, limit = 5): Promise<GeocodeResultItem[]> {
    const token = this.configService.get<string>('routing.mapboxAccessToken', '');
    if (!token) {
      // TODO(geocoding-config): Supply MAPBOX_ACCESS_TOKEN in .env for live Mapbox Places geocoding.
      this.logger.warn(
        'MAPBOX_ACCESS_TOKEN is not configured; returning empty geocode results.',
      );
      return [];
    }

    const safeLimit = Math.min(Math.max(1, limit), 10);
    const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json?limit=${safeLimit}&access_token=${encodeURIComponent(token)}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4000),
    });

    if (!response.ok) {
      throw new Error(`Mapbox Geocoding HTTP ${response.status}`);
    }

    const body = (await response.json()) as {
      features?: Array<{
        place_name?: string;
        center?: [number, number];
        context?: Array<{ id?: string; text?: string; short_code?: string }>;
      }>;
    };

    return (body.features ?? [])
      .filter(
        (f) =>
          Array.isArray(f.center) &&
          f.center.length >= 2 &&
          typeof f.place_name === 'string',
      )
      .map((f) => {
        const [lng, lat] = f.center as [number, number];
        const cityCtx = f.context?.find((c) => c.id?.startsWith('place.'));
        const countryCtx = f.context?.find((c) => c.id?.startsWith('country.'));
        return {
          placeName: f.place_name as string,
          lat,
          lng,
          city: cityCtx?.text ?? null,
          countryCode: countryCtx?.short_code?.toUpperCase() ?? null,
        };
      });
  }
}

@Injectable()
export class GeocodingService {
  private readonly cache = new Map<
    string,
    { items: GeocodeResultItem[]; expiresAt: number }
  >();

  constructor(
    @Inject(GEOCODING_PROVIDER)
    private readonly provider: GeocodingProvider,
  ) {}

  async search(query: string, limit = 5): Promise<{
    provider: string;
    results: GeocodeResultItem[];
  }> {
    const normalized = `${query.trim().toLowerCase()}|${limit}`;
    const now = Date.now();
    const cached = this.cache.get(normalized);
    if (cached && cached.expiresAt > now) {
      return { provider: this.provider.name, results: cached.items };
    }

    const items = await this.provider.search(query.trim(), limit);
    this.cache.set(normalized, {
      items,
      expiresAt: now + 10 * 60 * 1000,
    });

    return {
      provider: this.provider.name,
      results: items,
    };
  }
}
