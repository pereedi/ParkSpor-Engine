import { Module } from '@nestjs/common';
import { LotsModule } from '../lots/lots.module';
import { BookingsService } from './bookings.service';
import {
  BookingsController,
  LotPricingController,
  PaymentsController,
  WebhooksController,
} from './payments.controllers';
import { PaymentsService } from './payments.service';
import { EspeesProvider } from './providers/espees.provider';
import {
  ESPEES_PAYMENT_PROVIDER,
  PAYSTACK_PAYMENT_PROVIDER,
} from './providers/payment.provider';
import { PaystackProvider } from './providers/paystack.provider';

@Module({
  imports: [LotsModule],
  controllers: [
    LotPricingController,
    BookingsController,
    PaymentsController,
    WebhooksController,
  ],
  providers: [
    BookingsService,
    PaymentsService,
    PaystackProvider,
    EspeesProvider,
    {
      provide: PAYSTACK_PAYMENT_PROVIDER,
      useExisting: PaystackProvider,
    },
    {
      provide: ESPEES_PAYMENT_PROVIDER,
      useExisting: EspeesProvider,
    },
  ],
  exports: [BookingsService, PaymentsService],
})
export class PaymentsModule {}
