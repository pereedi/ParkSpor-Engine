import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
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
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { SupabaseJwtGuard } from '../auth/guards/supabase-jwt.guard';
import { LotStatus, UserRole } from '../database/database.types';
import { AdminService } from './admin.service';
import {
  AdminLotsQueryDto,
  CsvBulkImportDto,
  ModerateLotDto,
  UpdateEspeesRateDto,
  UpdateLotStatusDto,
} from './dto/management.dto';
import { UploadedFilePayload } from './owner.service';

@ApiTags('Admin')
@UseGuards(SupabaseJwtGuard, RolesGuard)
@Roles(UserRole.Admin)
@ApiBearerAuth('supabase-jwt')
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('lots')
  @ApiOperation({ summary: 'Admin: List parking lots filtered by moderation status' })
  @ApiOkResponse({ description: 'Parking lots list' })
  async listLots(@Query() query: AdminLotsQueryDto) {
    return this.adminService.listLots(query);
  }

  @Post('lots/:id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin: Approve a pending parking lot (sets status=active)' })
  @ApiParam({ name: 'id', description: 'Parking lot UUID' })
  @ApiOkResponse({ description: 'Approved parking lot' })
  async approveLot(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ModerateLotDto,
  ) {
    return this.adminService.moderateLot(id, LotStatus.Active, dto.reason);
  }

  @Post('lots/:id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin: Reject a parking lot (sets status=rejected)' })
  @ApiParam({ name: 'id', description: 'Parking lot UUID' })
  @ApiOkResponse({ description: 'Rejected parking lot' })
  async rejectLot(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ModerateLotDto,
  ) {
    return this.adminService.moderateLot(id, LotStatus.Rejected, dto.reason);
  }

  @Patch('lots/:id/status')
  @ApiOperation({ summary: 'Admin: Update parking lot status (active | rejected)' })
  @ApiParam({ name: 'id', description: 'Parking lot UUID' })
  @ApiOkResponse({ description: 'Updated parking lot status' })
  async updateLotStatus(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateLotStatusDto,
  ) {
    if (dto.status === LotStatus.Pending) {
      throw new BadRequestException(
        'Target status must be either `active` or `rejected`.',
      );
    }
    return this.adminService.moderateLot(id, dto.status, dto.reason);
  }

  @Post('lots/import/preview')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({
    summary:
      'Admin: Validate CSV bulk lot import and detect duplicates (same name within 50 m) without writing to DB',
  })
  @ApiOkResponse({
    description: 'Validation summary, row-level errors, and 50 m duplicate detections',
  })
  async previewCsvImport(
    @UploadedFile() file: UploadedFilePayload | undefined,
    @Body() dto: CsvBulkImportDto,
  ) {
    const rawCsv = file?.buffer ? file.buffer.toString('utf8') : dto.csv || '';
    return this.adminService.previewCsvBulkImport(rawCsv);
  }

  @Post('lots/import/confirm')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({
    summary:
      'Admin: Confirm CSV bulk lot import and insert all valid unique lots atomically in one transaction',
  })
  @ApiCreatedResponse({ description: 'Transactional bulk import result' })
  async confirmCsvImport(
    @UploadedFile() file: UploadedFilePayload | undefined,
    @Body() dto: CsvBulkImportDto,
  ) {
    const rawCsv = file?.buffer ? file.buffer.toString('utf8') : dto.csv || '';
    return this.adminService.confirmCsvBulkImport(
      rawCsv,
      Boolean(dto.skipDuplicates),
    );
  }

  @Get('settings/espees-rate')
  @ApiOperation({ summary: 'Admin: Get current default Espees-per-NGN conversion rate' })
  @ApiOkResponse({ description: 'Current espees_per_ngn app setting' })
  async getEspeesRate() {
    return this.adminService.getEspeesRate();
  }

  @Put('settings/espees-rate')
  @ApiOperation({
    summary: 'Admin: Update global default espees_per_ngn conversion rate',
  })
  @ApiOkResponse({ description: 'Updated espees_per_ngn app setting' })
  async updateEspeesRate(@Body() dto: UpdateEspeesRateDto) {
    return this.adminService.updateEspeesRate(dto);
  }
}
