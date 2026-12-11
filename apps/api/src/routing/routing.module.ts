import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MapboxWalkingRoutingProvider,
  OpenRouteServiceWalkingProvider,
} from './http-routing.providers';
import { ROUTING_PROVIDER, RoutingProvider } from './routing.provider';
import { RoutingService } from './routing.service';

@Module({
  providers: [
    MapboxWalkingRoutingProvider,
    OpenRouteServiceWalkingProvider,
    {
      provide: ROUTING_PROVIDER,
      inject: [
        ConfigService,
        MapboxWalkingRoutingProvider,
        OpenRouteServiceWalkingProvider,
      ],
      useFactory: (
        configService: ConfigService,
        mapbox: MapboxWalkingRoutingProvider,
        ors: OpenRouteServiceWalkingProvider,
      ): RoutingProvider => {
        const selected = configService
          .get<string>('routing.provider', 'openrouteservice')
          .toLowerCase();
        if (selected === 'mapbox') {
          return mapbox;
        }
        return ors;
      },
    },
    RoutingService,
  ],
  exports: [RoutingService, ROUTING_PROVIDER],
})
export class RoutingModule {}
