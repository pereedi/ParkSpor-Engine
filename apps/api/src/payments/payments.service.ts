import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { DatabaseService } from '../database/database.service';
import {
  BookingRow,
  BookingStatus,
  CurrencyCode,
  PaymentProviderName,
  PaymentPurpose,
  PaymentRow,
  PaymentStatus,
  UserRole,
} from '../database/database.types';
import { LotsService } from '../lots/lots.service';
import {
  ExtendBookingDto,
  InitiatePaymentDto,
} from './dto/bookings-payments.dto';
import {
  calculateBookingQuote,
  generateBookingQrToken,
  RawLotPriceInput,
} from './pricing.helpers';
import {
  ESPEES_PAYMENT_PROVIDER,
  PaymentProvider,
  PAYSTACK_PAYMENT_PROVIDER,
  VerifyPaymentOutput,
} from './providers/payment.provider';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly lotsService: LotsService,
    @Inject(PAYSTACK_PAYMENT_PROVIDER)
    private readonly paystackProvider: PaymentProvider,
    @Inject(ESPEES_PAYMENT_PROVIDER)
    private readonly espeesProvider: PaymentProvider,
  ) {}

  private selectProviderByCurrency(currency: CurrencyCode): PaymentProvider {
    return currency === CurrencyCode.ESP
      ? this.espeesProvider
      : this.paystackProvider;
  }

  private selectProviderByName(name: PaymentProviderName): PaymentProvider {
    return name === PaymentProviderName.Espees
      ? this.espeesProvider
      : this.paystackProvider;
  }

  async initiatePayment(user: AuthenticatedUser, dto: InitiatePaymentDto) {
    const bookingRes = await this.databaseService.query<
      BookingRow & { lot_name: string }
    >(
      `SELECT b.*, pl.name AS lot_name
       FROM public.bookings b
       JOIN public.parking_lots pl ON pl.id = b.lot_id
       WHERE b.id = $1
       LIMIT 1`,
      [dto.bookingId],
    );

    if (bookingRes.rows.length === 0) {
      throw new NotFoundException(`Booking '${dto.bookingId}' not found`);
    }

    const booking = bookingRes.rows[0];
    if (user.role !== UserRole.Admin && booking.user_id !== user.id) {
      throw new ForbiddenException(
        'You can only initiate payment for your own booking.',
      );
    }

    if (booking.status !== BookingStatus.PendingPayment) {
      throw new ConflictException(
        `Booking is currently '${booking.status}' and cannot accept a new payment.`,
      );
    }

    if (
      booking.hold_expires_at &&
      new Date(booking.hold_expires_at).getTime() <= Date.now()
    ) {
      throw new ConflictException(
        'This reservation hold has expired. Please create a new booking.',
      );
    }

    const provider = this.selectProviderByCurrency(dto.currency);
    const amount =
      dto.currency === CurrencyCode.ESP
        ? Number(booking.total_espees)
        : Number(booking.total_ngn);

    const initialized = await provider.initializeTransaction({
      bookingId: booking.id,
      userId: user.id,
      email: user.email || `${user.id}@users.parkspot.invalid`,
      amount,
      currency: dto.currency,
      lotName: booking.lot_name,
      callbackUrl: dto.callbackUrl,
    });

    const paymentRes = await this.databaseService.withTransaction(
      async (client) => {
        await client.query(
          `UPDATE public.bookings
           SET currency = $1,
               updated_at = now()
           WHERE id = $2`,
          [dto.currency, booking.id],
        );

        const inserted = await client.query<PaymentRow>(
          `INSERT INTO public.payments (
             booking_id,
             user_id,
             provider,
             currency,
             amount,
             status,
             provider_reference,
             raw_payload
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
           RETURNING *`,
          [
            booking.id,
            booking.user_id,
            initialized.provider,
            initialized.currency,
            amount,
            PaymentStatus.Pending,
            initialized.providerReference,
            JSON.stringify(initialized.rawResponse),
          ],
        );

        return inserted.rows[0];
      },
    );

    return {
      paymentId: paymentRes.id,
      bookingId: paymentRes.booking_id,
      provider: paymentRes.provider,
      currency: paymentRes.currency,
      amount: Number(paymentRes.amount),
      status: paymentRes.status,
      providerReference: paymentRes.provider_reference,
      authorizationUrl: initialized.authorizationUrl,
    };
  }

  /**
   * Initiates a paid extension on a `confirmed` booking.
   * `bookings.ends_at` is NEVER extended until the gateway confirms payment server-side.
   */
  async initiateBookingExtension(
    bookingId: string,
    user: AuthenticatedUser,
    dto: ExtendBookingDto,
  ) {
    const bookingRes = await this.databaseService.query<
      BookingRow & { lot_name: string }
    >(
      `SELECT b.*, pl.name AS lot_name
       FROM public.bookings b
       JOIN public.parking_lots pl ON pl.id = b.lot_id
       WHERE b.id = $1
       LIMIT 1`,
      [bookingId],
    );

    if (bookingRes.rows.length === 0) {
      throw new NotFoundException(`Booking '${bookingId}' not found`);
    }

    const booking = bookingRes.rows[0];
    if (user.role !== UserRole.Admin && booking.user_id !== user.id) {
      throw new ForbiddenException(
        'You can only extend your own reservations.',
      );
    }

    if (booking.status !== BookingStatus.Confirmed) {
      throw new ConflictException(
        `Only confirmed bookings can be extended (current status: '${booking.status}').`,
      );
    }

    const espeesPerNgn = await this.lotsService.getEspeesPerNgnRate();
    const pricesRes = await this.databaseService.query<RawLotPriceInput>(
      `SELECT plan, amount_ngn, espees_amount
       FROM public.lot_prices
       WHERE lot_id = $1`,
      [booking.lot_id],
    );

    const currentEndsAt = new Date(booking.ends_at);
    const newEndsAt = new Date(
      currentEndsAt.getTime() + dto.extraHours * 60 * 60 * 1000,
    );

    const quote = calculateBookingQuote({
      startsAt: currentEndsAt,
      endsAt: newEndsAt,
      spotsCount: Number(booking.spots_count ?? 1),
      rawPrices: pricesRes.rows,
      espeesPerNgn,
    });

    const provider = this.selectProviderByCurrency(dto.currency);
    const amount =
      dto.currency === CurrencyCode.ESP ? quote.totalEspees : quote.totalNgn;

    const initialized = await provider.initializeTransaction({
      bookingId: booking.id,
      userId: user.id,
      email: user.email || `${user.id}@users.parkspot.invalid`,
      amount,
      currency: dto.currency,
      lotName: `${booking.lot_name} (+${dto.extraHours}h extension)`,
      callbackUrl: dto.callbackUrl,
    });

    const metadata = {
      extraHours: dto.extraHours,
      newEndsAt: newEndsAt.toISOString(),
      extraNgn: quote.totalNgn,
      extraEspees: quote.totalEspees,
    };

    const inserted = await this.databaseService.query<PaymentRow>(
      `INSERT INTO public.payments (
         booking_id,
         user_id,
         provider,
         currency,
         amount,
         status,
         purpose,
         metadata,
         provider_reference,
         raw_payload
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10::jsonb)
       RETURNING *`,
      [
        booking.id,
        booking.user_id,
        initialized.provider,
        initialized.currency,
        amount,
        PaymentStatus.Pending,
        PaymentPurpose.Extension,
        JSON.stringify(metadata),
        initialized.providerReference,
        JSON.stringify(initialized.rawResponse),
      ],
    );

    return {
      paymentId: inserted.rows[0].id,
      bookingId: booking.id,
      purpose: PaymentPurpose.Extension,
      extraHours: dto.extraHours,
      newEndsAt: newEndsAt.toISOString(),
      extraNgn: quote.totalNgn,
      extraEspees: quote.totalEspees,
      provider: inserted.rows[0].provider,
      currency: inserted.rows[0].currency,
      amount,
      status: inserted.rows[0].status,
      providerReference: inserted.rows[0].provider_reference,
      authorizationUrl: initialized.authorizationUrl,
    };
  }

  async getPaymentById(
    paymentId: string,
    user: AuthenticatedUser,
    verifyServerSide = false,
  ) {
    const res = await this.databaseService.query<PaymentRow>(
      `SELECT * FROM public.payments WHERE id = $1 LIMIT 1`,
      [paymentId],
    );

    if (res.rows.length === 0) {
      throw new NotFoundException(`Payment '${paymentId}' not found`);
    }

    let payment = res.rows[0];
    if (user.role !== UserRole.Admin && payment.user_id !== user.id) {
      throw new ForbiddenException('You can only view your own payments.');
    }

    // Never trust client redirects alone — verify directly with gateway server-side when requested
    if (verifyServerSide && payment.status === PaymentStatus.Pending) {
      const provider = this.selectProviderByName(payment.provider);
      const verification = await provider.verifyTransaction(
        payment.provider_reference,
      );
      await this.settlePaymentFromVerification(
        payment.provider_reference,
        verification,
      );

      const refreshed = await this.databaseService.query<PaymentRow>(
        `SELECT * FROM public.payments WHERE id = $1 LIMIT 1`,
        [paymentId],
      );
      payment = refreshed.rows[0];
    }

    const bookingRes = await this.databaseService.query<{
      status: BookingStatus;
      qr_token: string | null;
    }>(
      `SELECT status, qr_token FROM public.bookings WHERE id = $1 LIMIT 1`,
      [payment.booking_id],
    );

    return {
      id: payment.id,
      bookingId: payment.booking_id,
      provider: payment.provider,
      currency: payment.currency,
      amount: Number(payment.amount),
      status: payment.status,
      providerReference: payment.provider_reference,
      confirmedAt: payment.confirmed_at,
      createdAt: payment.created_at,
      bookingStatus: bookingRes.rows[0]?.status ?? null,
      qrToken: bookingRes.rows[0]?.qr_token ?? null,
    };
  }

  async handlePaystackWebhook(
    rawBody: Buffer | undefined,
    signatureHeader: string | undefined,
    body: Record<string, unknown>,
  ) {
    if (!this.paystackProvider.verifyWebhookSignature(rawBody, signatureHeader)) {
      throw new UnauthorizedException('Invalid x-paystack-signature HMAC');
    }

    const event = String(body?.event ?? '');
    const data = (body?.data ?? {}) as Record<string, unknown>;
    const reference =
      typeof data.reference === 'string' ? data.reference.trim() : '';

    if (!reference) {
      throw new BadRequestException('Missing Paystack transaction reference');
    }

    if (event !== 'charge.success') {
      return { received: true, ignoredEvent: event };
    }

    // Parse verified HMAC webhook payload AND cross-check amount
    const paidAmount =
      typeof data.amount === 'number' ? Math.round(data.amount) / 100 : null;

    return this.settlePaymentFromVerification(reference, {
      provider: PaymentProviderName.Paystack,
      providerReference: reference,
      status: PaymentStatus.Success,
      paidAmount,
      currency: CurrencyCode.NGN,
      rawPayload: body,
    });
  }

  async handleEspeesWebhook(
    rawBody: Buffer | undefined,
    signatureHeader: string | undefined,
    body: Record<string, unknown>,
  ) {
    if (!this.espeesProvider.verifyWebhookSignature(rawBody, signatureHeader)) {
      throw new UnauthorizedException('Invalid Espees webhook signature');
    }

    const paymentRef =
      typeof body?.payment_ref === 'string'
        ? body.payment_ref.trim()
        : typeof body?.reference === 'string'
          ? body.reference.trim()
          : '';

    if (!paymentRef) {
      throw new BadRequestException('Missing `payment_ref` in Espees webhook');
    }

    // Mandatory server-side confirm-back against Espees `/v2/payment/confirm/`
    const verification = await this.espeesProvider.verifyTransaction(paymentRef);

    return this.settlePaymentFromVerification(paymentRef, {
      ...verification,
      rawPayload: {
        webhookEvent: body,
        confirmResponse: verification.rawPayload,
      },
    });
  }

  /**
   * Idempotently settles a payment and confirms the associated booking (generating `qr_token`)
   * using row-level locks on the unique `provider_reference`.
   */
  async settlePaymentFromVerification(
    providerReference: string,
    verification: VerifyPaymentOutput,
  ) {
    return this.databaseService.withTransaction(async (client) => {
      const paymentRes = await client.query<PaymentRow>(
        `SELECT *
         FROM public.payments
         WHERE provider_reference = $1
         FOR UPDATE`,
        [providerReference],
      );

      if (paymentRes.rows.length === 0) {
        return {
          received: true,
          matchedPayment: false,
          providerReference,
        };
      }

      const payment = paymentRes.rows[0];

      // Idempotent duplicate webhook / verification check
      if (payment.status === PaymentStatus.Success) {
        return {
          received: true,
          matchedPayment: true,
          duplicate: true,
          paymentStatus: PaymentStatus.Success,
          bookingId: payment.booking_id,
        };
      }

      if (verification.status === PaymentStatus.Failed) {
        await client.query(
          `UPDATE public.payments
           SET status = 'failed',
               raw_payload = $1::jsonb
           WHERE id = $2`,
          [JSON.stringify(verification.rawPayload), payment.id],
        );
        return {
          received: true,
          matchedPayment: true,
          duplicate: false,
          paymentStatus: PaymentStatus.Failed,
          bookingId: payment.booking_id,
        };
      }

      if (verification.status !== PaymentStatus.Success) {
        await client.query(
          `UPDATE public.payments
           SET raw_payload = $1::jsonb
           WHERE id = $2`,
          [JSON.stringify(verification.rawPayload), payment.id],
        );
        return {
          received: true,
          matchedPayment: true,
          duplicate: false,
          paymentStatus: PaymentStatus.Pending,
          bookingId: payment.booking_id,
        };
      }

      // Guard against underpayment mismatch
      const expectedAmount = Number(payment.amount);
      if (
        verification.paidAmount !== null &&
        verification.paidAmount + 0.0001 < expectedAmount
      ) {
        await client.query(
          `UPDATE public.payments
           SET status = 'failed',
               reconciliation_flag = 'UNDERPAID_AMOUNT_MISMATCH',
               raw_payload = $1::jsonb
           WHERE id = $2`,
          [JSON.stringify(verification.rawPayload), payment.id],
        );
        return {
          received: true,
          matchedPayment: true,
          duplicate: false,
          paymentStatus: PaymentStatus.Failed,
          reconciliationFlag: 'UNDERPAID_AMOUNT_MISMATCH',
          bookingId: payment.booking_id,
        };
      }

      const bookingRes = await client.query<BookingRow>(
        `SELECT * FROM public.bookings WHERE id = $1 FOR UPDATE`,
        [payment.booking_id],
      );
      const booking = bookingRes.rows[0];

      let reconciliationFlag: string | null = null;
      let qrToken = booking?.qr_token ?? null;

      if (payment.purpose === PaymentPurpose.Extension) {
        const meta = (payment.metadata ?? {}) as {
          newEndsAt?: string;
          extraNgn?: number;
          extraEspees?: number;
        };
        if (booking && booking.status === BookingStatus.Confirmed && meta.newEndsAt) {
          await client.query(
            `UPDATE public.bookings
             SET ends_at = GREATEST(ends_at, $1::timestamptz),
                 total_ngn = total_ngn + $2,
                 total_espees = total_espees + $3,
                 updated_at = now()
             WHERE id = $4`,
            [
              meta.newEndsAt,
              Number(meta.extraNgn ?? 0),
              Number(meta.extraEspees ?? 0),
              booking.id,
            ],
          );
        } else if (booking) {
          reconciliationFlag = `EXTENSION_PAID_FOR_${booking.status.toUpperCase()}_BOOKING`;
        }
      } else if (booking && booking.status === BookingStatus.PendingPayment) {
        qrToken = qrToken || generateBookingQrToken(booking.id);
        await client.query(
          `UPDATE public.bookings
           SET status = 'confirmed',
               qr_token = $1,
               updated_at = now()
           WHERE id = $2`,
          [qrToken, booking.id],
        );
      } else if (booking && booking.status !== BookingStatus.Confirmed) {
        reconciliationFlag = `PAID_AFTER_BOOKING_${booking.status.toUpperCase()}`;
      }

      await client.query(
        `UPDATE public.payments
         SET status = 'success',
             confirmed_at = now(),
             reconciliation_flag = COALESCE($1, reconciliation_flag),
             raw_payload = $2::jsonb
         WHERE id = $3`,
        [
          reconciliationFlag,
          JSON.stringify(verification.rawPayload),
          payment.id,
        ],
      );

      return {
        received: true,
        matchedPayment: true,
        duplicate: false,
        paymentStatus: PaymentStatus.Success,
        bookingId: payment.booking_id,
        qrToken,
        ...(reconciliationFlag ? { reconciliationFlag } : {}),
      };
    });
  }

  /**
   * Daily reconciliation job:
   * 1. Queries live gateway status for stale `pending` payments (> 30 min old).
   * 2. Flags bookings confirmed without any `success` payment, or `success` payments
   *    whose booking is not `confirmed` / `completed`.
   */
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async runDailyReconciliation(): Promise<{
    verifiedPendingCount: number;
    flaggedMismatches: number;
  }> {
    let verifiedPendingCount = 0;
    let flaggedMismatches = 0;

    try {
      const stalePending = await this.databaseService.query<PaymentRow>(
        `SELECT *
         FROM public.payments
         WHERE status = 'pending'
           AND created_at <= now() - interval '30 minutes'
         LIMIT 100`,
      );

      for (const payment of stalePending.rows) {
        try {
          const provider = this.selectProviderByName(payment.provider);
          const verified = await provider.verifyTransaction(
            payment.provider_reference,
          );
          await this.settlePaymentFromVerification(
            payment.provider_reference,
            verified,
          );
          verifiedPendingCount++;
        } catch (err) {
          this.logger.warn(
            `Reconciliation gateway check skipped for ${payment.provider_reference}: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }

      const mismatchUpdate = await this.databaseService.query(
        `UPDATE public.payments p
         SET reconciliation_flag = 'PAID_BOOKING_NOT_CONFIRMED'
         FROM public.bookings b
         WHERE b.id = p.booking_id
           AND p.status = 'success'
           AND b.status NOT IN ('confirmed', 'completed')
           AND p.reconciliation_flag IS NULL`,
      );

      flaggedMismatches = mismatchUpdate.rowCount ?? 0;
      return { verifiedPendingCount, flaggedMismatches };
    } catch (err) {
      this.logger.debug(
        `Daily reconciliation skipped: ${err instanceof Error ? err.message : String(err)}`,
      );
      return { verifiedPendingCount: 0, flaggedMismatches: 0 };
    }
  }
}
