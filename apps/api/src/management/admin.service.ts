import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { parse } from 'csv-parse/sync';
import { DatabaseService } from '../database/database.service';
import { LotStatus, LotType, PricePlan } from '../database/database.types';
import { haversineDistanceMeters } from '../routing/routing.provider';
import {
  AdminLotsQueryDto,
  UpdateEspeesRateDto,
} from './dto/management.dto';

export interface ParsedCsvLotRow {
  rowNumber: number;
  name: string;
  type: LotType;
  lat: number;
  lng: number;
  capacity: number;
  spotsFree: number;
  address: string;
  city: string;
  state: string | null;
  countryCode: string;
  timezone: string;
  openTime: string | null;
  closeTime: string | null;
  hourlyNgn: number | null;
  dailyNgn: number | null;
  monthlyNgn: number | null;
  hourlyEspees: number | null;
}

export interface CsvRowError {
  rowNumber: number;
  message: string;
}

export interface CsvRowDuplicate {
  rowNumber: number;
  name: string;
  lat: number;
  lng: number;
  reason: string;
  existingLotId?: string;
}

@Injectable()
export class AdminService {
  /** Duplicate detection threshold required by Stage 7: same name within 50 m */
  static readonly DUPLICATE_RADIUS_METERS = 50;

  constructor(private readonly databaseService: DatabaseService) {}

  async listLots(query: AdminLotsQueryDto) {
    const res = await this.databaseService.query<{
      id: string;
      owner_id: string | null;
      name: string;
      type: string;
      status: LotStatus;
      capacity: number;
      spots_free: number | null;
      address: string;
      city: string;
      state: string | null;
      country_code: string;
      source: string;
      verified_at: string | null;
      created_at: string;
    }>(
      `SELECT
         id, owner_id, name, type, status, capacity, spots_free,
         address, city, state, country_code, source, verified_at, created_at
       FROM public.parking_lots
       WHERE ($1::text IS NULL OR status = $1::text)
       ORDER BY created_at DESC
       LIMIT 250`,
      [query.status ?? null],
    );

    return res.rows;
  }

  async moderateLot(
    lotId: string,
    targetStatus: LotStatus.Active | LotStatus.Rejected,
    reason?: string,
  ) {
    const res = await this.databaseService.query<{
      id: string;
      name: string;
      status: LotStatus;
      verified_at: string | null;
      features: Record<string, unknown>;
    }>(
      `UPDATE public.parking_lots
       SET status = $2,
           verified_at = CASE WHEN $2 = 'active' THEN now() ELSE verified_at END,
           features = CASE
             WHEN $3::text IS NOT NULL
             THEN jsonb_set(COALESCE(features, '{}'::jsonb), '{moderationNote}', to_jsonb($3::text))
             ELSE features
           END,
           updated_at = now()
       WHERE id = $1
       RETURNING id, name, status, verified_at, features`,
      [lotId, targetStatus, reason?.trim() ?? null],
    );

    if (res.rows.length === 0) {
      throw new NotFoundException(`Parking lot '${lotId}' not found`);
    }

    return {
      id: res.rows[0].id,
      name: res.rows[0].name,
      status: res.rows[0].status,
      verifiedAt: res.rows[0].verified_at,
      moderationNote: reason?.trim() ?? null,
    };
  }

  async getEspeesRate() {
    const res = await this.databaseService.query<{
      key: string;
      value: string;
      updated_at: string;
    }>(
      `SELECT key, value, updated_at
       FROM public.app_settings
       WHERE key = 'espees_per_ngn'
       LIMIT 1`,
    );

    const val = Number(res.rows[0]?.value ?? 0.001);
    return {
      key: 'espees_per_ngn',
      espeesPerNgn: val,
      updatedAt: res.rows[0]?.updated_at ?? null,
    };
  }

  async updateEspeesRate(dto: UpdateEspeesRateDto) {
    const res = await this.databaseService.query<{
      key: string;
      value: string;
      updated_at: string;
    }>(
      `INSERT INTO public.app_settings (key, value, updated_at)
       VALUES ('espees_per_ngn', $1, now())
       ON CONFLICT (key)
       DO UPDATE SET value = EXCLUDED.value, updated_at = now()
       RETURNING key, value, updated_at`,
      [String(dto.espeesPerNgn)],
    );

    return {
      key: res.rows[0].key,
      espeesPerNgn: Number(res.rows[0].value),
      updatedAt: res.rows[0].updated_at,
    };
  }

