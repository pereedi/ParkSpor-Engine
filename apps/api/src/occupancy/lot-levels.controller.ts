import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { SupabaseJwtGuard } from '../auth/guards/supabase-jwt.guard';
import { UserRole } from '../database/database.types';
import {
  CreateAvailabilityReportDto,
  UpdateLotLevelSpotsDto,
  UpsertLotLevelDto,
} from './dto/occupancy.dto';
import { OccupancyService } from './occupancy.service';

@ApiTags('Levels & Realtime')
@Controller('lots/:id')
export class LotLevelsController {
  constructor(private readonly occupancyService: OccupancyService) {}

  @Get('levels')
  @ApiOperation({
    summary:
      'Get per-level occupancy state, crowd signal summary, and Supabase Realtime channel filter',
  })
  @ApiParam({ name: 'id', description: 'Parking lot UUID' })
  @ApiOkResponse({ description: 'Per-level free spots and Realtime subscription metadata' })
  async getLevels(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.occupancyService.getLotLevels(id);
  }

  @Post('levels')
  @UseGuards(SupabaseJwtGuard, RolesGuard)
  @Roles(UserRole.Owner, UserRole.Admin)
  @ApiBearerAuth('supabase-jwt')
  @ApiOperation({
    summary: 'Owner/Admin: Create or upsert a floor level on a parking lot',
  })
  @ApiCreatedResponse({ description: 'Created or updated lot level' })
  async upsertLevel(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpsertLotLevelDto,
  ) {
    return this.occupancyService.upsertLotLevel(id, user, dto);
  }

  @Patch('levels/:levelId')
  @UseGuards(SupabaseJwtGuard, RolesGuard)
  @Roles(UserRole.Owner, UserRole.Admin)
  @ApiBearerAuth('supabase-jwt')
  @ApiOperation({
    summary:
      'Owner/Admin: Update free spots on a specific floor level (broadcasts live over Supabase Realtime)',
  })
  @ApiOkResponse({ description: 'Updated level occupancy state' })
  async updateLevelSpots(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('levelId', new ParseUUIDPipe()) levelId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateLotLevelSpotsDto,
  ) {
    return this.occupancyService.updateLotLevelSpots(id, levelId, user, dto);
  }

  @Post('api-key/rotate')
  @UseGuards(SupabaseJwtGuard, RolesGuard)
  @Roles(UserRole.Owner, UserRole.Admin)
  @ApiBearerAuth('supabase-jwt')
  @ApiOperation({
    summary:
      'Owner/Admin: Issue or rotate the per-lot sensor/staff API key (persists SHA-256 hash only)',
  })
  @ApiCreatedResponse({
    description: 'Plaintext per-lot API key returned once upon rotation',
  })
  async rotateApiKey(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.occupancyService.rotateLotApiKey(id, user);
  }

  @Post('reports')
  @UseGuards(SupabaseJwtGuard, ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiBearerAuth('supabase-jwt')
  @ApiOperation({
    summary:
      'Submit a rate-limited user availability report (used strictly as a secondary signal, never sole truth)',
  })
  @ApiCreatedResponse({ description: 'Recorded user availability report' })
  @ApiTooManyRequestsResponse({ description: 'Rate limit or per-lot cooldown exceeded' })
  async createAvailabilityReport(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAvailabilityReportDto,
  ) {
    return this.occupancyService.submitAvailabilityReport(id, user.id, dto);
  }
}
