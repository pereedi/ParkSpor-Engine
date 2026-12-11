import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { HealthCheckResponseDto, HealthService } from './health.service';

export class HealthQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  echo?: string;
}

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({
    summary: 'Service and PostGIS database health check',
    description:
      'Returns live API readiness, uptime, environment, and PostgreSQL/PostGIS pool connectivity.',
  })
  @ApiQuery({
    name: 'echo',
    required: false,
    description: 'Optional diagnostic echo token (max 64 chars)',
  })
  @ApiOkResponse({ type: HealthCheckResponseDto })
  async getHealth(
    @Query() query: HealthQueryDto,
  ): Promise<HealthCheckResponseDto & { echo?: string }> {
    const status = await this.healthService.check();
    return query.echo ? { ...status, echo: query.echo } : status;
  }
}
