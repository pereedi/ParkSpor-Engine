import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as jwt from 'jsonwebtoken';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { DatabaseService } from '../src/database/database.service';
import {
  BookingStatus,
  CurrencyCode,
  LotStatus,
  PaymentProviderName,
  PaymentStatus,
  UserRole,
} from '../src/database/database.types';
import {
  ESPEES_PAYMENT_PROVIDER,
  PaymentProvider,
  PAYSTACK_PAYMENT_PROVIDER,
} from '../src/payments/providers/payment.provider';
import {
  ROUTING_PROVIDER,
  RoutingProvider,
} from '../src/routing/routing.provider';

describe('ParkSpot Stage 10 End-to-End Verification Suite', () => {
  let app: INestApplication;
  const jwtSecret = 'stage10-e2e-jwt-secret-with-32-plus-characters';
  const driverId = '00000000-0000-4000-8000-000000000004';

  const capturedSpatialParams: unknown[][] = [];
  let bookingStatus: BookingStatus = BookingStatus.PendingPayment;
  let bookingQrToken: string | null = null;
  let paymentStatus: PaymentStatus = PaymentStatus.Pending;

  // 6 active lots to verify top-5 external routing cap + #6 approximate fallback
  const sixActiveLots = Array.from({ length: 6 }, (_, i) => ({
    id: `10000000-0000-4000-8000-00000000000${i + 1}`,
    name: `Lagos Lot ${i + 1}`,
    type: i % 2 === 0 ? 'garage' : 'lot',
    entrance_lng: 3.4219 + i * 0.002,
    entrance_lat: 6.4281 + i * 0.002,
    area_geojson: null,
    capacity: 100,
    effective_spots_free: i === 5 ? 0 : i === 4 ? 15 : 65,
    recent_full_reports: 0,
    address: `${i + 1} Victoria Island`,
    city: 'Lagos',
    state: 'Lagos',
    country_code: 'NG',
    timezone: 'Africa/Lagos',
    open_time: '06:00:00',
    close_time: '23:00:00',
    features: {},
    photos: [],
    straight_line_meters: 100 + i * 120,
    prices: [{ plan: 'hourly', amount_ngn: 1000 + i * 200, espees_amount: null }],
  }));

  const handleSql = (sql: string, params: unknown[] = []) => {
    if (sql.includes('FROM public.profiles')) {
      return Promise.resolve({
        rows: [
          {
            id: driverId,
            display_name: 'Stage 10 Driver',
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
    if (sql.includes('ST_DWithin') && sql.includes('FROM public.parking_lots pl')) {
      capturedSpatialParams.push(params);
      return Promise.resolve({ rows: sixActiveLots });
    }
    if (sql.includes('SELECT * FROM public.payments WHERE id = $1')) {
      return Promise.resolve({
        rows: [
          {
            id: '50000000-0000-4000-8000-000000000099',
            booking_id: '40000000-0000-4000-8000-000000000099',
            user_id: driverId,
            provider: PaymentProviderName.Espees,
            currency: CurrencyCode.ESP,
            amount: '2.0000',
            status: paymentStatus,
            provider_reference: 'esp_redirect_test_ref',
            raw_payload: {},
            reconciliation_flag: null,
            created_at: '2026-12-02T15:00:00.000Z',
            confirmed_at:
              paymentStatus === PaymentStatus.Success
                ? '2026-12-02T15:01:00.000Z'
                : null,
          },
        ],
      });
    }
    if (sql.includes('FROM public.payments') && sql.includes('provider_reference = $1')) {
      return Promise.resolve({
        rows: [
          {
            id: '50000000-0000-4000-8000-000000000099',
            booking_id: '40000000-0000-4000-8000-000000000099',
            user_id: driverId,
            provider: PaymentProviderName.Espees,
            currency: CurrencyCode.ESP,
            amount: '2.0000',
            status: paymentStatus,
            provider_reference: 'esp_redirect_test_ref',
          },
        ],
      });
    }
    if (sql.includes('SELECT * FROM public.bookings WHERE id = $1')) {
      return Promise.resolve({
        rows: [
          {
            id: '40000000-0000-4000-8000-000000000099',
            user_id: driverId,
            lot_id: sixActiveLots[0].id,
            status: bookingStatus,
            qr_token: bookingQrToken,
          },
        ],
      });
    }
    if (sql.includes('SELECT status, qr_token FROM public.bookings')) {
      return Promise.resolve({
        rows: [{ status: bookingStatus, qr_token: bookingQrToken }],
      });
    }
    if (
      sql.includes('UPDATE public.bookings') &&
      sql.includes("SET status = 'confirmed'")
    ) {
      bookingStatus = BookingStatus.Confirmed;
      bookingQrToken = String(params[0]);
      return Promise.resolve({ rows: [] });
    }
    if (
      sql.includes('UPDATE public.payments') &&
      sql.includes("SET status = 'success'")
    ) {
      paymentStatus = PaymentStatus.Success;
      return Promise.resolve({ rows: [] });
    }
    if (sql.includes('FROM public.parking_lots')) {
      return Promise.resolve({
        rows: [{ id: sixActiveLots[0].id, status: LotStatus.Active }],
      });
    }
    return Promise.resolve({ rows: [] });
  };

  const mockRouting: RoutingProvider = {
    name: 'ors-mock',
    getWalkingRoute: jest.fn().mockResolvedValue({
      distanceMeters: 210,
      durationSeconds: 158,
      isApproximate: false,
      provider: 'ors-mock',
    }),
  };

  const mockEspees: PaymentProvider = {
    name: PaymentProviderName.Espees,
    supportedCurrency: CurrencyCode.ESP,
    initializeTransaction: jest.fn(),
    verifyTransaction: jest.fn().mockResolvedValue({
      provider: PaymentProviderName.Espees,
      providerReference: 'esp_redirect_test_ref',
      status: PaymentStatus.Success,
      paidAmount: 2.0,
      currency: CurrencyCode.ESP,
      rawPayload: { transaction_status: 'APPROVED', price: 2.0 },
    }),
    verifyWebhookSignature: jest.fn(() => true),
  };

  beforeAll(async () => {
    process.env.SUPABASE_JWT_SECRET = jwtSecret;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DatabaseService)
      .useValue({
        ping: jest.fn().mockResolvedValue({ connected: true }),
        query: jest.fn(handleSql),
        withTransaction: jest.fn((fn) => fn({ query: jest.fn(handleSql) })),
        onModuleDestroy: jest.fn(),
      })
      .overrideProvider(ROUTING_PROVIDER)
      .useValue(mockRouting)
      .overrideProvider(ESPEES_PAYMENT_PROVIDER)
      .useValue(mockEspees)
      .overrideProvider(PAYSTACK_PAYMENT_PROVIDER)
      .useValue(mockEspees)
      .compile();

    app = moduleFixture.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('verifies PostGIS (longitude, latitude) parameter order, top-5 routing cap, and availability statuses on GET /lots/nearest', async () => {
    const res = await request(app.getHttpServer())
      .get('/lots/nearest?lat=6.4281&lng=3.4219&radius=4000&limit=10')
      .expect(200);

    // $1 MUST be longitude (3.4219) and $2 MUST be latitude (6.4281)
    expect(capturedSpatialParams[0]).toEqual([3.4219, 6.4281, 4000, 10]);

    expect(res.body.items).toHaveLength(6);
    expect(mockRouting.getWalkingRoute).toHaveBeenCalledTimes(5);

    // Top 5 routed accurately; #6 uses approximate straight-line fallback
    expect(res.body.items[0].walking.isApproximate).toBe(false);
    expect(res.body.items[5].walking.isApproximate).toBe(true);

    // Availability statuses: #1 available (65/100), #5 filling_up (15/100), #6 full (0/100)
    expect(res.body.items[0].availabilityStatus).toBe('available');
    expect(res.body.items[4].availabilityStatus).toBe('filling_up');
    expect(res.body.items[5].availabilityStatus).toBe('full');
  });

  it('never confirms a booking on plain GET /payments/:id; confirms only after server-side gateway verification (?verify=true)', async () => {
    const token = jwt.sign({ sub: driverId }, jwtSecret, {
      algorithm: 'HS256',
    });

    // Without server-side verification -> remains pending_payment, qrToken null
    const beforeVerify = await request(app.getHttpServer())
      .get('/payments/50000000-0000-4000-8000-000000000099')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(beforeVerify.body.status).toBe('pending');
    expect(beforeVerify.body.bookingStatus).toBe('pending_payment');
    expect(beforeVerify.body.qrToken).toBeNull();
    expect(mockEspees.verifyTransaction).not.toHaveBeenCalled();

    // With ?verify=true -> server queries Espees /v2/payment/confirm/ and confirms booking
    const afterVerify = await request(app.getHttpServer())
      .get('/payments/50000000-0000-4000-8000-000000000099?verify=true')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(mockEspees.verifyTransaction).toHaveBeenCalledWith(
      'esp_redirect_test_ref',
    );
    expect(afterVerify.body.status).toBe('success');
    expect(afterVerify.body.bookingStatus).toBe('confirmed');
    expect(afterVerify.body.qrToken).toMatch(/^pk_qr_/);
  });
});
