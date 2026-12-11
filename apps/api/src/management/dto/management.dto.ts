import { BadRequestException } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsPositive,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { LotStatus, LotType, PricePlan } from '../../database/database.types';
import { UpsertLotLevelDto } from '../../occupancy/dto/occupancy.dto';

export class CoordinatesInputDto {
  @ApiProperty({ example: 6.4281 })
  @IsLatitude()
  lat: number;

  @ApiProperty({ example: 3.4219 })
  @IsLongitude()
  lng: number;
}

export class GeoJsonPolygonDto {
  @ApiProperty({ example: 'Polygon', enum: ['Polygon'] })
  @IsString()
  @Matches(/^Polygon$/)
  type: 'Polygon';

  @ApiProperty({
    example: [
      [
        [3.4215, 6.4278],
        [3.4223, 6.4278],
        [3.4223, 6.4284],
        [3.4215, 6.4284],
        [3.4215, 6.4278],
      ],
    ],
    description:
      'GeoJSON Polygon ring coordinates in [longitude, latitude] order; first and last vertex must match',
  })
  @IsArray()
  @ArrayMinSize(1)
  coordinates: number[][][];
}

export class OwnerLotPriceItemDto {
  @ApiProperty({ enum: PricePlan, example: PricePlan.Hourly })
  @IsEnum(PricePlan)
  plan: PricePlan;

  @ApiProperty({ example: 1500 })
  @IsNumber()
  @Min(0)
  amountNgn: number;

