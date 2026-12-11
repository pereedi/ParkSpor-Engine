import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { DatabaseService } from '../database/database.service';
import {
  LotStatus,
  PricePlan,
  UserRole,
} from '../database/database.types';
import { computeDualCurrencyPrice } from '../lots/lots.helpers';
import { LotsService } from '../lots/lots.service';
import { SupabaseService } from '../supabase/supabase.service';
import {
  CreateOwnerLotDto,
  OwnerBookingsQueryDto,
  SetOwnerLotPricesDto,
  UpdateOwnerLotDto,
  validateAndSerializeGeoJsonPolygon,
} from './dto/management.dto';

export interface UploadedFilePayload {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

const ALLOWED_PHOTO_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB

@Injectable()
export class OwnerService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly supabaseService: SupabaseService,
    private readonly configService: ConfigService,
    private readonly lotsService: LotsService,
  ) {}

  private async assertLotOwnership(
    lotId: string,
    user: AuthenticatedUser,
  ): Promise<{ id: string; owner_id: string | null; status: LotStatus }> {
    const res = await this.databaseService.query<{
      id: string;
      owner_id: string | null;
      status: LotStatus;
    }>(
      `SELECT id, owner_id, status
       FROM public.parking_lots
       WHERE id = $1
       LIMIT 1`,
      [lotId],
    );

    if (res.rows.length === 0) {
      throw new NotFoundException(`Parking lot '${lotId}' not found`);
    }

    const lot = res.rows[0];
    if (user.role !== UserRole.Admin && lot.owner_id !== user.id) {
      throw new ForbiddenException(
        'You do not have permission to modify a parking lot owned by another account.',
      );
    }

    return lot;
  }

  async listOwnerLots(ownerId: string) {
    const res = await this.databaseService.query<{
      id: string;
      name: string;
      type: string;
      status: LotStatus;
      capacity: number;
      spots_free: number | null;
      entrance_lng: number;
      entrance_lat: number;
      area_geojson: Record<string, unknown> | null;
      address: string;
      city: string;
      state: string | null;
      country_code: string;
      photos: string[];
      created_at: string;
    }>(
      `SELECT
         pl.id,
         pl.name,
         pl.type,
         pl.status,
         pl.capacity,
         pl.spots_free,
         ST_X(pl.entrance::geometry) AS entrance_lng,
         ST_Y(pl.entrance::geometry) AS entrance_lat,
         ST_AsGeoJSON(pl.area::geometry)::jsonb AS area_geojson,
         pl.address,
         pl.city,
         pl.state,
         pl.country_code,
         pl.photos,
         pl.created_at
       FROM public.parking_lots pl
       WHERE pl.owner_id = $1
       ORDER BY pl.created_at DESC`,
      [ownerId],
    );

    return res.rows.map((r) => ({
      id: r.id,
      name: r.name,
      type: r.type,
      status: r.status,
      capacity: Number(r.capacity),
      spotsFree: r.spots_free !== null ? Number(r.spots_free) : null,
      entrance: { lat: Number(r.entrance_lat), lng: Number(r.entrance_lng) },
      areaGeoJson: r.area_geojson,
      address: r.address,
      city: r.city,
      state: r.state,
      countryCode: r.country_code,
      photos: r.photos ?? [],
      createdAt: r.created_at,
    }));
  }

  async createOwnerLot(user: AuthenticatedUser, dto: CreateOwnerLotDto) {
    const spotsFree = dto.spotsFree ?? dto.capacity;
    if (spotsFree > dto.capacity) {
      throw new BadRequestException('`spotsFree` cannot exceed `capacity`.');
    }

    const polygonJson = validateAndSerializeGeoJsonPolygon(dto.areaPolygon);

    return this.databaseService.withTransaction(async (client) => {
      const lotInsert = await client.query<{
        id: string;
        name: string;
        type: string;
        status: LotStatus;
        capacity: number;
        spots_free: number | null;
        address: string;
        city: string;
        country_code: string;
        created_at: string;
      }>(
        `INSERT INTO public.parking_lots (
           owner_id,
           name,
           type,
           entrance,
           area,
           capacity,
           spots_free,
           address,
           city,
           state,
           country_code,
           timezone,
           open_time,
           close_time,
           features,
           status,
           source
         )
         VALUES (
           $1,
           $2,
           $3,
           ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography,
           CASE
             WHEN $6::text IS NOT NULL
             THEN ST_SetSRID(ST_GeomFromGeoJSON($6::text), 4326)::geography
             ELSE NULL
           END,
           $7,
           $8,
           $9,
           $10,
           $11,
           $12,
           $13,
           $14,
           $15,
           $16::jsonb,
           'pending',
           'owner'
         )
         RETURNING id, name, type, status, capacity, spots_free, address, city, country_code, created_at`,
        [
          user.id,
          dto.name.trim(),
          dto.type,
          dto.entrance.lng, // PostGIS (longitude, latitude)
          dto.entrance.lat,
          polygonJson,
          dto.capacity,
          spotsFree,
          dto.address.trim(),
          dto.city.trim(),
          dto.state?.trim() ?? null,
          (dto.countryCode || 'NG').toUpperCase(),
          dto.timezone || 'Africa/Lagos',
          dto.openTime ?? null,
          dto.closeTime ?? null,
          JSON.stringify(dto.features ?? {}),
        ],
      );

      const createdLot = lotInsert.rows[0];

      if (dto.levels && dto.levels.length > 0) {
        for (const lvl of dto.levels) {
          if (lvl.spotsFree > lvl.capacity) {
            throw new BadRequestException(
              `Level '${lvl.name}' spotsFree cannot exceed capacity.`,
            );
          }
          await client.query(
            `INSERT INTO public.lot_levels (lot_id, name, capacity, spots_free)
             VALUES ($1, $2, $3, $4)`,
            [createdLot.id, lvl.name.trim(), lvl.capacity, lvl.spotsFree],
          );
        }

        await client.query(
          `UPDATE public.parking_lots
           SET capacity = (SELECT COALESCE(SUM(capacity), 0)::int FROM public.lot_levels WHERE lot_id = $1),
               spots_free = (SELECT COALESCE(SUM(spots_free), 0)::int FROM public.lot_levels WHERE lot_id = $1)
           WHERE id = $1`,
          [createdLot.id],
        );
      }

      if (dto.prices && dto.prices.length > 0) {
        for (const price of dto.prices) {
          await client.query(
            `INSERT INTO public.lot_prices (lot_id, plan, amount_ngn, espees_amount)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (lot_id, plan)
             DO UPDATE SET
               amount_ngn = EXCLUDED.amount_ngn,
               espees_amount = EXCLUDED.espees_amount,
               updated_at = now()`,
            [
              createdLot.id,
              price.plan,
              price.amountNgn,
              price.espeesAmount ?? null,
            ],
          );
        }
      }

      return {
        id: createdLot.id,
        name: createdLot.name,
        type: createdLot.type,
        status: createdLot.status,
        entrance: dto.entrance,
        areaPolygon: dto.areaPolygon ?? null,
        capacity: Number(createdLot.capacity),
        spotsFree:
          createdLot.spots_free !== null ? Number(createdLot.spots_free) : null,
        address: createdLot.address,
        city: createdLot.city,
        countryCode: createdLot.country_code,
        createdAt: createdLot.created_at,
      };
    });
  }

  async updateOwnerLot(
    lotId: string,
    user: AuthenticatedUser,
    dto: UpdateOwnerLotDto,
  ) {
    await this.assertLotOwnership(lotId, user);

    const hasAreaProperty = Object.prototype.hasOwnProperty.call(
      dto,
      'areaPolygon',
    );
    const polygonJson = hasAreaProperty
      ? validateAndSerializeGeoJsonPolygon(dto.areaPolygon)
      : undefined;

    const updated = await this.databaseService.query<{
      id: string;
      name: string;
      type: string;
      status: LotStatus;
      capacity: number;
      spots_free: number | null;
      entrance_lng: number;
      entrance_lat: number;
      area_geojson: Record<string, unknown> | null;
      address: string;
      city: string;
      state: string | null;
      open_time: string | null;
      close_time: string | null;
      features: Record<string, unknown>;
      updated_at: string;
    }>(
      `UPDATE public.parking_lots
       SET name = COALESCE($2, name),
           type = COALESCE($3, type),
           entrance = CASE
             WHEN $4::double precision IS NOT NULL AND $5::double precision IS NOT NULL
             THEN ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography
             ELSE entrance
           END,
           area = CASE
             WHEN $6::boolean = true AND $7::text IS NOT NULL
             THEN ST_SetSRID(ST_GeomFromGeoJSON($7::text), 4326)::geography
             WHEN $6::boolean = true AND $7::text IS NULL
             THEN NULL
             ELSE area
           END,
           capacity = COALESCE($8, capacity),
           spots_free = COALESCE($9, spots_free),
           address = COALESCE($10, address),
           city = COALESCE($11, city),
           state = COALESCE($12, state),
           open_time = COALESCE($13::time, open_time),
           close_time = COALESCE($14::time, close_time),
           features = COALESCE($15::jsonb, features),
           updated_at = now()
       WHERE id = $1
       RETURNING
         id,
         name,
         type,
         status,
         capacity,
         spots_free,
         ST_X(entrance::geometry) AS entrance_lng,
         ST_Y(entrance::geometry) AS entrance_lat,
         ST_AsGeoJSON(area::geometry)::jsonb AS area_geojson,
         address,
         city,
         state,
         open_time::text AS open_time,
         close_time::text AS close_time,
         features,
         updated_at`,
      [
        lotId,
        dto.name?.trim() ?? null,
        dto.type ?? null,
        dto.entrance?.lng ?? null,
        dto.entrance?.lat ?? null,
        hasAreaProperty,
        polygonJson ?? null,
        dto.capacity ?? null,
        dto.spotsFree ?? null,
        dto.address?.trim() ?? null,
        dto.city?.trim() ?? null,
        dto.state?.trim() ?? null,
        dto.openTime ?? null,
        dto.closeTime ?? null,
        dto.features ? JSON.stringify(dto.features) : null,
      ],
    );

    const r = updated.rows[0];
    return {
      id: r.id,
      name: r.name,
      type: r.type,
      status: r.status,
      capacity: Number(r.capacity),
      spotsFree: r.spots_free !== null ? Number(r.spots_free) : null,
      entrance: { lat: Number(r.entrance_lat), lng: Number(r.entrance_lng) },
      areaGeoJson: r.area_geojson,
      address: r.address,
      city: r.city,
      state: r.state,
      openTime: r.open_time,
      closeTime: r.close_time,
      features: r.features,
      updatedAt: r.updated_at,
    };
  }

  async setOwnerLotPrices(
    lotId: string,
    user: AuthenticatedUser,
    dto: SetOwnerLotPricesDto,
  ) {
    await this.assertLotOwnership(lotId, user);
    const espeesPerNgn = await this.lotsService.getEspeesPerNgnRate();

    const saved = await this.databaseService.withTransaction(async (client) => {
      for (const item of dto.prices) {
        await client.query(
          `INSERT INTO public.lot_prices (lot_id, plan, amount_ngn, espees_amount)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (lot_id, plan)
           DO UPDATE SET
             amount_ngn = EXCLUDED.amount_ngn,
             espees_amount = EXCLUDED.espees_amount,
             updated_at = now()`,
          [lotId, item.plan, item.amountNgn, item.espeesAmount ?? null],
        );
      }

      const res = await client.query<{
        plan: PricePlan;
        amount_ngn: string;
        espees_amount: string | null;
      }>(
        `SELECT plan, amount_ngn, espees_amount
         FROM public.lot_prices
         WHERE lot_id = $1
         ORDER BY CASE plan WHEN 'hourly' THEN 1 WHEN 'daily' THEN 2 ELSE 3 END`,
        [lotId],
      );

      return res.rows;
    });

    return {
      lotId,
      espeesPerNgn,
      prices: saved.map((p) =>
        computeDualCurrencyPrice(
          p.plan,
          p.amount_ngn,
          p.espees_amount,
          espeesPerNgn,
        ),
      ),
    };
  }

  async uploadLotPhoto(
    lotId: string,
    user: AuthenticatedUser,
    file: UploadedFilePayload | undefined,
  ) {
    if (!file || !file.buffer || file.size === 0) {
      throw new BadRequestException(
        'Multipart `file` image upload is required.',
      );
    }

    if (!ALLOWED_PHOTO_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException(
        'Unsupported image MIME type. Allowed types: image/jpeg, image/png, image/webp.',
      );
    }

    if (file.size > MAX_PHOTO_BYTES) {
      throw new BadRequestException('Image file exceeds maximum size of 5 MB.');
    }

    await this.assertLotOwnership(lotId, user);

    const bucket = this.configService.get<string>(
      'supabase.storageBucket',
      'lot-photos',
    );
    const safeName = file.originalname
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(-80);
    const objectPath = `${lotId}/${Date.now()}_${safeName}`;

    const storage = this.supabaseService.getAdminClient().storage.from(bucket);
    const { error: uploadErr } = await storage.upload(objectPath, file.buffer, {
      contentType: file.mimetype,
      upsert: false,
    });

    if (uploadErr) {
      throw new BadGatewayException(
        `Supabase Storage upload failed: ${uploadErr.message}`,
      );
    }

    const { data: pubData } = storage.getPublicUrl(objectPath);
    const publicUrl = pubData.publicUrl;

    const updated = await this.databaseService.query<{ photos: string[] }>(
      `UPDATE public.parking_lots
       SET photos = array_append(photos, $2),
           updated_at = now()
       WHERE id = $1
       RETURNING photos`,
      [lotId, publicUrl],
    );

    return {
      lotId,
      uploadedUrl: publicUrl,
      photos: updated.rows[0].photos,
    };
  }

  async getOwnerStats(ownerId: string) {
    const occupancyRes = await this.databaseService.query<{
      total_lots: number;
      active_lots: number;
      pending_lots: number;
      total_capacity: number;
      total_spots_free: number;
    }>(
      `SELECT
         COUNT(*)::int AS total_lots,
         COUNT(*) FILTER (WHERE status = 'active')::int AS active_lots,
         COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_lots,
         COALESCE(SUM(capacity), 0)::int AS total_capacity,
         COALESCE(SUM(COALESCE(spots_free, capacity)), 0)::int AS total_spots_free
       FROM public.parking_lots
       WHERE owner_id = $1`,
      [ownerId],
    );

    const bookingsRes = await this.databaseService.query<{
      total_bookings: number;
      confirmed_bookings: number;
      completed_bookings: number;
      pending_bookings: number;
      cancelled_bookings: number;
      avg_stay_minutes: string | null;
    }>(
      `SELECT
         COUNT(*)::int AS total_bookings,
         COUNT(*) FILTER (WHERE b.status = 'confirmed')::int AS confirmed_bookings,
         COUNT(*) FILTER (WHERE b.status = 'completed')::int AS completed_bookings,
         COUNT(*) FILTER (WHERE b.status = 'pending_payment')::int AS pending_bookings,
         COUNT(*) FILTER (WHERE b.status = 'cancelled')::int AS cancelled_bookings,
         ROUND(
           AVG(
             EXTRACT(EPOCH FROM (b.ends_at - b.starts_at)) / 60.0
           ) FILTER (WHERE b.status IN ('confirmed', 'completed'))::numeric,
           1
         )::text AS avg_stay_minutes
       FROM public.bookings b
       JOIN public.parking_lots pl ON pl.id = b.lot_id
       WHERE pl.owner_id = $1`,
      [ownerId],
    );

    const earningsRes = await this.databaseService.query<{
      currency: string;
      total_amount: string;
    }>(
      `SELECT
         p.currency,
         COALESCE(SUM(p.amount), 0)::text AS total_amount
       FROM public.payments p
       JOIN public.bookings b ON b.id = p.booking_id
       JOIN public.parking_lots pl ON pl.id = b.lot_id
       WHERE pl.owner_id = $1
         AND p.status = 'success'
       GROUP BY p.currency`,
      [ownerId],
    );

    const occ = occupancyRes.rows[0] ?? {
      total_lots: 0,
      active_lots: 0,
      pending_lots: 0,
      total_capacity: 0,
      total_spots_free: 0,
    };
    const bkg = bookingsRes.rows[0] ?? {
      total_bookings: 0,
      confirmed_bookings: 0,
      completed_bookings: 0,
      pending_bookings: 0,
      cancelled_bookings: 0,
      avg_stay_minutes: null,
    };

    const totalCap = Number(occ.total_capacity ?? 0);
    const totalFree = Math.min(totalCap, Number(occ.total_spots_free ?? 0));
    const occupiedSpots = Math.max(0, totalCap - totalFree);
    const occupancyRatePercent =
      totalCap > 0 ? Math.round((occupiedSpots / totalCap) * 1000) / 10 : 0;

    const earningsByCurrency: Record<string, number> = {
      NGN: 0,
      ESP: 0,
    };
    for (const row of earningsRes.rows) {
      earningsByCurrency[row.currency] =
        Math.round(Number(row.total_amount) * 10000) / 10000;
    }

    const avgMinutes = bkg.avg_stay_minutes ? Number(bkg.avg_stay_minutes) : 0;

    return {
      occupancy: {
        totalLots: Number(occ.total_lots ?? 0),
        activeLots: Number(occ.active_lots ?? 0),
        pendingLots: Number(occ.pending_lots ?? 0),
        totalCapacity: totalCap,
        totalSpotsFree: totalFree,
        occupiedSpots,
        occupancyRatePercent,
      },
      bookings: {
        total: Number(bkg.total_bookings ?? 0),
        confirmed: Number(bkg.confirmed_bookings ?? 0),
        completed: Number(bkg.completed_bookings ?? 0),
        pendingPayment: Number(bkg.pending_bookings ?? 0),
        cancelled: Number(bkg.cancelled_bookings ?? 0),
      },
      earningsByCurrency,
      averageStay: {
        minutes: avgMinutes,
        hours: Math.round((avgMinutes / 60) * 100) / 100,
      },
    };
  }

  async getOwnerBookings(ownerId: string, query: OwnerBookingsQueryDto) {
    const res = await this.databaseService.query<{
      id: string;
      lot_id: string;
      lot_name: string;
      level_name: string | null;
      driver_name: string | null;
      spots_count: number;
      currency: string;
      starts_at: string;
      ends_at: string;
      status: string;
      total_ngn: string;
      total_espees: string;
      created_at: string;
    }>(
      `SELECT
         b.id,
         b.lot_id,
         pl.name AS lot_name,
         ll.name AS level_name,
         pr.display_name AS driver_name,
         b.spots_count,
         b.currency,
         b.starts_at,
         b.ends_at,
         b.status,
         b.total_ngn,
         b.total_espees,
         b.created_at
       FROM public.bookings b
       JOIN public.parking_lots pl ON pl.id = b.lot_id
       LEFT JOIN public.lot_levels ll ON ll.id = b.level_id
       LEFT JOIN public.profiles pr ON pr.id = b.user_id
       WHERE pl.owner_id = $1
         AND ($2::uuid IS NULL OR b.lot_id = $2::uuid)
         AND ($3::text IS NULL OR b.status = $3::text)
       ORDER BY b.created_at DESC
       LIMIT 200`,
      [ownerId, query.lotId ?? null, query.status ?? null],
    );

    return res.rows.map((r) => ({
      id: r.id,
      lotId: r.lot_id,
      lotName: r.lot_name,
      levelName: r.level_name,
      driverName: r.driver_name,
      spotsCount: Number(r.spots_count ?? 1),
      currency: r.currency,
      startsAt: r.starts_at,
      endsAt: r.ends_at,
      status: r.status,
      totalNgn: Number(r.total_ngn),
      totalEspees: Number(r.total_espees),
      createdAt: r.created_at,
    }));
  }
}
