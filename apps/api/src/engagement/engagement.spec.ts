import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import {
  CurrencyCode,
  LotStatus,
  UserRole,
} from '../database/database.types';
import { ReviewsService, SavedPlacesService } from './engagement.service';

describe('Stage 8: Reviews (One Per User Per Lot) & Saved Places CRUD', () => {
  const driverUser = {
    id: 'driver-1',
    role: UserRole.Driver,
    preferredCurrency: CurrencyCode.NGN,
  };

  it('rejects duplicate review by the same user on the same lot with 409 ConflictException', async () => {
    const mockDb = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [{ id: 'lot-1', status: LotStatus.Active }],
        })
        .mockResolvedValueOnce({
          rows: [{ id: 'existing-review-1' }],
        }),
    } as unknown as DatabaseService;

    const service = new ReviewsService(mockDb);

    await expect(
      service.createReview('lot-1', driverUser, {
        rating: 5,
        comment: 'Second review attempt',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('prevents editing or deleting another user review unless Admin', async () => {
    const mockDb = {
      query: jest.fn().mockResolvedValue({
        rows: [
          {
            id: 'rev-1',
            lot_id: 'lot-1',
            user_id: 'other-driver-2',
            rating: 4,
            comment: 'Nice lot',
          },
        ],
      }),
    } as unknown as DatabaseService;

    const service = new ReviewsService(mockDb);

    await expect(
      service.updateReview('rev-1', driverUser, { rating: 1 }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('enforces paired lat/lng coordinates and user ownership on SavedPlacesService', async () => {
    const mockDb = {
      query: jest.fn().mockResolvedValue({
        rows: [
          {
            id: 'sp-1',
            user_id: 'other-driver-2',
            label: 'Home',
            lng: 3.42,
            lat: 6.42,
            created_at: '2026-12-02T14:00:00.000Z',
          },
        ],
      }),
    } as unknown as DatabaseService;

    const service = new SavedPlacesService(mockDb);

    await expect(
      service.updateSavedPlace('sp-1', driverUser, { lat: 6.45 }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.getSavedPlaceById('sp-1', driverUser),
    ).rejects.toThrow(ForbiddenException);
  });
});
