import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { DatabaseService } from '../src/database/database.service';
import {
  GEOCODING_PROVIDER,
  GeocodingProvider,
} from '../src/geocoding/geocoding.service';
import {
  ROUTING_PROVIDER,
  RoutingProvider,
} from '../src/routing/routing.provider';

describe('ParkSpot Stage 4 Core Lot & Discovery API (e2e)', () => {
  let app: INestApplication;

  const sampleLotRow = {
    id: '10000000-0000-4000-8000-000000000001',
    name: 'Adeola Odeku Plaza Multi-Storey Garage',
    type: 'garage',
    entrance_lng: 3.4219,
    entrance_lat: 6.4281,
    area_geojson: {
      type: 'Polygon',
      coordinates: [
        [
          [3.4215, 6.4278],
          [3.4223, 6.4278],
          [3.4223, 6.4284],
          [3.4215, 6.4284],
          [3.4215, 6.4278],
        ],
      ],
    },
    capacity: 300,
    effective_spots_free: 114,
    recent_full_reports: 0,
    address: '42 Adeola Odeku Street, Victoria Island',
    city: 'Lagos',
    state: 'Lagos',
    country_code: 'NG',
    timezone: 'Africa/Lagos',
    open_time: '00:00:00',
    close_time: '23:59:00',
    features: { covered: true, cctv: true, ev_charging: true },
    photos: [],
    straight_line_meters: 142.6,
    prices: [
      { plan: 'hourly', amount_ngn: 1500, espees_amount: 1.4 },
      { plan: 'daily', amount_ngn: 8000, espees_amount: null },
    ],
    avg_rating: '4.75',
    review_count: 4,
  };

  const mockDb = {
    ping: jest.fn().mockResolvedValue({ connected: true, latencyMs: 1 }),
    query: jest.fn((sql: string, params: unknown[]) => {
      if (sql.includes('FROM public.app_settings')) {
        return Promise.resolve({ rows: [{ value: '0.001' }] });
      }
      if (sql.includes('ST_DWithin') && sql.includes('COUNT(*) FILTER')) {
        // Coverage query
        const lat = Number(params[1]);
        if (lat > 6 && lat < 7.5) {
          return Promise.resolve({
            rows: [
              {
                active_count: 10,
                nearest_meters: 142,
                nearest_city: 'Lagos',
                nearest_country: 'NG',
              },
            ],
          });
        }
        return Promise.resolve({
          rows: [
            {
              active_count: 0,
              nearest_meters: 482000,
              nearest_city: 'Lagos',
              nearest_country: 'NG',
            },
          ],
        });
      }
      if (sql.includes('INSERT INTO public.coverage_requests')) {
        return Promise.resolve({
          rows: [
            {
              id: 'cov-req-1',
              email_or_user: params[0],
              city: params[1],
              country_code: params[2],
              created_at: '2026-12-02T13:00:00.000Z',
            },
          ],
        });
      }
      if (sql.includes('WHERE pl.id = $1')) {
        if (params[0] === sampleLotRow.id) {
          return Promise.resolve({ rows: [sampleLotRow] });
        }
        return Promise.resolve({ rows: [] });
      }
      if (sql.includes('FROM public.parking_lots pl')) {
        return Promise.resolve({ rows: [sampleLotRow] });
      }
      if (sql.includes('FROM public.lot_levels')) {
        return Promise.resolve({
          rows: [
            {
              id: 'lvl-1',
              name: 'Level 1 (Ground)',
              capacity: 100,
              spots_free: 18,
              updated_at: '2026-12-02T13:00:00.000Z',
            },
            {
              id: 'lvl-2',
              name: 'Level 2 (Express Deck)',
              capacity: 200,
              spots_free: 96,
              updated_at: '2026-12-02T13:00:00.000Z',
            },
          ],
        });
      }
      return Promise.resolve({ rows: [] });
    }),
    withTransaction: jest.fn(),
    onModuleDestroy: jest.fn(),
  };

  const mockRoutingProvider: RoutingProvider = {
    name: 'mock-walking',
    getWalkingRoute: jest.fn().mockResolvedValue({
      distanceMeters: 195,
      durationSeconds: 145,
      isApproximate: false,
      provider: 'mock-walking',
    }),
  };

  const mockGeocodingProvider: GeocodingProvider = {
    name: 'mock-geocoder',
    search: jest.fn().mockResolvedValue([
      {
        placeName: 'Adeola Odeku Street, Victoria Island, Lagos, Nigeria',
        lat: 6.4281,
        lng: 3.4219,
        city: 'Lagos',
        countryCode: 'NG',
      },
    ]),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DatabaseService)
      .useValue(mockDb)
      .overrideProvider(ROUTING_PROVIDER)
      .useValue(mockRoutingProvider)
      .overrideProvider(GEOCODING_PROVIDER)
      .useValue(mockGeocodingProvider)
      .compile();

    app = moduleFixture.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /lots/nearest returns PostGIS active lots with straight-line distance, walking route, availability status, and NGN + Espees prices', async () => {
    const res = await request(app.getHttpServer())
      .get('/lots/nearest?lat=6.4281&lng=3.4219&radius=2500&limit=5')
      .expect(200);

    expect(res.body.count).toBe(1);
    const lot = res.body.items[0];
    expect(lot.id).toBe(sampleLotRow.id);
    expect(lot.availabilityStatus).toBe('available');
    expect(lot.straightLineMeters).toBe(142.6);
    expect(lot.walking).toMatchObject({
      distanceMeters: 195,
      durationSeconds: 145,
      isApproximate: false,
    });
    // Hourly has override (1.4), daily is computed (8000 * 0.001 = 8)
    expect(lot.prices).toEqual([
      {
        plan: 'hourly',
        amountNgn: 1500,
        amountEspees: 1.4,
        isEspeesOverride: true,
      },
      {
        plan: 'daily',
        amountNgn: 8000,
        amountEspees: 8,
        isEspeesOverride: false,
      },
    ]);
  });

  it('GET /lots/in-bounds validates viewport coordinates and returns matching lots', async () => {
    await request(app.getHttpServer())
      .get('/lots/in-bounds?north=6.40&south=6.45&east=3.48&west=3.38')
      .expect(400);

    const res = await request(app.getHttpServer())
      .get('/lots/in-bounds?north=6.46&south=6.41&east=3.48&west=3.38')
      .expect(200);

    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].areaGeoJson.type).toBe('Polygon');
  });

  it('GET /lots/:id returns multi-level state, prices, features, and rating summary', async () => {
    const res = await request(app.getHttpServer())
      .get(`/lots/${sampleLotRow.id}`)
      .expect(200);

    expect(res.body.levels).toHaveLength(2);
    expect(res.body.levels[0].availabilityStatus).toBe('filling_up'); // 18/100 <= 20%
    expect(res.body.ratingSummary).toEqual({
      averageRating: 4.75,
      reviewCount: 4,
    });

    await request(app.getHttpServer())
      .get('/lots/99999999-0000-4000-8000-000000000099')
      .expect(404);
  });

  it('GET /advice returns ranked recommendations with short reasons', async () => {
    const res = await request(app.getHttpServer())
      .get('/advice?lat=6.4310&lng=3.4180&destLat=6.4281&destLng=3.4219')
      .expect(200);

    expect(res.body.recommendations).toHaveLength(1);
    expect(res.body.recommendations[0].rank).toBe(1);
    expect(typeof res.body.recommendations[0].reason).toBe('string');
  });

  it('GET /geocode, GET /coverage, and POST /coverage/notify work end-to-end', async () => {
    const geoRes = await request(app.getHttpServer())
      .get('/geocode?q=Adeola+Odeku')
      .expect(200);
    expect(geoRes.body.results[0].city).toBe('Lagos');

    const coveredRes = await request(app.getHttpServer())
      .get('/coverage?lat=6.4281&lng=3.4219')
      .expect(200);
    expect(coveredRes.body.covered).toBe(true);

    const uncoveredRes = await request(app.getHttpServer())
      .get('/coverage?lat=4.8156&lng=7.0498')
      .expect(200);
    expect(uncoveredRes.body.covered).toBe(false);

    const notifyRes = await request(app.getHttpServer())
      .post('/coverage/notify')
      .send({
        emailOrUser: 'driver@example.com',
        city: 'Port Harcourt',
        countryCode: 'ng',
        lat: 4.8156,
        lng: 7.0498,
      })
      .expect(201);

    expect(notifyRes.body.countryCode).toBe('NG');
    expect(notifyRes.body.message).toContain('Port Harcourt');
  });
});
