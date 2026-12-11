import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  InBoundsQueryDto,
  NearestLotsQueryDto,
  WalkRouteQueryDto,
} from './dto/lots.dto';
import { LotsService } from './lots.service';

@ApiTags('Lots')
@Controller('lots')
export class LotsController {
  constructor(private readonly lotsService: LotsService) {}

  @Get('nearest')
  @ApiOperation({
    summary:
      'Find nearest active parking lots using PostGIS ST_DWithin + distance ordering, with optional type/EV/covered filters, dual-currency prices and top-5 walking routes',
  })
  @ApiOkResponse({
    description:
      'Nearest active parking lots ordered by straight-line distance, with availability badge and NGN/Espees prices',
  })
  async getNearest(@Query() query: NearestLotsQueryDto) {
    return this.lotsService.findNearest(query);
  }

  @Get('in-bounds')
  @ApiOperation({
    summary: 'Load active parking lots within aerial map viewport bounds',
  })
  @ApiOkResponse({
    description: 'Active lots inside [west, south, east, north] bounding box',
  })
  async getInBounds(@Query() query: InBoundsQueryDto) {
    return this.lotsService.findInBounds(query);
  }

  @Get(':id/bays')
  @ApiOperation({
    summary:
      'List optional individual parking bays (e.g. EV-01, A-04) and Supabase Realtime filter for a lot',
  })
  @ApiParam({ name: 'id', description: 'Parking lot UUID' })
  @ApiOkResponse({ description: 'Individual bays (empty array if lot tracks levels only)' })
  async getLotBays(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.lotsService.getLotBays(id);
  }

  @Get(':id/walk-route')
  @ApiOperation({
    summary:
      'Get turn-by-turn walking directions and polyline between a parking lot and destination (supports reverse=true for Find My Car)',
  })
  @ApiParam({ name: 'id', description: 'Parking lot UUID' })
  @ApiOkResponse({ description: 'Walking route polyline and turn-by-turn steps' })
  async getLotWalkRoute(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: WalkRouteQueryDto,
  ) {
    return this.lotsService.getLotWalkRoute(id, query);
  }

  @Get(':id')
  @ApiOperation({
    summary:
      'Get full parking lot details including multi-level breakdown, dual-currency prices, features, and rating summary',
  })
  @ApiParam({ name: 'id', description: 'Parking lot UUID' })
  @ApiOkResponse({ description: 'Detailed parking lot record' })
  async getLotById(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.lotsService.findLotById(id);
  }
}
