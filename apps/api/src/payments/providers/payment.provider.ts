import {
  CurrencyCode,
  PaymentProviderName,
  PaymentStatus,
} from '../../database/database.types';

export const PAYSTACK_PAYMENT_PROVIDER = Symbol('PAYSTACK_PAYMENT_PROVIDER');
export const ESPEES_PAYMENT_PROVIDER = Symbol('ESPEES_PAYMENT_PROVIDER');

export interface InitializePaymentInput {
  bookingId: string;
  userId: string;
  email: string;
  amount: number;
  currency: CurrencyCode;
  lotName: string;
  callbackUrl?: string;
}

export interface InitializePaymentOutput {
  provider: PaymentProviderName;
  currency: CurrencyCode;
  providerReference: string;
  authorizationUrl: string;
  rawResponse: Record<string, unknown>;
}

export interface VerifyPaymentOutput {
  provider: PaymentProviderName;
  providerReference: string;
  status: PaymentStatus;
  paidAmount: number | null;
  currency: CurrencyCode;
  rawPayload: Record<string, unknown>;
}

export interface PaymentProvider {
  readonly name: PaymentProviderName;
  readonly supportedCurrency: CurrencyCode;

  initializeTransaction(
    input: InitializePaymentInput,
  ): Promise<InitializePaymentOutput>;

  verifyTransaction(providerReference: string): Promise<VerifyPaymentOutput>;

  verifyWebhookSignature(
    rawBody: Buffer | undefined,
    signatureHeader: string | undefined,
  ): boolean;
}
