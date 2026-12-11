import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { GeocodingService } from '../geocoding/geocoding.service';
import {
  AdviceQueryDto,
  CoverageNotifyDto,
  CoverageQueryDto,
  GeocodeQueryDto,
} from './dto/lots.dto';
import { LotsService } from './lots.service';

@ApiTags('Discovery & Coverage')
@Controller()
export class DiscoveryController {
  constructor(
    private readonly lotsService: LotsService,
    private readonly geocodingService: GeocodingService,
  ) {}

  @Get('advice')
  @ApiOperation({
    summary:
      'Rank top 3 parking lots near destination by walking time, price, and availability with a short reason for each',
  })
  @ApiOkResponse({ description: 'Top 3 ranked parking recommendations' })
  async getAdvice(@Query() query: AdviceQueryDto) {
    return this.lotsService.getParkingAdvice(query);
  }

  @Get('geocode')
  @ApiOperation({
    summary: 'Forward-geocode an address, landmark, or city query',
  })
  @ApiOkResponse({ description: 'Matched geographic places' })
  async geocode(@Query() query: GeocodeQueryDto) {
    return this.geocodingService.search(query.q, query.limit);
  }

  @Get('coverage')
  @ApiOperation({
    summary: 'Check whether ParkSpot has active parking coverage near coordinates',
  })
  @ApiOkResponse({ description: 'Coverage availability summary' })
  async getCoverage(@Query() query: CoverageQueryDto) {
    return this.lotsService.checkCoverage(query);
  }

  @Post('coverage/notify')
  @ApiOperation({
    summary: 'Register interest to be notified when ParkSpot launches in an uncovered city',
  })
  @ApiCreatedResponse({ description: 'Coverage notification request saved' })
  async notifyCoverage(@Body() dto: CoverageNotifyDto) {
    return this.lotsService.submitCoverageNotification(dto);
  }
}
