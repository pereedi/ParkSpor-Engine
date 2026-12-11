import {
  AvailabilityBadge,
  BookingStatus,
  CurrencyCode,
  PaymentProviderName,
  PaymentStatus,
  PricePlan,
} from '../database/database.types';
import {
  computeAvailabilityStatus,
  computeDualCurrencyPrice,
  rankLotsForAdvice,
} from '../lots/lots.helpers';
import { LotsService } from '../lots/lots.service';
import { PaymentsService } from '../payments/payments.service';
import { calculateBookingQuote } from '../payments/pricing.helpers';
import { DatabaseService } from '../database/database.service';
import { PaymentProvider } from '../payments/providers/payment.provider';

describe('Stage 10: Comprehensive Unit Suite (Ranking, Pricing, Availability & Payment Settlement)', () => {
  describe('Availability Status Edge Cases', () => {
    it('handles zero capacity, null spotsFree, exact 20% threshold, and secondary crowd signals', () => {
      expect(computeAvailabilityStatus(0, 0)).toBe(AvailabilityBadge.Full);
      expect(computeAvailabilityStatus(50, null, 0)).toBe(
        AvailabilityBadge.Available,
      );
      expect(computeAvailabilityStatus(50, null, 2)).toBe(
        AvailabilityBadge.FillingUp,
      );
      // Exact 20% boundary -> filling_up
      expect(computeAvailabilityStatus(50, 10)).toBe(
        AvailabilityBadge.FillingUp,
      );
      // 22% free -> available
      expect(computeAvailabilityStatus(50, 11)).toBe(
        AvailabilityBadge.Available,
      );
    });
  });

  describe('Dual-Currency Pricing & Multi-Plan Quote Edge Cases', () => {
    it('rounds NGN to 2 decimals and Espees to 4 decimals accurately', () => {
      const computed = computeDualCurrencyPrice(
        PricePlan.Hourly,
        1250.556,
        null,
        0.00123,
      );
      expect(computed.amountNgn).toBe(1250.56);
      expect(computed.amountEspees).toBe(1.5382);
      expect(computed.isEspeesOverride).toBe(false);
    });

    it('applies monthly plan automatically on 20-day stays when cheaper than daily', () => {
      const quote = calculateBookingQuote({
        startsAt: new Date('2026-12-01T00:00:00.000Z'),
        endsAt: new Date('2026-12-21T00:00:00.000Z'), // 20 days = 480 hours
        spotsCount: 1,
        rawPrices: [
          { plan: PricePlan.Hourly, amount_ngn: 1000, espees_amount: null },
          { plan: PricePlan.Daily, amount_ngn: 5000, espees_amount: null }, // 20 * 5000 = 100,000
          { plan: PricePlan.Monthly, amount_ngn: 75000, espees_amount: 70 }, // 75,000 < 100,000
        ],
        espeesPerNgn: 0.001,
      });

      expect(quote.appliedPlan).toBe(PricePlan.Monthly);
      expect(quote.totalNgn).toBe(75000);
      expect(quote.totalEspees).toBe(70);
    });
  });

  describe('Advice Ranking Edge Cases', () => {
    it('falls back to full lots only when zero open lots exist in search area', () => {
      const onlyFull = rankLotsForAdvice([
        {
          id: 'full-1',
          name: 'Full VI Lot',
          capacity: 100,
          spotsFree: 0,
          availabilityStatus: AvailabilityBadge.Full,
          hourlyPriceNgn: 1000,
          hourlyPriceEspees: 1,
          straightLineToDestMeters: 120,
          walkingRoute: {
            distanceMeters: 156,
            durationSeconds: 117,
            isApproximate: true,
            provider: 'straight_line_fallback',
          },
        },
      ]);

      expect(onlyFull).toHaveLength(1);
      expect(onlyFull[0].lot.id).toBe('full-1');
      expect(onlyFull[0].reason).toContain('(approx.)');
    });
  });

  describe('Underpayment & Late-Payment Reconciliation Guards', () => {
    it('flags UNDERPAID_AMOUNT_MISMATCH and refuses booking confirmation when paid amount < expected', async () => {
      const updates: Array<{ sql: string; params: unknown[] }> = [];
      const txClient = {
        query: jest.fn((sql: string, params: unknown[] = []) => {
          updates.push({ sql, params });
          if (sql.includes('FROM public.payments')) {
            return Promise.resolve({
              rows: [
                {
                  id: 'pay-1',
                  booking_id: 'book-1',
                  user_id: 'u-1',
                  provider: PaymentProviderName.Paystack,
                  currency: CurrencyCode.NGN,
                  amount: '5000.00',
                  status: PaymentStatus.Pending,
                  provider_reference: 'psk_underpaid_1',
                },
              ],
            });
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      const service = new PaymentsService(
        {
          withTransaction: jest.fn((fn) => fn(txClient)),
        } as unknown as DatabaseService,
        {} as LotsService,
        {} as PaymentProvider,
        {} as PaymentProvider,
      );

      const res = await service.settlePaymentFromVerification(
        'psk_underpaid_1',
        {
          provider: PaymentProviderName.Paystack,
          providerReference: 'psk_underpaid_1',
          status: PaymentStatus.Success,
          paidAmount: 2000, // Expected 5000!
          currency: CurrencyCode.NGN,
          rawPayload: { partial: true },
        },
      );

      expect(res.paymentStatus).toBe(PaymentStatus.Failed);
      expect(res.reconciliationFlag).toBe('UNDERPAID_AMOUNT_MISMATCH');
      expect(
        updates.some((u) => u.sql.includes("SET status = 'confirmed'")),
      ).toBe(false);
    });

    it('flags PAID_AFTER_BOOKING_EXPIRED when payment arrives after hold expired', async () => {
      const txClient = {
        query: jest.fn((sql: string) => {
          if (sql.includes('FROM public.payments')) {
            return Promise.resolve({
              rows: [
                {
                  id: 'pay-2',
                  booking_id: 'book-expired',
                  user_id: 'u-1',
                  provider: PaymentProviderName.Espees,
                  currency: CurrencyCode.ESP,
                  amount: '2.8000',
                  status: PaymentStatus.Pending,
                  provider_reference: 'esp_late_1',
                },
              ],
            });
          }
          if (sql.includes('FROM public.bookings')) {
            return Promise.resolve({
              rows: [
                {
                  id: 'book-expired',
                  status: BookingStatus.Expired,
                  qr_token: null,
                },
              ],
            });
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      const service = new PaymentsService(
        {
          withTransaction: jest.fn((fn) => fn(txClient)),
        } as unknown as DatabaseService,
        {} as LotsService,
        {} as PaymentProvider,
        {} as PaymentProvider,
      );

      const res = await service.settlePaymentFromVerification('esp_late_1', {
        provider: PaymentProviderName.Espees,
        providerReference: 'esp_late_1',
        status: PaymentStatus.Success,
        paidAmount: 2.8,
        currency: CurrencyCode.ESP,
        rawPayload: { transaction_status: 'APPROVED' },
      });

      expect(res.reconciliationFlag).toBe('PAID_AFTER_BOOKING_EXPIRED');
      expect((res as { qrToken?: string | null }).qrToken).toBeNull();
    });
  });
});
