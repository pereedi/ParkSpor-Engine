import { ConfigService } from '@nestjs/config';
import { createHmac } from 'crypto';
import { DatabaseService } from '../database/database.service';
import {
  BookingStatus,
  CurrencyCode,
  PaymentStatus,
  PricePlan,
} from '../database/database.types';
import { LotsService } from '../lots/lots.service';
import { BookingsService } from './bookings.service';
import { calculateBookingQuote } from './pricing.helpers';
import { EspeesProvider } from './providers/espees.provider';
import { PaystackProvider } from './providers/paystack.provider';

describe('Stage 6: Booking Quote Pricing, Paystack HMAC, Espees v2 & Hold Expiry', () => {
  describe('calculateBookingQuote', () => {
    const rawPrices = [
      { plan: PricePlan.Hourly, amount_ngn: 1500, espees_amount: 1.4 },
      { plan: PricePlan.Daily, amount_ngn: 8000, espees_amount: null },
    ];

    it('computes dual-currency totals for short hourly stays using Espees override', () => {
      const quote = calculateBookingQuote({
        startsAt: new Date('2026-12-03T09:00:00.000Z'),
        endsAt: new Date('2026-12-03T11:30:00.000Z'), // ceil -> 3 hours
        spotsCount: 2,
        rawPrices,
        espeesPerNgn: 0.001,
      });

      expect(quote.durationHours).toBe(3);
      expect(quote.appliedPlan).toBe(PricePlan.Hourly);
      // 3 hrs * 1500 * 2 spots = 9000 NGN; 3 hrs * 1.4 * 2 spots = 8.4 ESP
      expect(quote.totalNgn).toBe(9000);
      expect(quote.totalEspees).toBe(8.4);
    });

    it('caps cost at daily rate when multi-hour stay exceeds daily plan', () => {
      const quote = calculateBookingQuote({
        startsAt: new Date('2026-12-03T08:00:00.000Z'),
        endsAt: new Date('2026-12-03T18:00:00.000Z'), // 10 hours: 15,000 hourly vs 8,000 daily
        spotsCount: 1,
        rawPrices,
        espeesPerNgn: 0.001,
      });

      expect(quote.appliedPlan).toBe(PricePlan.Daily);
      expect(quote.totalNgn).toBe(8000);
      expect(quote.totalEspees).toBe(8); // 8000 * 0.001
    });
  });

  describe('PaystackProvider webhook HMAC-SHA512 verification', () => {
    const secret = 'sk_test_paystack_unit_secret';
    const provider = new PaystackProvider({
      get: jest.fn((key: string) =>
        key === 'paystack.secretKey' ? secret : '',
      ),
    } as unknown as ConfigService);

    it('accepts valid x-paystack-signature and rejects tampered payload or bad signature', () => {
      const rawBody = Buffer.from(
        JSON.stringify({
          event: 'charge.success',
          data: { reference: 'psk_123', amount: 300000 },
        }),
        'utf8',
      );
      const validSig = createHmac('sha512', secret)
        .update(rawBody)
        .digest('hex');

      expect(provider.verifyWebhookSignature(rawBody, validSig)).toBe(true);
      expect(provider.verifyWebhookSignature(rawBody, 'deadbeef')).toBe(false);

      const tamperedBody = Buffer.from(
        JSON.stringify({
          event: 'charge.success',
          data: { reference: 'psk_123', amount: 100 },
        }),
        'utf8',
      );
      expect(provider.verifyWebhookSignature(tamperedBody, validSig)).toBe(
        false,
      );
    });
  });

  describe('EspeesProvider Merchant Web API v2 integration', () => {
    const originalFetch = global.fetch;

    afterEach(() => {
      global.fetch = originalFetch;
    });

    it('calls POST /v2/payment/product with x-api-key and maps POST /v2/payment/confirm/ APPROVED status', async () => {
      const fetchMock = jest
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({
            statusCode: 200,
            payment_ref: 'esp_ref_61a28ca6',
            message: 'Successfully Done',
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({
            customer_username: 'agenttest01',
            product_sku: 'PSK_TEST',
            price: 2.8,
            transaction_status: 'APPROVED',
            status_details: 'Successfully Done',
          }),
        });
      global.fetch = fetchMock as unknown as typeof fetch;

      const configMap: Record<string, unknown> = {
        'espees.enabled': true,
        'espees.apiUrl': 'https://api.espees.org',
        'espees.portalUrl': 'https://payment.espees.org/pay',
        'espees.apiKey': 'esp_unit_test_key',
        'espees.merchantWallet': '0xtestwallet',
        'espees.successUrl': 'http://localhost:5173/ok',
        'espees.failUrl': 'http://localhost:5173/fail',
      };

      const provider = new EspeesProvider({
        get: jest.fn((key: string, def?: unknown) => configMap[key] ?? def),
      } as unknown as ConfigService);

      const initRes = await provider.initializeTransaction({
        bookingId: '40000000-0000-4000-8000-000000000001',
        userId: '00000000-0000-4000-8000-000000000004',
        email: 'driver@example.com',
        amount: 2.8,
        currency: CurrencyCode.ESP,
        lotName: 'Adeola Odeku Plaza',
      });

      expect(fetchMock).toHaveBeenNthCalledWith(
        1,
        'https://api.espees.org/v2/payment/product',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'x-api-key': 'esp_unit_test_key',
          }),
        }),
      );
      expect(initRes.providerReference).toBe('esp_ref_61a28ca6');
      expect(initRes.authorizationUrl).toBe(
        'https://payment.espees.org/pay/esp_ref_61a28ca6',
      );

      const verifyRes = await provider.verifyTransaction('esp_ref_61a28ca6');
      expect(fetchMock).toHaveBeenNthCalledWith(
        2,
        'https://api.espees.org/v2/payment/confirm/',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ payment_ref: 'esp_ref_61a28ca6' }),
        }),
      );
      expect(verifyRes.status).toBe(PaymentStatus.Success);
      expect(verifyRes.paidAmount).toBe(2.8);
    });
  });

  describe('BookingsService.expireStaleHolds', () => {
    it('expires overdue pending_payment holds and releases spots', async () => {
      const queries: string[] = [];
      const txClient = {
        query: jest.fn((sql: string) => {
          queries.push(sql);
          if (sql.includes('FROM public.bookings')) {
            return Promise.resolve({
              rows: [
                {
                  id: 'b-stale-1',
                  lot_id: 'lot-1',
                  level_id: 'lvl-1',
                  spots_count: 2,
                  status: BookingStatus.PendingPayment,
                },
              ],
            });
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      const service = new BookingsService(
        {
          withTransaction: jest.fn((fn) => fn(txClient)),
        } as unknown as DatabaseService,
        { get: jest.fn() } as unknown as ConfigService,
        {} as unknown as LotsService,
      );

      const res = await service.expireStaleHolds();
      expect(res.expiredCount).toBe(1);
      expect(queries.some((q) => q.includes('SET spots_free = LEAST'))).toBe(
        true,
      );
      expect(queries.some((q) => q.includes("SET status = 'expired'"))).toBe(
        true,
      );
    });
  });
});
