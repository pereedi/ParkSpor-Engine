import 'package:flutter_test/flutter_test.dart';
import 'package:parkspot_mobile/features/lot_detail/data/lot_detail_models.dart';

void main() {
  test('LotDetail parses levels, photos, prices, and rating summary', () {
    final detail = LotDetail.fromJson({
      'id': 'lot-100',
      'name': 'Ikeja City Mall Garage',
      'type': 'garage',
      'entrance': {'lat': 6.6143, 'lng': 3.3581},
      'capacity': 200,
      'spotsFree': 75,
      'availabilityStatus': 'available',
      'address': 'Obafemi Awolowo Way',
      'city': 'Ikeja',
      'countryCode': 'NG',
      'openTime': '06:00',
      'closeTime': '23:00',
      'espeesPerNgn': 0.001,
      'photos': ['https://example.com/lot.jpg'],
      'levels': [
        {
          'id': 'lvl-1',
          'name': 'Level 1',
          'capacity': 100,
          'spotsFree': 40,
          'availabilityStatus': 'available',
        },
      ],
      'prices': [
        {
          'plan': 'hourly',
          'amountNgn': 1000,
          'amountEspees': 1.0,
          'isEspeesOverride': false,
        },
      ],
      'ratingSummary': {
        'averageRating': 4.6,
        'reviewCount': 12,
      },
    });

    expect(detail.levels.length, 1);
    expect(detail.levels.first.freeRatio, closeTo(0.4, 0.001));
    expect(detail.averageRating, 4.6);
    expect(detail.reviewCount, 12);
    expect(detail.photos.first, 'https://example.com/lot.jpg');
  });

  test('LotBay marks only available bays as selectable', () {
    final openEv = LotBay.fromJson({
      'id': 'bay-1',
      'lotId': 'lot-100',
      'label': 'EV-01',
      'isEv': true,
      'evPowerKw': 150,
      'status': 'available',
    });
    final occupied = LotBay.fromJson({
      'id': 'bay-2',
      'lotId': 'lot-100',
      'label': 'A-02',
      'isEv': false,
      'status': 'occupied',
    });

    expect(openEv.isSelectable, isTrue);
    expect(openEv.evPowerKw, 150);
    expect(occupied.isSelectable, isFalse);
  });
}
