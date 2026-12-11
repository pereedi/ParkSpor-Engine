import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/network/dio_client.dart';
import 'lot_detail_models.dart';

final lotDetailRepositoryProvider = Provider<LotDetailRepository>((ref) {
  return LotDetailRepository(ref.watch(dioProvider));
});

class LotDetailRepository {
  final Dio _dio;
  LotDetailRepository(this._dio);

  Future<LotDetail> getLotDetail(String lotId) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>('/lots/$lotId');
      return LotDetail.fromJson(res.data!);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<(List<LotLevel>, CrowdSignal)> getLotLevels(String lotId) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>('/lots/$lotId/levels');
      final data = res.data ?? {};
      final levels = ((data['levels'] as List?) ?? [])
          .map((e) => LotLevel.fromJson(Map<String, dynamic>.from(e as Map)))
          .toList();
      final signal = data['crowdSignal'] is Map
          ? CrowdSignal.fromJson(
              Map<String, dynamic>.from(data['crowdSignal'] as Map),
            )
          : const CrowdSignal();
      return (levels, signal);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<List<LotBay>> getLotBays(String lotId) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>('/lots/$lotId/bays');
      final list = (res.data?['bays'] as List?) ?? [];
      return list
          .map((e) => LotBay.fromJson(Map<String, dynamic>.from(e as Map)))
          .toList();
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<void> submitAvailabilityReport({
    required String lotId,
    required String type, // found_spot | spots_available | lot_full
  }) async {
    try {
      await _dio.post<void>(
        '/lots/$lotId/reports',
        data: {'type': type},
      );
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<List<ReviewItem>> getReviews(String lotId) async {
    try {
      final res = await _dio.get<dynamic>('/lots/$lotId/reviews');
      final data = res.data;
      final List rawList = switch (data) {
        List l => l,
        Map m when m['items'] is List => m['items'] as List,
        Map m when m['reviews'] is List => m['reviews'] as List,
        _ => const [],
      };
      return rawList
          .map((e) => ReviewItem.fromJson(Map<String, dynamic>.from(e as Map)))
          .toList();
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<ReviewItem> createReview({
    required String lotId,
    required int rating,
    String? comment,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '/lots/$lotId/reviews',
        data: {
          'rating': rating,
          if (comment != null && comment.trim().isNotEmpty)
            'comment': comment.trim(),
        },
      );
      return ReviewItem.fromJson(res.data!);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<ReviewItem> updateReview({
    required String reviewId,
    required int rating,
    String? comment,
  }) async {
    try {
      final res = await _dio.patch<Map<String, dynamic>>(
        '/reviews/$reviewId',
        data: {
          'rating': rating,
          if (comment != null) 'comment': comment.trim(),
        },
      );
      return ReviewItem.fromJson(res.data!);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<void> deleteReview(String reviewId) async {
    try {
      await _dio.delete<void>('/reviews/$reviewId');
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }
}
