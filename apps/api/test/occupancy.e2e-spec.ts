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
import { hashLotApiKey } from '../src/occupancy/occupancy.helpers';

describe('ParkSpot Stage 5 Levels, Reports & Occupancy Ingestion (e2e)', () => {
  let app: INestApplication;
  const jwtSecret = 'e2e-stage5-jwt-secret-with-32-plus-characters';

  const lotId = '10000000-0000-4000-8000-000000000001';
  const levelId = '30000000-0000-4000-8000-000000000001';
  const ownerId = '00000000-0000-4000-8000-000000000002';
  const driverId = '00000000-0000-4000-8000-000000000004';
  const rawSensorKey = 'pk_lot_stage5_live_sensor_key';
  const sensorKeyHash = hashLotApiKey(rawSensorKey);

  const ingestedEvents = new Map<string, Record<string, unknown>>();
  let currentLevelSpots = 18;

  const profiles: Record<string, unknown> = {
    [ownerId]: {
      id: ownerId,
      display_name: 'Eko Metro Parking Ltd',
      phone: '+2348000000002',
      role: UserRole.Owner,
      preferred_currency: CurrencyCode.NGN,
      created_at: '2026-12-02T12:00:00.000Z',
      updated_at: '2026-12-02T12:00:00.000Z',
    },
    [driverId]: {
      id: driverId,
      display_name: 'Tunde Driver',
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
    if (sql.includes('FROM public.parking_lots')) {
      if (params[0] === lotId) {
        return Promise.resolve({
          rows: [
            {
              id: lotId,
              owner_id: ownerId,
              status: LotStatus.Active,
              capacity: 100,
              spots_free: currentLevelSpots,
              api_key_hash: sensorKeyHash,
            },
          ],
        });
      }
      return Promise.resolve({ rows: [] });
    }
    if (sql.includes('FROM public.occupancy_ingest_events')) {
      const snap = ingestedEvents.get(`${params[0]}:${params[1]}`);
      return Promise.resolve({
        rows: snap ? [{ response_snapshot: snap }] : [],
      });
    }
    if (sql.includes('INSERT INTO public.occupancy_ingest_events')) {
      ingestedEvents.set(
        `${params[0]}:${params[1]}`,
        JSON.parse(String(params[3])),
      );
      return Promise.resolve({ rows: [] });
    }
    if (sql.includes('UPDATE public.lot_levels')) {
      currentLevelSpots = Number(params[0]);
      return Promise.resolve({
        rows: [
          {
            id: levelId,
            lot_id: lotId,
            name: 'Level 1 (Ground)',
            capacity: 100,
            spots_free: currentLevelSpots,
            updated_at: '2026-12-02T13:45:00.000Z',
          },
        ],
      });
    }
    if (sql.includes('FROM public.lot_levels')) {
      return Promise.resolve({
        rows: [
          {
            id: levelId,
            lot_id: lotId,
            name: 'Level 1 (Ground)',
            capacity: 100,
            spots_free: currentLevelSpots,
            updated_at: '2026-12-02T13:45:00.000Z',
          },
        ],
      });
    }
    if (sql.includes('COUNT(*)::int AS count') && sql.includes('availability_reports')) {
      return Promise.resolve({ rows: [{ count: 0 }] });
    }
    if (sql.includes('INSERT INTO public.availability_reports')) {
      return Promise.resolve({
        rows: [
          {
            id: 'rep-1',
            lot_id: lotId,
            user_id: driverId,
            type: params[2],
            created_at: '2026-12-02T13:46:00.000Z',
          },
        ],
      });
    }
    if (sql.includes('FROM public.availability_reports')) {
      return Promise.resolve({
        rows: [{ found_spot: 1, spots_available: 0, lot_full: 2 }],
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

  beforeAll(async () => {
    process.env.SUPABASE_JWT_SECRET = jwtSecret;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DatabaseService)
      .useValue(mockDb)
      .compile();

    app = moduleFixture.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /lots/:id/levels returns per-level state and Supabase Realtime filter', async () => {
    const res = await request(app.getHttpServer())
      .get(`/lots/${lotId}/levels`)
      .expect(200);

    expect(res.body.levels).toHaveLength(1);
    expect(res.body.realtime).toEqual({
      table: 'lot_levels',
      schema: 'public',
      filter: `lot_id=eq.${lotId}`,
    });
  });

  it('PATCH /lots/:id/levels/:levelId rejects drivers (403) and allows lot owners (200)', async () => {
    const driverToken = jwt.sign({ sub: driverId }, jwtSecret, {
      algorithm: 'HS256',
    });
    const ownerToken = jwt.sign({ sub: ownerId }, jwtSecret, {
      algorithm: 'HS256',
    });

    await request(app.getHttpServer())
      .patch(`/lots/${lotId}/levels/${levelId}`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ spotsFree: 45 })
      .expect(403);

    const okRes = await request(app.getHttpServer())
      .patch(`/lots/${lotId}/levels/${levelId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ spotsFree: 45 })
      .expect(200);

    expect(okRes.body.spotsFree).toBe(45);
    expect(okRes.body.availabilityStatus).toBe('available');
  });

  it('POST /lots/:id/reports records crowdsourced signal without overwriting verified spotsFree', async () => {
    const driverToken = jwt.sign({ sub: driverId }, jwtSecret, {
      algorithm: 'HS256',
    });

    const res = await request(app.getHttpServer())
      .post(`/lots/${lotId}/reports`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ type: 'lot_full' })
      .expect(201);

    expect(res.body.report.type).toBe('lot_full');
    // 45/100 free + 2 recent lot_full reports nudges status to filling_up, NOT full!
    expect(res.body.effectiveAvailabilityStatus).toBe('filling_up');
  });

  it('POST /ingest/occupancy authenticates hashed per-lot API key and enforces idempotency', async () => {
    await request(app.getHttpServer())
      .post('/ingest/occupancy')
      .set('X-Lot-Api-Key', 'pk_lot_bad_key')
      .send({
        lotId,
        idempotencyKey: 'evt-1001',
        levels: [{ levelId, spotsFree: 60 }],
      })
      .expect(401);

    const first = await request(app.getHttpServer())
      .post('/ingest/occupancy')
      .set('X-Lot-Api-Key', rawSensorKey)
      .send({
        lotId,
        idempotencyKey: 'evt-1001',
        levels: [{ levelId, spotsFree: 60 }],
      })
      .expect(200);

    expect(first.body.idempotentReplay).toBe(false);
    expect(first.body.totalSpotsFree).toBe(60);

    // Duplicate event with different spotsFree returns original snapshot unchanged
    const replay = await request(app.getHttpServer())
      .post('/ingest/occupancy')
      .set('X-Lot-Api-Key', rawSensorKey)
      .send({
        lotId,
        idempotencyKey: 'evt-1001',
        levels: [{ levelId, spotsFree: 10 }],
      })
      .expect(200);

    expect(replay.body.idempotentReplay).toBe(true);
    expect(replay.body.totalSpotsFree).toBe(60);
  });
});
