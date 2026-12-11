import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { AvailabilityReportType } from '../../database/database.types';

export class UpsertLotLevelDto {
  @ApiProperty({ example: 'Level 1 (Ground)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;

  @ApiProperty({ example: 100 })
  @IsInt()
  @Min(0)
  @Max(10000)
  capacity: number;

  @ApiProperty({ example: 42 })
  @IsInt()
  @Min(0)
  @Max(10000)
  spotsFree: number;
}

export class UpdateLotLevelSpotsDto {
  @ApiProperty({ example: 35, description: 'Updated number of open spots on this level' })
  @IsInt()
  @Min(0)
  @Max(10000)
  spotsFree: number;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  capacity?: number;
}

export class CreateAvailabilityReportDto {
  @ApiProperty({
    enum: AvailabilityReportType,
    example: AvailabilityReportType.SpotsAvailable,
    description: 'Crowdsourced secondary availability signal',
  })
  @IsEnum(AvailabilityReportType)
  type: AvailabilityReportType;
}

export class IngestLevelOccupancyDto {
  @ApiPropertyOptional({
    example: '30000000-0000-4000-8000-000000000001',
    description: 'Target level UUID (provide either levelId or name)',
  })
  @IsOptional()
  @IsUUID()
  levelId?: string;

  @ApiPropertyOptional({
    example: 'Level 1 (Ground)',
    description: 'Target level name if levelId is omitted',
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;

  @ApiProperty({ example: 24 })
  @IsInt()
  @Min(0)
  @Max(10000)
  spotsFree: number;
}

export class IngestOccupancyDto {
  @ApiProperty({
    example: '10000000-0000-4000-8000-000000000001',
    description: 'Target parking lot UUID matching the X-Lot-Api-Key',
  })
  @IsUUID()
  lotId: string;

  @ApiProperty({
    example: 'sensor-gateA-20261202T134500Z-001',
    description: 'Unique event key per lot to guarantee idempotent ingestion',
  })
  @IsString()
  @MinLength(4)
  @MaxLength(128)
  idempotencyKey: string;

  @ApiPropertyOptional({
    example: 110,
    description: 'Lot-wide free spots (for single-level surface lots)',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(50000)
  spotsFree?: number;

  @ApiPropertyOptional({
    type: [IngestLevelOccupancyDto],
    description: 'Per-level free spot counts (for multi-level garages)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => IngestLevelOccupancyDto)
  levels?: IngestLevelOccupancyDto[];
}
