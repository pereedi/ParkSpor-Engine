import { plainToInstance, Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  validateSync,
} from 'class-validator';

export enum NodeEnvironment {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

export class EnvironmentVariables {
  @IsEnum(NodeEnvironment)
  @IsOptional()
  NODE_ENV: NodeEnvironment = NodeEnvironment.Development;

  @Transform(({ value }) => (value !== undefined ? Number(value) : 3000))
  @IsInt()
  @Min(1)
  @Max(65535)
  @IsOptional()
  PORT: number = 3000;

  @IsString()
  @IsOptional()
  LOG_LEVEL: string = 'debug';

  @IsString()
  @IsOptional()
  CORS_ORIGINS: string =
    'http://localhost:5173,http://localhost:3001,capacitor://localhost,http://localhost';

  @IsString()
  @IsOptional()
  DATABASE_URL: string = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';

  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  @IsOptional()
  DATABASE_SSL: boolean = false;

  @Transform(({ value }) => (value !== undefined ? Number(value) : 10))
  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  DATABASE_POOL_MAX: number = 10;

  @IsString()
  @IsOptional()
  SUPABASE_URL: string = 'http://127.0.0.1:54321';

  @IsString()
  @IsOptional()
  SUPABASE_ANON_KEY: string = '';

  @IsString()
  @IsOptional()
  SUPABASE_SERVICE_ROLE_KEY: string = '';

  @IsString()
  @IsOptional()
  SUPABASE_JWT_SECRET: string = '';

  @IsString()
  @IsOptional()
  SUPABASE_STORAGE_BUCKET: string = 'lot-photos';

  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  @IsOptional()
  KINGSCHAT_ENABLED: boolean = false;

  @IsString()
  @IsOptional()
  KINGSCHAT_CLIENT_ID: string = '';

  @IsString()
  @IsOptional()
  KINGSCHAT_CLIENT_SECRET: string = '';

  @IsString()
  @IsOptional()
  KINGSCHAT_REDIRECT_URL: string = '';

  @IsString()
  @IsOptional()
  KINGSCHAT_API_KEY: string = '';

  @IsString()
  @IsOptional()
  ROUTING_PROVIDER: string = 'openrouteservice';

  @IsString()
  @IsOptional()
  OPENROUTESERVICE_API_KEY: string = '';

  @IsString()
  @IsOptional()
  MAPBOX_ACCESS_TOKEN: string = '';

  @Transform(({ value }) => (value !== undefined ? Number(value) : 900))
  @IsInt()
  @Min(0)
  @IsOptional()
  ROUTING_CACHE_TTL_SECONDS: number = 900;

  @IsString()
  @IsOptional()
  GEOCODING_PROVIDER: string = 'mapbox';

  @Transform(({ value }) => (value !== undefined ? Number(value) : 10))
  @IsInt()
  @Min(1)
  @Max(120)
  @IsOptional()
  BOOKING_HOLD_MINUTES: number = 10;

  @IsString()
  @IsOptional()
  PAYSTACK_SECRET_KEY: string = '';

  @IsString()
  @IsOptional()
  PAYSTACK_PUBLIC_KEY: string = '';

  @IsString()
  @IsOptional()
  PAYSTACK_CALLBACK_URL: string = '';

  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  @IsOptional()
  ESPEES_ENABLED: boolean = true;

  @IsString()
  @IsOptional()
  ESPEES_API_URL: string = 'https://api.espees.org';

  @IsString()
  @IsOptional()
  ESPEES_PORTAL_URL: string = 'https://payment.espees.org/pay';

  @IsString()
  @IsOptional()
  ESPEES_API_KEY: string = '';

  @IsString()
  @IsOptional()
  ESPEES_MERCHANT_WALLET: string = '';

  @IsString()
  @IsOptional()
  ESPEES_SUCCESS_URL: string = 'http://localhost:5173/checkout/espees/success';

  @IsString()
  @IsOptional()
  ESPEES_FAIL_URL: string = 'http://localhost:5173/checkout/espees/failed';

  @IsString()
  @IsOptional()
  ESPEES_WEBHOOK_SECRET: string = '';
}

export function validateEnvironment(config: Record<string, unknown>): EnvironmentVariables {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(config)) {
    if (value !== '') {
      cleaned[key] = value;
    }
  }

  const validatedConfig = plainToInstance(EnvironmentVariables, cleaned, {
    enableImplicitConversion: false,
  });

  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    const messages = errors
      .map((err) => Object.values(err.constraints ?? {}).join(', '))
      .join('; ');
    throw new Error(`Environment validation failed: ${messages}`);
  }

  return validatedConfig;
}
