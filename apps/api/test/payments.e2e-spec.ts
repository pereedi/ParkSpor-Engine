import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { createHmac } from 'crypto';
import * as jwt from 'jsonwebtoken';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { DatabaseService } from '../src/database/database.service';
import {
  BookingRow,
  BookingStatus,
  CurrencyCode,
  LotStatus,
  PaymentProviderName,
  PaymentRow,
  PaymentStatus,
  UserRole,
} from '../src/database/database.types';
import {
  ESPEES_PAYMENT_PROVIDER,
  PaymentProvider,
  PAYSTACK_PAYMENT_PROVIDER,
} from '../src/payments/providers/payment.provider';

describe('ParkSpot Stage 6 Reservations, Checkout & Webhooks (e2e)', () => {
  let app: INestApplication;
  const jwtSecret = 'e2e-stage6-jwt-secret-with-32-plus-characters';
  const paystackSecret = 'sk_test_stage6_webhook_secret';

  const driverId = '00000000-0000-4000-8000-000000000004';
  const lotId = '10000000-0000-4000-8000-000000000001';
  const levelId = '30000000-0000-4000-8000-000000000001';

  let spotsFree = 20;
  const bookings = new Map<string, BookingRow>();
  const paymentsById = new Map<string, PaymentRow>();
  const paymentsByRef = new Map<string, PaymentRow>();
  let bookingSeq = 1;
  let paymentSeq = 1;

  const handleSql = (sql: string, params: unknown[] = []) => {
    if (sql.includes('FROM public.profiles')) {
      return Promise.resolve({
        rows: [
          {
            id: driverId,
            display_name: 'Tunde Driver',
            phone: '+2348000000004',
            role: UserRole.Driver,
            preferred_currency: CurrencyCode.NGN,
            created_at: '2026-12-02T12:00:00.000Z',
            updated_at: '2026-12-02T12:00:00.000Z',
          },
        ],
      });
    }
    if (sql.includes('FROM public.app_settings')) {
      return Promise.resolve({ rows: [{ value: '0.001' }] });
    }
    if (sql.includes('FROM public.lot_prices')) {
      return Promise.resolve({
        rows: [
          { plan: 'hourly', amount_ngn: 1500, espees_amount: 1.4 },
          { plan: 'daily', amount_ngn: 8000, espees_amount: null },
        ],
      });
    }
    if (
      sql.includes('SELECT b.*, pl.name AS lot_name') &&
      sql.includes('FROM public.bookings b')
    ) {
      const b = bookings.get(String(params[0]));
      return Promise.resolve({
        rows: b ? [{ ...b, lot_name: 'Adeola Odeku Plaza' }] : [],
      });
    }
    if (sql.includes('FROM public.bookings b') && sql.includes('WHERE b.user_id = $1')) {
      const list = Array.from(bookings.values())
        .filter((b) => b.user_id === params[0])
        .map((b) => ({
          ...b,
          lot_name: 'Adeola Odeku Plaza',
          lot_address: '42 Adeola Odeku St',
          level_name: 'Level 1',
        }));
      return Promise.resolve({ rows: list });
    }
    if (
      sql.trim().startsWith('SELECT') &&
      sql.includes('FROM public.parking_lots')
    ) {
      return Promise.resolve({
        rows: [
          {
            id: lotId,
            name: 'Adeola Odeku Plaza',
            status: LotStatus.Active,
            capacity: 100,
            spots_free: spotsFree,
          },
        ],
      });
    }
    if (
      sql.trim().startsWith('SELECT') &&
      sql.includes('FROM public.lot_levels')
    ) {
      return Promise.resolve({
        rows: [
          {
            id: levelId,
            name: 'Level 1',
            spots_free: spotsFree,
          },
        ],
      });
    }
    if (sql.includes('UPDATE public.lot_levels') && sql.includes('spots_free -')) {
      spotsFree -= Number(params[0]);
      return Promise.resolve({ rows: [] });
    }
    if (sql.includes('UPDATE public.lot_levels') && sql.includes('spots_free +')) {
      spotsFree += Number(params[0]);
      return Promise.resolve({ rows: [] });
    }
    if (sql.includes('INSERT INTO public.bookings')) {
      const id = `40000000-0000-4000-8000-00000000000${bookingSeq++}`;
      const row: BookingRow = {
        id,
        user_id: String(params[0]),
        lot_id: String(params[1]),
        level_id: (params[2] as string | null) ?? null,
        spots_count: Number(params[3]),
        currency: params[4] as CurrencyCode,
        starts_at: String(params[5]),
        ends_at: String(params[6]),
        status: params[7] as BookingStatus,
        qr_token: null,
        hold_expires_at: String(params[8]),
        total_ngn: String(params[9]),
        total_espees: String(params[10]),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      bookings.set(id, row);
      return Promise.resolve({ rows: [row] });
    }
    if (sql.includes('SELECT * FROM public.bookings WHERE id = $1')) {
      const row = bookings.get(String(params[0]));
      return Promise.resolve({ rows: row ? [row] : [] });
    }
    if (sql.includes('SELECT status, qr_token FROM public.bookings')) {
      const row = bookings.get(String(params[0]));
      return Promise.resolve({
        rows: row ? [{ status: row.status, qr_token: row.qr_token }] : [],
      });
    }
    if (
      sql.includes('UPDATE public.bookings') &&
      sql.includes("SET status = 'confirmed'")
    ) {
      const row = bookings.get(String(params[1]))!;
      row.status = BookingStatus.Confirmed;
      row.qr_token = String(params[0]);
      return Promise.resolve({ rows: [row] });
    }
    if (
      sql.includes('UPDATE public.bookings') &&
      sql.includes('SET status = $1')
    ) {
      const row = bookings.get(String(params[1]))!;
      row.status = params[0] as BookingStatus;
      return Promise.resolve({ rows: [row] });
    }
    if (sql.includes('INSERT INTO public.payments')) {
      const id = `50000000-0000-4000-8000-00000000000${paymentSeq++}`;
      const row: PaymentRow = {
        id,
        booking_id: String(params[0]),
        user_id: String(params[1]),
        provider: params[2] as PaymentProviderName,
        currency: params[3] as CurrencyCode,
        amount: String(params[4]),
        status: params[5] as PaymentStatus,
        provider_reference: String(params[6]),
        raw_payload: JSON.parse(String(params[7])),
        reconciliation_flag: null,
        created_at: new Date().toISOString(),
        confirmed_at: null,
      };
      paymentsById.set(id, row);
      paymentsByRef.set(row.provider_reference, row);
      return Promise.resolve({ rows: [row] });
    }
    if (sql.includes('FROM public.payments') && sql.includes('provider_reference = $1')) {
      const row = paymentsByRef.get(String(params[0]));
      return Promise.resolve({ rows: row ? [row] : [] });
    }
    if (sql.includes('SELECT * FROM public.payments WHERE id = $1')) {
      const row = paymentsById.get(String(params[0]));
      return Promise.resolve({ rows: row ? [row] : [] });
    }
    if (
      sql.includes('UPDATE public.payments') &&
      sql.includes("SET status = 'success'")
    ) {
      const row = paymentsById.get(String(params[2]))!;
      row.status = PaymentStatus.Success;
      row.confirmed_at = new Date().toISOString();
      row.raw_payload = JSON.parse(String(params[1]));
      return Promise.resolve({ rows: [row] });
    }
    return Promise.resolve({ rows: [] });
  };

  const mockDb = {
    ping: jest.fn().mockResolvedValue({ connected: true, latencyMs: 1 }),
    query: jest.fn(handleSql),
    withTransaction: jest.fn((fn) => fn({ query: jest.fn(handleSql) })),
    onModuleDestroy: jest.fn(),
  };

  const mockPaystackProvider: PaymentProvider = {
    name: PaymentProviderName.Paystack,
    supportedCurrency: CurrencyCode.NGN,
    initializeTransaction: jest.fn(async (input) => ({
      provider: PaymentProviderName.Paystack,
      currency: CurrencyCode.NGN,
      providerReference: `psk_ref_${input.bookingId.slice(-4)}`,
      authorizationUrl: `https://checkout.paystack.com/psk_ref_${input.bookingId.slice(-4)}`,
      rawResponse: { status: true },
    })),
    verifyTransaction: jest.fn(async (ref) => ({
      provider: PaymentProviderName.Paystack,
      providerReference: ref,
      status: PaymentStatus.Success,
      paidAmount: 3000,
      currency: CurrencyCode.NGN,
      rawPayload: { verified: true },
    })),
    verifyWebhookSignature: jest.fn((rawBody, sig) => {
      if (!rawBody || !sig) return false;
      const expected = createHmac('sha512', paystackSecret)
        .update(rawBody)
        .digest('hex');
      return expected === sig;
    }),
  };

  const mockEspeesProvider: PaymentProvider = {
    name: PaymentProviderName.Espees,
    supportedCurrency: CurrencyCode.ESP,
    initializeTransaction: jest.fn(async (input) => ({
      provider: PaymentProviderName.Espees,
      currency: CurrencyCode.ESP,
      providerReference: `esp_ref_${input.bookingId.slice(-4)}`,
      authorizationUrl: `https://payment.espees.org/pay/esp_ref_${input.bookingId.slice(-4)}`,
      rawResponse: { statusCode: 200 },
    })),
    verifyTransaction: jest.fn(async (ref) => ({
      provider: PaymentProviderName.Espees,
      providerReference: ref,
      status: PaymentStatus.Success,
      paidAmount: 2.8,
      currency: CurrencyCode.ESP,
      rawPayload: { transaction_status: 'APPROVED', price: 2.8 },
    })),
    verifyWebhookSignature: jest.fn(() => true),
  };

  beforeAll(async () => {
    process.env.SUPABASE_JWT_SECRET = jwtSecret;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DatabaseService)
      .useValue(mockDb)
      .overrideProvider(PAYSTACK_PAYMENT_PROVIDER)
      .useValue(mockPaystackProvider)
      .overrideProvider(ESPEES_PAYMENT_PROVIDER)
      .useValue(mockEspeesProvider)
      .compile();

    app = moduleFixture.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /lots/:id/pricing returns dual-currency plans and reservation quote preview', async () => {
    const res = await request(app.getHttpServer())
      .get(
        `/lots/${lotId}/pricing?startsAt=2026-12-03T09:00:00.000Z&endsAt=2026-12-03T11:00:00.000Z&spotsCount=1`,
      )
      .expect(200);

    expect(res.body.plans).toHaveLength(2);
    expect(res.body.quote).toMatchObject({
      durationHours: 2,
      totalNgn: 3000,
      totalEspees: 2.8,
    });
  });

  it('runs complete Paystack NGN booking -> checkout -> HMAC webhook confirmation & duplicate webhook idempotency', async () => {
    const token = jwt.sign(
      { sub: driverId, email: 'tunde.driver@example.com' },
      jwtSecret,
      { algorithm: 'HS256' },
    );

    // 1. Create booking (holds 1 spot -> spotsFree drops 20 -> 19)
    const bookingRes = await request(app.getHttpServer())
      .post('/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({
        lotId,
        levelId,
        startsAt: '2026-12-03T09:00:00.000Z',
        endsAt: '2026-12-03T11:00:00.000Z',
        spotsCount: 1,
      })
      .expect(201);

    const bookingId = bookingRes.body.id;
    expect(bookingRes.body.status).toBe('pending_payment');
    expect(bookingRes.body.qrToken).toBeNull();
    expect(spotsFree).toBe(19);

    // 2. Initiate NGN payment
    const payRes = await request(app.getHttpServer())
      .post('/payments/initiate')
      .set('Authorization', `Bearer ${token}`)
      .send({
        bookingId,
        currency: 'NGN',
      })
      .expect(201);

    expect(payRes.body.provider).toBe('paystack');
    expect(payRes.body.authorizationUrl).toContain('checkout.paystack.com');
    const providerRef = payRes.body.providerReference;

    // 3. Invalid webhook signature MUST be rejected with 401
    const webhookPayload = {
      event: 'charge.success',
      data: {
        reference: providerRef,
        amount: 300000, // 3,000 NGN in kobo
      },
    };

    await request(app.getHttpServer())
      .post('/webhooks/paystack')
      .set('x-paystack-signature', 'invalid_hmac_signature')
      .send(webhookPayload)
      .expect(401);

    expect(bookings.get(bookingId)?.status).toBe('pending_payment');

    // 4. Valid HMAC signature confirms booking & generates qr_token
    const rawJson = JSON.stringify(webhookPayload);
    const validSig = createHmac('sha512', paystackSecret)
      .update(Buffer.from(rawJson, 'utf8'))
      .digest('hex');

    const okWebhook = await request(app.getHttpServer())
      .post('/webhooks/paystack')
      .set('Content-Type', 'application/json')
      .set('x-paystack-signature', validSig)
      .send(rawJson)
      .expect(200);

    expect(okWebhook.body.duplicate).toBe(false);
    expect(okWebhook.body.qrToken).toMatch(/^pk_qr_/);
    const issuedQr = okWebhook.body.qrToken;

    // 5. Duplicate webhook event returns 200 duplicate=true without altering qr_token
    const dupWebhook = await request(app.getHttpServer())
      .post('/webhooks/paystack')
      .set('Content-Type', 'application/json')
      .set('x-paystack-signature', validSig)
      .send(rawJson)
      .expect(200);

    expect(dupWebhook.body.duplicate).toBe(true);
    expect(bookings.get(bookingId)?.qr_token).toBe(issuedQr);
  });

  it('supports Espees ESP checkout, server-side webhook confirm, GET /bookings/me, and POST /bookings/:id/cancel', async () => {
    const token = jwt.sign(
      { sub: driverId, email: 'tunde.driver@example.com' },
      jwtSecret,
      { algorithm: 'HS256' },
    );

    const bookingRes = await request(app.getHttpServer())
      .post('/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({
        lotId,
        levelId,
        startsAt: '2026-12-04T09:00:00.000Z',
        endsAt: '2026-12-04T11:00:00.000Z',
        spotsCount: 1,
        currency: 'ESP',
      })
      .expect(201);

    const bookingId = bookingRes.body.id;
    expect(spotsFree).toBe(18);

    const initEsp = await request(app.getHttpServer())
      .post('/payments/initiate')
      .set('Authorization', `Bearer ${token}`)
      .send({
        bookingId,
        currency: 'ESP',
      })
      .expect(201);

    expect(initEsp.body.provider).toBe('espees');
    expect(initEsp.body.amount).toBe(2.8);
    expect(initEsp.body.authorizationUrl).toContain('payment.espees.org/pay/');

    // Espees webhook triggers server-side verifyTransaction
    const espHook = await request(app.getHttpServer())
      .post('/webhooks/espees')
      .send({ payment_ref: initEsp.body.providerReference })
      .expect(200);

    expect(espHook.body.paymentStatus).toBe('success');
    expect(espHook.body.qrToken).toMatch(/^pk_qr_/);

    // GET /payments/:id returns confirmed status + qrToken
    const getPay = await request(app.getHttpServer())
      .get(`/payments/${initEsp.body.paymentId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(getPay.body.status).toBe('success');
    expect(getPay.body.bookingStatus).toBe('confirmed');

    // GET /bookings/me lists both bookings
    const myBookings = await request(app.getHttpServer())
      .get('/bookings/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(myBookings.body).toHaveLength(2);

    // Cancel booking -> releases spot back (18 -> 19)
    const cancelled = await request(app.getHttpServer())
      .post(`/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(cancelled.body.status).toBe('cancelled');
    expect(spotsFree).toBe(19);
  });
});
