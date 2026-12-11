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

/**
 * Official Espees Merchant Web API v2 integration:
 * 1. Product Setup: POST {ESPEES_API_URL}/v2/payment/product (Header: `x-api-key`) -> returns `payment_ref`
 * 2. Payment Portal Redirect: GET {ESPEES_PORTAL_URL}/{payment_ref}
 * 3. Server-Side Confirm: POST {ESPEES_API_URL}/v2/payment/confirm/ (`{ payment_ref }`)
 *    Status mapping: APPROVED -> success, DECLINE -> failed, PENDING / NOT FOUND -> pending
 */
@Injectable()
export class EspeesProvider implements PaymentProvider {
  readonly name = PaymentProviderName.Espees;
  readonly supportedCurrency = CurrencyCode.ESP;

  constructor(private readonly configService: ConfigService) {}

  private getConfigOrThrow() {
    const enabled = this.configService.get<boolean>('espees.enabled', true);
    const apiUrl = this.configService
      .get<string>('espees.apiUrl', 'https://api.espees.org')
      .replace(/\/$/, '');
    const portalUrl = this.configService
      .get<string>('espees.portalUrl', 'https://payment.espees.org/pay')
      .replace(/\/$/, '');
    const apiKey = this.configService.get<string>('espees.apiKey', '');
    const merchantWallet = this.configService.get<string>(
      'espees.merchantWallet',
      '',
    );
    const successUrl = this.configService.get<string>('espees.successUrl', '');
    const failUrl = this.configService.get<string>('espees.failUrl', '');

    if (!enabled || !apiKey || !merchantWallet) {
      throw new ServiceUnavailableException(
        'Espees Merchant Gateway (ESPEES_API_KEY, ESPEES_MERCHANT_WALLET) is not configured.',
      );
    }

    return {
      apiUrl,
      portalUrl,
      apiKey,
      merchantWallet,
      successUrl,
      failUrl,
    };
  }

  async initializeTransaction(
    input: InitializePaymentInput,
  ): Promise<InitializePaymentOutput> {
    const cfg = this.getConfigOrThrow();
    const productSku = `PSK_${input.bookingId.replace(/-/g, '').slice(0, 12).toUpperCase()}_${randomBytes(4).toString('hex').toUpperCase()}`;

    const response = await fetch(`${cfg.apiUrl}/v2/payment/product`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cfg.apiKey,
      },
      body: JSON.stringify({
        product_sku: productSku,
        narration: `ParkSpot Reservation - ${input.lotName}`,
        price: Number(input.amount.toFixed(4)),
        merchant_wallet: cfg.merchantWallet,
        success_url: input.callbackUrl || cfg.successUrl,
        fail_url: cfg.failUrl,
        user_data: {
          booking_id: input.bookingId,
          user_id: input.userId,
          product_sku: productSku,
        },
      }),
      signal: AbortSignal.timeout(8000),
    });

    const payload = (await response.json()) as {
      statusCode?: number;
      payment_ref?: string;
      message?: string;
    };

    if (!response.ok || !payload.payment_ref) {
      throw new BadGatewayException(
        `Espees product setup failed: ${payload.message ?? `HTTP ${response.status}`}`,
      );
    }

    return {
      provider: this.name,
      currency: CurrencyCode.ESP,
      providerReference: payload.payment_ref,
      authorizationUrl: `${cfg.portalUrl}/${encodeURIComponent(payload.payment_ref)}`,
      rawResponse: {
        ...payload,
        product_sku: productSku,
      },
    };
  }

  async verifyTransaction(
    providerReference: string,
  ): Promise<VerifyPaymentOutput> {
    const cfg = this.getConfigOrThrow();

    const response = await fetch(`${cfg.apiUrl}/v2/payment/confirm/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cfg.apiKey,
      },
      body: JSON.stringify({
        payment_ref: providerReference,
      }),
      signal: AbortSignal.timeout(8000),
    });

    const payload = (await response.json()) as {
      customer_username?: string;
      product_sku?: string;
      narration?: string;
      price?: number | string;
      transaction_status?: string;
      status_details?: string;
      transaction_date?: string;
      user_data?: Record<string, unknown>;
    };

    if (!response.ok) {
      throw new BadGatewayException(
        `Espees confirm payment failed: HTTP ${response.status}`,
      );
    }

    const txStatus = (payload.transaction_status || '').toUpperCase();
    let status = PaymentStatus.Pending;
    if (txStatus === 'APPROVED') {
      status = PaymentStatus.Success;
    } else if (txStatus === 'DECLINE') {
      status = PaymentStatus.Failed;
    } else {
      // PENDING or NOT FOUND remain pending until resolved or hold expires
      status = PaymentStatus.Pending;
    }

    const paidAmount =
      payload.price !== undefined && payload.price !== null
        ? Number(payload.price)
        : null;

    return {
      provider: this.name,
      providerReference,
      status,
      paidAmount: Number.isFinite(paidAmount) ? paidAmount : null,
      currency: CurrencyCode.ESP,
      rawPayload: payload as unknown as Record<string, unknown>,
    };
  }

  /**
   * Note: The official Espees Merchant Web API v2 docs define redirect + `POST /v2/payment/confirm/`
   * and do not document a webhook HMAC signature header.
   * TODO(espees-webhook-spec): Confirm exact webhook signature header if Espees introduces push webhooks.
   * Security guarantee: ParkSpot NEVER trusts an incoming `/webhooks/espees` payload directly;
   * when `ESPEES_WEBHOOK_SECRET` is set we verify HMAC-SHA256, AND `PaymentsService` always calls
   * `verifyTransaction(payment_ref)` (`POST /v2/payment/confirm/`) server-side before confirming a booking!
   */
  verifyWebhookSignature(
    rawBody: Buffer | undefined,
    signatureHeader: string | undefined,
  ): boolean {
    const webhookSecret = this.configService.get<string>(
      'espees.webhookSecret',
      '',
    );
    if (!webhookSecret) {
      // Allowed through ONLY to trigger mandatory server-side POST /v2/payment/confirm/ check
      return true;
    }
    if (!rawBody || !signatureHeader) {
      return false;
    }

    const expectedHex = createHmac('sha256', webhookSecret)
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