  /**
   * Parses and validates CSV rows, checking for 50m same-name duplicates both
   * inside the CSV batch and against existing `public.parking_lots` via PostGIS `ST_DWithin`.
   */
  async previewCsvBulkImport(rawCsv: string) {
    if (!rawCsv || rawCsv.trim().length === 0) {
      throw new BadRequestException('CSV content is empty.');
    }

    let records: Array<Record<string, string>>;
    try {
      records = parse(rawCsv, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      });
    } catch (err) {
      throw new BadRequestException(
        `Invalid CSV syntax: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    if (records.length === 0) {
      throw new BadRequestException('CSV contains no data rows.');
    }

    const errors: CsvRowError[] = [];
    const duplicates: CsvRowDuplicate[] = [];
    const parsedCandidates: ParsedCsvLotRow[] = [];

    records.forEach((rec, index) => {
      const rowNumber = index + 2; // Row 1 is CSV header
      const rowErrors: string[] = [];

      const name = (rec.name || '').trim();
      if (!name) rowErrors.push('missing `name`');

      const rawType = (rec.type || 'lot').toLowerCase() as LotType;
      if (![LotType.Lot, LotType.Garage, LotType.Street].includes(rawType)) {
        rowErrors.push("`type` must be one of 'lot', 'garage', or 'street'");
      }

      const lat = Number(rec.lat);
      const lng = Number(rec.lng);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
        rowErrors.push('`lat` must be a valid latitude (-90 to 90)');
      }
      if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
        rowErrors.push('`lng` must be a valid longitude (-180 to 180)');
      }

      const capacity = Number(rec.capacity);
      if (!Number.isInteger(capacity) || capacity < 1) {
        rowErrors.push('`capacity` must be an integer >= 1');
      }

      const spotsFree =
        rec.spots_free !== undefined && rec.spots_free !== ''
          ? Number(rec.spots_free)
          : capacity;
      if (
        !Number.isInteger(spotsFree) ||
        spotsFree < 0 ||
        (Number.isInteger(capacity) && spotsFree > capacity)
      ) {
        rowErrors.push('`spots_free` must be an integer between 0 and capacity');
      }

      const address = (rec.address || '').trim();
      if (!address) rowErrors.push('missing `address`');

      const city = (rec.city || '').trim();
      if (!city) rowErrors.push('missing `city`');

      const countryCode = ((rec.country_code || 'NG').trim()).toUpperCase();
      if (countryCode.length !== 2) {
        rowErrors.push('`country_code` must be a 2-letter ISO code');
      }

      const parseOptionalAmount = (
        val: string | undefined,
        col: string,
      ): number | null => {
        if (val === undefined || val === '') return null;
        const num = Number(val);
        if (!Number.isFinite(num) || num < 0) {
          rowErrors.push(`\`${col}\` must be a non-negative number`);
          return null;
        }
        return num;
      };

      const hourlyNgn = parseOptionalAmount(rec.hourly_ngn, 'hourly_ngn');
      const dailyNgn = parseOptionalAmount(rec.daily_ngn, 'daily_ngn');
      const monthlyNgn = parseOptionalAmount(rec.monthly_ngn, 'monthly_ngn');
      const hourlyEspees = parseOptionalAmount(
        rec.hourly_espees,
        'hourly_espees',
      );

      if (rowErrors.length > 0) {
        errors.push({
          rowNumber,
          message: rowErrors.join('; '),
        });
        return;
      }

      parsedCandidates.push({
        rowNumber,
        name,
        type: rawType,
        lat,
        lng,
        capacity,
        spotsFree,
        address,
        city,
        state: rec.state?.trim() || null,
        countryCode,
        timezone: rec.timezone?.trim() || 'Africa/Lagos',
        openTime: rec.open_time?.trim() || null,
        closeTime: rec.close_time?.trim() || null,
        hourlyNgn,
        dailyNgn,
        monthlyNgn,
        hourlyEspees,
      });
    });

    const uniqueValidRows: ParsedCsvLotRow[] = [];

    for (const candidate of parsedCandidates) {
      // 1. Check intra-CSV duplicate: same case-insensitive name within 50 m
      const csvMatch = uniqueValidRows.find(
        (prev) =>
          prev.name.toLowerCase() === candidate.name.toLowerCase() &&
          haversineDistanceMeters(
            { lat: prev.lat, lng: prev.lng },
            { lat: candidate.lat, lng: candidate.lng },
          ) <= AdminService.DUPLICATE_RADIUS_METERS,
      );

      if (csvMatch) {
        duplicates.push({
          rowNumber: candidate.rowNumber,
          name: candidate.name,
          lat: candidate.lat,
          lng: candidate.lng,
          reason: `Duplicate of CSV row ${csvMatch.rowNumber} (same name within 50 m)`,
        });
        continue;
      }

      // 2. Check existing database lots via PostGIS ST_DWithin(..., 50)
      const dbDupRes = await this.databaseService.query<{
        id: string;
        distance_meters: number;
      }>(
        `SELECT
           id,
           ST_Distance(
             entrance,
             ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography
           ) AS distance_meters
         FROM public.parking_lots
         WHERE lower(trim(name)) = lower(trim($1))
           AND ST_DWithin(
             entrance,
             ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography,
             $4
           )
         ORDER BY distance_meters ASC
         LIMIT 1`,
        [
          candidate.name,
          candidate.lng, // PostGIS (longitude, latitude)
          candidate.lat,
          AdminService.DUPLICATE_RADIUS_METERS,
        ],
      );

      if (dbDupRes.rows.length > 0) {
        const dist = Math.round(Number(dbDupRes.rows[0].distance_meters) * 10) / 10;
        duplicates.push({
          rowNumber: candidate.rowNumber,
          name: candidate.name,
          lat: candidate.lat,
          lng: candidate.lng,
          existingLotId: dbDupRes.rows[0].id,
          reason: `Same name within 50 m of existing lot (${dist} m away)`,
        });
        continue;
      }

      uniqueValidRows.push(candidate);
    }

    return {
      totalRows: records.length,
      validCount: uniqueValidRows.length,
      errorCount: errors.length,
      duplicateCount: duplicates.length,
      canConfirm: errors.length === 0 && uniqueValidRows.length > 0,
      errors,
      duplicates,
      validRows: uniqueValidRows,
    };
  }

  /**
   * Re-validates the CSV and inserts all valid unique rows (plus pricing plans)
   * atomically inside a single database transaction.
   */
  async confirmCsvBulkImport(rawCsv: string, skipDuplicates = false) {
    const preview = await this.previewCsvBulkImport(rawCsv);

    if (preview.errorCount > 0) {
      throw new BadRequestException({
        message: 'CSV import rejected due to validation errors.',
        errors: preview.errors,
      });
    }

    if (preview.duplicateCount > 0 && !skipDuplicates) {
      throw new ConflictException({
        message:
          'CSV contains duplicate lots (same name within 50 m). Resolve duplicates or set `skipDuplicates=true`.',
        duplicates: preview.duplicates,
      });
    }

    if (preview.validRows.length === 0) {
      throw new BadRequestException('No non-duplicate valid rows left to import.');
    }

    return this.databaseService.withTransaction(async (client) => {
      const insertedIds: string[] = [];

      for (const row of preview.validRows) {
        const lotRes = await client.query<{ id: string }>(
          `INSERT INTO public.parking_lots (
             name,
             type,
             entrance,
             capacity,
             spots_free,
             address,
             city,
             state,
             country_code,
             timezone,
             open_time,
             close_time,
             status,
             source,
             verified_at
           )
           VALUES (
             $1,
             $2,
             ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography,
             $5,
             $6,
             $7,
             $8,
             $9,
             $10,
             $11,
             $12::time,
             $13::time,
             'active',
             'admin_csv',
             now()
           )
           RETURNING id`,
          [
            row.name,
            row.type,
            row.lng, // PostGIS (longitude, latitude)
            row.lat,
            row.capacity,
            row.spotsFree,
            row.address,
            row.city,
            row.state,
            row.countryCode,
            row.timezone,
            row.openTime,
            row.closeTime,
          ],
        );

        const lotId = lotRes.rows[0].id;
        insertedIds.push(lotId);

        const plans: Array<{
          plan: PricePlan;
          ngn: number | null;
          esp: number | null;
        }> = [
          {
            plan: PricePlan.Hourly,
            ngn: row.hourlyNgn,
            esp: row.hourlyEspees,
          },
          { plan: PricePlan.Daily, ngn: row.dailyNgn, esp: null },
          { plan: PricePlan.Monthly, ngn: row.monthlyNgn, esp: null },
        ];

        for (const p of plans) {
          if (p.ngn !== null) {
            await client.query(
              `INSERT INTO public.lot_prices (lot_id, plan, amount_ngn, espees_amount)
               VALUES ($1, $2, $3, $4)`,
              [lotId, p.plan, p.ngn, p.esp],
            );
          }
        }
      }

      return {
        importedCount: insertedIds.length,
        skippedDuplicates: preview.duplicateCount,
        insertedLotIds: insertedIds,
      };
    });
  }
}
