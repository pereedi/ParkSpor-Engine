import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiProperty } from '@nestjs/swagger';
import { DatabaseService } from '../database/database.service';

export class HealthCheckResponseDto {
  @ApiProperty({ example: 'ok', enum: ['ok', 'degraded'] })
  status: 'ok' | 'degraded';

  @ApiProperty({ example: 'parkspot-api' })
  service: string;

  @ApiProperty({ example: 'development' })
  environment: string;

  @ApiProperty({ example: '2026-12-02T12:00:00.000Z' })
  timestamp: string;

  @ApiProperty({ example: 42.15 })
  uptimeSeconds: number;

  @ApiProperty({
    example: { connected: true, latencyMs: 3 },
  })
  database: {
    connected: boolean;
    latencyMs?: number;
    error?: string;
  };
}

@Injectable()
export class HealthService {
  constructor(
    private readonly configService: ConfigService,
    private readonly databaseService: DatabaseService,
  ) {}

  async check(): Promise<HealthCheckResponseDto> {
    const dbStatus = await this.databaseService.ping();

    return {
      status: dbStatus.connected ? 'ok' : 'degraded',
      service: 'parkspot-api',
      environment: this.configService.get<string>('nodeEnv', 'development'),
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime() * 100) / 100,
      database: dbStatus,
    };
  }
}
