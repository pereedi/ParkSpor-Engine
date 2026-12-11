import {
  ExecutionContext,
  ForbiddenException,
  HttpException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import * as jwt from 'jsonwebtoken';
import { DatabaseService } from '../database/database.service';
import {
  CurrencyCode,
  IdentityProvider,
  ProfileRow,
  UserRole,
} from '../database/database.types';
import { SupabaseService } from '../supabase/supabase.service';
import { AccountLinkingService } from './account-linking.service';
import { AuthService } from './auth.service';
import { RolesGuard } from './guards/roles.guard';
import { SupabaseJwtGuard } from './guards/supabase-jwt.guard';
import {
  IKingsChatAuthProvider,
  resolveKingsChatDisplayName,
} from './providers/kingschat-auth.provider';

describe('Stage 3: Auth, Account Linking, JWT Guard & Roles Guard', () => {
  const testSecret = 'test-supabase-jwt-secret-at-least-32-chars-long';

  const sampleProfile: ProfileRow = {
    id: '00000000-0000-4000-8000-000000000004',
    display_name: 'Tunde Adeyemi',
    phone: '+2348000000004',
    role: UserRole.Driver,
    preferred_currency: CurrencyCode.NGN,
    created_at: '2026-12-02T12:00:00.000Z',
    updated_at: '2026-12-02T12:00:00.000Z',
  };

  describe('resolveKingsChatDisplayName', () => {
    it('falls back to KingsChat user ID when username and displayName are absent', () => {
      expect(
        resolveKingsChatDisplayName({
          id: 'kc_user_99182',
          username: null,
          displayName: undefined,
          email: null,
          emailVerified: false,
        }),
      ).toBe('kc_user_99182');
    });

    it('uses username when displayName is absent', () => {
      expect(
        resolveKingsChatDisplayName({
          id: 'kc_user_99182',
          username: 'pastor_chris_fan',
          emailVerified: true,
        }),
      ).toBe('pastor_chris_fan');
    });
  });

  describe('SupabaseJwtGuard & RolesGuard', () => {
    const mockDb = {
      query: jest.fn(),
    } as unknown as DatabaseService;

    const mockConfig = {
      get: jest.fn((key: string) =>
        key === 'supabase.jwtSecret' ? testSecret : '',
      ),
    } as unknown as ConfigService;

    const mockSupabase = {} as SupabaseService;
    const reflector = new Reflector();

    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('verifies a valid HS256 Supabase JWT and attaches user + role to request', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [sampleProfile] });
      const guard = new SupabaseJwtGuard(
        reflector,
        mockConfig,
        mockDb,
        mockSupabase,
      );

      const token = jwt.sign(
        {
          sub: sampleProfile.id,
          email: 'tunde.driver@example.com',
          user_metadata: { email_verified: true },
          app_metadata: { provider: 'email' },
        },
        testSecret,
        { algorithm: 'HS256', expiresIn: '1h' },
      );

      const req: Record<string, unknown> = {
        headers: { authorization: `Bearer ${token}` },
      };

      const ctx = {
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({ getRequest: () => req }),
      } as unknown as ExecutionContext;

      await expect(guard.canActivate(ctx)).resolves.toBe(true);
      expect(req.user).toMatchObject({
        id: sampleProfile.id,
        email: 'tunde.driver@example.com',
        role: UserRole.Driver,
      });
    });

    it('rejects tampered or missing tokens with UnauthorizedException', async () => {
      const guard = new SupabaseJwtGuard(
        reflector,
        mockConfig,
        mockDb,
        mockSupabase,
      );

      const badToken = jwt.sign({ sub: sampleProfile.id }, 'wrong-secret');
      const ctx = {
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({ headers: { authorization: `Bearer ${badToken}` } }),
        }),
      } as unknown as ExecutionContext;

      await expect(guard.canActivate(ctx)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('enforces driver, owner, and admin roles in RolesGuard', () => {
      const customReflector = {
        getAllAndOverride: jest.fn().mockReturnValue([UserRole.Owner, UserRole.Admin]),
      } as unknown as Reflector;
      const rolesGuard = new RolesGuard(customReflector);

      const driverCtx = {
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({ user: { id: 'u1', role: UserRole.Driver } }),
        }),
      } as unknown as ExecutionContext;

      expect(() => rolesGuard.canActivate(driverCtx)).toThrow(
        ForbiddenException,
      );

      const ownerCtx = {
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({ user: { id: 'u2', role: UserRole.Owner } }),
        }),
      } as unknown as ExecutionContext;

      expect(rolesGuard.canActivate(ownerCtx)).toBe(true);
    });
  });

  describe('AccountLinkingService', () => {
    it('links to an existing account when verified email matches', async () => {
      const mockQuery = jest
        .fn()
        // 1. select from identities -> none
        .mockResolvedValueOnce({ rows: [] })
        // 2. select from auth.users with verified email -> match!
        .mockResolvedValueOnce({
          rows: [{ id: sampleProfile.id, email: 'tunde.driver@example.com' }],
        })
        // 3. ensureProfile
        .mockResolvedValueOnce({ rows: [sampleProfile] })
        // 4. ensureIdentityLinked
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'ident-1',
              user_id: sampleProfile.id,
              provider: IdentityProvider.KingsChat,
              provider_user_id: 'kc_777',
              email: 'tunde.driver@example.com',
              created_at: '2026-12-02T12:00:00.000Z',
            },
          ],
        });

      const service = new AccountLinkingService(
        { query: mockQuery } as unknown as DatabaseService,
        {} as SupabaseService,
      );

      const result = await service.findOrCreateAndLinkUser({
        provider: IdentityProvider.KingsChat,
        providerUserId: 'kc_777',
        email: 'Tunde.Driver@example.com',
        emailVerified: true,
        displayName: null,
      });

      expect(result.linkedExistingAccount).toBe(true);
      expect(result.userId).toBe(sampleProfile.id);
    });

    it('never links to an existing account when emailVerified is false', async () => {
      const createUserMock = jest.fn().mockResolvedValue({
        data: { user: { id: 'new-user-uuid' } },
        error: null,
      });

      const mockQuery = jest
        .fn()
        // 1. select from identities -> none
        .mockResolvedValueOnce({ rows: [] })
        // 2. ensureProfile (skips auth.users email lookup because emailVerified=false!)
        .mockResolvedValueOnce({
          rows: [{ ...sampleProfile, id: 'new-user-uuid' }],
        })
        // 3. ensureIdentityLinked
        .mockResolvedValueOnce({ rows: [{}] });

      const service = new AccountLinkingService(
        { query: mockQuery } as unknown as DatabaseService,
        {
          getAdminClient: () => ({
            auth: { admin: { createUser: createUserMock } },
          }),
        } as unknown as SupabaseService,
      );

      const result = await service.findOrCreateAndLinkUser({
        provider: IdentityProvider.KingsChat,
        providerUserId: 'kc_unverified_1',
        email: 'tunde.driver@example.com',
        emailVerified: false,
      });

      expect(result.linkedExistingAccount).toBe(false);
      expect(result.userId).toBe('new-user-uuid');
      expect(createUserMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('AuthService KingsChat flow', () => {
    it('returns Coming Soon (501) when KingsChat is disabled', async () => {
      const disabledProvider: IKingsChatAuthProvider = {
        isEnabled: () => false,
        exchangeCodeForTokens: jest.fn(),
        fetchUserProfile: jest.fn(),
      };

      const authService = new AuthService(
        {} as SupabaseService,
        {} as DatabaseService,
        {} as AccountLinkingService,
        disabledProvider,
      );

      expect(authService.getProviders().kingschat.status).toBe('coming_soon');
      await expect(
        authService.handleKingsChatCallback({ code: 'abc' }),
      ).rejects.toThrow(HttpException);
    });

    it('exchanges code, falls back to KingsChat ID when username missing, links account, and returns Supabase session when enabled', async () => {
      const enabledProvider: IKingsChatAuthProvider = {
        isEnabled: () => true,
        exchangeCodeForTokens: jest
          .fn()
          .mockResolvedValue({ accessToken: 'kc-access-tok' }),
        fetchUserProfile: jest.fn().mockResolvedValue({
          id: 'kc_id_555',
          username: undefined,
          displayName: null,
          email: 'tunde.driver@example.com',
          emailVerified: true,
        }),
      };

      const mockLinking = {
        findOrCreateAndLinkUser: jest.fn().mockResolvedValue({
          userId: sampleProfile.id,
          email: 'tunde.driver@example.com',
          linkedExistingAccount: true,
          profile: sampleProfile,
        }),
      } as unknown as AccountLinkingService;

      const mockSupabase = {
        getAdminClient: () => ({
          auth: {
            admin: {
              generateLink: jest.fn().mockResolvedValue({
                data: { properties: { hashed_token: 'hash-123' } },
                error: null,
              }),
            },
          },
        }),
        getAnonClient: () => ({
          auth: {
            verifyOtp: jest.fn().mockResolvedValue({
              data: {
                session: {
                  access_token: 'supa-jwt-token',
                  refresh_token: 'supa-refresh-token',
                  expires_in: 3600,
                },
              },
              error: null,
            }),
          },
        }),
      } as unknown as SupabaseService;

      const authService = new AuthService(
        mockSupabase,
        {} as DatabaseService,
        mockLinking,
        enabledProvider,
      );

      const session = await authService.handleKingsChatCallback({
        code: 'oauth-code-1',
      });

      expect(mockLinking.findOrCreateAndLinkUser).toHaveBeenCalledWith(
        expect.objectContaining({
          provider: IdentityProvider.KingsChat,
          providerUserId: 'kc_id_555',
          displayName: 'kc_id_555',
        }),
      );
      expect(session.accessToken).toBe('supa-jwt-token');
      expect(session.user.id).toBe(sampleProfile.id);
    });
  });
});
