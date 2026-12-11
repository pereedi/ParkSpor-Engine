import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import * as jwt from 'jsonwebtoken';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { DatabaseService } from '../src/database/database.service';
import {
  CurrencyCode,
  IdentityProvider,
  UserRole,
} from '../src/database/database.types';

describe('ParkSpot Stage 3 Auth & Roles (e2e)', () => {
  let app: INestApplication;
  const jwtSecret = 'e2e-supabase-jwt-secret-with-32-plus-characters';

  const mockProfile = {
    id: '00000000-0000-4000-8000-000000000004',
    display_name: 'Tunde Adeyemi',
    phone: '+2348000000004',
    role: UserRole.Driver,
    preferred_currency: CurrencyCode.NGN,
    created_at: '2026-12-02T12:00:00.000Z',
    updated_at: '2026-12-02T12:00:00.000Z',
  };

  const mockDatabaseService = {
    ping: jest.fn().mockResolvedValue({ connected: true, latencyMs: 1 }),
    query: jest.fn((sql: string) => {
      if (sql.includes('FROM public.profiles')) {
        return Promise.resolve({ rows: [mockProfile] });
      }
      if (sql.includes('INSERT INTO public.identities')) {
        return Promise.resolve({
          rows: [
            {
              id: 'ident-1',
              user_id: mockProfile.id,
              provider: IdentityProvider.Email,
              provider_user_id: mockProfile.id,
              email: 'tunde.driver@example.com',
              created_at: '2026-12-02T12:00:00.000Z',
            },
          ],
        });
      }
      if (sql.includes('FROM public.identities')) {
        return Promise.resolve({
          rows: [
            {
              id: 'ident-1',
              user_id: mockProfile.id,
              provider: IdentityProvider.Email,
              provider_user_id: mockProfile.id,
              email: 'tunde.driver@example.com',
              created_at: '2026-12-02T12:00:00.000Z',
            },
          ],
        });
      }
      if (sql.includes('UPDATE public.profiles')) {
        return Promise.resolve({
          rows: [{ ...mockProfile, preferred_currency: CurrencyCode.ESP }],
        });
      }
      return Promise.resolve({ rows: [] });
    }),
    withTransaction: jest.fn(),
    onModuleDestroy: jest.fn(),
  };

  beforeAll(async () => {
    process.env.SUPABASE_JWT_SECRET = jwtSecret;
    process.env.KINGSCHAT_ENABLED = 'false';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DatabaseService)
      .useValue(mockDatabaseService)
      .compile();

    app = moduleFixture.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.init();

    // Ensure ConfigService loaded our test JWT secret
    expect(app.get(ConfigService).get<string>('supabase.jwtSecret')).toBe(
      jwtSecret,
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /auth/providers marks Email & Google active and KingsChat as coming_soon', async () => {
    const res = await request(app.getHttpServer())
      .get('/auth/providers')
      .expect(200);

    expect(res.body).toEqual({
      email: { enabled: true, status: 'active' },
      google: { enabled: true, status: 'active' },
      kingschat: {
        enabled: false,
        status: 'coming_soon',
        message: 'Login with KingsChat is coming soon.',
      },
    });
  });

  it('POST /auth/kingschat/callback responds 501 Coming Soon while disabled', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/kingschat/callback')
      .send({ code: 'sample_oauth_code' })
      .expect(501);

    expect(res.body.message).toBe('Login with KingsChat is coming soon.');
  });

  it('GET /auth/me returns 401 without JWT and 200 with valid Supabase JWT', async () => {
    await request(app.getHttpServer()).get('/auth/me').expect(401);

    const token = jwt.sign(
      {
        sub: mockProfile.id,
        email: 'tunde.driver@example.com',
        app_metadata: { provider: 'email' },
      },
      jwtSecret,
      { algorithm: 'HS256', expiresIn: '1h' },
    );

    const res = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body.profile.id).toBe(mockProfile.id);
    expect(res.body.profile.role).toBe('driver');
    expect(res.body.identities).toHaveLength(1);
    expect(res.body.identities[0].provider).toBe('email');
  });

  it('PATCH /auth/me updates preferredCurrency and rejects invalid currency codes', async () => {
    const token = jwt.sign(
      { sub: mockProfile.id, email: 'tunde.driver@example.com' },
      jwtSecret,
      { algorithm: 'HS256', expiresIn: '1h' },
    );

    await request(app.getHttpServer())
      .patch('/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ preferredCurrency: 'USD' })
      .expect(400);

    const okRes = await request(app.getHttpServer())
      .patch('/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ preferredCurrency: 'ESP' })
      .expect(200);

    expect(okRes.body.preferredCurrency).toBe('ESP');
  });
});
