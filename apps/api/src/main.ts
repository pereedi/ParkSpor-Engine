import { Logger, LogLevel } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';

function resolveLogLevels(level: string): LogLevel[] {
  switch (level.toLowerCase()) {
    case 'error':
      return ['error'];
    case 'warn':
      return ['error', 'warn'];
    case 'info':
    case 'log':
      return ['error', 'warn', 'log'];
    case 'verbose':
      return ['error', 'warn', 'log', 'debug', 'verbose'];
    case 'debug':
    default:
      return ['error', 'warn', 'log', 'debug'];
  }
}

async function bootstrap(): Promise<void> {
  const initialLogLevel = process.env.LOG_LEVEL || 'debug';
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
    logger: resolveLogLevels(initialLogLevel),
  });

  configureApp(app);
  app.enableShutdownHooks();

  const configService = app.get(ConfigService);
  const port = configService.get<number>('port', 3000);
  await app.listen(port);

  const logger = new Logger('Bootstrap');
  logger.log(`ParkSpot API running on http://localhost:${port}`);
  logger.log(`Swagger/OpenAPI documentation served at http://localhost:${port}/docs`);
}

void bootstrap();
