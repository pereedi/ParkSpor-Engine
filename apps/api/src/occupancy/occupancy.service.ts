import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { DatabaseService } from '../database/database.service';
import {
  AvailabilityReportType,
  LotLevelRow,
  LotStatus,
  UserRole,
} from '../database/database.types';
import { computeAvailabilityStatus } from '../lots/lots.helpers';
import {
  CreateAvailabilityReportDto,
  IngestOccupancyDto,
  UpdateLotLevelSpotsDto,
  UpsertLotLevelDto,
} from './dto/occupancy.dto';
import {
  generateLotApiKey,
  verifyLotApiKeyHash,
} from './occupancy.helpers';

interface LotAuthMeta {
  id: string;
  owner_id: string | null;
  status: LotStatus;
  capacity: number;
  spots_free: number | null;
  api_key_hash: string | null;
}

@Injectable()
export class OccupancyService {
  /** Per-user-per-lot report cooldown window (seconds) */
  private static readonly REPORT_COOLDOWN_SECONDS = 180;

  constructor(private readonly databaseService: DatabaseService) {}

  private async getLotMetaOrThrow(lotId: string): Promise<LotAuthMeta> {
    const res = await this.databaseService.query<LotAuthMeta>(
      `SELECT id, owner_id, status, capacity, spots_free, api_key_hash
       FROM public.parking_lots
       WHERE id = $1
       LIMIT 1`,
      [lotId],
    );
    if (res.rows.length === 0) {
      throw new NotFoundException(`Parking lot '${lotId}' not found`);
    }
    return res.rows[0];
  }

  private assertOwnerOrAdmin(lot: LotAuthMeta, user: AuthenticatedUser): void {
    if (user.role === UserRole.Admin) {
      return;
    }
    if (lot.owner_id !== user.id) {
      throw new ForbiddenException(
        'You can only manage levels and API keys for parking lots you own.',
      );
    }
  }

  async getLotLevels(lotId: string) {
    const lot = await this.getLotMetaOrThrow(lotId);
    if (lot.status !== LotStatus.Active) {
      throw new NotFoundException(`Active parking lot '${lotId}' not found`);
    }

    const levelsRes = await this.databaseService.query<LotLevelRow>(
      `SELECT id, lot_id, name, capacity, spots_free, updated_at
       FROM public.lot_levels
       WHERE lot_id = $1
       ORDER BY name ASC`,
      [lotId],
    );

    const crowdRes = await this.databaseService.query<{
      found_spot: number;
      spots_available: number;
      lot_full: number;
    }>(
      `SELECT
         COUNT(*) FILTER (WHERE type = 'found_spot')::int AS found_spot,
         COUNT(*) FILTER (WHERE type = 'spots_available')::int AS spots_available,
         COUNT(*) FILTER (WHERE type = 'lot_full')::int AS lot_full
       FROM public.availability_reports
       WHERE lot_id = $1
         AND created_at >= now() - interval '30 minutes'`,
      [lotId],
    );

    const crowd = crowdRes.rows[0] ?? {
      found_spot: 0,
      spots_available: 0,
      lot_full: 0,
    };

    const totalCapacity =
      levelsRes.rows.length > 0
        ? levelsRes.rows.reduce((sum, l) => sum + Number(l.capacity), 0)
        : Number(lot.capacity);
    const totalSpotsFree =
      levelsRes.rows.length > 0
        ? levelsRes.rows.reduce((sum, l) => sum + Number(l.spots_free), 0)
        : lot.spots_free !== null
          ? Number(lot.spots_free)
          : null;

    return {
      lotId,
      totalCapacity,
      totalSpotsFree,
      availabilityStatus: computeAvailabilityStatus(
        totalCapacity,
        totalSpotsFree,
        Number(crowd.lot_full ?? 0),
      ),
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
      crowdSignal: {
        windowMinutes: 30,
        foundSpot: Number(crowd.found_spot ?? 0),
        spotsAvailable: Number(crowd.spots_available ?? 0),
        lotFull: Number(crowd.lot_full ?? 0),
        note: 'Recent user reports act strictly as a secondary signal alongside verified sensor/level counts.',
      },
      realtime: {
        table: 'lot_levels',
        schema: 'public',
        filter: `lot_id=eq.${lotId}`,
      },
    };
  }

