import {
  Body,
  Controller,
  Delete,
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
} from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../auth/decorators/current-user.decorator';
import { SupabaseJwtGuard } from '../auth/guards/supabase-jwt.guard';
import { CreateVehicleDto, UpdateVehicleDto } from './dto/vehicles.dto';
import { VehiclesService } from './vehicles.service';

@ApiTags('Vehicles')
@UseGuards(SupabaseJwtGuard)
@ApiBearerAuth('supabase-jwt')
@Controller('vehicles')
export class VehiclesController {
  constructor(private readonly vehiclesService: VehiclesService) {}

  @Get()
  @ApiOperation({ summary: 'List vehicles registered to the authenticated driver' })
  @ApiOkResponse({ description: 'Driver vehicles ordered with default first' })
  async list(@CurrentUser() user: AuthenticatedUser) {
    return this.vehiclesService.listVehicles(user.id);
  }

  @Post()
  @ApiOperation({ summary: 'Register a new vehicle (auto-sets default if first vehicle)' })
  @ApiCreatedResponse({ description: 'Created vehicle' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateVehicleDto,
  ) {
    return this.vehiclesService.createVehicle(user.id, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a vehicle or mark it as default' })
  @ApiParam({ name: 'id', description: 'Vehicle UUID' })
  @ApiOkResponse({ description: 'Updated vehicle' })
  async update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateVehicleDto,
  ) {
    return this.vehiclesService.updateVehicle(id, user, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a saved vehicle' })
  @ApiParam({ name: 'id', description: 'Vehicle UUID' })
  @ApiOkResponse({ description: 'Deleted vehicle confirmation' })
  async remove(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.vehiclesService.deleteVehicle(id, user);
  }
}
