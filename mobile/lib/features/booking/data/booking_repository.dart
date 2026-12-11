import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/config/app_config.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/network/dio_client.dart';
import 'booking_models.dart';

final bookingRepositoryProvider = Provider<BookingRepository>((ref) {
  return BookingRepository(ref.watch(dioProvider));
});

class BookingRepository {
  final Dio _dio;
  BookingRepository(this._dio);

  Future<List<BookingItem>> getMyBookings() async {
    try {
      final res = await _dio.get<dynamic>('/bookings/me');
      final data = res.data;
      final List rawList = switch (data) {
        List l => l,
        Map m when m['items'] is List => m['items'] as List,
        Map m when m['bookings'] is List => m['bookings'] as List,
        _ => const [],
      };
      return rawList
          .map((e) => BookingItem.fromJson(Map<String, dynamic>.from(e as Map)))
          .toList();
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<BookingItem> createBooking({
    required String lotId,
    String? levelId,
    String? bayId,
    String? vehicleId,
    required DateTime startsAt,
    required DateTime endsAt,
    int spotsCount = 1,
    required String currency,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '/bookings',
        data: {
          'lotId': lotId,
          if (levelId != null && levelId.isNotEmpty) 'levelId': levelId,
          if (bayId != null && bayId.isNotEmpty) 'bayId': bayId,
          if (vehicleId != null && vehicleId.isNotEmpty) 'vehicleId': vehicleId,
          'startsAt': startsAt.toUtc().toIso8601String(),
          'endsAt': endsAt.toUtc().toIso8601String(),
          'spotsCount': spotsCount,
          'currency': currency,
        },
      );
      return BookingItem.fromJson(res.data!);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<PaymentInitResult> initiatePayment({
    required String bookingId,
    required String currency,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '/payments/initiate',
        data: {
          'bookingId': bookingId,
          'currency': currency,
          'callbackUrl': AppConfig.checkoutRedirectUri,
        },
      );
      return PaymentInitResult.fromJson(res.data!);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<PaymentStatusResult> verifyPayment(String paymentId) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(
        '/payments/$paymentId',
        queryParameters: {'verify': true},
      );
      return PaymentStatusResult.fromJson(res.data!);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<PaymentInitResult> extendBooking({
    required String bookingId,
    required int extraHours,
    required String currency,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '/bookings/$bookingId/extend',
        data: {
          'extraHours': extraHours,
          'currency': currency,
          'callbackUrl': AppConfig.checkoutRedirectUri,
        },
      );
      return PaymentInitResult.fromJson(res.data!);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<BookingItem> cancelBooking(String bookingId) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '/bookings/$bookingId/cancel',
      );
      return BookingItem.fromJson(res.data!);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<BookingItem> completeBooking(String bookingId) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '/bookings/$bookingId/complete',
      );
      return BookingItem.fromJson(res.data!);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<WalkRouteData> getWalkRoute({
    required String lotId,
    required double destLat,
    required double destLng,
    bool reverse = false,
  }) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(
        '/lots/$lotId/walk-route',
        queryParameters: {
          'destLat': destLat,
          'destLng': destLng,
          if (reverse) 'reverse': true,
        },
      );
      return WalkRouteData.fromJson(res.data!);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }
}