  async upsertLotLevel(
    lotId: string,
    user: AuthenticatedUser,
    dto: UpsertLotLevelDto,
  ) {
    if (dto.spotsFree > dto.capacity) {
      throw new BadRequestException(
        '`spotsFree` cannot exceed `capacity` on a level.',
      );
    }

    const lot = await this.getLotMetaOrThrow(lotId);
    this.assertOwnerOrAdmin(lot, user);

    return this.databaseService.withTransaction(async (client) => {
      const levelRes = await client.query<LotLevelRow>(
        `INSERT INTO public.lot_levels (lot_id, name, capacity, spots_free)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (lot_id, name)
         DO UPDATE SET
           capacity = EXCLUDED.capacity,
           spots_free = EXCLUDED.spots_free,
           updated_at = now()
         RETURNING id, lot_id, name, capacity, spots_free, updated_at`,
        [lotId, dto.name.trim(), dto.capacity, dto.spotsFree],
      );

      await client.query(
        `UPDATE public.parking_lots
         SET capacity = (SELECT COALESCE(SUM(capacity), 0)::int FROM public.lot_levels WHERE lot_id = $1),
             spots_free = (SELECT COALESCE(SUM(spots_free), 0)::int FROM public.lot_levels WHERE lot_id = $1),
             updated_at = now()
         WHERE id = $1`,
        [lotId],
      );

      const lvl = levelRes.rows[0];
      return {
        id: lvl.id,
        lotId: lvl.lot_id,
        name: lvl.name,
        capacity: Number(lvl.capacity),
        spotsFree: Number(lvl.spots_free),
        availabilityStatus: computeAvailabilityStatus(
          Number(lvl.capacity),
          Number(lvl.spots_free),
        ),
        updatedAt: lvl.updated_at,
      };
    });
  }

  async updateLotLevelSpots(
    lotId: string,
    levelId: string,
    user: AuthenticatedUser,
    dto: UpdateLotLevelSpotsDto,
  ) {
    const lot = await this.getLotMetaOrThrow(lotId);
    this.assertOwnerOrAdmin(lot, user);

    return this.databaseService.withTransaction(async (client) => {
      const currentRes = await client.query<LotLevelRow>(
        `SELECT id, lot_id, name, capacity, spots_free, updated_at
         FROM public.lot_levels
         WHERE id = $1 AND lot_id = $2
         FOR UPDATE`,
        [levelId, lotId],
      );

      if (currentRes.rows.length === 0) {
        throw new NotFoundException(
          `Level '${levelId}' not found on parking lot '${lotId}'`,
        );
      }

      const nextCapacity = dto.capacity ?? Number(currentRes.rows[0].capacity);
      if (dto.spotsFree > nextCapacity) {
        throw new BadRequestException(
          `spotsFree (${dto.spotsFree}) cannot exceed level capacity (${nextCapacity}).`,
        );
      }

      const updatedRes = await client.query<LotLevelRow>(
        `UPDATE public.lot_levels
         SET spots_free = $1,
             capacity = $2,
             updated_at = now()
         WHERE id = $3 AND lot_id = $4
         RETURNING id, lot_id, name, capacity, spots_free, updated_at`,
        [dto.spotsFree, nextCapacity, levelId, lotId],
      );

      await client.query(
        `UPDATE public.parking_lots
         SET capacity = (SELECT COALESCE(SUM(capacity), 0)::int FROM public.lot_levels WHERE lot_id = $1),
             spots_free = (SELECT COALESCE(SUM(spots_free), 0)::int FROM public.lot_levels WHERE lot_id = $1),
             updated_at = now()
         WHERE id = $1`,
        [lotId],
      );

      const lvl = updatedRes.rows[0];
      return {
        id: lvl.id,
        lotId: lvl.lot_id,
        name: lvl.name,
        capacity: Number(lvl.capacity),
        spotsFree: Number(lvl.spots_free),
        availabilityStatus: computeAvailabilityStatus(
          Number(lvl.capacity),
          Number(lvl.spots_free),
        ),
        updatedAt: lvl.updated_at,
      };
    });
  }

