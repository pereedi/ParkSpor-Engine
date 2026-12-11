import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  CurrencyCode,
  IdentityProvider,
  UserRole,
} from '../../database/database.types';

export class EmailSignupDto {
  @ApiProperty({ example: 'driver@example.com' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Please provide a valid email address.' })
  email: string;

  @ApiProperty({ example: 'StrongPass#2026', minLength: 8 })
  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters long.' })
  @MaxLength(128)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, {
    message:
      'Password must include at least one uppercase letter, one lowercase letter, and one number.',
  })
  password: string;

  @ApiPropertyOptional({ example: 'Tunde Adeyemi' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2, { message: 'Display name must be at least 2 characters.' })
  @MaxLength(100)
  displayName?: string;

  @ApiPropertyOptional({ example: '+2348012345678' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(/^\+?[0-9\s\-()]{7,20}$/, {
    message: 'Please provide a valid phone number.',
  })
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional({ enum: CurrencyCode, default: CurrencyCode.NGN })
  @IsOptional()
  @IsEnum(CurrencyCode)
  preferredCurrency?: CurrencyCode;
}

export class EmailLoginDto {
  @ApiProperty({ example: 'driver@example.com' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Please provide a valid email address.' })
  email: string;

  @ApiProperty({ example: 'StrongPass#2026' })
  @IsString()
  @IsNotEmpty({ message: 'Password is required.' })
  @MaxLength(128)
  password: string;
}

export class GoogleOAuthDto {
  @ApiPropertyOptional({
    example: 'http://localhost:5173/auth/callback',
    description:
      'Web URL or mobile deep link registered in Supabase Auth redirect allowlist',
  })
  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true })
  redirectTo?: string;
}

export class KingsChatCallbackDto {
  @ApiProperty({
    example: 'kc_oauth_code_abc123',
    description: 'Authorization code returned by KingsChat OAuth callback',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  code: string;

  @ApiPropertyOptional({
    example: 'csrf_state_xyz',
    description: 'Optional OAuth state parameter',
  })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  state?: string;
}

export class RefreshSessionDto {
  @ApiProperty({ example: 'supabase-refresh-token' })
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Tunde A.' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  displayName?: string;

  @ApiPropertyOptional({ example: '+2348099887766' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional({ enum: CurrencyCode, example: CurrencyCode.ESP })
  @IsOptional()
  @IsEnum(CurrencyCode)
  preferredCurrency?: CurrencyCode;
}

export class UserProfileDto {
  @ApiProperty({ example: '00000000-0000-4000-8000-000000000004' })
  id: string;

  @ApiPropertyOptional({ example: 'driver@example.com', nullable: true })
  email: string | null;

  @ApiPropertyOptional({ example: 'Tunde Adeyemi', nullable: true })
  displayName: string | null;

  @ApiPropertyOptional({ example: '+2348000000004', nullable: true })
  phone: string | null;

  @ApiProperty({ enum: UserRole, example: UserRole.Driver })
  role: UserRole;

  @ApiProperty({ enum: CurrencyCode, example: CurrencyCode.NGN })
  preferredCurrency: CurrencyCode;
}

export class LinkedIdentityDto {
  @ApiProperty({ enum: IdentityProvider, example: IdentityProvider.Email })
  provider: IdentityProvider;

  @ApiProperty({ example: '00000000-0000-4000-8000-000000000004' })
  providerUserId: string;

  @ApiPropertyOptional({ example: 'driver@example.com', nullable: true })
  email: string | null;

  @ApiProperty({ example: '2026-12-02T12:00:00.000Z' })
  createdAt: string;
}

export class AuthSessionResponseDto {
  @ApiPropertyOptional({
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    nullable: true,
    description:
      'Supabase JWT access token (null only if email confirmation is required before first login)',
  })
  accessToken: string | null;

  @ApiPropertyOptional({ example: 'v1.refresh-token...', nullable: true })
  refreshToken: string | null;

  @ApiPropertyOptional({ example: 3600, nullable: true })
  expiresIn: number | null;

  @ApiProperty({ example: 'bearer' })
  tokenType: string;

  @ApiProperty({ type: UserProfileDto })
  user: UserProfileDto;
}

export class GoogleOAuthUrlResponseDto {
  @ApiProperty({ example: 'google' })
  provider: 'google';

  @ApiProperty({
    example:
      'http://127.0.0.1:54321/auth/v1/authorize?provider=google&redirect_to=http%3A%2F%2Flocalhost%3A5173%2Fauth%2Fcallback',
  })
  url: string;
}

export class AuthProvidersResponseDto {
  @ApiProperty({ example: { enabled: true, status: 'active' } })
  email: { enabled: boolean; status: 'active' };

  @ApiProperty({ example: { enabled: true, status: 'active' } })
  google: { enabled: boolean; status: 'active' };

  @ApiProperty({
    example: {
      enabled: false,
      status: 'coming_soon',
      message: 'Login with KingsChat is coming soon.',
    },
  })
  kingschat: {
    enabled: boolean;
    status: 'active' | 'coming_soon';
    message?: string;
  };
}

export class MeResponseDto {
  @ApiProperty({ type: UserProfileDto })
  profile: UserProfileDto;

  @ApiProperty({ type: [LinkedIdentityDto] })
  identities: LinkedIdentityDto[];
}
