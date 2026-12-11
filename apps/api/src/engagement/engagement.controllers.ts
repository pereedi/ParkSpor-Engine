import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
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
import {
  CreateReviewDto,
  CreateSavedPlaceDto,
  ListReviewsQueryDto,
  UpdateReviewDto,
  UpdateSavedPlaceDto,
} from './dto/engagement.dto';
import { ReviewsService, SavedPlacesService } from './engagement.service';

@ApiTags('Reviews')
@Controller('lots/:id/reviews')
export class LotReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get()
  @ApiOperation({
    summary: 'List publicly readable reviews and rating summary for an active lot',
  })
  @ApiParam({ name: 'id', description: 'Parking lot UUID' })
  @ApiOkResponse({ description: 'Paginated lot reviews and rating summary' })
  async listReviews(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: ListReviewsQueryDto,
  ) {
    return this.reviewsService.listLotReviews(id, query);
  }

  @Post()
  @UseGuards(SupabaseJwtGuard)
  @ApiBearerAuth('supabase-jwt')
  @ApiOperation({
    summary: 'Create a review for a parking lot (maximum one review per user per lot)',
  })
  @ApiCreatedResponse({ description: 'Created review' })
  @ApiConflictResponse({ description: 'User already reviewed this lot' })
  async createReview(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateReviewDto,
  ) {
    return this.reviewsService.createReview(id, user, dto);
  }
}

@ApiTags('Reviews')
@UseGuards(SupabaseJwtGuard)
@ApiBearerAuth('supabase-jwt')
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Patch(':id')
  @ApiOperation({ summary: 'Update your own review (or Admin)' })
  @ApiParam({ name: 'id', description: 'Review UUID' })
  @ApiOkResponse({ description: 'Updated review' })
  async updateReview(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateReviewDto,
  ) {
    return this.reviewsService.updateReview(id, user, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete your own review (or Admin)' })
  @ApiParam({ name: 'id', description: 'Review UUID' })
  @ApiOkResponse({ description: 'Deleted review confirmation' })
  async deleteReview(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reviewsService.deleteReview(id, user);
  }
}

@ApiTags('Saved Places')
@UseGuards(SupabaseJwtGuard)
@ApiBearerAuth('supabase-jwt')
@Controller('saved-places')
export class SavedPlacesController {
  constructor(private readonly savedPlacesService: SavedPlacesService) {}

  @Get()
  @ApiOperation({ summary: 'List all saved places belonging to the authenticated user' })
  @ApiOkResponse({ description: 'User saved places' })
  async listSavedPlaces(@CurrentUser() user: AuthenticatedUser) {
    return this.savedPlacesService.listSavedPlaces(user.id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single saved place owned by the authenticated user' })
  @ApiParam({ name: 'id', description: 'Saved place UUID' })
  @ApiOkResponse({ description: 'Saved place record' })
  async getSavedPlace(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.savedPlacesService.getSavedPlaceById(id, user);
  }

  @Post()
  @ApiOperation({
    summary: 'Create a saved place (Home, Work, Favourite Destination) with PostGIS coordinates',
  })
  @ApiCreatedResponse({ description: 'Created saved place' })
  async createSavedPlace(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSavedPlaceDto,
  ) {
    return this.savedPlacesService.createSavedPlace(user.id, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a saved place label or coordinates' })
  @ApiParam({ name: 'id', description: 'Saved place UUID' })
  @ApiOkResponse({ description: 'Updated saved place' })
  async updateSavedPlace(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateSavedPlaceDto,
  ) {
    return this.savedPlacesService.updateSavedPlace(id, user, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a saved place' })
  @ApiParam({ name: 'id', description: 'Saved place UUID' })
  @ApiOkResponse({ description: 'Deleted saved place confirmation' })
  async deleteSavedPlace(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.savedPlacesService.deleteSavedPlace(id, user);
  }
}
