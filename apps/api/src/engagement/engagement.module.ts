import { Module } from '@nestjs/common';
import {
  LotReviewsController,
  ReviewsController,
  SavedPlacesController,
} from './engagement.controllers';
import { ReviewsService, SavedPlacesService } from './engagement.service';

@Module({
  controllers: [
    LotReviewsController,
    ReviewsController,
    SavedPlacesController,
  ],
  providers: [ReviewsService, SavedPlacesService],
  exports: [ReviewsService, SavedPlacesService],
})
export class EngagementModule {}
