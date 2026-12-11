import { Module } from '@nestjs/common';
import { LotLevelsController } from './lot-levels.controller';
import { OccupancyIngestController } from './occupancy-ingest.controller';
import { OccupancyService } from './occupancy.service';

@Module({
  controllers: [LotLevelsController, OccupancyIngestController],
  providers: [OccupancyService],
  exports: [OccupancyService],
})
export class OccupancyModule {}
