import { Module } from '@nestjs/common';
import {
  GEOCODING_PROVIDER,
  GeocodingService,
  MapboxGeocodingProvider,
} from './geocoding.service';

@Module({
  providers: [
    MapboxGeocodingProvider,
    {
      provide: GEOCODING_PROVIDER,
      useExisting: MapboxGeocodingProvider,
    },
    GeocodingService,
  ],
  exports: [GeocodingService, GEOCODING_PROVIDER],
})
export class GeocodingModule {}
