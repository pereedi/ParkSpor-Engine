export interface AppConfig {
  nodeEnv: string;
  port: number;
  logLevel: string;
  corsOrigins: string[];
  database: {
    url: string;
    ssl: boolean;
    poolMax: number;
  };
  supabase: {
    url: string;
    anonKey: string;
    serviceRoleKey: string;
    jwtSecret: string;
    storageBucket: string;
  };
  kingschat: {
    enabled: boolean;
    clientId: string;
    clientSecret: string;
    redirectUrl: string;
    apiKey: string;
  };
  routing: {
    provider: string;
    openRouteServiceApiKey: string;
    mapboxAccessToken: string;
    cacheTtlSeconds: number;
  };
  geocoding: {
    provider: string;
  };
  bookings: {
    holdMinutes: number;
  };
  paystack: {
    secretKey: string;
    publicKey: string;
    callbackUrl: string;
  };
  espees: {
    enabled: boolean;
    apiUrl: string;
    portalUrl: string;
    apiKey: string;
    merchantWallet: string;
    successUrl: string;
    failUrl: string;
    webhookSecret: string;
  };
}

export function parseCorsOrigins(rawOrigins?: string): string[] {
  if (!rawOrigins) {
    return ['http://localhost:5173', 'http://localhost:3001'];
  }
  return rawOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

export default (): AppConfig => ({
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3000', 10),
  logLevel: process.env.LOG_LEVEL || 'debug',
  corsOrigins: parseCorsOrigins(process.env.CORS_ORIGINS),
  database: {
    url:
      process.env.DATABASE_URL ||
      'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
    ssl: process.env.DATABASE_SSL === 'true',
    poolMax: parseInt(process.env.DATABASE_POOL_MAX || '10', 10),
  },
  supabase: {
    url: process.env.SUPABASE_URL || 'http://127.0.0.1:54321',
    anonKey: process.env.SUPABASE_ANON_KEY || '',
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
    jwtSecret: process.env.SUPABASE_JWT_SECRET || '',
    storageBucket: process.env.SUPABASE_STORAGE_BUCKET || 'lot-photos',
  },
  kingschat: {
    enabled: process.env.KINGSCHAT_ENABLED === 'true',
    clientId: process.env.KINGSCHAT_CLIENT_ID || '',
    clientSecret: process.env.KINGSCHAT_CLIENT_SECRET || '',
    redirectUrl: process.env.KINGSCHAT_REDIRECT_URL || '',
    apiKey: process.env.KINGSCHAT_API_KEY || '',
  },
  routing: {
    provider: process.env.ROUTING_PROVIDER || 'openrouteservice',
    openRouteServiceApiKey: process.env.OPENROUTESERVICE_API_KEY || '',
    mapboxAccessToken: process.env.MAPBOX_ACCESS_TOKEN || '',
    cacheTtlSeconds: parseInt(process.env.ROUTING_CACHE_TTL_SECONDS || '900', 10),
  },
  geocoding: {
    provider: process.env.GEOCODING_PROVIDER || 'mapbox',
  },
  bookings: {
    holdMinutes: parseInt(process.env.BOOKING_HOLD_MINUTES || '10', 10),
  },
  paystack: {
    secretKey: process.env.PAYSTACK_SECRET_KEY || '',
    publicKey: process.env.PAYSTACK_PUBLIC_KEY || '',
    callbackUrl: process.env.PAYSTACK_CALLBACK_URL || '',
  },
  espees: {
    enabled: process.env.ESPEES_ENABLED !== 'false',
    apiUrl: process.env.ESPEES_API_URL || 'https://api.espees.org',
    portalUrl: process.env.ESPEES_PORTAL_URL || 'https://payment.espees.org/pay',
    apiKey: process.env.ESPEES_API_KEY || '',
    merchantWallet: process.env.ESPEES_MERCHANT_WALLET || '',
    successUrl:
      process.env.ESPEES_SUCCESS_URL ||
      'http://localhost:5173/checkout/espees/success',
    failUrl:
      process.env.ESPEES_FAIL_URL ||
      'http://localhost:5173/checkout/espees/failed',
    webhookSecret: process.env.ESPEES_WEBHOOK_SECRET || '',
  },
});
