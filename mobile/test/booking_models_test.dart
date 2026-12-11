import 'package:flutter_test/flutter_test.dart';
import 'package:parkspot_mobile/features/booking/data/booking_models.dart';

void main() {
  test('BookingItem parses confirmed pass with QR token and dual totals', () {
    final booking = BookingItem.fromJson({
      'id': 'bk-1',
      'userId': 'u-1',
      'lotId': 'lot-1',
      'lotName': 'Victoria Island Plaza',
      'lotAddress': '14 Adeola Odeku St',
      'levelName': 'Level 1',
      'bayLabel': 'EV-02',
      'spotsCount': 1,
      'currency': 'NGN',
      'startsAt': '2026-12-09T10:00:00.000Z',
      'endsAt': '2026-12-09T12:00:00.000Z',
      'status': 'confirmed',
      'qrToken': 'PS-QR-VERIFIED-1234',
      'totalNgn': 3000,
      'totalEspees': 3.0,
      'createdAt': '2026-12-09T09:50:00.000Z',
    });

    expect(booking.isActive, isTrue);
    expect(booking.qrToken, 'PS-QR-VERIFIED-1234');
    expect(booking.formattedTotal('NGN'), '₦3,000');
    expect(booking.formattedTotal('ESP'), '3.00 ESP');
  });

  test('WalkRouteData parses polyline coordinates and turn-by-turn steps', () {
    final route = WalkRouteData.fromJson({
      'lotId': 'lot-1',
      'lotName': 'VI Plaza',
      'reverse': true,
      'origin': {'lat': 6.4281, 'lng': 3.4219},
      'destination': {'lat': 6.4300, 'lng': 3.4230},
      'distanceMeters': 260,
      'durationSeconds': 195,
      'isApproximate': false,
      'provider': 'mapbox',
      'polyline': [
        {'lat': 6.4281, 'lng': 3.4219},
        {'lat': 6.4290, 'lng': 3.4225},
        {'lat': 6.4300, 'lng': 3.4230},
      ],
      'steps': [
        {
          'instruction': 'Head north on Adeola Odeku St',
          'distanceMeters': 180,
          'durationSeconds': 130,
        },
        {
          'instruction': 'Arrive at VI Plaza',
          'distanceMeters': 80,
          'durationSeconds': 65,
        },
      ],
    });

    expect(route.reverse, isTrue);
    expect(route.minutes, 4);
    expect(route.polyline.length, 3);
    expect(route.steps.length, 2);
  });
}
