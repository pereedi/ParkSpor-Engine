import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AuthService } from './auth.service';
import {
  AuthenticatedUser,
  CurrentUser,
} from './decorators/current-user.decorator';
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
import { SupabaseJwtGuard } from './guards/supabase-jwt.guard';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get('providers')
  @ApiOperation({
    summary: 'List available sign-in providers and status (Email, Google, KingsChat)',
  })
  @ApiOkResponse({ type: AuthProvidersResponseDto })
  getProviders(): AuthProvidersResponseDto {
    return this.authService.getProviders();
  }

  @Post('signup')
  @ApiOperation({ summary: 'Register with email and password via Supabase Auth' })
  @ApiCreatedResponse({ type: AuthSessionResponseDto })
  async signUp(@Body() dto: EmailSignupDto): Promise<AuthSessionResponseDto> {
    return this.authService.signUpWithEmail(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in with email and password via Supabase Auth' })
  @ApiOkResponse({ type: AuthSessionResponseDto })
  async login(@Body() dto: EmailLoginDto): Promise<AuthSessionResponseDto> {
    return this.authService.loginWithEmail(dto);
  }

  @Post('google')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Generate Supabase Google OAuth redirect URL for web or mobile',
  })
  @ApiOkResponse({ type: GoogleOAuthUrlResponseDto })
  async googleLogin(
    @Body() dto: GoogleOAuthDto,
  ): Promise<GoogleOAuthUrlResponseDto> {
    return this.authService.initiateGoogleLogin(dto);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh a Supabase JWT session' })
  @ApiOkResponse({ type: AuthSessionResponseDto })
  async refresh(
    @Body() dto: RefreshSessionDto,
  ): Promise<AuthSessionResponseDto> {
    return this.authService.refreshSession(dto);
  }

  @Post('kingschat/callback')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Exchange KingsChat OAuth callback code for a unified Supabase session (currently Coming Soon)',
  })
  @ApiOkResponse({ type: AuthSessionResponseDto })
  @ApiResponse({
    status: 501,
    description: 'Login with KingsChat is coming soon (when KINGSCHAT_ENABLED=false)',
  })
  async kingsChatCallback(
    @Body() dto: KingsChatCallbackDto,
  ): Promise<AuthSessionResponseDto> {
    return this.authService.handleKingsChatCallback(dto);
  }

  @Get('me')
  @UseGuards(SupabaseJwtGuard)
  @ApiBearerAuth('supabase-jwt')
  @ApiOperation({
    summary: 'Get current authenticated user profile and linked identities',
  })
  @ApiOkResponse({ type: MeResponseDto })
  async getMe(@CurrentUser() user: AuthenticatedUser): Promise<MeResponseDto> {
    return this.authService.getMe(user);
  }

  @Patch('me')
  @UseGuards(SupabaseJwtGuard)
  @ApiBearerAuth('supabase-jwt')
  @ApiOperation({
    summary: 'Update current user display name, phone, or preferred currency',
  })
  @ApiOkResponse({ type: UserProfileDto })
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
  ): Promise<UserProfileDto> {
    return this.authService.updateMe(user.id, user.email, dto);
  }
}
