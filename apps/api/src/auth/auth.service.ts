import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import {
  CurrencyCode,
  IdentityProvider,
  ProfileRow,
} from '../database/database.types';
import { SupabaseService } from '../supabase/supabase.service';
import { AccountLinkingService } from './account-linking.service';
import { AuthenticatedUser } from './decorators/current-user.decorator';
import {
  AuthProvidersResponseDto,
  AuthSessionResponseDto,
  EmailLoginDto,
  EmailSignupDto,
  GoogleOAuthDto,
  GoogleOAuthUrlResponseDto,
  KingsChatCallbackDto,
  MeResponseDto,
  RefreshSessionDto,
  UpdateProfileDto,
  UserProfileDto,
} from './dto/auth.dto';
import {
  IKingsChatAuthProvider,
  KINGSCHAT_AUTH_PROVIDER,
  resolveKingsChatDisplayName,
} from './providers/kingschat-auth.provider';

@Injectable()
export class AuthService {
  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly databaseService: DatabaseService,
    private readonly accountLinkingService: AccountLinkingService,
    @Inject(KINGSCHAT_AUTH_PROVIDER)
    private readonly kingsChatProvider: IKingsChatAuthProvider,
  ) {}

  getProviders(): AuthProvidersResponseDto {
    const kcEnabled = this.kingsChatProvider.isEnabled();
    return {
      email: { enabled: true, status: 'active' },
      google: { enabled: true, status: 'active' },
      kingschat: kcEnabled
        ? { enabled: true, status: 'active' }
        : {
            enabled: false,
            status: 'coming_soon',
            message: 'Login with KingsChat is coming soon.',
          },
    };
  }

  async signUpWithEmail(dto: EmailSignupDto): Promise<AuthSessionResponseDto> {
    const anonClient = this.supabaseService.getAnonClient();
    const { data, error } = await anonClient.auth.signUp({
      email: dto.email.trim().toLowerCase(),
      password: dto.password,
      options: {
        data: {
          display_name: dto.displayName,
          phone: dto.phone,
        },
      },
    });

    if (error || !data.user) {
      if (error?.message?.toLowerCase().includes('invalid api key')) {
        throw new InternalServerErrorException(
          'Supabase Auth API key is misconfigured on the server (check SUPABASE_ANON_KEY in .env).',
        );
      }
      throw new BadRequestException(error?.message || 'Unable to create account');
    }

    const profile = await this.accountLinkingService.ensureProfile(
      data.user.id,
      dto.displayName ?? data.user.email?.split('@')[0] ?? null,
      dto.phone ?? null,
      dto.preferredCurrency ?? CurrencyCode.NGN,
    );

    await this.accountLinkingService.ensureIdentityLinked({
      userId: data.user.id,
      provider: IdentityProvider.Email,
      providerUserId: data.user.id,
      email: data.user.email ?? dto.email,
    });

    return {
      accessToken: data.session?.access_token ?? null,
      refreshToken: data.session?.refresh_token ?? null,
      expiresIn: data.session?.expires_in ?? null,
      tokenType: 'bearer',
      user: this.toUserProfileDto(profile, data.user.email ?? dto.email),
    };
  }

  async loginWithEmail(dto: EmailLoginDto): Promise<AuthSessionResponseDto> {
    const anonClient = this.supabaseService.getAnonClient();
    const { data, error } = await anonClient.auth.signInWithPassword({
      email: dto.email.trim().toLowerCase(),
      password: dto.password,
    });

    if (error || !data.user || !data.session) {
      if (error?.message?.toLowerCase().includes('invalid api key')) {
        throw new InternalServerErrorException(
          'Supabase Auth API key is misconfigured on the server (check SUPABASE_ANON_KEY in .env).',
        );
      }
      throw new UnauthorizedException(
        error?.message || 'Invalid email or password',
      );
    }

    const profile = await this.accountLinkingService.ensureProfile(
      data.user.id,
      (data.user.user_metadata?.display_name as string | undefined) ??
        data.user.email?.split('@')[0] ??
        null,
    );

    await this.accountLinkingService.ensureIdentityLinked({
      userId: data.user.id,
      provider: IdentityProvider.Email,
      providerUserId: data.user.id,
      email: data.user.email ?? dto.email,
    });

    return {
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      expiresIn: data.session.expires_in,
      tokenType: 'bearer',
      user: this.toUserProfileDto(profile, data.user.email ?? dto.email),
    };
  }

  async initiateGoogleLogin(
    dto: GoogleOAuthDto,
  ): Promise<GoogleOAuthUrlResponseDto> {
    const anonClient = this.supabaseService.getAnonClient();
    const { data, error } = await anonClient.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: dto.redirectTo,
        skipBrowserRedirect: true,
      },
    });

    if (error || !data.url) {
      throw new BadRequestException(
        error?.message || 'Failed to generate Google OAuth redirect URL',
      );
    }

    return {
      provider: 'google',
      url: data.url,
    };
  }

  async refreshSession(dto: RefreshSessionDto): Promise<AuthSessionResponseDto> {
    const anonClient = this.supabaseService.getAnonClient();
    const { data, error } = await anonClient.auth.refreshSession({
      refresh_token: dto.refreshToken,
    });

    if (error || !data.session || !data.user) {
      throw new UnauthorizedException(
        error?.message || 'Invalid or expired refresh token',
      );
    }

    const profile = await this.accountLinkingService.ensureProfile(
      data.user.id,
      (data.user.user_metadata?.display_name as string | undefined) ?? null,
    );

    return {
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      expiresIn: data.session.expires_in,
      tokenType: 'bearer',
      user: this.toUserProfileDto(profile, data.user.email ?? null),
    };
  }

  async handleKingsChatCallback(
    dto: KingsChatCallbackDto,
  ): Promise<AuthSessionResponseDto> {
    if (!this.kingsChatProvider.isEnabled()) {
      throw new HttpException(
        {
          statusCode: HttpStatus.NOT_IMPLEMENTED,
          error: 'Coming Soon',
          message: 'Login with KingsChat is coming soon.',
          provider: 'kingschat',
          status: 'coming_soon',
        },
        HttpStatus.NOT_IMPLEMENTED,
      );
    }

    const tokens = await this.kingsChatProvider.exchangeCodeForTokens(dto.code);
    const kcProfile = await this.kingsChatProvider.fetchUserProfile(
      tokens.accessToken,
    );

    // Do NOT assume `username` exists — fall back to KingsChat user ID
    const displayName = resolveKingsChatDisplayName(kcProfile);

    const linked = await this.accountLinkingService.findOrCreateAndLinkUser({
      provider: IdentityProvider.KingsChat,
      providerUserId: kcProfile.id,
      email: kcProfile.email,
      emailVerified: kcProfile.emailVerified,
      displayName,
    });

    // Issue a native Supabase session (same JWT format as Email and Google)
    const userEmailForLink =
      linked.email ||
      `${IdentityProvider.KingsChat}_${kcProfile.id}@users.parkspot.invalid`;

    const adminClient = this.supabaseService.getAdminClient();
    const { data: linkData, error: linkError } =
      await adminClient.auth.admin.generateLink({
        type: 'magiclink',
        email: userEmailForLink,
      });

    const hashedToken = linkData?.properties?.hashed_token;
    if (linkError || !hashedToken) {
      throw new InternalServerErrorException(
        `Failed to mint Supabase session for KingsChat user: ${linkError?.message ?? 'missing token hash'}`,
      );
    }

    const anonClient = this.supabaseService.getAnonClient();
    const { data: otpData, error: otpError } = await anonClient.auth.verifyOtp({
      token_hash: hashedToken,
      type: 'magiclink',
    });

    if (otpError || !otpData.session) {
      throw new InternalServerErrorException(
        `Failed to exchange Supabase session token: ${otpError?.message ?? 'missing session'}`,
      );
    }

    return {
      accessToken: otpData.session.access_token,
      refreshToken: otpData.session.refresh_token,
      expiresIn: otpData.session.expires_in,
      tokenType: 'bearer',
      user: this.toUserProfileDto(linked.profile, linked.email),
    };
  }

  async getMe(currentUser: AuthenticatedUser): Promise<MeResponseDto> {
    if (
      currentUser.provider === IdentityProvider.Google ||
      currentUser.provider === IdentityProvider.Email
    ) {
      await this.accountLinkingService.ensureIdentityLinked({
        userId: currentUser.id,
        provider: currentUser.provider as IdentityProvider,
        providerUserId: currentUser.id,
        email: currentUser.email ?? null,
      });
    }

    const profileRes = await this.databaseService.query<ProfileRow>(
      `SELECT id, display_name, phone, role, preferred_currency, created_at, updated_at
       FROM public.profiles
       WHERE id = $1
       LIMIT 1`,
      [currentUser.id],
    );

    const profile =
      profileRes.rows[0] ??
      (await this.accountLinkingService.ensureProfile(
        currentUser.id,
        currentUser.displayName ?? null,
      ));

    const identities = await this.accountLinkingService.getLinkedIdentities(
      currentUser.id,
    );

    return {
      profile: this.toUserProfileDto(profile, currentUser.email ?? null),
      identities: identities.map((row) => ({
        provider: row.provider,
        providerUserId: row.provider_user_id,
        email: row.email,
        createdAt: row.created_at,
      })),
    };
  }

  async updateMe(
    userId: string,
    email: string | undefined,
    dto: UpdateProfileDto,
  ): Promise<UserProfileDto> {
    const res = await this.databaseService.query<ProfileRow>(
      `UPDATE public.profiles
       SET display_name = COALESCE($2, display_name),
           phone = COALESCE($3, phone),
           preferred_currency = COALESCE($4, preferred_currency),
           updated_at = now()
       WHERE id = $1
       RETURNING id, display_name, phone, role, preferred_currency, created_at, updated_at`,
      [
        userId,
        dto.displayName ?? null,
        dto.phone ?? null,
        dto.preferredCurrency ?? null,
      ],
    );

    if (res.rows.length === 0) {
      const created = await this.accountLinkingService.ensureProfile(
        userId,
        dto.displayName ?? null,
        dto.phone ?? null,
        dto.preferredCurrency ?? CurrencyCode.NGN,
      );
      return this.toUserProfileDto(created, email ?? null);
    }

    return this.toUserProfileDto(res.rows[0], email ?? null);
  }

  private toUserProfileDto(
    profile: ProfileRow,
    email: string | null,
  ): UserProfileDto {
    return {
      id: profile.id,
      email,
      displayName: profile.display_name,
      phone: profile.phone,
      role: profile.role,
      preferredCurrency: profile.preferred_currency,
    };
  }
}
