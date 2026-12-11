import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../config/app_config.dart';
import '../storage/token_storage.dart';

final dioProvider = Provider<Dio>((ref) {
  final storage = ref.watch(tokenStorageProvider);
  final dio = Dio(
    BaseOptions(
      baseUrl: AppConfig.apiBaseUrl,
      connectTimeout: const Duration(seconds: 12),
      receiveTimeout: const Duration(seconds: 15),
      headers: const {'Content-Type': 'application/json'},
    ),
  );

  dio.interceptors.add(
    InterceptorsWrapper(
      onRequest: (options, handler) async {
        final token = await storage.getAccessToken();
        if (token != null && token.isNotEmpty) {
          options.headers['Authorization'] = 'Bearer $token';
        }
        handler.next(options);
      },
      onError: (err, handler) async {
        final isUnauthorized = err.response?.statusCode == 401;
        final alreadyRetried = err.requestOptions.extra['_retried'] == true;
        final isRefreshCall = err.requestOptions.path.contains('/auth/refresh');

        if (isUnauthorized && !alreadyRetried && !isRefreshCall) {
          final refreshToken = await storage.getRefreshToken();
          if (refreshToken != null && refreshToken.isNotEmpty) {
            try {
              final refreshDio = Dio(
                BaseOptions(baseUrl: AppConfig.apiBaseUrl),
              );
              final res = await refreshDio.post<Map<String, dynamic>>(
                '/auth/refresh',
                data: {'refreshToken': refreshToken},
              );
              final data = res.data;
              final newAccess = data?['accessToken'] as String?;
              final newRefresh = data?['refreshToken'] as String?;
              if (newAccess != null && newAccess.isNotEmpty) {
                await storage.saveTokens(
                  accessToken: newAccess,
                  refreshToken: newRefresh ?? refreshToken,
                );
                err.requestOptions.extra['_retried'] = true;
                err.requestOptions.headers['Authorization'] = 'Bearer $newAccess';
                final retryResponse = await dio.fetch<dynamic>(err.requestOptions);
                return handler.resolve(retryResponse);
              }
            } catch (_) {
              await storage.clearTokens();
            }
          }
        }
        handler.next(err);
      },
    ),
  );

  return dio;
});
