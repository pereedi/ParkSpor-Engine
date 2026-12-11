import {
  BadGatewayException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import {
  CurrencyCode,
  PaymentProviderName,
  PaymentStatus,
} from '../../database/database.types';
import {
  InitializePaymentInput,
  InitializePaymentOutput,
  PaymentProvider,
  VerifyPaymentOutput,
} from './payment.provider';

@Injectable()
export class PaystackProvider implements PaymentProvider {
  readonly name = PaymentProviderName.Paystack;
  readonly supportedCurrency = CurrencyCode.NGN;

  constructor(private readonly configService: ConfigService) {}

  private getSecretKeyOrThrow(): string {
    const key = this.configService.get<string>('paystack.secretKey', '');
    if (!key) {
      throw new ServiceUnavailableException(
        'PAYSTACK_SECRET_KEY is not configured on this server.',
      );
    }
    return key;
  }

  async initializeTransaction(
    input: InitializePaymentInput,
  ): Promise<InitializePaymentOutput> {
    const secretKey = this.getSecretKeyOrThrow();
    const reference = `psk_ngn_${input.bookingId.replace(/-/g, '').slice(0, 12)}_${randomBytes(6).toString('hex')}`;
    const amountKobo = Math.round(input.amount * 100);
    const callbackUrl =
      input.callbackUrl ||
      this.configService.get<string>('paystack.callbackUrl', '');

    const response = await fetch(
      'https://api.paystack.co/transaction/initialize',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: input.email,
          amount: amountKobo,
          currency: 'NGN',
          reference,
          ...(callbackUrl ? { callback_url: callbackUrl } : {}),
          metadata: {
            booking_id: input.bookingId,
            user_id: input.userId,
            lot_name: input.lotName,
          },
        }),
        signal: AbortSignal.timeout(8000),
      },
    );

    const payload = (await response.json()) as {
      status?: boolean;
      message?: string;
      data?: { authorization_url?: string; reference?: string };
    };

    if (!response.ok || !payload.status || !payload.data?.authorization_url) {
      throw new BadGatewayException(
        `Paystack initialization failed: ${payload.message ?? `HTTP ${response.status}`}`,
      );
    }

    return {
      provider: this.name,
      currency: CurrencyCode.NGN,
      providerReference: payload.data.reference || reference,
      authorizationUrl: payload.data.authorization_url,
      rawResponse: payload as unknown as Record<string, unknown>,
    };
  }

  async verifyTransaction(
    providerReference: string,
  ): Promise<VerifyPaymentOutput> {
    const secretKey = this.getSecretKeyOrThrow();

    const response = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(providerReference)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(8000),
      },
    );

    const payload = (await response.json()) as {
      status?: boolean;
      message?: string;
      data?: {
        status?: string;
        amount?: number;
        currency?: string;
        reference?: string;
      };
    };

    if (!response.ok || !payload.data) {
      throw new BadGatewayException(
        `Paystack verification failed: ${payload.message ?? `HTTP ${response.status}`}`,
      );
    }

    const gatewayStatus = (payload.data.status || '').toLowerCase();
    let status = PaymentStatus.Pending;
    if (gatewayStatus === 'success') {
      status = PaymentStatus.Success;
    } else if (gatewayStatus === 'failed' || gatewayStatus === 'abandoned') {
      status = PaymentStatus.Failed;
    }

    const paidAmount =
      typeof payload.data.amount === 'number'
        ? Math.round(payload.data.amount) / 100
        : null;

    return {
      provider: this.name,
      providerReference: payload.data.reference || providerReference,
      status,
      paidAmount,
      currency: CurrencyCode.NGN,
      rawPayload: payload as unknown as Record<string, unknown>,
    };
  }

  /**
   * Verifies Paystack webhook authenticity using HMAC-SHA512 (`x-paystack-signature`)
   * computed over the exact raw request body bytes.
   */
  verifyWebhookSignature(
    rawBody: Buffer | undefined,
    signatureHeader: string | undefined,
  ): boolean {
    const secretKey = this.configService.get<string>('paystack.secretKey', '');
    if (!secretKey || !rawBody || !signatureHeader) {
      return false;
    }

    const expectedHex = createHmac('sha512', secretKey)
      .update(rawBody)
      .digest('hex');

    const incomingHex = signatureHeader.trim().toLowerCase();
    if (expectedHex.length !== incomingHex.length) {
      return false;
    }

    return timingSafeEqual(
      Buffer.from(expectedHex, 'utf8'),
      Buffer.from(incomingHex, 'utf8'),
    );
  }
}
