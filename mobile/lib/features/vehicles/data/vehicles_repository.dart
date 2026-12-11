import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/network/dio_client.dart';
import 'vehicle_models.dart';

final vehiclesRepositoryProvider = Provider<VehiclesRepository>((ref) {
  return VehiclesRepository(ref.watch(dioProvider));
});

class VehiclesRepository {
  final Dio _dio;
  VehiclesRepository(this._dio);

  Future<List<VehicleItem>> listVehicles() async {
    try {
      final res = await _dio.get<dynamic>('/vehicles');
      final data = res.data;
      final List rawList = switch (data) {
        List l => l,
        Map m when m['items'] is List => m['items'] as List,
        Map m when m['vehicles'] is List => m['vehicles'] as List,
        _ => const [],
      };
      return rawList
          .map((e) => VehicleItem.fromJson(Map<String, dynamic>.from(e as Map)))
          .toList();
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<VehicleItem> createVehicle({
    required String nickname,
    required String plateNumber,
    required String vehicleType,
    bool isDefault = false,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '/vehicles',
        data: {
          'nickname': nickname.trim(),
          'plateNumber': plateNumber.trim().toUpperCase(),
          'vehicleType': vehicleType,
          'isDefault': isDefault,
        },
      );
      return VehicleItem.fromJson(res.data!);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<VehicleItem> updateVehicle(
    String id, {
    String? nickname,
    String? plateNumber,
    String? vehicleType,
    bool? isDefault,
  }) async {
    try {
      final res = await _dio.patch<Map<String, dynamic>>(
        '/vehicles/$id',
        data: {
          if (nickname != null) 'nickname': nickname.trim(),
          if (plateNumber != null)
            'plateNumber': plateNumber.trim().toUpperCase(),
          if (vehicleType != null) 'vehicleType': vehicleType,
          if (isDefault != null) 'isDefault': isDefault,
        },
      );
      return VehicleItem.fromJson(res.data!);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<void> deleteVehicle(String id) async {
    try {
      await _dio.delete<void>('/vehicles/$id');
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }
}
