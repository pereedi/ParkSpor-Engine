import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import {
  LotBayRow,
  LotStatus,
  LotType,
  PricePlan,
} from '../database/database.types';
import { RoutingService } from '../routing/routing.service';
import {
  AdviceQueryDto,
  CoverageNotifyDto,
  CoverageQueryDto,
  InBoundsQueryDto,
  LotPriceDto,
  LotSummaryDto,
  NearestLotsQueryDto,
  WalkRouteQueryDto,
} from './dto/lots.dto';
import {
  AdviceCandidate,
  computeAvailabilityStatus,
  computeDualCurrencyPrice,
  rankLotsForAdvice,
} from './lots.helpers';

interface DbPriceJson {
  plan: PricePlan;
  amount_ngn: number | string;
  espees_amount: number | string | null;
}

interface DbLotSpatialRow {
  id: string;
  name: string;
  type: LotType;
  entrance_lng: number;
  entrance_lat: number;
  area_geojson: Record<string, unknown> | null;
  capacity: number;
  effective_spots_free: number | null;
  recent_full_reports: number;
  address: string;
  city: string;
  state: string | null;
  country_code: string;
  timezone: string;
  open_time: string | null;
  close_time: string | null;
  features: Record<string, unknown>;
  photos: string[];
  straight_line_meters?: number;
  prices: DbPriceJson[];
}

