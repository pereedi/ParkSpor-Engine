import 'package:flutter_test/flutter_test.dart';
import 'package:parkspot_mobile/features/vehicles/data/vehicle_models.dart';

void main() {
  test('VehicleItem parses backend JSON payload', () {
    final vehicle = VehicleItem.fromJson({
      'id': 'veh-1',
      'nickname': 'Toyota Camry Hybrid',
      'plateNumber': 'LND-482-KD',
      'vehicleType': 'ev',
      'isDefault': true,
    });

    expect(vehicle.id, 'veh-1');
    expect(vehicle.nickname, 'Toyota Camry Hybrid');
    expect(vehicle.plateNumber, 'LND-482-KD');
    expect(vehicle.vehicleType, 'ev');
    expect(vehicle.isDefault, isTrue);
  });
}
