import { BadRequestException, ConflictException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { AdminService } from './admin.service';
import { validateAndSerializeGeoJsonPolygon } from './dto/management.dto';

describe('Stage 7: Polygon Validation & Admin CSV 50m Duplicate Bulk Import', () => {
  describe('validateAndSerializeGeoJsonPolygon', () => {
    it('accepts closed GeoJSON [lng, lat] rings and rejects unclosed rings', () => {
      const valid = validateAndSerializeGeoJsonPolygon({
        type: 'Polygon',
        coordinates: [
          [
            [3.4215, 6.4278],
            [3.4223, 6.4278],
            [3.4223, 6.4284],
            [3.4215, 6.4284],
            [3.4215, 6.4278],
          ],
        ],
      });
      expect(typeof valid).toBe('string');

      expect(() =>
        validateAndSerializeGeoJsonPolygon({
          type: 'Polygon',
          coordinates: [
            [
              [3.4215, 6.4278],
              [3.4223, 6.4278],
              [3.4223, 6.4284],
              [3.4215, 6.4284], // missing closing vertex
            ],
          ],
        }),
      ).toThrow(BadRequestException);
    });
  });

  describe('AdminService CSV validate-then-confirm with 50m duplicate rule', () => {
    it('flags intra-CSV and DB duplicates within 50m and inserts valid rows in one transaction', async () => {
      const mockQuery = jest.fn((_sql: string, params: unknown[]) => {
        // Pretend "Existing VI Lot" already exists 18m away in DB
        if (String(params[0]).toLowerCase() === 'existing vi lot') {
          return Promise.resolve({
            rows: [{ id: 'existing-lot-uuid', distance_meters: 18.4 }],
          });
        }
        return Promise.resolve({ rows: [] });
      });

      let insertedCount = 0;
      const txClient = {
        query: jest.fn((sql: string) => {
          if (sql.includes('INSERT INTO public.parking_lots')) {
            insertedCount++;
            return Promise.resolve({ rows: [{ id: `csv-lot-${insertedCount}` }] });
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      const adminService = new AdminService({
        query: mockQuery,
        withTransaction: jest.fn((fn) => fn(txClient)),
      } as unknown as DatabaseService);

      const csv = [
        'name,type,lat,lng,capacity,spots_free,address,city,state,country_code,hourly_ngn',
        'Sagamu Hub,lot,6.8432,3.6358,120,90,Expressway Junction,Sagamu,Ogun,NG,500',
        // Intra-CSV duplicate: same name ~11m away from row 2
        'Sagamu Hub,lot,6.8433,3.6358,120,90,Expressway Junction,Sagamu,Ogun,NG,500',
        // DB duplicate: matches Existing VI Lot within 50m
        'Existing VI Lot,garage,6.4281,3.4219,200,100,Adeola Odeku,Lagos,Lagos,NG,1500',
      ].join('\n');

      const preview = await adminService.previewCsvBulkImport(csv);
      expect(preview.totalRows).toBe(3);
      expect(preview.validCount).toBe(1);
      expect(preview.duplicateCount).toBe(2);
      expect(preview.errorCount).toBe(0);

      // Confirm without skipDuplicates throws 409 ConflictException
      await expect(
        adminService.confirmCsvBulkImport(csv, false),
      ).rejects.toThrow(ConflictException);

      // Confirm with skipDuplicates=true inserts the 1 unique valid lot + its price in 1 transaction
      const confirmed = await adminService.confirmCsvBulkImport(csv, true);
      expect(confirmed).toEqual({
        importedCount: 1,
        skippedDuplicates: 2,
        insertedLotIds: ['csv-lot-1'],
      });
    });
  });
});
