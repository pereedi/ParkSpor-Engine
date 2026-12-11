import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DocumentBuilder,
  OpenAPIObject,
  SwaggerModule,
  getSchemaPath,
} from '@nestjs/swagger';
import { ErrorResponseDto } from './common/dto/error-response.dto';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { RequestLoggingInterceptor } from './common/interceptors/logging.interceptor';
import { buildCorsOptions } from './config/cors.config';

export function configureApp(app: INestApplication): OpenAPIObject {
  const configService = app.get(ConfigService);
  const allowedOrigins = configService.get<string[]>('corsOrigins', [
    'http://localhost:5173',
    'http://localhost:3001',
  ]);

  app.enableCors(buildCorsOptions(allowedOrigins));

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new RequestLoggingInterceptor());

  const swaggerConfig = new DocumentBuilder()
    .setTitle('ParkSpot API')
    .setDescription(
      'Unified REST API for ParkSpot serving React Web and Flutter Mobile — PostGIS aerial parking discovery, live multi-level availability via Supabase Realtime, walking-distance route ranking, timed reservations, and dual-currency (NGN via Paystack & ESP via Espees) checkout.',
    )
    .setVersion('1.0.0')
    .addServer('http://localhost:3000', 'Local Development')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description:
          'Supabase Auth JWT access token (`Authorization: Bearer <access_token>`)',
      },
      'supabase-jwt',
    )
    .addApiKey(
      {
        type: 'apiKey',
        in: 'header',
        name: 'X-Lot-Api-Key',
        description:
          'Per-lot sensor/staff API key (`pk_lot_*`) for idempotent occupancy ingestion',
      },
      'lot-api-key',
    )
    .addTag('Health', 'Service readiness and PostgreSQL/PostGIS pool health')
    .addTag('Auth', 'Email, Google, KingsChat (Coming Soon), and profile management')
    .addTag('Lots', 'PostGIS nearest search, map viewport bounds, details, and pricing')
    .addTag('Discovery & Coverage', 'Walking advice ranking, geocoding, and coverage notifications')
    .addTag('Levels & Realtime', 'Per-floor availability, crowd signals, and sensor ingestion')
    .addTag('Bookings', 'Timed spot holds, reservation list, and cancellations')
    .addTag('Payments', 'Dual-currency (NGN & Espees) checkout initiation and server-side verification')
    .addTag('Webhooks', 'Idempotent Paystack HMAC and Espees confirmation webhooks')
    .addTag('Owner', 'Owner lot onboarding, polygons, Storage photos, pricing, and portfolio stats')
    .addTag('Admin', 'Lot moderation, 50m duplicate-detecting CSV bulk import, and Espees rate')
    .addTag('Reviews', 'Public ratings & comments (one review per user per lot)')
    .addTag('Saved Places', 'Driver bookmarked locations stored as PostGIS Points')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig, {
    extraModels: [ErrorResponseDto],
  });

  // Attach standardized ErrorResponseDto error responses across all operations
  const errorSchemaRef = { $ref: getSchemaPath(ErrorResponseDto) };
  for (const [pathKey, pathItem] of Object.entries(document.paths)) {
    for (const operation of Object.values(pathItem)) {
      if (!operation || typeof operation !== 'object' || !('responses' in operation)) {
        continue;
      }
      const responses = operation.responses;
      responses['400'] = responses['400'] ?? {
        description: 'Validation failure or malformed request parameters',
        content: {
          'application/json': {
            schema: errorSchemaRef,
            example: {
              statusCode: 400,
              error: 'Bad Request',
              message: ['lat must be a latitude string or number'],
              path: pathKey,
              timestamp: '2026-12-02T12:00:00.000Z',
              requestId: 'req_9f8c7b6a5d4e',
            },
          },
        },
      };

      if (Array.isArray(operation.security) && operation.security.length > 0) {
        responses['401'] = responses['401'] ?? {
          description: 'Missing, invalid, or expired authentication credentials',
          content: {
            'application/json': {
              schema: errorSchemaRef,
              example: {
                statusCode: 401,
                error: 'Unauthorized',
                message: 'Missing or malformed Authorization Bearer token',
                path: pathKey,
                timestamp: '2026-12-02T12:00:00.000Z',
              },
            },
          },
        };
        responses['403'] = responses['403'] ?? {
          description: 'Authenticated user lacks required role or resource ownership',
          content: {
            'application/json': {
              schema: errorSchemaRef,
              example: {
                statusCode: 403,
                error: 'Forbidden',
                message: "Access denied: requires role [owner, admin], current role is 'driver'",
                path: pathKey,
                timestamp: '2026-12-02T12:00:00.000Z',
              },
            },
          },
        };
      }

      responses['500'] = responses['500'] ?? {
        description: 'Unexpected internal server error',
        content: {
          'application/json': {
            schema: errorSchemaRef,
            example: {
              statusCode: 500,
              error: 'Internal Server Error',
              message: 'Internal server error',
              path: pathKey,
              timestamp: '2026-12-02T12:00:00.000Z',
            },
          },
        },
      };
    }
  }

  SwaggerModule.setup('docs', app, document, {
    swaggerOptions: {
      persistAuthorization: true,
    },
  });

  return document;
}
