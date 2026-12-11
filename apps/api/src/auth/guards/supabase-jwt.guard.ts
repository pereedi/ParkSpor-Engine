import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import * as jwt from 'jsonwebtoken';
import { DatabaseService } from '../../database/database.service';
import { CurrencyCode, ProfileRow, UserRole } from '../../database/database.types';
import { SupabaseService } from '../../supabase/supabase.service';
import { AuthenticatedUser } from '../decorators/current-user.decorator';
import { IS_PUBLIC_KEY } from '../decorators/roles.decorator';

interface SupabaseJwtPayload extends jwt.JwtPayload {
  sub?: string;
  email?: string;
  user_metadata?: {
    email_verified?: boolean;
    full_name?: string;
    display_name?: string;
  };
  app_metadata?: {
    provider?: string;
  };
}

@Injectable()
export class SupabaseJwtGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly configService: ConfigService,
    private readonly databaseService: DatabaseService,
    private readonly supabaseService: SupabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();
    const token = this.extractBearerToken(request);

    if (!token) {
      if (isPublic) {
        return true;
      }
      throw new UnauthorizedException('Missing or malformed Authorization Bearer token');
    }

    const claims = await this.verifyToken(token);
    if (!claims.sub) {
      throw new UnauthorizedException('Invalid Supabase JWT: missing subject (sub)');
    }

    const profile = await this.loadOrCreateProfile(claims);

    request.user = {
      id: claims.sub,
      email: claims.email,
      emailVerified: Boolean(claims.user_metadata?.email_verified),
      provider: claims.app_metadata?.provider,
      role: profile.role,
      preferredCurrency: profile.preferred_currency,
      displayName: profile.display_name,
      phone: profile.phone,
    };

    return true;
  }

  private extractBearerToken(request: Request): string | null {
    const authHeader = request.headers.authorization;
    if (!authHeader || typeof authHeader !== 'string') {
      return null;
    }
    const [scheme, token] = authHeader.trim().split(/\s+/);
    if (!scheme || scheme.toLowerCase() !== 'bearer' || !token) {
      return null;
    }
    return token;
  }

  private async verifyToken(token: string): Promise<SupabaseJwtPayload> {
    const jwtSecret = this.configService.get<string>('supabase.jwtSecret', '');

    if (jwtSecret) {
      try {
        const decoded = jwt.verify(token, jwtSecret, {
          algorithms: ['HS256'],
        });
        if (typeof decoded === 'string') {
          throw new UnauthorizedException('Invalid JWT payload format');
        }
        return decoded as SupabaseJwtPayload;
      } catch {
        throw new UnauthorizedException('Invalid or expired Supabase access token');
      }
    }

    // Fallback: verify against Supabase Auth server when SUPABASE_JWT_SECRET is omitted (e.g. asymmetric keys)
    try {
      const { data, error } = await this.supabaseService.getAnonClient().auth.getUser(token);
      if (error || !data.user) {
        throw new UnauthorizedException('Invalid or expired Supabase access token');
      }
      return {
        sub: data.user.id,
        email: data.user.email,
        user_metadata: {
          email_verified: Boolean(data.user.email_confirmed_at),
          display_name:
            (data.user.user_metadata?.display_name as string | undefined) ||
            (data.user.user_metadata?.full_name as string | undefined),
        },
        app_metadata: {
          provider: data.user.app_metadata?.provider as string | undefined,
        },
      };
    } catch (err) {
      if (err instanceof UnauthorizedException) {
        throw err;
      }
      throw new UnauthorizedException('Unable to verify Supabase access token');
    }
  }

  private async loadOrCreateProfile(claims: SupabaseJwtPayload): Promise<ProfileRow> {
    const existing = await this.databaseService.query<ProfileRow>(
      `SELECT id, display_name, phone, role, preferred_currency, created_at, updated_at
       FROM public.profiles
       WHERE id = $1
       LIMIT 1`,
      [claims.sub],
    );

    if (existing.rows.length > 0) {
      return existing.rows[0];
    }

    const fallbackName =
      claims.user_metadata?.display_name ||
      claims.user_metadata?.full_name ||
      (claims.email ? claims.email.split('@')[0] : null);

    const inserted = await this.databaseService.query<ProfileRow>(
      `INSERT INTO public.profiles (id, display_name, role, preferred_currency)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO UPDATE SET updated_at = now()
       RETURNING id, display_name, phone, role, preferred_currency, created_at, updated_at`,
      [claims.sub, fallbackName, UserRole.Driver, CurrencyCode.NGN],
    );

    return inserted.rows[0];
  }
}
