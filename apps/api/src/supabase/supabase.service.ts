import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

@Injectable()
export class SupabaseService {
  private readonly logger = new Logger(SupabaseService.name);
  private anonClient: SupabaseClient | null = null;
  private adminClient: SupabaseClient | null = null;

  constructor(private readonly configService: ConfigService) {}

  getAnonClient(): SupabaseClient {
    if (!this.anonClient) {
      const url = this.configService.get<string>('supabase.url', '');
      const anonKey = this.configService.get<string>('supabase.anonKey', '');
      if (!url || !anonKey) {
        this.logger.warn('SUPABASE_URL or SUPABASE_ANON_KEY is not configured.');
        throw new ServiceUnavailableException(
          'Supabase Auth client is not configured on this server.',
        );
      }
      this.anonClient = createClient(url, anonKey, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      });
    }
    return this.anonClient;
  }

  getAdminClient(): SupabaseClient {
    if (!this.adminClient) {
      const url = this.configService.get<string>('supabase.url', '');
      const serviceRoleKey = this.configService.get<string>(
        'supabase.serviceRoleKey',
        '',
      );
      if (!url || !serviceRoleKey) {
        this.logger.warn(
          'SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not configured.',
        );
        throw new ServiceUnavailableException(
          'Supabase Admin client is not configured on this server.',
        );
      }
      this.adminClient = createClient(url, serviceRoleKey, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      });
    }
    return this.adminClient;
  }
}
