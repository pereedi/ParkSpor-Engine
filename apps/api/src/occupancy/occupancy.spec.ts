import {
  BadRequestException,
  HttpException,
  UnauthorizedException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import {
  AvailabilityReportType,
  LotStatus,
} from '../database/database.types';
import {
  generateLotApiKey,
  hashLotApiKey,
  verifyLotApiKeyHash,
} from './occupancy.helpers';
import { OccupancyService } from './occupancy.service';

describe('Stage 5: Hashed API Keys, Idempotent Occupancy Ingestion & Crowd Reports', () => {
  const lotId = '10000000-0000-4000-8000-000000000001';
  const levelId = '30000000-0000-4000-8000-000000000001';

  describe('Per-lot API key hashing', () => {
    it('generates pk_lot_* keys and verifies SHA-256 hashes in constant time', () => {
      const { plainKey, keyHash } = generateLotApiKey();
      expect(plainKey.startsWith('pk_lot_')).toBe(true);
      expect(keyHash).toHaveLength(64);
      expect(verifyLotApiKeyHash(plainKey, keyHash)).toBe(true);
      expect(verifyLotApiKeyHash('pk_lot_wrong', keyHash)).toBe(false);
      expect(verifyLotApiKeyHash(undefined, keyHash)).toBe(false);
    });
  });

  describe('OccupancyService.ingestOccupancy', () => {
    const rawKey = 'pk_lot_test_sensor_secret_key_001';
    const keyHash = hashLotApiKey(rawKey);

    it('rejects missing or invalid X-Lot-Api-Key', async () => {
      const mockDb = {
        query: jest.fn().mockResolvedValue({
          rows: [
            {
              id: lotId,
              owner_id: 'owner-1',
              status: LotStatus.Active,
              capacity: 300,
              spots_free: 114,
              api_key_hash: keyHash,
            },
          ],
        }),
      } as unknown as DatabaseService;

      const service = new OccupancyService(mockDb);

      await expect(
        service.ingestOccupancy('pk_lot_invalid_key', {
          lotId,
          idempotencyKey: 'idem-001',
          spotsFree: 100,
        }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('replays stored snapshot on duplicate idempotencyKey without mutating levels twice', async () => {
      const storedSnapshot = {
        lotId,
        idempotencyKey: 'idem-dup-01',
        totalCapacity: 300,
        totalSpotsFree: 95,
        availabilityStatus: 'available',
        updatedLevels: [],
        ingestedAt: '2026-12-02T13:45:00.000Z',
      };

      const txClient = {
        query: jest.fn().mockResolvedValueOnce({
          rows: [{ response_snapshot: storedSnapshot }],
        }),
      };

      const mockDb = {
        query: jest.fn().mockResolvedValue({
          rows: [
            {
              id: lotId,
              owner_id: 'owner-1',
              status: LotStatus.Active,
              capacity: 300,
              spots_free: 95,
              api_key_hash: keyHash,
            },
          ],
        }),
        withTransaction: jest.fn((fn) => fn(txClient)),
      } as unknown as DatabaseService;

      const service = new OccupancyService(mockDb);
      const res = await service.ingestOccupancy(rawKey, {
        lotId,
        idempotencyKey: 'idem-dup-01',
        spotsFree: 50,
      });

      expect(res.idempotentReplay).toBe(true);
      expect(res).toMatchObject({
        totalSpotsFree: 95,
        idempotentReplay: true,
      });
      // Only 1 SELECT on occupancy_ingest_events, zero UPDATE statements!
      expect(txClient.query).toHaveBeenCalledTimes(1);
    });

    it('validates spotsFree <= level capacity during ingestion', async () => {
      const txClient = {
        query: jest
          .fn()
          // 1. check idempotency -> none
          .mockResolvedValueOnce({ rows: [] })
          // 2. select level -> capacity 100
          .mockResolvedValueOnce({
            rows: [
              {
                id: levelId,
                lot_id: lotId,
                name: 'Level 1',
                capacity: 100,
                spots_free: 20,
              },
            ],
          }),
      };

      const mockDb = {
        query: jest.fn().mockResolvedValue({
          rows: [
            {
              id: lotId,
              owner_id: 'owner-1',
              status: LotStatus.Active,
              capacity: 300,
              spots_free: 114,
              api_key_hash: keyHash,
            },
          ],
        }),
        withTransaction: jest.fn((fn) => fn(txClient)),
      } as unknown as DatabaseService;

      const service = new OccupancyService(mockDb);

      await expect(
        service.ingestOccupancy(rawKey, {
          lotId,
          idempotencyKey: 'idem-over-cap',
          levels: [{ levelId, spotsFree: 150 }],
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('OccupancyService.submitAvailabilityReport', () => {
    it('enforces per-user-per-lot cooldown (429 Too Many Requests)', async () => {
      const mockDb = {
        query: jest
          .fn()
          // 1. getLotMetaOrThrow
          .mockResolvedValueOnce({
            rows: [
              {
                id: lotId,
                owner_id: 'owner-1',
                status: LotStatus.Active,
                capacity: 100,
                spots_free: 40,
                api_key_hash: null,
              },
            ],
          })
          // 2. recent cooldown count -> 1 existing report within window
          .mockResolvedValueOnce({ rows: [{ count: 1 }] }),
      } as unknown as DatabaseService;

      const service = new OccupancyService(mockDb);

      await expect(
        service.submitAvailabilityReport(lotId, 'driver-1', {
          type: AvailabilityReportType.LotFull,
        }),
      ).rejects.toThrow(HttpException);
    });
  });
});
