import { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';

/**
 * Builds CORS options supporting:
 * 1. Configured React web & Capacitor/Flutter web origins
 * 2. Native Flutter mobile HTTP clients (which omit the Origin header)
 */
export function buildCorsOptions(allowedOrigins: string[]): CorsOptions {
  const normalizedAllowed = new Set(
    allowedOrigins.map((origin) => origin.trim().replace(/\/$/, '')),
  );

  return {
    origin: (
      requestOrigin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      // Native mobile apps (Flutter iOS/Android), webhooks, and server-to-server calls have no Origin header
      if (!requestOrigin) {
        callback(null, true);
        return;
      }

      const normalizedOrigin = requestOrigin.trim().replace(/\/$/, '');
      if (normalizedAllowed.has('*') || normalizedAllowed.has(normalizedOrigin)) {
        callback(null, true);
        return;
      }

      callback(new Error(`Origin ${requestOrigin} is not allowed by ParkSpot CORS policy`));
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Authorization',
      'Content-Type',
      'Accept',
      'X-Request-Id',
      'X-Lot-Api-Key',
      'X-Paystack-Signature',
    ],
    exposedHeaders: ['X-Request-Id'],
  };
}
