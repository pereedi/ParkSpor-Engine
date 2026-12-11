import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/config/app_config.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/network/dio_client.dart';
import 'auth_models.dart';

final authRepositoryProvider = Provider<AuthRepository>((ref) {
  return AuthRepository(ref.watch(dioProvider));
});

class AuthRepository {
  final Dio _dio;
  AuthRepository(this._dio);

  Future<AuthProvidersInfo> getProviders() async {
    try {
      final res = await _dio.get<Map<String, dynamic>>('/auth/providers');
      return AuthProvidersInfo.fromJson(res.data ?? {});
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<AuthSession> signUp({
    required String email,
    required String password,
    String? displayName,
    String? phone,
    String preferredCurrency = 'NGN',
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '/auth/signup',
        data: {
          'email': email.trim().toLowerCase(),
          'password': password,
          if (displayName != null && displayName.trim().isNotEmpty)
            'displayName': displayName.trim(),
          if (phone != null && phone.trim().isNotEmpty) 'phone': phone.trim(),
          'preferredCurrency': preferredCurrency,
        },
      );
      return AuthSession.fromJson(res.data!);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<AuthSession> login({
    required String email,
    required String password,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '/auth/login',
        data: {
          'email': email.trim().toLowerCase(),
          'password': password,
        },
      );
      return AuthSession.fromJson(res.data!);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<String> getGoogleOAuthUrl() async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '/auth/google',
        data: {'redirectTo': AppConfig.authRedirectUri},
      );
      return res.data!['url'] as String;
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<AuthSession> exchangeKingsChatCode(String code) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '/auth/kingschat/callback',
        data: {'code': code},
      );
      return AuthSession.fromJson(res.data!);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<(UserProfile, List<LinkedIdentity>)> getMe() async {
    try {
      final res = await _dio.get<Map<String, dynamic>>('/auth/me');
      final data = res.data!;
      final profile = UserProfile.fromJson(
        data['profile'] as Map<String, dynamic>,
      );
      final identities = ((data['identities'] as List?) ?? [])
          .map((e) => LinkedIdentity.fromJson(e as Map<String, dynamic>))
          .toList();
      return (profile, identities);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<UserProfile> updateProfile({
    String? displayName,
    String? phone,
    String? preferredCurrency,
  }) async {
    try {
      final res = await _dio.patch<Map<String, dynamic>>(
        '/auth/me',
        data: {
          if (displayName != null) 'displayName': displayName.trim(),
          if (phone != null) 'phone': phone.trim(),
          if (preferredCurrency != null) 'preferredCurrency': preferredCurrency,
        },
      );
      return UserProfile.fromJson(res.data!);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }
}
