import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PoolClient } from 'pg';
import { AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { DatabaseService } from '../database/database.service';
import {
  BookingRow,
  BookingStatus,
  CurrencyCode,
  LotStatus,
  PricePlan,
  UserRole,
} from '../database/database.types';
import { computeDualCurrencyPrice } from '../lots/lots.helpers';
import { LotsService } from '../lots/lots.service';
import {
  CreateBookingDto,
  LotPricingQueryDto,
} from './dto/bookings-payments.dto';
import { calculateBookingQuote, RawLotPriceInput } from './pricing.helpers';

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly configService: ConfigService,
    private readonly lotsService: LotsService,
  ) {}

  async getLotPricing(lotId: string, query: LotPricingQueryDto) {
    const lotRes = await this.databaseService.query<{
      id: string;
      name: string;
      status: LotStatus;
    }>(
      `SELECT id, name, status FROM public.parking_lots WHERE id = $1 LIMIT 1`,
      [lotId],
    );

    if (lotRes.rows.length === 0 || lotRes.rows[0].status !== LotStatus.Active) {
      throw new NotFoundException(`Active parking lot '${lotId}' not found`);
    }

    const espeesPerNgn = await this.lotsService.getEspeesPerNgnRate();
    const pricesRes = await this.databaseService.query<RawLotPriceInput>(
      `SELECT plan, amount_ngn, espees_amount
       FROM public.lot_prices
       WHERE lot_id = $1
       ORDER BY CASE plan WHEN 'hourly' THEN 1 WHEN 'daily' THEN 2 ELSE 3 END`,
      [lotId],
    );

    const plans = pricesRes.rows.map((p) =>
      computeDualCurrencyPrice(
        p.plan as PricePlan,
        p.amount_ngn,
        p.espees_amount,
        espeesPerNgn,
      ),
    );

    let quote = null;
    if (query.startsAt && query.endsAt) {
      quote = calculateBookingQuote({
        startsAt: new Date(query.startsAt),
        endsAt: new Date(query.endsAt),
        spotsCount: query.spotsCount ?? 1,
        rawPrices: pricesRes.rows,
        espeesPerNgn,
      });
    }

    return {
      lotId,
      lotName: lotRes.rows[0].name,
      espeesPerNgn,
      supportedCurrencies: [CurrencyCode.NGN, CurrencyCode.ESP],
      plans,
      ...(quote ? { quote } : {}),
    };
  }

  async createBooking(user: AuthenticatedUser, dto: CreateBookingDto) {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    if (endsAt <= startsAt) {
      throw new BadRequestException('`endsAt` must be strictly after `startsAt`.');
    }

    const spotsCount = dto.spotsCount ?? 1;
    const holdMinutes = this.configService.get<number>(
      'bookings.holdMinutes',
      10,
    );
    const espeesPerNgn = await this.lotsService.getEspeesPerNgnRate();
    const currency = dto.currency ?? user.preferredCurrency ?? CurrencyCode.NGN;

    return this.databaseService.withTransaction(async (client) => {
      // 1. Lock target lot row
      const lotRes = await client.query<{
        id: string;
        name: string;
        status: LotStatus;
        capacity: number;
        spots_free: number | null;
      }>(
        `SELECT id, name, status, capacity, spots_free
         FROM public.parking_lots
         WHERE id = $1
         FOR UPDATE`,
        [dto.lotId],
      );

      if (
        lotRes.rows.length === 0 ||
        lotRes.rows[0].status !== LotStatus.Active
      ) {
        throw new NotFoundException(
          `Active parking lot '${dto.lotId}' not found`,
        );
      }

      const lot = lotRes.rows[0];
      let resolvedLevelId: string | null = dto.levelId ?? null;
      let resolvedVehicleId: string | null = dto.vehicleId ?? null;
      let resolvedBayId: string | null = dto.bayId ?? null;

      if (resolvedVehicleId) {
        const vehRes = await client.query<{ id: string }>(
          `SELECT id FROM public.vehicles WHERE id = $1 AND user_id = $2 LIMIT 1`,
          [resolvedVehicleId, user.id],
        );
        if (vehRes.rows.length === 0) {
          throw new BadRequestException(
            'Selected vehicle was not found on your account.',
          );
        }
      }

      if (resolvedBayId) {
        const bayRes = await client.query<{
          id: string;
          level_id: string | null;
          status: string;
          label: string;
        }>(
          `SELECT id, level_id, status, label
           FROM public.lot_bays
           WHERE id = $1 AND lot_id = $2
           FOR UPDATE`,
          [resolvedBayId, dto.lotId],
        );
        if (bayRes.rows.length === 0) {
          throw new BadRequestException(
            'Selected bay does not belong to this parking lot.',
          );
        }
        if (bayRes.rows[0].status !== 'available') {
          throw new ConflictException(
            `Bay ${bayRes.rows[0].label} is no longer available.`,
          );
        }
        if (!resolvedLevelId && bayRes.rows[0].level_id) {
          resolvedLevelId = bayRes.rows[0].level_id;
        }
        await client.query(
          `UPDATE public.lot_bays SET status = 'reserved', updated_at = now() WHERE id = $1`,
          [resolvedBayId],
        );
      }

      // 2. Check & decrement free spots atomically on level or lot
      const levelsRes = await client.query<{
        id: string;
        name: string;
        spots_free: number;
      }>(
        `SELECT id, name, spots_free
         FROM public.lot_levels
         WHERE lot_id = $1
         ORDER BY spots_free DESC, name ASC
         FOR UPDATE`,
        [dto.lotId],
      );

      if (levelsRes.rows.length > 0) {
        const chosenLevel = resolvedLevelId
          ? levelsRes.rows.find((l) => l.id === resolvedLevelId)
          : levelsRes.rows.find((l) => Number(l.spots_free) >= spotsCount);

        if (!chosenLevel) {
          throw new ConflictException(
            resolvedLevelId
              ? 'Selected floor level was not found on this parking lot.'
              : `Not enough open spots across floor levels to hold ${spotsCount} spot(s).`,
          );
        }

        if (Number(chosenLevel.spots_free) < spotsCount) {
          throw new ConflictException(
            `Only ${chosenLevel.spots_free} spot(s) left on ${chosenLevel.name}; cannot hold ${spotsCount}.`,
          );
        }

        resolvedLevelId = chosenLevel.id;
        await client.query(
          `UPDATE public.lot_levels
           SET spots_free = spots_free - $1,
               updated_at = now()
           WHERE id = $2`,
          [spotsCount, resolvedLevelId],
        );

        await client.query(
          `UPDATE public.parking_lots
           SET spots_free = (SELECT COALESCE(SUM(spots_free), 0)::int FROM public.lot_levels WHERE lot_id = $1),
               updated_at = now()
           WHERE id = $1`,
          [dto.lotId],
        );
      } else {
        const available =
          lot.spots_free !== null ? Number(lot.spots_free) : Number(lot.capacity);
        if (available < spotsCount) {
          throw new ConflictException(
            `Only ${available} spot(s) available; cannot hold ${spotsCount}.`,
          );
        }

        await client.query(
          `UPDATE public.parking_lots
           SET spots_free = GREATEST(0, COALESCE(spots_free, capacity) - $1),
               updated_at = now()
           WHERE id = $2`,
          [spotsCount, dto.lotId],
        );
      }

      // 3. Compute dual-currency totals
      const pricesRes = await client.query<RawLotPriceInput>(
        `SELECT plan, amount_ngn, espees_amount
         FROM public.lot_prices
         WHERE lot_id = $1`,
        [dto.lotId],
      );

      const quote = calculateBookingQuote({
        startsAt,
        endsAt,
        spotsCount,
        rawPrices: pricesRes.rows,
        espeesPerNgn,
      });

      const holdExpiresAt = new Date(Date.now() + holdMinutes * 60 * 1000);

      // 4. Insert booking in pending_payment state (qr_token is null until verified payment)
      const insertRes = await client.query<BookingRow>(
        `INSERT INTO public.bookings (
           user_id,
           lot_id,
           level_id,
           spots_count,
           currency,
           starts_at,
           ends_at,
           status,
           qr_token,
           hold_expires_at,
           total_ngn,
           total_espees,
           vehicle_id,
           bay_id
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NULL, $9, $10, $11, $12, $13)
         RETURNING *`,
        [
          user.id,
          dto.lotId,
          resolvedLevelId,
          spotsCount,
          currency,
          startsAt.toISOString(),
          endsAt.toISOString(),
          BookingStatus.PendingPayment,
          holdExpiresAt.toISOString(),
          quote.totalNgn,
          quote.totalEspees,
          resolvedVehicleId,
          resolvedBayId,
        ],
      );

      return this.mapBookingRow(insertRes.rows[0], lot.name);
    });
  }

  async getMyBookings(userId: string) {
    const res = await this.databaseService.query<
      BookingRow & {
        lot_name: string;
        lot_address: string;
        level_name: string | null;
        bay_label?: string | null;
        vehicle_nickname?: string | null;
        vehicle_plate?: string | null;
      }
    >(
      `SELECT
         b.*,
         pl.name AS lot_name,
         pl.address AS lot_address,
         ll.name AS level_name,
         lb.label AS bay_label,
         v.nickname AS vehicle_nickname,
         v.plate_number AS vehicle_plate
       FROM public.bookings b
       JOIN public.parking_lots pl ON pl.id = b.lot_id
       LEFT JOIN public.lot_levels ll ON ll.id = b.level_id
       LEFT JOIN public.lot_bays lb ON lb.id = b.bay_id
       LEFT JOIN public.vehicles v ON v.id = b.vehicle_id
       WHERE b.user_id = $1
       ORDER BY b.created_at DESC`,
      [userId],
    );

    return res.rows.map((row) => ({
      ...this.mapBookingRow(row, row.lot_name),
      lotAddress: row.lot_address,
      levelName: row.level_name,
      bayLabel: row.bay_label ?? null,
      vehicleNickname: row.vehicle_nickname ?? null,
      vehiclePlate: row.vehicle_plate ?? null,
    }));
  }

  async cancelBooking(bookingId: string, user: AuthenticatedUser) {
    return this.databaseService.withTransaction(async (client) => {
      const res = await client.query<BookingRow>(
        `SELECT * FROM public.bookings WHERE id = $1 FOR UPDATE`,
        [bookingId],
      );

      if (res.rows.length === 0) {
        throw new NotFoundException(`Booking '${bookingId}' not found`);
      }

      const booking = res.rows[0];
      if (user.role !== UserRole.Admin && booking.user_id !== user.id) {
        throw new ForbiddenException('You can only cancel your own bookings.');
      }

      if (
        booking.status !== BookingStatus.PendingPayment &&
        booking.status !== BookingStatus.Confirmed
      ) {
        throw new BadRequestException(
          `Cannot cancel booking in status '${booking.status}'.`,
        );
      }

      await this.releaseHeldSpots(
        client,
        booking.lot_id,
        booking.level_id,
        Number(booking.spots_count ?? 1),
        booking.bay_id ?? null,
      );

      const updated = await client.query<BookingRow>(
        `UPDATE public.bookings
         SET status = $1,
             updated_at = now()
         WHERE id = $2
         RETURNING *`,
        [BookingStatus.Cancelled, bookingId],
      );

      return this.mapBookingRow(updated.rows[0]);
    });
  }

  async completeBooking(bookingId: string, user: AuthenticatedUser) {
    return this.databaseService.withTransaction(async (client) => {
      const res = await client.query<BookingRow>(
        `SELECT * FROM public.bookings WHERE id = $1 FOR UPDATE`,
        [bookingId],
      );

      if (res.rows.length === 0) {
        throw new NotFoundException(`Booking '${bookingId}' not found`);
      }

      const booking = res.rows[0];
      if (user.role !== UserRole.Admin && booking.user_id !== user.id) {
        throw new ForbiddenException('You can only complete your own bookings.');
      }

      if (booking.status !== BookingStatus.Confirmed) {
        throw new BadRequestException(
          `Only confirmed bookings can be completed (current status: '${booking.status}').`,
        );
      }

      await this.releaseHeldSpots(
        client,
        booking.lot_id,
        booking.level_id,
        Number(booking.spots_count ?? 1),
        booking.bay_id ?? null,
      );

      const updated = await client.query<BookingRow>(
        `UPDATE public.bookings
         SET status = $1,
             updated_at = now()
         WHERE id = $2
         RETURNING *`,
        [BookingStatus.Completed, bookingId],
      );

      return this.mapBookingRow(updated.rows[0]);
    });
  }

  /**
   * Scheduled background job: expires unpaid holds past `hold_expires_at`
   * and releases held parking spots back to inventory.
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async expireStaleHolds(): Promise<{ expiredCount: number }> {
    try {
      return await this.databaseService.withTransaction(async (client) => {
        const staleRes = await client.query<BookingRow>(
          `SELECT *
           FROM public.bookings
           WHERE status = 'pending_payment'
             AND hold_expires_at IS NOT NULL
             AND hold_expires_at <= now()
           FOR UPDATE SKIP LOCKED`,
        );

        for (const booking of staleRes.rows) {
          await this.releaseHeldSpots(
            client,
            booking.lot_id,
            booking.level_id,
            Number(booking.spots_count ?? 1),
            booking.bay_id ?? null,
          );

          await client.query(
            `UPDATE public.bookings
             SET status = 'expired',
                 updated_at = now()
             WHERE id = $1`,
            [booking.id],
          );

          await client.query(
            `UPDATE public.payments
             SET status = 'failed'
             WHERE booking_id = $1 AND status = 'pending'`,
            [booking.id],
          );
        }

        if (staleRes.rows.length > 0) {
          this.logger.log(
            `Expired ${staleRes.rows.length} unpaid booking hold(s) and released spots.`,
          );
        }

        return { expiredCount: staleRes.rows.length };
      });
    } catch (err) {
      // Avoid noisy stack traces when local DB isn't started yet during dev
      this.logger.debug(
        `Hold expiry tick skipped: ${err instanceof Error ? err.message : String(err)}`,
      );
      return { expiredCount: 0 };
    }
  }

  async releaseHeldSpots(
    client: PoolClient,
    lotId: string,
    levelId: string | null,
    spotsCount: number,
    bayId: string | null = null,
  ): Promise<void> {
    if (bayId) {
      await client.query(
        `UPDATE public.lot_bays
         SET status = 'available',
             updated_at = now()
         WHERE id = $1`,
        [bayId],
      );
    }

    if (levelId) {
      await client.query(
        `UPDATE public.lot_levels
         SET spots_free = LEAST(capacity, spots_free + $1),
             updated_at = now()
         WHERE id = $2`,
        [spotsCount, levelId],
      );

      await client.query(
        `UPDATE public.parking_lots
         SET spots_free = (SELECT COALESCE(SUM(spots_free), 0)::int FROM public.lot_levels WHERE lot_id = $1),
             updated_at = now()
         WHERE id = $1`,
        [lotId],
      );
      return;
    }

    await client.query(
      `UPDATE public.parking_lots
       SET spots_free = LEAST(capacity, COALESCE(spots_free, 0) + $1),
           updated_at = now()
       WHERE id = $2`,
      [spotsCount, lotId],
    );
  }

  mapBookingRow(row: BookingRow, lotName?: string) {
    return {
      id: row.id,
      userId: row.user_id,
      lotId: row.lot_id,
      ...(lotName ? { lotName } : {}),
      levelId: row.level_id,
      vehicleId: row.vehicle_id ?? null,
      bayId: row.bay_id ?? null,
      spotsCount: Number(row.spots_count ?? 1),
      currency: row.currency,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      status: row.status,
      qrToken: row.qr_token,
      holdExpiresAt: row.hold_expires_at,
      totalNgn: Number(row.total_ngn),
      totalEspees: Number(row.total_espees),
      createdAt: row.created_at,
    };
  }
}
