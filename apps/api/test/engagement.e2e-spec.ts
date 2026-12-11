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
  ReviewRow,
  SavedPlaceRow,
  UserRole,
} from '../src/database/database.types';

describe('ParkSpot Stage 8 Reviews & Saved Places CRUD (e2e)', () => {
  let app: INestApplication;
  const jwtSecret = 'e2e-stage8-jwt-secret-with-32-plus-characters';

  const driverId = '00000000-0000-4000-8000-000000000004';
  const lotId = '10000000-0000-4000-8000-000000000001';
  const reviewId = '80000000-0000-4000-8000-000000000001';
  const savedPlaceId = '90000000-0000-4000-8000-000000000001';

  const reviews = new Map<string, ReviewRow>();
  const savedPlaces = new Map<string, SavedPlaceRow>();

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
    if (sql.includes('FROM public.parking_lots')) {
      return Promise.resolve({
        rows: [{ id: lotId, status: LotStatus.Active }],
      });
    }
    if (sql.includes('ROUND(AVG(rating)')) {
      const list = Array.from(reviews.values());
      const avg =
        list.length > 0
          ? (
              list.reduce((sum, r) => sum + r.rating, 0) / list.length
            ).toFixed(2)
          : null;
      return Promise.resolve({
        rows: [{ avg_rating: avg, review_count: list.length }],
      });
    }
    if (
      sql.includes('SELECT id FROM public.reviews') &&
      sql.includes('AND user_id = $2')
    ) {
      const found = Array.from(reviews.values()).find(
        (r) => r.lot_id === params[0] && r.user_id === params[1],
      );
      return Promise.resolve({ rows: found ? [{ id: found.id }] : [] });
    }
    if (sql.includes('INSERT INTO public.reviews')) {
      const row: ReviewRow = {
        id: reviewId,
        lot_id: String(params[0]),
        user_id: String(params[1]),
        rating: Number(params[2]),
        comment: (params[3] as string | null) ?? null,
        created_at: '2026-12-02T14:30:00.000Z',
        updated_at: '2026-12-02T14:30:00.000Z',
      };
      reviews.set(row.id, row);
      return Promise.resolve({ rows: [row] });
    }
    if (sql.includes('FROM public.reviews r')) {
      return Promise.resolve({
        rows: Array.from(reviews.values()).map((r) => ({
          ...r,
          author_name: 'Tunde Driver',
        })),
      });
    }
    if (sql.includes('SELECT * FROM public.reviews WHERE id = $1')) {
      const row = reviews.get(String(params[0]));
      return Promise.resolve({ rows: row ? [row] : [] });
    }
    if (sql.includes('UPDATE public.reviews')) {
      const row = reviews.get(String(params[0]))!;
      if (params[1] !== null) row.rating = Number(params[1]);
      if (params[2] === true) row.comment = (params[3] as string | null) ?? null;
      return Promise.resolve({ rows: [row] });
    }
    if (sql.includes('DELETE FROM public.reviews')) {
      reviews.delete(String(params[0]));
      return Promise.resolve({ rows: [] });
    }
    if (sql.includes('INSERT INTO public.saved_places')) {
      const row: SavedPlaceRow = {
        id: savedPlaceId,
        user_id: String(params[0]),
        label: String(params[1]),
        lng: Number(params[2]),
        lat: Number(params[3]),
        created_at: '2026-12-02T14:30:00.000Z',
      };
      savedPlaces.set(row.id, row);
      return Promise.resolve({ rows: [row] });
    }
    if (sql.includes('FROM public.saved_places') && sql.includes('WHERE user_id = $1')) {
      return Promise.resolve({
        rows: Array.from(savedPlaces.values()).filter(
          (s) => s.user_id === params[0],
        ),
      });
    }
    if (sql.includes('FROM public.saved_places') && sql.includes('WHERE id = $1')) {
      const row = savedPlaces.get(String(params[0]));
      return Promise.resolve({ rows: row ? [row] : [] });
    }
    if (sql.includes('UPDATE public.saved_places')) {
      const row = savedPlaces.get(String(params[0]))!;
      if (params[1]) row.label = String(params[1]);
      if (params[2] !== null && params[3] !== null) {
        row.lng = Number(params[2]);
        row.lat = Number(params[3]);
      }
      return Promise.resolve({ rows: [row] });
    }
    if (sql.includes('DELETE FROM public.saved_places')) {
      savedPlaces.delete(String(params[0]));
      return Promise.resolve({ rows: [] });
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

  it('Reviews CRUD: create, block second review (409), public list, update, and delete', async () => {
    const token = jwt.sign({ sub: driverId }, jwtSecret, {
      algorithm: 'HS256',
    });

    const created = await request(app.getHttpServer())
      .post(`/lots/${lotId}/reviews`)
      .set('Authorization', `Bearer ${token}`)
      .send({ rating: 5, comment: 'Smooth gate access!' })
      .expect(201);

    expect(created.body.rating).toBe(5);

    // Second review by same user on same lot -> 409 Conflict
    await request(app.getHttpServer())
      .post(`/lots/${lotId}/reviews`)
      .set('Authorization', `Bearer ${token}`)
      .send({ rating: 4, comment: 'Duplicate' })
      .expect(409);

    // Public read without Authorization header
    const listed = await request(app.getHttpServer())
      .get(`/lots/${lotId}/reviews`)
      .expect(200);
    expect(listed.body.ratingSummary).toEqual({
      averageRating: 5,
      reviewCount: 1,
    });

    // Update review
    const updated = await request(app.getHttpServer())
      .patch(`/reviews/${reviewId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ rating: 4, comment: 'Updated comment' })
      .expect(200);
    expect(updated.body.rating).toBe(4);

    // Delete review
    await request(app.getHttpServer())
      .delete(`/reviews/${reviewId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });

  it('Saved Places CRUD: create (PostGIS lng/lat), list, get, patch, and delete', async () => {
    const token = jwt.sign({ sub: driverId }, jwtSecret, {
      algorithm: 'HS256',
    });

    const created = await request(app.getHttpServer())
      .post('/saved-places')
      .set('Authorization', `Bearer ${token}`)
      .send({ label: 'VI Office', lat: 6.4289, lng: 3.4235 })
      .expect(201);

    expect(created.body.location).toEqual({ lat: 6.4289, lng: 3.4235 });

    const listed = await request(app.getHttpServer())
      .get('/saved-places')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(listed.body).toHaveLength(1);

    const patched = await request(app.getHttpServer())
      .patch(`/saved-places/${savedPlaceId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ label: 'VI HQ', lat: 6.43, lng: 3.425 })
      .expect(200);
    expect(patched.body.label).toBe('VI HQ');

    await request(app.getHttpServer())
      .delete(`/saved-places/${savedPlaceId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });
});
