import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as jwt from 'jsonwebtoken';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { DatabaseService } from '../src/database/database.service';
import {
  CurrencyCode,
  LotStatus,
  UserRole,
} from '../src/database/database.types';
import { SupabaseService } from '../src/supabase/supabase.service';

describe('ParkSpot Stage 7 Owner & Admin APIs (e2e)', () => {
  let app: INestApplication;
  const jwtSecret = 'e2e-stage7-jwt-secret-with-32-plus-characters';

  const adminId = '00000000-0000-4000-8000-000000000001';
  const ownerId = '00000000-0000-4000-8000-000000000002';
  const driverId = '00000000-0000-4000-8000-000000000004';
  const createdLotId = '70000000-0000-4000-8000-000000000001';

  let lotStatus: LotStatus = LotStatus.Pending;
  let espeesRate = '0.001';

  const profiles: Record<string, unknown> = {
    [adminId]: {
      id: adminId,
      display_name: 'Admin',
      phone: '+2348000000001',
      role: UserRole.Admin,
      preferred_currency: CurrencyCode.NGN,
      created_at: '2026-12-02T12:00:00.000Z',
      updated_at: '2026-12-02T12:00:00.000Z',
    },
    [ownerId]: {
      id: ownerId,
      display_name: 'Owner',
      phone: '+2348000000002',
      role: UserRole.Owner,
      preferred_currency: CurrencyCode.NGN,
      created_at: '2026-12-02T12:00:00.000Z',
      updated_at: '2026-12-02T12:00:00.000Z',
    },
    [driverId]: {
      id: driverId,
      display_name: 'Driver',
      phone: '+2348000000004',
      role: UserRole.Driver,
      preferred_currency: CurrencyCode.NGN,
      created_at: '2026-12-02T12:00:00.000Z',
      updated_at: '2026-12-02T12:00:00.000Z',
    },
  };

  const handleSql = (sql: string, params: unknown[] = []) => {
    if (sql.includes('FROM public.profiles')) {
      const row = profiles[String(params[0])];
      return Promise.resolve({ rows: row ? [row] : [] });
    }
    if (sql.includes('INSERT INTO public.app_settings')) {
      espeesRate = String(params[0]);
      return Promise.resolve({
        rows: [
          {
            key: 'espees_per_ngn',
            value: espeesRate,
            updated_at: '2026-12-02T14:20:00.000Z',
          },
        ],
      });
    }
    if (sql.includes('FROM public.app_settings')) {
      return Promise.resolve({
        rows: [
          {
            key: 'espees_per_ngn',
            value: espeesRate,
            updated_at: '2026-12-02T14:00:00.000Z',
          },
        ],
      });
    }
    if (
      sql.includes('INSERT INTO public.parking_lots') &&
      sql.includes("'owner'")
    ) {
      lotStatus = LotStatus.Pending;
      return Promise.resolve({
        rows: [
          {
            id: createdLotId,
            name: params[1],
            type: params[2],
            status: lotStatus,
            capacity: params[6],
            spots_free: params[7],
            address: params[8],
            city: params[9],
            country_code: params[11],
            created_at: '2026-12-02T14:20:00.000Z',
          },
        ],
      });
    }
    if (
      sql.includes('SELECT id, owner_id, status') &&
      sql.includes('FROM public.parking_lots')
    ) {
      return Promise.resolve({
        rows: [{ id: createdLotId, owner_id: ownerId, status: lotStatus }],
      });
    }
    if (sql.includes('photos = array_append')) {
      return Promise.resolve({
        rows: [{ photos: [String(params[1])] }],
      });
    }
    if (
      sql.includes('UPDATE public.parking_lots') &&
      sql.includes('SET status = $2')
    ) {
      lotStatus = params[1] as LotStatus;
      return Promise.resolve({
        rows: [
          {
            id: createdLotId,
            name: 'Lekki Waterfront Parkade',
            status: lotStatus,
            verified_at: '2026-12-02T14:21:00.000Z',
            features: {},
          },
        ],
      });
    }
    if (sql.includes('UPDATE public.parking_lots') && sql.includes('SET name =')) {
      return Promise.resolve({
        rows: [
          {
            id: createdLotId,
            name: params[1] ?? 'Lekki Waterfront Parkade',
            type: 'garage',
            status: lotStatus,
            capacity: 200,
            spots_free: 150,
            entrance_lng: 3.4736,
            entrance_lat: 6.4478,
            area_geojson: null,
            address: '22 Admiralty Rd',
            city: 'Lagos',
            state: 'Lagos',
            open_time: '06:00:00',
            close_time: '23:00:00',
            features: { covered: true },
            updated_at: '2026-12-02T14:21:00.000Z',
          },
        ],
      });
    }
    if (sql.includes('COUNT(*)::int AS total_lots')) {
      return Promise.resolve({
        rows: [
          {
            total_lots: 2,
            active_lots: 1,
            pending_lots: 1,
            total_capacity: 200,
            total_spots_free: 120,
          },
        ],
      });
    }
    if (sql.includes('COUNT(*)::int AS total_bookings')) {
      return Promise.resolve({
        rows: [
          {
            total_bookings: 5,
            confirmed_bookings: 3,
            completed_bookings: 1,
            pending_bookings: 1,
            cancelled_bookings: 0,
            avg_stay_minutes: '150.0',
          },
        ],
      });
    }
    if (sql.includes('GROUP BY p.currency')) {
      return Promise.resolve({
        rows: [
          { currency: 'NGN', total_amount: '45000.00' },
          { currency: 'ESP', total_amount: '42.5000' },
        ],
      });
    }
    if (sql.includes('FROM public.lot_prices')) {
      return Promise.resolve({
        rows: [{ plan: 'hourly', amount_ngn: '1500', espees_amount: '1.4' }],
      });
    }
    return Promise.resolve({ rows: [] });
  };

  const mockDb = {
    ping: jest.fn().mockResolvedValue({ connected: true, latencyMs: 1 }),
    query: jest.fn(handleSql),
    withTransaction: jest.fn((fn) => fn({ query: jest.fn(handleSql) })),
    onModuleDestroy: jest.fn(),
  };

  const mockSupabase = {
    getAdminClient: () => ({
      storage: {
        from: () => ({
          upload: jest.fn().mockResolvedValue({ data: { path: 'ok' }, error: null }),
          getPublicUrl: (path: string) => ({
            data: {
              publicUrl: `https://example.supabase.co/storage/v1/object/public/lot-photos/${path}`,
            },
          }),
        }),
      },
    }),
  };

  beforeAll(async () => {
    process.env.SUPABASE_JWT_SECRET = jwtSecret;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DatabaseService)
      .useValue(mockDb)
      .overrideProvider(SupabaseService)
      .useValue(mockSupabase)
      .compile();

    app = moduleFixture.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('Owner flow: POST /owner/lots (pending), PATCH, PUT prices, POST photo upload, and GET /owner/stats', async () => {
    const driverToken = jwt.sign({ sub: driverId }, jwtSecret, {
      algorithm: 'HS256',
    });
    const ownerToken = jwt.sign({ sub: ownerId }, jwtSecret, {
      algorithm: 'HS256',
    });

    // Driver blocked from /owner/lots
    await request(app.getHttpServer())
      .post('/owner/lots')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({})
      .expect(403);

    // Owner submits lot -> status is pending
    const createRes = await request(app.getHttpServer())
      .post('/owner/lots')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Lekki Waterfront Parkade',
        type: 'garage',
        entrance: { lat: 6.4478, lng: 3.4736 },
        areaPolygon: {
          type: 'Polygon',
          coordinates: [
            [
              [3.4732, 6.4475],
              [3.474, 6.4475],
              [3.474, 6.4481],
              [3.4732, 6.4481],
              [3.4732, 6.4475],
            ],
          ],
        },
        capacity: 200,
        address: '22 Admiralty Rd',
        city: 'Lagos',
        state: 'Lagos',
      })
      .expect(201);

    expect(createRes.body.status).toBe('pending');

    // Owner updates lot metadata
    await request(app.getHttpServer())
      .patch(`/owner/lots/${createdLotId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ features: { covered: true } })
      .expect(200);

    // Owner sets prices
    const pricesRes = await request(app.getHttpServer())
      .put(`/owner/lots/${createdLotId}/prices`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        prices: [{ plan: 'hourly', amountNgn: 1500, espeesAmount: 1.4 }],
      })
      .expect(200);
    expect(pricesRes.body.prices[0].amountEspees).toBe(1.4);

    // Owner uploads photo to Supabase Storage
    const photoRes = await request(app.getHttpServer())
      .post(`/owner/lots/${createdLotId}/photos`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .attach('file', Buffer.from('fake-jpeg-bytes'), {
        filename: 'entrance.jpg',
        contentType: 'image/jpeg',
      })
      .expect(201);
    expect(photoRes.body.uploadedUrl).toContain('lot-photos/');

    // Owner stats returns occupancy, bookings, earnings by currency, and average stay
    const statsRes = await request(app.getHttpServer())
      .get('/owner/stats')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    expect(statsRes.body.occupancy.occupancyRatePercent).toBe(40);
    expect(statsRes.body.earningsByCurrency).toEqual({
      NGN: 45000,
      ESP: 42.5,
    });
    expect(statsRes.body.averageStay).toEqual({ minutes: 150, hours: 2.5 });
  });

  it('Admin flow: approves lot and updates global Espees conversion rate', async () => {
    const ownerToken = jwt.sign({ sub: ownerId }, jwtSecret, {
      algorithm: 'HS256',
    });
    const adminToken = jwt.sign({ sub: adminId }, jwtSecret, {
      algorithm: 'HS256',
    });

    // Owner blocked from /admin
    await request(app.getHttpServer())
      .post(`/admin/lots/${createdLotId}/approve`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({})
      .expect(403);

    const approveRes = await request(app.getHttpServer())
      .post(`/admin/lots/${createdLotId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Aerial polygon verified' })
      .expect(200);

    expect(approveRes.body.status).toBe('active');

    const rateRes = await request(app.getHttpServer())
      .put('/admin/settings/espees-rate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ espeesPerNgn: 0.0012 })
      .expect(200);

    expect(rateRes.body.espeesPerNgn).toBe(0.0012);
  });
});
