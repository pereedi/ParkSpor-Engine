import { Global, Module } from '@nestjs/common';
import { AccountLinkingService } from './account-linking.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { RolesGuard } from './guards/roles.guard';
import { SupabaseJwtGuard } from './guards/supabase-jwt.guard';
import {
  KINGSCHAT_AUTH_PROVIDER,
  KingsChatAuthService,
} from './providers/kingschat-auth.provider';

@Global()
@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    AccountLinkingService,
    SupabaseJwtGuard,
    RolesGuard,
    KingsChatAuthService,
    {
      provide: KINGSCHAT_AUTH_PROVIDER,
      useExisting: KingsChatAuthService,
    },
  ],
  exports: [
    AuthService,
    AccountLinkingService,
    SupabaseJwtGuard,
    RolesGuard,
    KINGSCHAT_AUTH_PROVIDER,
  ],
})
export class AuthModule {}
