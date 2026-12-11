import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { SupabaseJwtGuard } from '../auth/guards/supabase-jwt.guard';
import { UserRole } from '../database/database.types';
import {
  CreateOwnerLotDto,
  OwnerBookingsQueryDto,
  SetOwnerLotPricesDto,
  UpdateOwnerLotDto,
} from './dto/management.dto';
import { OwnerService, UploadedFilePayload } from './owner.service';

@ApiTags('Owner')
@UseGuards(SupabaseJwtGuard, RolesGuard)
@Roles(UserRole.Owner, UserRole.Admin)
@ApiBearerAuth('supabase-jwt')
@Controller('owner')
export class OwnerController {
  constructor(private readonly ownerService: OwnerService) {}

  @Get('lots')
  @ApiOperation({ summary: 'List all parking lots owned by the authenticated owner' })
  @ApiOkResponse({ description: 'Owner parking lots' })
  async listLots(@CurrentUser() user: AuthenticatedUser) {
    return this.ownerService.listOwnerLots(user.id);
  }

  @Post('lots')
  @ApiOperation({
    summary:
      'Submit a new parking lot with entrance point, optional aerial polygon, levels, and prices (created in pending status)',
  })
  @ApiCreatedResponse({ description: 'Submitted lot with status=pending' })
  async createLot(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateOwnerLotDto,
  ) {
    return this.ownerService.createOwnerLot(user, dto);
  }

  @Patch('lots/:id')
  @ApiOperation({
    summary:
      'Update lot details, entrance point, aerial boundary polygon, capacity, or features',
  })
  @ApiParam({ name: 'id', description: 'Parking lot UUID' })
  @ApiOkResponse({ description: 'Updated owner parking lot' })
  async updateLot(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateOwnerLotDto,
  ) {
    return this.ownerService.updateOwnerLot(id, user, dto);
  }

  @Put('lots/:id/prices')
  @ApiOperation({
    summary:
      'Upsert hourly/daily/monthly pricing plans in NGN with optional Espees overrides',
  })
  @ApiParam({ name: 'id', description: 'Parking lot UUID' })
  @ApiOkResponse({ description: 'Updated dual-currency lot prices' })
  async setPrices(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SetOwnerLotPricesDto,
  ) {
    return this.ownerService.setOwnerLotPrices(id, user, dto);
  }

  @Post('lots/:id/photos')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'JPEG, PNG, or WebP photo (max 5 MB)',
        },
      },
    },
  })
  @ApiOperation({
    summary: 'Upload a parking lot photo to Supabase Storage and attach URL to lot',
  })
  @ApiCreatedResponse({ description: 'Uploaded photo URL and updated photos list' })
  async uploadPhoto(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: UploadedFilePayload | undefined,
  ) {
    return this.ownerService.uploadLotPhoto(id, user, file);
  }

  @Get('stats')
  @ApiOperation({
    summary:
      'Owner analytics: portfolio occupancy, booking counts, verified earnings by currency (NGN & ESP), and average stay',
  })
  @ApiOkResponse({ description: 'Owner portfolio statistics' })
  async getStats(@CurrentUser() user: AuthenticatedUser) {
    return this.ownerService.getOwnerStats(user.id);
  }

  @Get('bookings')
  @ApiOperation({ summary: 'List bookings across all parking lots owned by caller' })
  @ApiOkResponse({ description: 'Owner bookings list' })
  async getBookings(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: OwnerBookingsQueryDto,
  ) {
    return this.ownerService.getOwnerBookings(user.id, query);
  }
}
