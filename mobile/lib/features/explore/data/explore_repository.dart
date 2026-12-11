import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/network/dio_client.dart';
import 'lot_models.dart';

final exploreRepositoryProvider = Provider<ExploreRepository>((ref) {
  return ExploreRepository(ref.watch(dioProvider));
});

class ExploreRepository {
  final Dio _dio;
  ExploreRepository(this._dio);

  Future<List<LotSummary>> getNearestLots({
    required double lat,
    required double lng,
    int radius = 5000,
    int limit = 20,
  }) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(
        '/lots/nearest',
        queryParameters: {
          'lat': lat,
          'lng': lng,
          'radius': radius,
          'limit': limit,
        },
      );
      final items = (res.data?['items'] as List?) ?? [];
      return items
          .map((e) => LotSummary.fromJson(e as Map<String, dynamic>))
          .toList();
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<List<LotSummary>> getLotsInBounds({
    required double north,
    required double south,
    required double east,
    required double west,
    int limit = 100,
  }) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(
        '/lots/in-bounds',
        queryParameters: {
          'north': north,
          'south': south,
          'east': east,
          'west': west,
          'limit': limit,
        },
      );
      final items = (res.data?['items'] as List?) ?? [];
      return items
          .map((e) => LotSummary.fromJson(e as Map<String, dynamic>))
          .toList();
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<List<AdviceRecommendation>> getAdvice({
    required double lat,
    required double lng,
    required double destLat,
    required double destLng,
    int radius = 5000,
  }) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(
        '/advice',
        queryParameters: {
          'lat': lat,
          'lng': lng,
          'destLat': destLat,
          'destLng': destLng,
          'radius': radius,
        },
      );
      final list = (res.data?['recommendations'] as List?) ?? [];
      return list
          .map((e) => AdviceRecommendation.fromJson(e as Map<String, dynamic>))
          .toList();
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<List<GeocodeResult>> geocode(String query, {int limit = 6}) async {
    try {
      final res = await _dio.get<dynamic>(
        '/geocode',
        queryParameters: {'q': query.trim(), 'limit': limit},
      );
      final data = res.data;
      final List rawList = switch (data) {
        List l => l,
        Map m when m['results'] is List => m['results'] as List,
        Map m when m['items'] is List => m['items'] as List,
        _ => const [],
      };
      return rawList
          .map((e) => GeocodeResult.fromJson(e as Map<String, dynamic>))
          .toList();
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<CoverageInfo> checkCoverage({
    required double lat,
    required double lng,
    int radius = 15000,
  }) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(
        '/coverage',
        queryParameters: {'lat': lat, 'lng': lng, 'radius': radius},
      );
      return CoverageInfo.fromJson(res.data ?? {});
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<void> notifyCoverage({
    required String emailOrUser,
    required String city,
    String countryCode = 'NG',
  }) async {
    try {
      await _dio.post<void>(
        '/coverage/notify',
        data: {
          'emailOrUser': emailOrUser.trim(),
          'city': city.trim(),
          'countryCode': countryCode.trim().toUpperCase(),
        },
      );
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<List<SavedPlace>> getSavedPlaces() async {
    try {
      final res = await _dio.get<dynamic>('/saved-places');
      final data = res.data;
      final List rawList = switch (data) {
        List l => l,
        Map m when m['items'] is List => m['items'] as List,
        _ => const [],
      };
      return rawList
          .map((e) => SavedPlace.fromJson(e as Map<String, dynamic>))
          .toList();
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<SavedPlace> createSavedPlace({
    required String label,
    required double lat,
    required double lng,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '/saved-places',
        data: {'label': label.trim(), 'lat': lat, 'lng': lng},
      );
      return SavedPlace.fromJson(res.data!);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<void> deleteSavedPlace(String id) async {
    try {
      await _dio.delete<void>('/saved-places/$id');
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }
}
