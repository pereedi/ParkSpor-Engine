import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsUrl,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { CurrencyCode } from '../../database/database.types';

export class LotPricingQueryDto {
  @ApiPropertyOptional({
    example: '2026-12-03T09:00:00.000Z',
    description: 'Optional reservation start ISO timestamp to preview total quote',
  })
  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @ApiPropertyOptional({
    example: '2026-12-03T12:00:00.000Z',
    description: 'Optional reservation end ISO timestamp to preview total quote',
  })
  @IsOptional()
  @IsDateString()
  endsAt?: string;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  spotsCount: number = 1;
}

export class CreateBookingDto {
  @ApiProperty({ example: '10000000-0000-4000-8000-000000000001' })
  @IsUUID()
  lotId: string;

  @ApiPropertyOptional({
    example: '30000000-0000-4000-8000-000000000001',
    description: 'Optional floor level UUID for multi-level garages',
  })
  @IsOptional()
  @IsUUID()
  levelId?: string;

  @ApiPropertyOptional({
    example: '60000000-0000-4000-8000-000000000001',
    description: 'Optional saved vehicle UUID belonging to the caller',
  })
  @IsOptional()
  @IsUUID()
  vehicleId?: string;

  @ApiPropertyOptional({
    example: '70000000-0000-4000-8000-000000000001',
    description: 'Optional individual bay UUID from GET /lots/:id/bays',
  })
  @IsOptional()
  @IsUUID()
  bayId?: string;

  @ApiProperty({ example: '2026-12-03T09:00:00.000Z' })
  @IsDateString()
  startsAt: string;

  @ApiProperty({ example: '2026-12-03T12:00:00.000Z' })
  @IsDateString()
  endsAt: string;

  @ApiPropertyOptional({
    example: 1,
    default: 1,
    description: 'Number of parking spots to hold and reserve',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  spotsCount: number = 1;

  @ApiPropertyOptional({
    enum: CurrencyCode,
    default: CurrencyCode.NGN,
    description: 'Preferred checkout currency (can also be selected at payment initiation)',
  })
  @IsOptional()
  @IsEnum(CurrencyCode)
  currency?: CurrencyCode;
}

export class InitiatePaymentDto {
  @ApiProperty({ example: '40000000-0000-4000-8000-000000000001' })
  @IsUUID()
  bookingId: string;

  @ApiProperty({
    enum: CurrencyCode,
    example: CurrencyCode.NGN,
    description: 'Currency selected by user at checkout (NGN -> Paystack, ESP -> Espees)',
  })
  @IsEnum(CurrencyCode)
  currency: CurrencyCode;

  @ApiPropertyOptional({
    example: 'http://localhost:5173/checkout/complete',
    description: 'Optional client redirect URL after gateway checkout (never confirms booking on its own)',
  })
  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true })
  callbackUrl?: string;
}

export class ExtendBookingDto {
  @ApiProperty({
    example: 1,
    minimum: 1,
    maximum: 12,
    description: 'Number of extra hours to add to a confirmed reservation',
  })
  @IsInt()
  @Min(1)
  @Max(12)
  extraHours: number;

  @ApiProperty({
    enum: CurrencyCode,
    example: CurrencyCode.NGN,
    description: 'Currency for extension payment (NGN -> Paystack, ESP -> Espees)',
  })
  @IsEnum(CurrencyCode)
  currency: CurrencyCode;

  @ApiPropertyOptional({
    example: 'parkspot://checkout/verify',
    description: 'Optional redirect URL after extension checkout',
  })
  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true })
  callbackUrl?: string;
}

export class GetPaymentQueryDto {
  @ApiPropertyOptional({
    example: true,
    default: false,
    description:
      'When true, queries Paystack/Espees server-side to verify live transaction status if still pending',
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  verify: boolean = false;
}
