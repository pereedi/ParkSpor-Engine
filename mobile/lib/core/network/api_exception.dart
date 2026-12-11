import 'package:dio/dio.dart';

class ApiException implements Exception {
  final int statusCode;
  final String message;

  const ApiException({
    required this.statusCode,
    required this.message,
  });

  factory ApiException.fromDio(DioException err) {
    final status = err.response?.statusCode ?? 0;
    final data = err.response?.data;

    if (data is Map<String, dynamic>) {
      final rawMsg = data['message'];
      if (rawMsg is List) {
        return ApiException(
          statusCode: status,
          message: rawMsg.map((e) => e.toString()).join(', '),
        );
      }
      if (rawMsg is String && rawMsg.isNotEmpty) {
        return ApiException(statusCode: status, message: rawMsg);
      }
    }

    if (err.type == DioExceptionType.connectionTimeout ||
        err.type == DioExceptionType.receiveTimeout ||
        err.type == DioExceptionType.connectionError) {
      return const ApiException(
        statusCode: 0,
        message: 'Unable to reach ParkSpot server. Check your internet or API URL.',
      );
    }

    return ApiException(
      statusCode: status,
      message: err.message ?? 'Unexpected network error',
    );
  }

  @override
  String toString() => message;
}
