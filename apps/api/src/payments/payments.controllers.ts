import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  RawBodyRequest,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Request } from 'express';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../auth/decorators/current-user.decorator';
import { SupabaseJwtGuard } from '../auth/guards/supabase-jwt.guard';
import { BookingsService } from './bookings.service';
import {
  CreateBookingDto,
  ExtendBookingDto,
  GetPaymentQueryDto,
  InitiatePaymentDto,
  LotPricingQueryDto,
} from './dto/bookings-payments.dto';
import { PaymentsService } from './payments.service';

@ApiTags('Lots')
@Controller('lots/:id')
export class LotPricingController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Get('pricing')
  @ApiOperation({
    summary:
      'Get dual-currency (NGN & Espees) pricing plans for a lot, plus optional reservation quote preview',
  })
  @ApiParam({ name: 'id', description: 'Parking lot UUID' })
  @ApiOkResponse({ description: 'Lot pricing plans in NGN and Espees' })
  async getPricing(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: LotPricingQueryDto,
  ) {
    return this.bookingsService.getLotPricing(id, query);
  }
}

@ApiTags('Bookings')
@UseGuards(SupabaseJwtGuard)
@ApiBearerAuth('supabase-jwt')
@Controller('bookings')
export class BookingsController {
  constructor(
    private readonly bookingsService: BookingsService,
    private readonly paymentsService: PaymentsService,
  ) {}

  @Post()
  @ApiOperation({
    summary:
      'Create a booking in pending_payment status with a timed spot hold (qr_token generated only after verified payment)',
  })
  @ApiCreatedResponse({ description: 'Pending reservation with hold expiration' })
  async createBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateBookingDto,
  ) {
    return this.bookingsService.createBooking(user, dto);
  }

  @Get('me')
  @ApiOperation({ summary: 'List bookings belonging to the authenticated user' })
  @ApiOkResponse({ description: 'Current user bookings' })
  async getMyBookings(@CurrentUser() user: AuthenticatedUser) {
    return this.bookingsService.getMyBookings(user.id);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cancel an active or pending booking and release reserved spot(s) and bay',
  })
  @ApiParam({ name: 'id', description: 'Booking UUID' })
  @ApiOkResponse({ description: 'Cancelled booking' })
  async cancelBooking(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.bookingsService.cancelBooking(id, user);
  }

  @Post(':id/extend')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      'Initiate a paid extension (+1 to +12 hours) on a confirmed booking; ends_at updates only after verified payment',
  })
  @ApiParam({ name: 'id', description: 'Booking UUID' })
  @ApiCreatedResponse({
    description: 'Initialized extension payment with gateway authorization URL',
  })
  async extendBooking(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ExtendBookingDto,
  ) {
    return this.paymentsService.initiateBookingExtension(id, user, dto);
  }

  @Post(':id/complete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Mark a confirmed booking as completed and release reserved spot(s) and bay',
  })
  @ApiParam({ name: 'id', description: 'Booking UUID' })
  @ApiOkResponse({ description: 'Completed booking' })
  async completeBooking(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.bookingsService.completeBooking(id, user);
  }
}

@ApiTags('Payments')
@UseGuards(SupabaseJwtGuard)
@ApiBearerAuth('supabase-jwt')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('initiate')
  @ApiOperation({
    summary:
      'Initiate checkout in user-selected currency (NGN via Paystack or ESP via Espees) and return authorization URL',
  })
  @ApiCreatedResponse({
    description: 'Initialized payment with gateway authorization URL',
  })
  async initiatePayment(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: InitiatePaymentDto,
  ) {
    return this.paymentsService.initiatePayment(user, dto);
  }

  @Get(':id')
  @ApiOperation({
    summary:
      'Get payment status (pass ?verify=true to trigger server-side gateway verification; never confirms from client redirect alone)',
  })
  @ApiParam({ name: 'id', description: 'Payment UUID' })
  @ApiOkResponse({ description: 'Payment and linked booking confirmation state' })
  async getPayment(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: GetPaymentQueryDto,
  ) {
    return this.paymentsService.getPaymentById(id, user, query.verify);
  }
}

@ApiTags('Webhooks')
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('paystack')
  @HttpCode(HttpStatus.OK)
  @ApiHeader({
    name: 'x-paystack-signature',
    required: true,
    description: 'HMAC-SHA512 signature computed over raw request body',
  })
  @ApiOperation({
    summary:
      'Idempotent Paystack webhook handler with x-paystack-signature HMAC verification',
  })
  @ApiOkResponse({ description: 'Webhook processed idempotently' })
  @ApiUnauthorizedResponse({ description: 'Invalid x-paystack-signature' })
  async handlePaystack(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-paystack-signature') signature: string | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    return this.paymentsService.handlePaystackWebhook(
      req.rawBody,
      signature,
      body,
    );
  }

  @Post('espees')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Idempotent Espees webhook/callback handler with server-side /v2/payment/confirm/ verification',
  })
  @ApiOkResponse({ description: 'Webhook verified server-side and processed idempotently' })
  async handleEspees(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-espees-signature') signature: string | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    return this.paymentsService.handleEspeesWebhook(
      req.rawBody,
      signature,
      body,
    );
  }
}
