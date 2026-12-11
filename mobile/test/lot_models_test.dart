import 'package:flutter_test/flutter_test.dart';
import 'package:parkspot_mobile/features/explore/data/lot_models.dart';
import 'package:parkspot_mobile/features/explore/providers/explore_provider.dart';

void main() {
  test('LotSummary parses GeoJSON polygon in [lng, lat] order and dual prices',
      () {
    final lot = LotSummary.fromJson({
      'id': 'lot-1',
      'name': 'Victoria Island Plaza Garage',
      'type': 'garage',
      'entrance': {'lat': 6.4281, 'lng': 3.4219},
      'areaGeoJson': {
        'type': 'Polygon',
        'coordinates': [
          [
            [3.4215, 6.4279],
            [3.4223, 6.4279],
            [3.4223, 6.4284],
            [3.4215, 6.4284],
            [3.4215, 6.4279],
          ],
        ],
      },
      'capacity': 120,
      'spotsFree': 42,
      'availabilityStatus': 'available',
      'address': '14 Adeola Odeku St',
      'city': 'Lagos',
      'countryCode': 'NG',
      'features': {'ev_charging': true},
      'prices': [
        {
          'plan': 'hourly',
          'amountNgn': 1500,
          'amountEspees': 1.5,
          'isEspeesOverride': false,
        },
      ],
      'walking': {
        'distanceMeters': 240,
        'durationSeconds': 175,
        'isApproximate': false,
        'provider': 'mapbox',
      },
    });

    expect(lot.areaPolygon.length, 5);
    expect(lot.areaPolygon.first.latitude, closeTo(6.4279, 0.0001));
    expect(lot.areaPolygon.first.longitude, closeTo(3.4215, 0.0001));
    expect(lot.hasEvCharging, isTrue);
    expect(lot.primaryPrice!.format('NGN'), '₦1,500');
    expect(lot.primaryPrice!.format('ESP'), '1.50 ESP');
    expect(lot.distanceLabel(), '3 min walk • 240 m');
  });

  test('ExploreState filters lots by category and EV capability', () {
    final evGarage = LotSummary.fromJson({
      'id': '1',
      'name': 'EV Garage',
      'type': 'garage',
      'entrance': {'lat': 6.43, 'lng': 3.42},
      'capacity': 50,
      'spotsFree': 20,
      'availabilityStatus': 'available',
      'address': 'VI',
      'city': 'Lagos',
      'countryCode': 'NG',
      'features': {'ev_charging': true},
      'prices': [],
    });
    final streetLot = LotSummary.fromJson({
      'id': '2',
      'name': 'Curbside Street',
      'type': 'street',
      'entrance': {'lat': 6.44, 'lng': 3.43},
      'capacity': 10,
      'spotsFree': 3,
      'availabilityStatus': 'filling_up',
      'address': 'Ikoyi',
      'city': 'Lagos',
      'countryCode': 'NG',
      'features': {},
      'prices': [],
    });

    final state = ExploreState(nearestLots: [evGarage, streetLot]);
    expect(state.filteredNearestLots.length, 2);
    expect(
      state.copyWith(filter: LotFilterCategory.ev).filteredNearestLots.length,
      1,
    );
    expect(
      state
          .copyWith(filter: LotFilterCategory.street)
          .filteredNearestLots
          .first
          .id,
      '2',
    );
  });
}
