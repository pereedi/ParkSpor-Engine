import {
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export const KINGSCHAT_AUTH_PROVIDER = Symbol('KINGSCHAT_AUTH_PROVIDER');

export interface KingsChatTokens {
  accessToken: string;
  refreshToken?: string;
  expiresInSeconds?: number;
}

export interface KingsChatUserProfile {
  /** KingsChat unique user identifier (used when username is absent) */
  id: string;
  /** Optional — never assumed to be present; fall back to `id` */
  username?: string | null;
  displayName?: string | null;
  email?: string | null;
  emailVerified: boolean;
}

export interface IKingsChatAuthProvider {
  isEnabled(): boolean;
  exchangeCodeForTokens(code: string): Promise<KingsChatTokens>;
  fetchUserProfile(accessToken: string): Promise<KingsChatUserProfile>;
}

/**
 * Resolve a safe display name for a KingsChat profile without assuming `username` exists.
 * Falls back to the KingsChat user ID per Stage 3 requirements.
 */
export function resolveKingsChatDisplayName(profile: KingsChatUserProfile): string {
  const candidate =
    profile.displayName?.trim() || profile.username?.trim() || profile.id.trim();
  return candidate;
}

@Injectable()
export class KingsChatAuthService implements IKingsChatAuthProvider {
  constructor(private readonly configService: ConfigService) {}

  isEnabled(): boolean {
    return this.configService.get<boolean>('kingschat.enabled', false);
  }

  private assertEnabledAndConfigured(): {
    clientId: string;
    clientSecret: string;
    redirectUrl: string;
    apiKey: string;
  } {
    if (!this.isEnabled()) {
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

    const clientId = this.configService.get<string>('kingschat.clientId', '');
    const clientSecret = this.configService.get<string>('kingschat.clientSecret', '');
    const redirectUrl = this.configService.get<string>('kingschat.redirectUrl', '');
    const apiKey = this.configService.get<string>('kingschat.apiKey', '');

    if (!clientId || !clientSecret || !redirectUrl || !apiKey) {
      throw new InternalServerErrorException(
        'KingsChat OAuth environment variables (KINGSCHAT_CLIENT_ID, KINGSCHAT_CLIENT_SECRET, KINGSCHAT_REDIRECT_URL, KINGSCHAT_API_KEY) are incomplete.',
      );
    }

    return { clientId, clientSecret, redirectUrl, apiKey };
  }

  async exchangeCodeForTokens(_code: string): Promise<KingsChatTokens> {
    const { apiKey } = this.assertEnabledAndConfigured();

    // Ensure api-key header preparation is explicitly wired and never hardcoded
    const _headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'api-key': apiKey,
    };
    void _headers;

    // TODO(kingschat-docs): Wire exact KingsChat OAuth token exchange URL and request/response body
    // once official KingsChat developer documentation is provided (do not invent endpoint paths).
    throw new HttpException(
      {
        statusCode: HttpStatus.NOT_IMPLEMENTED,
        error: 'Coming Soon',
        message:
          'KingsChat OAuth token exchange endpoint awaits official KingsChat API docs.',
      },
      HttpStatus.NOT_IMPLEMENTED,
    );
  }

  async fetchUserProfile(_accessToken: string): Promise<KingsChatUserProfile> {
    const { apiKey } = this.assertEnabledAndConfigured();

    const _headers: Record<string, string> = {
      Authorization: `Bearer ${_accessToken}`,
      'api-key': apiKey,
    };
    void _headers;

    // TODO(kingschat-docs): Wire exact KingsChat user profile endpoint path and field mapping
    // once official KingsChat developer documentation is provided.
    // Remember: do not assume `username` exists — fall back to the KingsChat user ID.
    throw new HttpException(
      {
        statusCode: HttpStatus.NOT_IMPLEMENTED,
        error: 'Coming Soon',
        message:
          'KingsChat profile endpoint awaits official KingsChat API docs.',
      },
      HttpStatus.NOT_IMPLEMENTED,
    );
  }
}
