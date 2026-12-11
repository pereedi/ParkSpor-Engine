import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { DatabaseService } from '../database/database.service';
import {
  CurrencyCode,
  IdentityProvider,
  IdentityRow,
  ProfileRow,
  UserRole,
} from '../database/database.types';
import { SupabaseService } from '../supabase/supabase.service';

export interface ExternalIdentityInput {
  provider: IdentityProvider;
  providerUserId: string;
  email?: string | null;
  emailVerified: boolean;
  displayName?: string | null;
}

export interface AccountLinkResult {
  userId: string;
  email: string | null;
  linkedExistingAccount: boolean;
  profile: ProfileRow;
}

@Injectable()
export class AccountLinkingService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly supabaseService: SupabaseService,
  ) {}

  /**
   * Ensures an identity link exists for a known Supabase user (e.g. after Email or Google login).
   */
  async ensureIdentityLinked(params: {
    userId: string;
    provider: IdentityProvider;
    providerUserId: string;
    email?: string | null;
  }): Promise<IdentityRow> {
    const normalizedEmail = params.email ? params.email.trim().toLowerCase() : null;

    const result = await this.databaseService.query<IdentityRow>(
      `INSERT INTO public.identities (user_id, provider, provider_user_id, email)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (provider, provider_user_id)
       DO UPDATE SET email = COALESCE(EXCLUDED.email, public.identities.email)
       RETURNING id, user_id, provider, provider_user_id, email, created_at`,
      [params.userId, params.provider, params.providerUserId, normalizedEmail],
    );

    return result.rows[0];
  }

  /**
   * Resolves an external OAuth login (e.g. KingsChat) to a single unified ParkSpot user:
   * 1. Exact match in `public.identities` by `(provider, provider_user_id)`
   * 2. Verified-email match in `auth.users` ONLY when `emailVerified === true`
   * 3. Provision a new Supabase Auth user + profile + identity link
   */
  async findOrCreateAndLinkUser(
    input: ExternalIdentityInput,
  ): Promise<AccountLinkResult> {
    const normalizedEmail = input.email ? input.email.trim().toLowerCase() : null;

    // 1. Check existing identity mapping
    const existingIdentity = await this.databaseService.query<{
      user_id: string;
      email: string | null;
    }>(
      `SELECT user_id, email
       FROM public.identities
       WHERE provider = $1 AND provider_user_id = $2
       LIMIT 1`,
      [input.provider, input.providerUserId],
    );

    if (existingIdentity.rows.length > 0) {
      const userId = existingIdentity.rows[0].user_id;
      const profile = await this.ensureProfile(userId, input.displayName ?? null);
      return {
        userId,
        email: existingIdentity.rows[0].email ?? normalizedEmail,
        linkedExistingAccount: true,
        profile,
      };
    }

    // 2. Match on verified email when available (never link unverified emails)
    if (normalizedEmail && input.emailVerified) {
      const verifiedUserMatch = await this.databaseService.query<{
        id: string;
        email: string;
      }>(
        `SELECT id, email
         FROM auth.users
         WHERE lower(email) = $1
           AND email_confirmed_at IS NOT NULL
         LIMIT 1`,
        [normalizedEmail],
      );

      if (verifiedUserMatch.rows.length > 0) {
        const matchedUserId = verifiedUserMatch.rows[0].id;
        const profile = await this.ensureProfile(
          matchedUserId,
          input.displayName ?? null,
        );
        await this.ensureIdentityLinked({
          userId: matchedUserId,
          provider: input.provider,
          providerUserId: input.providerUserId,
          email: normalizedEmail,
        });

        return {
          userId: matchedUserId,
          email: verifiedUserMatch.rows[0].email,
          linkedExistingAccount: true,
          profile,
        };
      }
    }

    // 3. Create new Supabase Auth user and link identity
    const syntheticEmail =
      normalizedEmail && input.emailVerified
        ? normalizedEmail
        : `${input.provider}_${input.providerUserId}@users.parkspot.invalid`;

    const { data, error } = await this.supabaseService
      .getAdminClient()
      .auth.admin.createUser({
        email: syntheticEmail,
        password: randomBytes(32).toString('hex'),
        email_confirm: Boolean(normalizedEmail && input.emailVerified),
        user_metadata: {
          display_name: input.displayName ?? input.providerUserId,
          provider: input.provider,
        },
      });

    if (error || !data.user) {
      throw new InternalServerErrorException(
        `Failed to create Supabase user for ${input.provider}: ${error?.message ?? 'unknown error'}`,
      );
    }

    const newUserId = data.user.id;
    const profile = await this.ensureProfile(
      newUserId,
      input.displayName ?? input.providerUserId,
    );

    await this.ensureIdentityLinked({
      userId: newUserId,
      provider: input.provider,
      providerUserId: input.providerUserId,
      email: normalizedEmail && input.emailVerified ? normalizedEmail : null,
    });

    return {
      userId: newUserId,
      email: normalizedEmail && input.emailVerified ? normalizedEmail : null,
      linkedExistingAccount: false,
      profile,
    };
  }

  async getLinkedIdentities(userId: string): Promise<IdentityRow[]> {
    const res = await this.databaseService.query<IdentityRow>(
      `SELECT id, user_id, provider, provider_user_id, email, created_at
       FROM public.identities
       WHERE user_id = $1
       ORDER BY created_at ASC`,
      [userId],
    );
    return res.rows;
  }

  async ensureProfile(
    userId: string,
    displayName: string | null,
    phone?: string | null,
    preferredCurrency: CurrencyCode = CurrencyCode.NGN,
  ): Promise<ProfileRow> {
    const res = await this.databaseService.query<ProfileRow>(
      `INSERT INTO public.profiles (id, display_name, phone, role, preferred_currency)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO UPDATE
       SET display_name = COALESCE(public.profiles.display_name, EXCLUDED.display_name),
           phone = COALESCE(public.profiles.phone, EXCLUDED.phone),
           updated_at = now()
       RETURNING id, display_name, phone, role, preferred_currency, created_at, updated_at`,
      [userId, displayName, phone ?? null, UserRole.Driver, preferredCurrency],
    );
    return res.rows[0];
  }
}
