import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { AvailabilityBadge, LotType, PricePlan } from '../../database/database.types';

export class NearestLotsQueryDto {
  @ApiProperty({ example: 6.4281, description: 'Latitude in WGS84 (-90 to 90)' })
  @IsLatitude()
  lat: number;

  @ApiProperty({ example: 3.4219, description: 'Longitude in WGS84 (-180 to 180)' })
  @IsLongitude()
  lng: number;

  @ApiPropertyOptional({
    example: 3000,
    default: 3000,
    description: 'Search radius in meters (50 to 50000)',
  })
  @IsOptional()
  @IsNumber()
  @Min(50)
  @Max(50000)
  radius: number = 3000;

  @ApiPropertyOptional({
    example: 20,
    default: 20,
    description: 'Maximum lots returned (1 to 100)',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  @ApiPropertyOptional({
    enum: LotType,
    description: 'Filter by lot category (lot | garage | street | driveway)',
  })
  @IsOptional()
  @IsEnum(LotType)
  type?: LotType;

  @ApiPropertyOptional({ example: false, description: 'Only return lots with EV chargers' })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  evOnly?: boolean;

  @ApiPropertyOptional({ example: false, description: 'Only return covered facilities' })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  coveredOnly?: boolean;
}

export class InBoundsQueryDto {
  @ApiProperty({ example: 6.46, description: 'Northern latitude boundary' })
  @IsLatitude()
  north: number;

  @ApiProperty({ example: 6.41, description: 'Southern latitude boundary' })
  @IsLatitude()
  south: number;

  @ApiProperty({ example: 3.48, description: 'Eastern longitude boundary' })
  @IsLongitude()
  east: number;

  @ApiProperty({ example: 3.38, description: 'Western longitude boundary' })
  @IsLongitude()
  west: number;

  @ApiPropertyOptional({ example: 100, default: 100 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(250)
  limit: number = 100;

  @ApiPropertyOptional({ enum: LotType })
  @IsOptional()
  @IsEnum(LotType)
  type?: LotType;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  evOnly?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  coveredOnly?: boolean;
}

export class WalkRouteQueryDto {
  @ApiProperty({ example: 6.4295, description: 'Destination latitude' })
  @IsLatitude()
  destLat: number;

  @ApiProperty({ example: 3.4235, description: 'Destination longitude' })
  @IsLongitude()
  destLng: number;

  @ApiPropertyOptional({
    example: false,
    default: false,
    description: 'When true, routes from destination back to parking lot (Find My Car)',
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  reverse: boolean = false;
}

export class AdviceQueryDto {
  @ApiProperty({ example: 6.431, description: 'Driver current latitude' })
  @IsLatitude()
  lat: number;

  @ApiProperty({ example: 3.418, description: 'Driver current longitude' })
  @IsLongitude()
  lng: number;

  @ApiProperty({ example: 6.4281, description: 'Destination latitude' })
  @IsLatitude()
  destLat: number;

  @ApiProperty({ example: 3.4219, description: 'Destination longitude' })
  @IsLongitude()
  destLng: number;

  @ApiPropertyOptional({
    example: 3000,
    default: 3000,
    description: 'Candidate search radius around destination in meters',
  })
  @IsOptional()
  @IsNumber()
  @Min(100)
  @Max(20000)
  radius: number = 3000;
}

export class GeocodeQueryDto {
  @ApiProperty({ example: 'Adeola Odeku Victoria Island Lagos' })
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  q: string;

  @ApiPropertyOptional({ example: 5, default: 5 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  limit: number = 5;
}

export class CoverageQueryDto {
  @ApiProperty({ example: 6.4281 })
  @IsLatitude()
  lat: number;

  @ApiProperty({ example: 3.4219 })
  @IsLongitude()
  lng: number;

  @ApiPropertyOptional({
    example: 15000,
    default: 15000,
    description: 'Coverage check radius in meters',
  })
  @IsOptional()
  @IsNumber()
  @Min(500)
  @Max(100000)
  radius: number = 15000;
}

export class CoverageNotifyDto {
  @ApiProperty({
    example: 'driver@example.com',
    description: 'Email address or authenticated user identifier',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  emailOrUser: string;

  @ApiProperty({ example: 'Port Harcourt' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  city: string;

  @ApiProperty({ example: 'NG', description: 'ISO 3166-1 alpha-2 country code' })
  @IsString()
  @Length(2, 2)
  countryCode: string;

  @ApiPropertyOptional({ example: 4.8156 })
  @IsOptional()
  @IsLatitude()
  lat?: number;

  @ApiPropertyOptional({ example: 7.0498 })
  @IsOptional()
  @IsLongitude()
  lng?: number;
}

export class LotPriceDto {
  @ApiProperty({ enum: PricePlan, example: PricePlan.Hourly })
  plan: PricePlan;

  @ApiProperty({ example: 1500 })
  amountNgn: number;

  @ApiProperty({ example: 1.4 })
  amountEspees: number;

  @ApiProperty({ example: true })
  isEspeesOverride: boolean;
}

export class WalkingMetricsDto {
  @ApiProperty({ example: 240 })
  distanceMeters: number;

  @ApiProperty({ example: 180 })
  durationSeconds: number;

  @ApiProperty({ example: false })
  isApproximate: boolean;

  @ApiProperty({ example: 'openrouteservice' })
  provider: string;
}

export class LotSummaryDto {
  @ApiProperty({ example: '10000000-0000-4000-8000-000000000001' })
  id: string;

  @ApiProperty({ example: 'Adeola Odeku Plaza Multi-Storey Garage' })
  name: string;

  @ApiProperty({ enum: LotType, example: LotType.Garage })
  type: LotType;

  @ApiProperty({ example: { lat: 6.4281, lng: 3.4219 } })
  entrance: { lat: number; lng: number };

  @ApiPropertyOptional({ nullable: true })
  areaGeoJson?: Record<string, unknown> | null;

  @ApiProperty({ example: 300 })
  capacity: number;

  @ApiPropertyOptional({ example: 114, nullable: true })
  spotsFree: number | null;

  @ApiProperty({ enum: AvailabilityBadge, example: AvailabilityBadge.Available })
  availabilityStatus: AvailabilityBadge;

  @ApiProperty({ example: '42 Adeola Odeku Street, Victoria Island' })
  address: string;

  @ApiProperty({ example: 'Lagos' })
  city: string;

  @ApiProperty({ example: 'NG' })
  countryCode: string;

  @ApiPropertyOptional({ example: true })
  hasEvChargers?: boolean;

  @ApiPropertyOptional({ example: 150, nullable: true })
  evPowerKw?: number | null;

  @ApiPropertyOptional({ example: true })
  isCovered?: boolean;

  @ApiProperty({ type: [LotPriceDto] })
  prices: LotPriceDto[];

  @ApiPropertyOptional({ example: 185.4 })
  straightLineMeters?: number;

  @ApiPropertyOptional({ type: WalkingMetricsDto })
  walking?: WalkingMetricsDto;
}
