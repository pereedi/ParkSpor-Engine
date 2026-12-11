import { Module } from '@nestjs/common';
import { GeocodingModule } from '../geocoding/geocoding.module';
import { RoutingModule } from '../routing/routing.module';
import { DiscoveryController } from './discovery.controller';
import { LotsController } from './lots.controller';
import { LotsService } from './lots.service';

@Module({
  imports: [RoutingModule, GeocodingModule],
  controllers: [LotsController, DiscoveryController],
  providers: [LotsService],
  exports: [LotsService],
})
export class LotsModule {}
