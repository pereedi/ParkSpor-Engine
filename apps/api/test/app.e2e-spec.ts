import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { DatabaseService } from '../src/database/database.service';

describe('ParkSpot Stage 1 Foundation (e2e)', () => {
  let app: INestApplication;

  const mockDatabaseService = {
    ping: jest.fn().mockResolvedValue({ connected: true, latencyMs: 1 }),
    query: jest.fn(),
    withTransaction: jest.fn(),
    onModuleDestroy: jest.fn(),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DatabaseService)
      .useValue(mockDatabaseService)
      .compile();

    app = moduleFixture.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health returns 200 with service status and x-request-id header', async () => {
    const res = await request(app.getHttpServer())
      .get('/health')
      .expect(200);

    expect(res.headers['x-request-id']).toBeDefined();
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('parkspot-api');
    expect(res.body.database).toEqual({ connected: true, latencyMs: 1 });
  });

  it('rejects non-whitelisted query parameters via global ValidationPipe', async () => {
    const res = await request(app.getHttpServer())
      .get('/health?unknownParam=123')
      .expect(400);

    expect(res.body.statusCode).toBe(400);
    expect(res.body.path).toBe('/health?unknownParam=123');
    expect(Array.isArray(res.body.message)).toBe(true);
  });

  it('formats 404 responses consistently through AllExceptionsFilter', async () => {
    const res = await request(app.getHttpServer())
      .get('/non-existent-route')
      .set('X-Request-Id', 'test-req-42')
      .expect(404);

    expect(res.body).toMatchObject({
      statusCode: 404,
      path: '/non-existent-route',
      requestId: 'test-req-42',
    });
  });

  it('serves CORS headers for configured web origins and allows originless mobile calls', async () => {
    const webRes = await request(app.getHttpServer())
      .options('/health')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'GET')
      .expect(204);

    expect(webRes.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );

    const mobileRes = await request(app.getHttpServer())
      .get('/health')
      .expect(200);

    expect(mobileRes.body.status).toBe('ok');
  });

  it('serves OpenAPI specification JSON at /docs-json', async () => {
    const res = await request(app.getHttpServer())
      .get('/docs-json')
      .expect(200);

    expect(res.body.info.title).toBe('ParkSpot API');
    expect(res.body.paths['/health']).toBeDefined();
  });
});