  @ApiPropertyOptional({
    example: 1.4,
    nullable: true,
    description: 'Optional Espees override; omit or pass null to use global espees_per_ngn rate',
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  espeesAmount?: number | null;
}

export class SetOwnerLotPricesDto {
  @ApiProperty({ type: [OwnerLotPriceItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  @Type(() => OwnerLotPriceItemDto)
  prices: OwnerLotPriceItemDto[];
}

export class CreateOwnerLotDto {
  @ApiProperty({ example: 'Lekki Phase 1 Waterfront Parkade' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  name: string;

  @ApiProperty({ enum: LotType, example: LotType.Garage })
  @IsEnum(LotType)
  type: LotType;

  @ApiProperty({ type: CoordinatesInputDto })
  @ValidateNested()
  @Type(() => CoordinatesInputDto)
  entrance: CoordinatesInputDto;

  @ApiPropertyOptional({
    type: GeoJsonPolygonDto,
    nullable: true,
    description: 'Optional aerial boundary polygon in GeoJSON [lng, lat] format',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => GeoJsonPolygonDto)
  areaPolygon?: GeoJsonPolygonDto | null;

  @ApiProperty({ example: 180 })
  @IsInt()
  @Min(1)
  @Max(50000)
  capacity: number;

  @ApiPropertyOptional({ example: 180 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(50000)
  spotsFree?: number;

  @ApiProperty({ example: '22 Admiralty Road, Lekki Phase 1' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  address: string;

  @ApiProperty({ example: 'Lagos' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  city: string;

  @ApiPropertyOptional({ example: 'Lagos' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  state?: string;

  @ApiPropertyOptional({ example: 'NG', default: 'NG' })
  @IsOptional()
  @IsString()
  @Length(2, 2)
  countryCode: string = 'NG';

  @ApiPropertyOptional({ example: 'Africa/Lagos', default: 'Africa/Lagos' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone: string = 'Africa/Lagos';

  @ApiPropertyOptional({ example: '06:00' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}(:\d{2})?$/)
  openTime?: string;

  @ApiPropertyOptional({ example: '23:00' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}(:\d{2})?$/)
  closeTime?: string;

  @ApiPropertyOptional({
    example: { covered: true, cctv: true, ev_charging: true },
  })
  @IsOptional()
  @IsObject()
  features?: Record<string, unknown>;

  @ApiPropertyOptional({ type: [UpsertLotLevelDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => UpsertLotLevelDto)
  levels?: UpsertLotLevelDto[];

  @ApiPropertyOptional({ type: [OwnerLotPriceItemDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  @Type(() => OwnerLotPriceItemDto)
  prices?: OwnerLotPriceItemDto[];
}

export class UpdateOwnerLotDto {
  @ApiPropertyOptional({ example: 'Lekki Phase 1 Waterfront Parkade' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  name?: string;

  @ApiPropertyOptional({ enum: LotType })
  @IsOptional()
  @IsEnum(LotType)
  type?: LotType;

  @ApiPropertyOptional({ type: CoordinatesInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CoordinatesInputDto)
  entrance?: CoordinatesInputDto;

  @ApiPropertyOptional({ type: GeoJsonPolygonDto, nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => GeoJsonPolygonDto)
  areaPolygon?: GeoJsonPolygonDto | null;

  @ApiPropertyOptional({ example: 200 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50000)
  capacity?: number;

  @ApiPropertyOptional({ example: 140 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(50000)
  spotsFree?: number;

  @ApiPropertyOptional({ example: '22 Admiralty Road, Lekki Phase 1' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  address?: string;

  @ApiPropertyOptional({ example: 'Lagos' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string;

  @ApiPropertyOptional({ example: 'Lagos' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  state?: string;

  @ApiPropertyOptional({ example: '06:00' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}(:\d{2})?$/)
  openTime?: string;

  @ApiPropertyOptional({ example: '23:00' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}(:\d{2})?$/)
  closeTime?: string;

  @ApiPropertyOptional({ example: { covered: true, cctv: true } })
  @IsOptional()
  @IsObject()
  features?: Record<string, unknown>;
}

export class OwnerBookingsQueryDto {
  @ApiPropertyOptional({ example: '10000000-0000-4000-8000-000000000001' })
  @IsOptional()
  @IsString()
  lotId?: string;

  @ApiPropertyOptional({ example: 'confirmed' })
  @IsOptional()
  @IsString()
  status?: string;
}

export class AdminLotsQueryDto {
  @ApiPropertyOptional({ enum: LotStatus })
  @IsOptional()
  @IsEnum(LotStatus)
  status?: LotStatus;
}

export class ModerateLotDto {
  @ApiPropertyOptional({
    example: 'Verified aerial entrance and pricing for Victoria Island.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class UpdateLotStatusDto {
  @ApiProperty({ enum: [LotStatus.Active, LotStatus.Rejected] })
  @IsEnum(LotStatus)
  status: LotStatus;

  @ApiPropertyOptional({ example: 'Approved after satellite boundary review.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class CsvBulkImportDto {
  @ApiPropertyOptional({
    example:
      'name,type,lat,lng,capacity,spots_free,address,city,state,country_code,hourly_ngn\nSagamu Interchange Lot,lot,6.8432,3.6358,120,90,Expressway Junction,Sagamu,Ogun,NG,500',
    description:
      'Raw CSV text (can be sent in JSON body or uploaded as multipart `file`)',
  })
  @IsOptional()
  @IsString()
  csv?: string;

  @ApiPropertyOptional({
    example: false,
    default: false,
    description:
      'On confirm: when true, skips 50m duplicate rows and inserts remaining valid rows; when false, aborts if duplicates exist',
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  skipDuplicates: boolean = false;
}

export class UpdateEspeesRateDto {
  @ApiProperty({
    example: 0.0012,
    description: 'Default conversion rate: Espees per 1 NGN (must be > 0)',
  })
  @IsNumber()
  @IsPositive()
  espeesPerNgn: number;
}

/**
 * Validates a GeoJSON Polygon (`[[[lng, lat], ...]]`) before passing to PostGIS `ST_GeomFromGeoJSON`.
 */
export function validateAndSerializeGeoJsonPolygon(
  polygon: GeoJsonPolygonDto | null | undefined,
): string | null {
  if (!polygon) {
    return null;
  }

  if (
    polygon.type !== 'Polygon' ||
    !Array.isArray(polygon.coordinates) ||
    polygon.coordinates.length === 0
  ) {
    throw new BadRequestException('Invalid GeoJSON Polygon structure.');
  }

  for (const ring of polygon.coordinates) {
    if (!Array.isArray(ring) || ring.length < 4) {
      throw new BadRequestException(
        'GeoJSON Polygon linear ring must contain at least 4 coordinate pairs.',
      );
    }

    for (const pair of ring) {
      if (
        !Array.isArray(pair) ||
        pair.length < 2 ||
        typeof pair[0] !== 'number' ||
        typeof pair[1] !== 'number' ||
        pair[0] < -180 ||
        pair[0] > 180 ||
        pair[1] < -90 ||
        pair[1] > 90
      ) {
        throw new BadRequestException(
          'Polygon coordinates must be valid [longitude, latitude] numbers.',
        );
      }
    }

    const first = ring[0];
    const last = ring[ring.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
      throw new BadRequestException(
        'GeoJSON Polygon ring must be closed (first and last [lng, lat] vertex must match).',
      );
    }
  }

  return JSON.stringify({
    type: 'Polygon',
    coordinates: polygon.coordinates,
  });
}
