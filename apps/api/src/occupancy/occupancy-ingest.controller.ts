import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import {
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { IngestOccupancyDto } from './dto/occupancy.dto';
import { OccupancyService } from './occupancy.service';

@ApiTags('Levels & Realtime')
@Controller('ingest')
export class OccupancyIngestController {
  constructor(private readonly occupancyService: OccupancyService) {}

  @Post('occupancy')
  @HttpCode(HttpStatus.OK)
  @ApiSecurity('lot-api-key')
  @ApiHeader({
    name: 'X-Lot-Api-Key',
    required: true,
    description: 'Per-lot sensor or staff API key',
  })
  @ApiOperation({
    summary:
      'Idempotent sensor/staff occupancy ingestion authenticated with a hashed per-lot API key',
  })
  @ApiOkResponse({
    description:
      'Updated lot/level occupancy state (returns stored snapshot with idempotentReplay=true on duplicate idempotencyKey)',
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid X-Lot-Api-Key' })
  async ingestOccupancy(
    @Headers('x-lot-api-key') apiKey: string | undefined,
    @Body() dto: IngestOccupancyDto,
  ) {
    return this.occupancyService.ingestOccupancy(apiKey, dto);
  }
}
