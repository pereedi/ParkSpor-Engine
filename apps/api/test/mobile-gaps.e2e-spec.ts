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
  VehicleRow,
  VehicleType,
} from '../src/database/database.types';
import {
  ESPEES_PAYMENT_PROVIDER,
  PaymentProvider,
  PAYSTACK_PAYMENT_PROVIDER,
} from '../src/payments/providers/payment.provider';

describe('ParkSpot Mobile Backend Gaps (e2e)', () => {
  let app: INestApplication;
  const jwtSecret = 'mobile-gaps-e2e-jwt-secret-with-32-plus-characters';
  const driverId = '00000000-0000-4000-8000-000000000004';
  const lotId = '10000000-0000-4000-8000-000000000001';
  const bookingId = '40000000-0000-4000-8000-000000000055';
  const vehicleId = '60000000-0000-4000-8000-000000000001';

  const vehicles = new Map<string, VehicleRow>();
  let bookingStatus: BookingStatus = BookingStatus.Confirmed;
  let capturedNearestSql = '';

  const handleSql = (sql: string, params: unknown[] = []) => {
    if (sql.includes('FROM public.profiles')) {
      return Promise.resolve({
        rows: [
          {
            id: driverId,
            display_name: 'Mobile Driver',
            phone: '+2348000000004',
            role: UserRole.Driver,
            preferred_currency: CurrencyCode.NGN,
            created_at: '2026-12-09T12:00:00.000Z',
            updated_at: '2026-12-09T12:00:00.000Z',
          },
        ],
      });
    }
    if (sql.includes('FROM public.app_settings')) {
      return Promise.resolve({ rows: [{ value: '0.001' }] });
    }
    if (sql.includes('COUNT(*)::int AS count FROM public.vehicles')) {
      return Promise.resolve({ rows: [{ count: vehicles.size }] });
    }
    if (sql.includes('INSERT INTO public.vehicles')) {
      const row: VehicleRow = {
        id: vehicleId,
        user_id: String(params[0]),
        nickname: String(params[1]),
        plate_number: String(params[2]),
        vehicle_type: params[3] as VehicleType,
        is_default: Boolean(params[4]),
        created_at: '2026-12-09T12:00:00.000Z',
        updated_at: '2026-12-09T12:00:00.000Z',
      };
      vehicles.set(row.id, row);
      return Promise.resolve({ rows: [row] });
    }
    if (sql.includes('FROM public.vehicles') && sql.includes('WHERE user_id = $1')) {
      return Promise.resolve({ rows: Array.from(vehicles.values()) });
    }
    if (sql.includes('FROM public.vehicles') && sql.includes('WHERE id = $1')) {
      const row = vehicles.get(String(params[0]));
      return Promise.resolve({ rows: row ? [row] : [] });
    }
    if (sql.includes('UPDATE public.vehicles') && sql.includes('WHERE id = $1')) {
      const row = vehicles.get(String(params[0]))!;
      if (params[1]) row.nickname = String(params[1]);
      return Promise.resolve({ rows: [row] });
    }
    if (sql.includes('DELETE FROM public.vehicles')) {
      vehicles.delete(String(params[0]));
      return Promise.resolve({ rows: [] });
    }
    if (sql.includes('FROM public.lot_bays lb')) {
      return Promise.resolve({
        rows: [
          {
            id: '70000000-0000-4000-8000-000000000001',
            lot_id: lotId,
            level_id: '30000000-0000-4000-8000-000000000001',
            level_name: 'Level 1 (Ground)',
            label: 'EV-01',
            is_ev: true,
            ev_power_kw: 150,
            status: 'available',
            updated_at: '2026-12-09T12:00:00.000Z',
          },
        ],
      });
    }
    if (sql.includes('ST_DWithin') && sql.includes('FROM public.parking_lots pl')) {
      capturedNearestSql = sql;
      return Promise.resolve({ rows: [] });
    }
    if (sql.includes('FROM public.parking_lots')) {
      return Promise.resolve({
        rows: [
          {
            id: lotId,
            name: 'Adeola Odeku Plaza',
            status: LotStatus.Active,
            entrance_lng: 3.4219,
            entrance_lat: 6.4281,
          },
        ],
      });
    }
    if (sql.includes('FROM public.lot_prices')) {
      return Promise.resolve({
        rows: [{ plan: 'hourly', amount_ngn: '1500', espees_amount: '1.4' }],
      });
    }
    if (sql.includes('SELECT b.*, pl.name AS lot_name')) {
      return Promise.resolve({
        rows: [
          {
            id: bookingId,
            user_id: driverId,
            lot_id: lotId,
            lot_name: 'Adeola Odeku Plaza',
            level_id: null,
            bay_id: null,
            spots_count: 1,
            currency: CurrencyCode.NGN,
            starts_at: '2026-12-09T12:00:00.000Z',
            ends_at: '2026-12-09T14:00:00.000Z',
            status: bookingStatus,
            qr_token: 'pk_qr_confirmed_1',
            total_ngn: '3000',
            total_espees: '2.8',
          },
        ],
      });
    }
    if (sql.includes('SELECT * FROM public.bookings WHERE id = $1')) {
      return Promise.resolve({
        rows: [
          {
            id: bookingId,
            user_id: driverId,
            lot_id: lotId,
            level_id: null,
            bay_id: null,
            spots_count: 1,
            currency: CurrencyCode.NGN,
            starts_at: '2026-12-09T12:00:00.000Z',
            ends_at: '2026-12-09T14:00:00.000Z',
            status: bookingStatus,
            qr_token: 'pk_qr_confirmed_1',
            total_ngn: '3000',
            total_espees: '2.8',
            created_at: '2026-12-09T12:00:00.000Z',
          },
        ],
      });
    }
    if (sql.includes('INSERT INTO public.payments')) {
      return Promise.resolve({
        rows: [
          {
            id: '50000000-0000-4000-8000-000000000077',
            booking_id: bookingId,
            provider: params[2],
            currency: params[3],
            amount: params[4],
            status: PaymentStatus.Pending,
            provider_reference: params[8],
          },
        ],
      });
    }
    if (sql.includes('UPDATE public.bookings') && sql.includes('SET status = $1')) {
      bookingStatus = params[0] as BookingStatus;
      return Promise.resolve({
        rows: [
          {
            id: bookingId,
            user_id: driverId,
            lot_id: lotId,
            level_id: null,
            spots_count: 1,
            currency: CurrencyCode.NGN,
            starts_at: '2026-12-09T12:00:00.000Z',
            ends_at: '2026-12-09T14:00:00.000Z',
            status: bookingStatus,
            qr_token: 'pk_qr_confirmed_1',
            total_ngn: '3000',
            total_espees: '2.8',
            created_at: '2026-12-09T12:00:00.000Z',
          },
        ],
      });
    }
    return Promise.resolve({ rows: [] });
  };

  const mockProvider: PaymentProvider = {
    name: PaymentProviderName.Paystack,
    supportedCurrency: CurrencyCode.NGN,
    initializeTransaction: jest.fn(async () => ({
      provider: PaymentProviderName.Paystack,
      currency: CurrencyCode.NGN,
      providerReference: 'psk_ext_ref_1',
      authorizationUrl: 'https://checkout.paystack.com/ext_1',
      rawResponse: { status: true },
    })),
    verifyTransaction: jest.fn(),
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
      .overrideProvider(PAYSTACK_PAYMENT_PROVIDER)
      .useValue(mockProvider)
      .overrideProvider(ESPEES_PAYMENT_PROVIDER)
      .useValue(mockProvider)
      .compile();

    app = moduleFixture.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('Vehicles CRUD: POST, GET, PATCH, DELETE /vehicles', async () => {
    const token = jwt.sign({ sub: driverId }, jwtSecret, { algorithm: 'HS256' });

    const created = await request(app.getHttpServer())
      .post('/vehicles')
      .set('Authorization', `Bearer ${token}`)
      .send({ nickname: 'Polestar 2', plateNumber: 'ev-849-lg', vehicleType: 'ev' })
      .expect(201);

    expect(created.body.plateNumber).toBe('EV-849-LG');
    expect(created.body.isDefault).toBe(true);

    const list = await request(app.getHttpServer())
      .get('/vehicles')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(list.body).toHaveLength(1);

    const updated = await request(app.getHttpServer())
      .patch(`/vehicles/${vehicleId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ nickname: 'Polestar 2 LR' })
      .expect(200);
    expect(updated.body.nickname).toBe('Polestar 2 LR');

    await request(app.getHttpServer())
      .delete(`/vehicles/${vehicleId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });

  it('EV/category filters, GET /lots/:id/bays, and GET /lots/:id/walk-route', async () => {
    await request(app.getHttpServer())
      .get('/lots/nearest?lat=6.4281&lng=3.4219&type=garage&evOnly=true&coveredOnly=true')
      .expect(200);
    expect(capturedNearestSql).toContain('AND pl.type = $5');
    expect(capturedNearestSql).toContain("ev_charging");
    expect(capturedNearestSql).toContain("covered");

    const bays = await request(app.getHttpServer())
      .get(`/lots/${lotId}/bays`)
      .expect(200);
    expect(bays.body.bays[0]).toMatchObject({
      label: 'EV-01',
      isEv: true,
      evPowerKw: 150,
    });

    const walk = await request(app.getHttpServer())
      .get(`/lots/${lotId}/walk-route?destLat=6.4295&destLng=3.4235&reverse=true`)
      .expect(200);
    expect(walk.body.reverse).toBe(true);
    expect(walk.body.steps.length).toBeGreaterThanOrEqual(2);
    expect(walk.body.polyline.length).toBeGreaterThanOrEqual(2);
  });

  it('POST /bookings/:id/extend (paid) and POST /bookings/:id/complete', async () => {
    const token = jwt.sign({ sub: driverId }, jwtSecret, { algorithm: 'HS256' });

    const ext = await request(app.getHttpServer())
      .post(`/bookings/${bookingId}/extend`)
      .set('Authorization', `Bearer ${token}`)
      .send({ extraHours: 2, currency: 'NGN' })
      .expect(201);

    expect(ext.body.extraNgn).toBe(3000);
    expect(ext.body.extraEspees).toBe(2.8);
    expect(ext.body.authorizationUrl).toContain('checkout.paystack.com');

    const completed = await request(app.getHttpServer())
      .post(`/bookings/${bookingId}/complete`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(completed.body.status).toBe('completed');
  });
});