  async rotateLotApiKey(lotId: string, user: AuthenticatedUser) {
    const lot = await this.getLotMetaOrThrow(lotId);
    this.assertOwnerOrAdmin(lot, user);

    const { plainKey, keyHash } = generateLotApiKey();
    await this.databaseService.query(
      `UPDATE public.parking_lots
       SET api_key_hash = $1,
           updated_at = now()
       WHERE id = $2`,
      [keyHash, lotId],
    );

    return {
      lotId,
      apiKey: plainKey,
      note: 'Store this API key securely now; only its SHA-256 hash is persisted in the database.',
    };
  }

  async submitAvailabilityReport(
    lotId: string,
    userId: string,
    dto: CreateAvailabilityReportDto,
  ) {
    const lot = await this.getLotMetaOrThrow(lotId);
    if (lot.status !== LotStatus.Active) {
      throw new NotFoundException(`Active parking lot '${lotId}' not found`);
    }

    // Per-user-per-lot rate limit check in DB (complements HTTP ThrottlerGuard)
    const recentSelfRes = await this.databaseService.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count
       FROM public.availability_reports
       WHERE lot_id = $1
         AND user_id = $2
         AND created_at >= now() - ($3::text || ' seconds')::interval`,
      [lotId, userId, OccupancyService.REPORT_COOLDOWN_SECONDS],
    );

    if (Number(recentSelfRes.rows[0]?.count ?? 0) > 0) {
      throw new HttpException(
        'Please wait a few minutes before submitting another availability report for this parking lot.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const insertRes = await this.databaseService.query<{
      id: string;
      lot_id: string;
      user_id: string;
      type: AvailabilityReportType;
      created_at: string;
    }>(
      `INSERT INTO public.availability_reports (lot_id, user_id, type)
       VALUES ($1, $2, $3)
       RETURNING id, lot_id, user_id, type, created_at`,
      [lotId, userId, dto.type],
    );

    // Re-evaluate secondary crowd signal WITHOUT modifying verified sensor/level spots_free
    const levelsState = await this.getLotLevels(lotId);

    return {
      report: {
        id: insertRes.rows[0].id,
        lotId: insertRes.rows[0].lot_id,
        type: insertRes.rows[0].type,
        createdAt: insertRes.rows[0].created_at,
      },
      effectiveAvailabilityStatus: levelsState.availabilityStatus,
      crowdSignal: levelsState.crowdSignal,
    };
  }

  async ingestOccupancy(rawApiKey: string | undefined, dto: IngestOccupancyDto) {
    if (!rawApiKey || rawApiKey.trim().length === 0) {
      throw new UnauthorizedException('Missing X-Lot-Api-Key header');
    }

    if (
      dto.spotsFree === undefined &&
      (!dto.levels || dto.levels.length === 0)
    ) {
      throw new BadRequestException(
        'Provide either `spotsFree` (lot-wide) or at least one entry in `levels`.',
      );
    }

    const lot = await this.getLotMetaOrThrow(dto.lotId);
    if (!verifyLotApiKeyHash(rawApiKey, lot.api_key_hash)) {
      throw new UnauthorizedException('Invalid X-Lot-Api-Key for this parking lot');
    }

    const idempotencyKey = dto.idempotencyKey.trim();

    return this.databaseService.withTransaction(async (client) => {
      // 1. Idempotency check inside transaction
      const existingEvent = await client.query<{
        response_snapshot: Record<string, unknown>;
      }>(
        `SELECT response_snapshot
         FROM public.occupancy_ingest_events
         WHERE lot_id = $1 AND idempotency_key = $2
         LIMIT 1`,
        [dto.lotId, idempotencyKey],
      );

      if (existingEvent.rows.length > 0) {
        return {
          ...existingEvent.rows[0].response_snapshot,
          idempotentReplay: true,
        };
      }

      const updatedLevels: Array<{
        id: string;
        name: string;
        capacity: number;
        spotsFree: number;
      }> = [];

      // 2. Apply per-level updates when supplied
      if (dto.levels && dto.levels.length > 0) {
        for (const item of dto.levels) {
          if (!item.levelId && !item.name) {
            throw new BadRequestException(
              'Each level entry in `levels` must specify either `levelId` or `name`.',
            );
          }

          const targetRes = item.levelId
            ? await client.query<LotLevelRow>(
                `SELECT id, lot_id, name, capacity, spots_free, updated_at
                 FROM public.lot_levels
                 WHERE id = $1 AND lot_id = $2
                 FOR UPDATE`,
                [item.levelId, dto.lotId],
              )
            : await client.query<LotLevelRow>(
                `SELECT id, lot_id, name, capacity, spots_free, updated_at
                 FROM public.lot_levels
                 WHERE lot_id = $1 AND lower(name) = lower($2)
                 FOR UPDATE`,
                [dto.lotId, item.name!.trim()],
              );

          if (targetRes.rows.length === 0) {
            throw new BadRequestException(
              `Level '${item.levelId ?? item.name}' does not exist on lot '${dto.lotId}'.`,
            );
          }

          const levelRow = targetRes.rows[0];
          const cap = Number(levelRow.capacity);
          if (item.spotsFree > cap) {
            throw new BadRequestException(
              `spotsFree (${item.spotsFree}) exceeds capacity (${cap}) for level '${levelRow.name}'.`,
            );
          }

          const upd = await client.query<LotLevelRow>(
            `UPDATE public.lot_levels
             SET spots_free = $1,
                 updated_at = now()
             WHERE id = $2
             RETURNING id, lot_id, name, capacity, spots_free, updated_at`,
            [item.spotsFree, levelRow.id],
          );

          updatedLevels.push({
            id: upd.rows[0].id,
            name: upd.rows[0].name,
            capacity: Number(upd.rows[0].capacity),
            spotsFree: Number(upd.rows[0].spots_free),
          });
        }

        // Sync rollup on parking_lots
        await client.query(
          `UPDATE public.parking_lots
           SET spots_free = (SELECT COALESCE(SUM(spots_free), 0)::int FROM public.lot_levels WHERE lot_id = $1),
               updated_at = now()
           WHERE id = $1`,
          [dto.lotId],
        );
      } else if (dto.spotsFree !== undefined) {
        if (dto.spotsFree > Number(lot.capacity)) {
          throw new BadRequestException(
            `spotsFree (${dto.spotsFree}) cannot exceed lot capacity (${lot.capacity}).`,
          );
        }

        await client.query(
          `UPDATE public.parking_lots
           SET spots_free = $1,
               updated_at = now()
           WHERE id = $2`,
          [dto.spotsFree, dto.lotId],
        );
      }

      const lotNowRes = await client.query<{
        capacity: number;
        spots_free: number | null;
      }>(
        `SELECT capacity, spots_free FROM public.parking_lots WHERE id = $1`,
        [dto.lotId],
      );
      const totalCapacity = Number(lotNowRes.rows[0].capacity);
      const totalSpotsFree =
        lotNowRes.rows[0].spots_free !== null
          ? Number(lotNowRes.rows[0].spots_free)
          : null;

      const snapshot = {
        lotId: dto.lotId,
        idempotencyKey,
        totalCapacity,
        totalSpotsFree,
        availabilityStatus: computeAvailabilityStatus(
          totalCapacity,
          totalSpotsFree,
        ),
        updatedLevels,
        ingestedAt: new Date().toISOString(),
      };

      await client.query(
        `INSERT INTO public.occupancy_ingest_events (
           lot_id,
           idempotency_key,
           payload,
           response_snapshot
         )
         VALUES ($1, $2, $3::jsonb, $4::jsonb)`,
        [
          dto.lotId,
          idempotencyKey,
          JSON.stringify(dto),
          JSON.stringify(snapshot),
        ],
      );

      return {
        ...snapshot,
        idempotentReplay: false,
      };
    });
  }
}