@Injectable()
export class LotsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly routingService: RoutingService,
  ) {}

  async getEspeesPerNgnRate(): Promise<number> {
    const res = await this.databaseService.query<{ value: string }>(
      `SELECT value FROM public.app_settings WHERE key = $1 LIMIT 1`,
      ['espees_per_ngn'],
    );
    const parsed = Number(res.rows[0]?.value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0.001;
  }

  private mapPrices(
    rawPrices: DbPriceJson[] | null | undefined,
    espeesPerNgn: number,
  ): LotPriceDto[] {
    if (!Array.isArray(rawPrices)) {
      return [];
    }
    return rawPrices.map((p) =>
      computeDualCurrencyPrice(
        p.plan,
        p.amount_ngn,
        p.espees_amount,
        espeesPerNgn,
      ),
    );
  }

  private extractFeatureFlags(features: Record<string, unknown> | null | undefined) {
    const f = features ?? {};
    const hasEvChargers = Boolean(f.ev_charging);
    const rawKw = f.ev_power_kw;
    const evPowerKw =
      typeof rawKw === 'number' && Number.isFinite(rawKw)
        ? rawKw
        : hasEvChargers
          ? 50
          : null;
    const isCovered = Boolean(f.covered);
    return { hasEvChargers, evPowerKw, isCovered };
  }

  async findNearest(query: NearestLotsQueryDto): Promise<{
    espeesPerNgn: number;
    count: number;
    items: LotSummaryDto[];
  }> {
    const espeesPerNgn = await this.getEspeesPerNgnRate();

    const params: unknown[] = [query.lng, query.lat, query.radius, query.limit];
    const extraFilters: string[] = [];
    if (query.type) {
      params.push(query.type);
      extraFilters.push(`AND pl.type = $${params.length}`);
    }
    if (query.evOnly) {
      extraFilters.push(
        `AND COALESCE((pl.features->>'ev_charging')::boolean, false) = true`,
      );
    }
    if (query.coveredOnly) {
      extraFilters.push(
        `AND COALESCE((pl.features->>'covered')::boolean, false) = true`,
      );
    }
    const filterSql = extraFilters.length > 0 ? `\n         ${extraFilters.join('\n         ')}` : '';

    // PostGIS ST_MakePoint($1, $2) strictly takes (longitude, latitude)
    const res = await this.databaseService.query<DbLotSpatialRow>(
      `SELECT
         pl.id,
         pl.name,
         pl.type,
         ST_X(pl.entrance::geometry) AS entrance_lng,
         ST_Y(pl.entrance::geometry) AS entrance_lat,
         ST_AsGeoJSON(pl.area::geometry)::jsonb AS area_geojson,
         COALESCE(lvl.total_capacity, pl.capacity) AS capacity,
         COALESCE(lvl.total_spots_free, pl.spots_free) AS effective_spots_free,
         COALESCE(rep.full_reports, 0)::int AS recent_full_reports,
         pl.address,
         pl.city,
         pl.state,
         pl.country_code,
         pl.timezone,
         pl.open_time::text AS open_time,
         pl.close_time::text AS close_time,
         pl.features,
         pl.photos,
         ST_Distance(
           pl.entrance,
           ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
         ) AS straight_line_meters,
         COALESCE(prc.prices, '[]'::jsonb) AS prices
       FROM public.parking_lots pl
       LEFT JOIN LATERAL (
         SELECT
           SUM(ll.capacity)::int AS total_capacity,
           SUM(ll.spots_free)::int AS total_spots_free
         FROM public.lot_levels ll
         WHERE ll.lot_id = pl.id
       ) lvl ON true
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::int AS full_reports
         FROM public.availability_reports ar
         WHERE ar.lot_id = pl.id
           AND ar.type = 'lot_full'
           AND ar.created_at >= now() - interval '30 minutes'
       ) rep ON true
       LEFT JOIN LATERAL (
         SELECT jsonb_agg(
           jsonb_build_object(
             'plan', lp.plan,
             'amount_ngn', lp.amount_ngn,
             'espees_amount', lp.espees_amount
           )
           ORDER BY CASE lp.plan WHEN 'hourly' THEN 1 WHEN 'daily' THEN 2 ELSE 3 END
         ) AS prices
         FROM public.lot_prices lp
         WHERE lp.lot_id = pl.id
       ) prc ON true
       WHERE pl.status = 'active'
         AND ST_DWithin(
           pl.entrance,
           ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
           $3
         )${filterSql}
       ORDER BY pl.entrance <-> ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography ASC
       LIMIT $4`,
      params,
    );

    const routeMap = await this.routingService.routeTopCandidates(
      res.rows.map((row) => ({
        id: row.id,
        coordinates: {
          lat: Number(row.entrance_lat),
          lng: Number(row.entrance_lng),
        },
        straightLineMeters: Number(row.straight_line_meters ?? 0),
      })),
      { lat: query.lat, lng: query.lng },
      'from_target_to_lot',
    );

    const items: LotSummaryDto[] = res.rows.map((row) => {
      const capacity = Number(row.capacity);
      const spotsFree =
        row.effective_spots_free !== null &&
        row.effective_spots_free !== undefined
          ? Number(row.effective_spots_free)
          : null;
      const availabilityStatus = computeAvailabilityStatus(
        capacity,
        spotsFree,
        Number(row.recent_full_reports ?? 0),
      );
      const prices = this.mapPrices(row.prices, espeesPerNgn);
      const flags = this.extractFeatureFlags(row.features);

      return {
        id: row.id,
        name: row.name,
        type: row.type,
        entrance: {
          lat: Number(row.entrance_lat),
          lng: Number(row.entrance_lng),
        },
        areaGeoJson: row.area_geojson,
        capacity,
        spotsFree,
        availabilityStatus,
        address: row.address,
        city: row.city,
        countryCode: row.country_code,
        ...flags,
        prices,
        straightLineMeters: Math.round(Number(row.straight_line_meters ?? 0) * 10) / 10,
        walking: routeMap.get(row.id),
      };
    });

    return {
      espeesPerNgn,
      count: items.length,
      items,
    };
  }

  async findInBounds(query: InBoundsQueryDto): Promise<{
    espeesPerNgn: number;
    count: number;
    items: LotSummaryDto[];
  }> {
    if (query.north <= query.south) {
      throw new BadRequestException(
        'Invalid viewport bounds: `north` must be greater than `south`.',
      );
    }
    if (query.east <= query.west) {
      throw new BadRequestException(
        'Invalid viewport bounds: `east` must be greater than `west`.',
      );
    }

    const espeesPerNgn = await this.getEspeesPerNgnRate();
    const params: unknown[] = [
      query.west,
      query.south,
      query.east,
      query.north,
      query.limit,
    ];
    const extraFilters: string[] = [];
    if (query.type) {
      params.push(query.type);
      extraFilters.push(`AND pl.type = $${params.length}`);
    }
    if (query.evOnly) {
      extraFilters.push(
        `AND COALESCE((pl.features->>'ev_charging')::boolean, false) = true`,
      );
    }
    if (query.coveredOnly) {
      extraFilters.push(
        `AND COALESCE((pl.features->>'covered')::boolean, false) = true`,
      );
    }
    const filterSql = extraFilters.length > 0 ? `\n         ${extraFilters.join('\n         ')}` : '';

    // ST_MakeEnvelope(xmin/west, ymin/south, xmax/east, ymax/north, 4326)
    const res = await this.databaseService.query<DbLotSpatialRow>(
      `SELECT
         pl.id,
         pl.name,
         pl.type,
         ST_X(pl.entrance::geometry) AS entrance_lng,
         ST_Y(pl.entrance::geometry) AS entrance_lat,
         ST_AsGeoJSON(pl.area::geometry)::jsonb AS area_geojson,
         COALESCE(lvl.total_capacity, pl.capacity) AS capacity,
         COALESCE(lvl.total_spots_free, pl.spots_free) AS effective_spots_free,
         COALESCE(rep.full_reports, 0)::int AS recent_full_reports,
         pl.address,
         pl.city,
         pl.state,
         pl.country_code,
         pl.timezone,
         pl.open_time::text AS open_time,
         pl.close_time::text AS close_time,
         pl.features,
         pl.photos,
         COALESCE(prc.prices, '[]'::jsonb) AS prices
       FROM public.parking_lots pl
       LEFT JOIN LATERAL (
         SELECT
           SUM(ll.capacity)::int AS total_capacity,
           SUM(ll.spots_free)::int AS total_spots_free
         FROM public.lot_levels ll
         WHERE ll.lot_id = pl.id
       ) lvl ON true
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::int AS full_reports
         FROM public.availability_reports ar
         WHERE ar.lot_id = pl.id
           AND ar.type = 'lot_full'
           AND ar.created_at >= now() - interval '30 minutes'
       ) rep ON true
       LEFT JOIN LATERAL (
         SELECT jsonb_agg(
           jsonb_build_object(
             'plan', lp.plan,
             'amount_ngn', lp.amount_ngn,
             'espees_amount', lp.espees_amount
           )
           ORDER BY CASE lp.plan WHEN 'hourly' THEN 1 WHEN 'daily' THEN 2 ELSE 3 END
         ) AS prices
         FROM public.lot_prices lp
         WHERE lp.lot_id = pl.id
       ) prc ON true
       WHERE pl.status = 'active'
         AND pl.entrance::geometry && ST_MakeEnvelope($1, $2, $3, $4, 4326)${filterSql}
       ORDER BY pl.created_at DESC
       LIMIT $5`,
      params,
    );

    const items: LotSummaryDto[] = res.rows.map((row) => {
      const capacity = Number(row.capacity);
      const spotsFree =
        row.effective_spots_free !== null &&
        row.effective_spots_free !== undefined
          ? Number(row.effective_spots_free)
          : null;
      const flags = this.extractFeatureFlags(row.features);
      return {
        id: row.id,
        name: row.name,
        type: row.type,
        entrance: {
          lat: Number(row.entrance_lat),
          lng: Number(row.entrance_lng),
        },
        areaGeoJson: row.area_geojson,
        capacity,
        spotsFree,
        availabilityStatus: computeAvailabilityStatus(
          capacity,
          spotsFree,
          Number(row.recent_full_reports ?? 0),
        ),
        address: row.address,
        city: row.city,
        countryCode: row.country_code,
        ...flags,
        prices: this.mapPrices(row.prices, espeesPerNgn),
      };
    });

    return {
      espeesPerNgn,
      count: items.length,
      items,
    };
  }

  async findLotById(id: string) {
    const espeesPerNgn = await this.getEspeesPerNgnRate();

    const lotRes = await this.databaseService.query<
      DbLotSpatialRow & {
        avg_rating: string | null;
        review_count: number;
      }
    >(
      `SELECT
         pl.id,
         pl.name,
         pl.type,
         ST_X(pl.entrance::geometry) AS entrance_lng,
         ST_Y(pl.entrance::geometry) AS entrance_lat,
         ST_AsGeoJSON(pl.area::geometry)::jsonb AS area_geojson,
         COALESCE(lvl.total_capacity, pl.capacity) AS capacity,
         COALESCE(lvl.total_spots_free, pl.spots_free) AS effective_spots_free,
         COALESCE(rep.full_reports, 0)::int AS recent_full_reports,
         pl.address,
         pl.city,
         pl.state,
         pl.country_code,
         pl.timezone,
         pl.open_time::text AS open_time,
         pl.close_time::text AS close_time,
         pl.features,
         pl.photos,
         COALESCE(prc.prices, '[]'::jsonb) AS prices,
         rev.avg_rating,
         COALESCE(rev.review_count, 0)::int AS review_count
       FROM public.parking_lots pl
       LEFT JOIN LATERAL (
         SELECT
           SUM(ll.capacity)::int AS total_capacity,
           SUM(ll.spots_free)::int AS total_spots_free
         FROM public.lot_levels ll
         WHERE ll.lot_id = pl.id
       ) lvl ON true
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::int AS full_reports
         FROM public.availability_reports ar
         WHERE ar.lot_id = pl.id
           AND ar.type = 'lot_full'
           AND ar.created_at >= now() - interval '30 minutes'
       ) rep ON true
       LEFT JOIN LATERAL (
         SELECT jsonb_agg(
           jsonb_build_object(
             'plan', lp.plan,
             'amount_ngn', lp.amount_ngn,
             'espees_amount', lp.espees_amount
           )
           ORDER BY CASE lp.plan WHEN 'hourly' THEN 1 WHEN 'daily' THEN 2 ELSE 3 END
         ) AS prices
         FROM public.lot_prices lp
         WHERE lp.lot_id = pl.id
       ) prc ON true
       LEFT JOIN LATERAL (
         SELECT
           ROUND(AVG(r.rating)::numeric, 2)::text AS avg_rating,
           COUNT(*)::int AS review_count
         FROM public.reviews r
         WHERE r.lot_id = pl.id
       ) rev ON true
       WHERE pl.id = $1 AND pl.status = 'active'
       LIMIT 1`,
      [id],
    );

    if (lotRes.rows.length === 0) {
      throw new NotFoundException(`Active parking lot '${id}' not found`);
    }

    const row = lotRes.rows[0];
    const levelsRes = await this.databaseService.query<{
      id: string;
      name: string;
      capacity: number;
      spots_free: number;
      updated_at: string;
    }>(
      `SELECT id, name, capacity, spots_free, updated_at
       FROM public.lot_levels
       WHERE lot_id = $1
       ORDER BY name ASC`,
      [id],
    );

    const capacity = Number(row.capacity);
    const spotsFree =
      row.effective_spots_free !== null
        ? Number(row.effective_spots_free)
        : null;

    return {
      id: row.id,
      name: row.name,
      type: row.type,
      entrance: {
        lat: Number(row.entrance_lat),
        lng: Number(row.entrance_lng),
      },
      areaGeoJson: row.area_geojson,
      capacity,
      spotsFree,
      availabilityStatus: computeAvailabilityStatus(
        capacity,
        spotsFree,
        Number(row.recent_full_reports ?? 0),
      ),
      address: row.address,
      city: row.city,
      state: row.state,
      countryCode: row.country_code,
      timezone: row.timezone,
      openTime: row.open_time,
      closeTime: row.close_time,
      ...this.extractFeatureFlags(row.features),
      features: row.features ?? {},
      photos: row.photos ?? [],
      levels: levelsRes.rows.map((lvl) => ({
        id: lvl.id,
        name: lvl.name,
        capacity: Number(lvl.capacity),
        spotsFree: Number(lvl.spots_free),
        availabilityStatus: computeAvailabilityStatus(
          Number(lvl.capacity),
          Number(lvl.spots_free),
        ),
        updatedAt: lvl.updated_at,
      })),
      prices: this.mapPrices(row.prices, espeesPerNgn),
      espeesPerNgn,
      ratingSummary: {
        averageRating: row.avg_rating ? Number(row.avg_rating) : null,
        reviewCount: Number(row.review_count ?? 0),
      },
    };
  }

  async getParkingAdvice(query: AdviceQueryDto) {
    const espeesPerNgn = await this.getEspeesPerNgnRate();

    // Fetch up to 10 candidate active lots near destination, ordered by distance to destination
    const res = await this.databaseService.query<DbLotSpatialRow>(
      `SELECT
         pl.id,
         pl.name,
         pl.type,
         ST_X(pl.entrance::geometry) AS entrance_lng,
         ST_Y(pl.entrance::geometry) AS entrance_lat,
         ST_AsGeoJSON(pl.area::geometry)::jsonb AS area_geojson,
         COALESCE(lvl.total_capacity, pl.capacity) AS capacity,
         COALESCE(lvl.total_spots_free, pl.spots_free) AS effective_spots_free,
         COALESCE(rep.full_reports, 0)::int AS recent_full_reports,
         pl.address,
         pl.city,
         pl.state,
         pl.country_code,
         pl.timezone,
         pl.open_time::text AS open_time,
         pl.close_time::text AS close_time,
         pl.features,
         pl.photos,
         ST_Distance(
           pl.entrance,
           ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
         ) AS straight_line_meters,
         COALESCE(prc.prices, '[]'::jsonb) AS prices
       FROM public.parking_lots pl
       LEFT JOIN LATERAL (
         SELECT
           SUM(ll.capacity)::int AS total_capacity,
           SUM(ll.spots_free)::int AS total_spots_free
         FROM public.lot_levels ll
         WHERE ll.lot_id = pl.id
       ) lvl ON true
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::int AS full_reports
         FROM public.availability_reports ar
         WHERE ar.lot_id = pl.id
           AND ar.type = 'lot_full'
           AND ar.created_at >= now() - interval '30 minutes'
       ) rep ON true
       LEFT JOIN LATERAL (
         SELECT jsonb_agg(
           jsonb_build_object(
             'plan', lp.plan,
             'amount_ngn', lp.amount_ngn,
             'espees_amount', lp.espees_amount
           )
           ORDER BY CASE lp.plan WHEN 'hourly' THEN 1 WHEN 'daily' THEN 2 ELSE 3 END
         ) AS prices
         FROM public.lot_prices lp
         WHERE lp.lot_id = pl.id
       ) prc ON true
       WHERE pl.status = 'active'
         AND ST_DWithin(
           pl.entrance,
           ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
           $3
         )
       ORDER BY pl.entrance <-> ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography ASC
       LIMIT 10`,
      [query.destLng, query.destLat, query.radius],
    );

    // Route ONLY top 5 candidates from lot entrance -> destination
    const routeMap = await this.routingService.routeTopCandidates(
      res.rows.map((row) => ({
        id: row.id,
        coordinates: {
          lat: Number(row.entrance_lat),
          lng: Number(row.entrance_lng),
        },
        straightLineMeters: Number(row.straight_line_meters ?? 0),
      })),
      { lat: query.destLat, lng: query.destLng },
      'from_lot_to_target',
    );

    const enriched: Array<AdviceCandidate & { summary: LotSummaryDto }> =
      res.rows.map((row) => {
        const capacity = Number(row.capacity);
        const spotsFree =
          row.effective_spots_free !== null &&
          row.effective_spots_free !== undefined
            ? Number(row.effective_spots_free)
            : null;
        const availabilityStatus = computeAvailabilityStatus(
          capacity,
          spotsFree,
          Number(row.recent_full_reports ?? 0),
        );
        const prices = this.mapPrices(row.prices, espeesPerNgn);
        const hourly = prices.find((p) => p.plan === PricePlan.Hourly) ?? prices[0];
        const walkingRoute = routeMap.get(row.id)!;
        const straightMeters =
          Math.round(Number(row.straight_line_meters ?? 0) * 10) / 10;

        return {
          id: row.id,
          name: row.name,
          capacity,
          spotsFree,
          availabilityStatus,
          hourlyPriceNgn: hourly ? hourly.amountNgn : null,
          hourlyPriceEspees: hourly ? hourly.amountEspees : null,
          walkingRoute,
          straightLineToDestMeters: straightMeters,
          summary: {
            id: row.id,
            name: row.name,
            type: row.type,
            entrance: {
              lat: Number(row.entrance_lat),
              lng: Number(row.entrance_lng),
            },
            areaGeoJson: row.area_geojson,
            capacity,
            spotsFree,
            availabilityStatus,
            address: row.address,
            city: row.city,
            countryCode: row.country_code,
            prices,
            straightLineMeters: straightMeters,
            walking: walkingRoute,
          },
        };
      });

    const ranked = rankLotsForAdvice(enriched, 3);

    return {
      origin: { lat: query.lat, lng: query.lng },
      destination: { lat: query.destLat, lng: query.destLng },
      espeesPerNgn,
      recommendations: ranked.map((item, idx) => ({
        rank: idx + 1,
        score: item.score,
        reason: item.reason,
        lot: item.lot.summary,
      })),
    };
  }

  async checkCoverage(query: CoverageQueryDto) {
    const res = await this.databaseService.query<{
      active_count: number;
      nearest_meters: number | null;
      nearest_city: string | null;
      nearest_country: string | null;
    }>(
      `SELECT
         COUNT(*) FILTER (
           WHERE ST_DWithin(
             pl.entrance,
             ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
             $3
           )
         )::int AS active_count,
         MIN(
           ST_Distance(
             pl.entrance,
             ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
           )
         ) AS nearest_meters,
         (
           SELECT p2.city
           FROM public.parking_lots p2
           WHERE p2.status = 'active'
           ORDER BY p2.entrance <-> ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography ASC
           LIMIT 1
         ) AS nearest_city,
         (
           SELECT p2.country_code
           FROM public.parking_lots p2
           WHERE p2.status = 'active'
           ORDER BY p2.entrance <-> ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography ASC
           LIMIT 1
         ) AS nearest_country
       FROM public.parking_lots pl
       WHERE pl.status = 'active'`,
      [query.lng, query.lat, query.radius],
    );

    const row = res.rows[0];
    const activeCount = Number(row?.active_count ?? 0);

    return {
      covered: activeCount > 0,
      activeLotsWithinRadius: activeCount,
      radiusMeters: query.radius,
      nearestLotDistanceMeters:
        row?.nearest_meters !== null && row?.nearest_meters !== undefined
          ? Math.round(Number(row.nearest_meters))
          : null,
      nearestCoveredCity: row?.nearest_city ?? null,
      nearestCountryCode: row?.nearest_country ?? null,
    };
  }

  async submitCoverageNotification(dto: CoverageNotifyDto) {
    const res = await this.databaseService.query<{
      id: string;
      email_or_user: string;
      city: string;
      country_code: string;
      created_at: string;
    }>(
      `INSERT INTO public.coverage_requests (
         email_or_user,
         city,
         country_code,
         latitude,
         longitude
       )
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, email_or_user, city, country_code, created_at`,
      [
        dto.emailOrUser.trim(),
        dto.city.trim(),
        dto.countryCode.trim().toUpperCase(),
        dto.lat ?? null,
        dto.lng ?? null,
      ],
    );

    return {
      id: res.rows[0].id,
      emailOrUser: res.rows[0].email_or_user,
      city: res.rows[0].city,
      countryCode: res.rows[0].country_code,
      createdAt: res.rows[0].created_at,
      message: `We'll notify you when ParkSpot launches in ${res.rows[0].city}.`,
    };
  }

  async getLotBays(lotId: string) {
    const lotRes = await this.databaseService.query<{
      id: string;
      status: LotStatus;
    }>(`SELECT id, status FROM public.parking_lots WHERE id = $1 LIMIT 1`, [
      lotId,
    ]);
    if (lotRes.rows.length === 0 || lotRes.rows[0].status !== LotStatus.Active) {
      throw new NotFoundException(`Active parking lot '${lotId}' not found`);
    }

    const baysRes = await this.databaseService.query<
      LotBayRow & { level_name: string | null }
    >(
      `SELECT
         lb.id,
         lb.lot_id,
         lb.level_id,
         ll.name AS level_name,
         lb.label,
         lb.is_ev,
         lb.ev_power_kw,
         lb.status,
         lb.updated_at
       FROM public.lot_bays lb
       LEFT JOIN public.lot_levels ll ON ll.id = lb.level_id
       WHERE lb.lot_id = $1
       ORDER BY lb.label ASC`,
      [lotId],
    );

    return {
      lotId,
      count: baysRes.rows.length,
      bays: baysRes.rows.map((b) => ({
        id: b.id,
        lotId: b.lot_id,
        levelId: b.level_id,
        levelName: b.level_name,
        label: b.label,
        isEv: Boolean(b.is_ev),
        evPowerKw: b.ev_power_kw !== null ? Number(b.ev_power_kw) : null,
        status: b.status,
        updatedAt: b.updated_at,
      })),
      realtime: {
        schema: 'public',
        table: 'lot_bays',
        filter: `lot_id=eq.${lotId}`,
      },
    };
  }

  async getLotWalkRoute(lotId: string, query: WalkRouteQueryDto) {
    const lotRes = await this.databaseService.query<{
      id: string;
      name: string;
      status: LotStatus;
      entrance_lng: number;
      entrance_lat: number;
    }>(
      `SELECT
         id,
         name,
         status,
         ST_X(entrance::geometry) AS entrance_lng,
         ST_Y(entrance::geometry) AS entrance_lat
       FROM public.parking_lots
       WHERE id = $1
       LIMIT 1`,
      [lotId],
    );

    if (lotRes.rows.length === 0 || lotRes.rows[0].status !== LotStatus.Active) {
      throw new NotFoundException(`Active parking lot '${lotId}' not found`);
    }

    const lotPoint = {
      lat: Number(lotRes.rows[0].entrance_lat),
      lng: Number(lotRes.rows[0].entrance_lng),
    };
    const destPoint = {
      lat: query.destLat,
      lng: query.destLng,
    };

    const origin = query.reverse ? destPoint : lotPoint;
    const destination = query.reverse ? lotPoint : destPoint;
    const originLabel = query.reverse ? 'Current Location' : lotRes.rows[0].name;
    const destLabel = query.reverse ? lotRes.rows[0].name : 'Destination';

    const directions =
      await this.routingService.getWalkingDirectionsWithFallback(
        origin,
        destination,
        originLabel,
        destLabel,
      );

    return {
      lotId,
      lotName: lotRes.rows[0].name,
      reverse: Boolean(query.reverse),
      origin,
      destination,
      ...directions,
    };
  }
}
