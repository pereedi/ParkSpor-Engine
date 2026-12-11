import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

final tokenStorageProvider = Provider<TokenStorage>((ref) => TokenStorage());

class TokenStorage {
  static const _accessKey = 'parkspot_access_token';
  static const _refreshKey = 'parkspot_refresh_token';
  static const _onboardingKey = 'parkspot_onboarding_done';
  static const _currencyKey = 'parkspot_currency';
  static const _pendingPaymentKey = 'parkspot_pending_payment_id';

  final FlutterSecureStorage _secure = const FlutterSecureStorage();

  Future<String?> getAccessToken() => _secure.read(key: _accessKey);
  Future<String?> getRefreshToken() => _secure.read(key: _refreshKey);

  Future<void> saveTokens({
    required String? accessToken,
    required String? refreshToken,
  }) async {
    if (accessToken != null && accessToken.isNotEmpty) {
      await _secure.write(key: _accessKey, value: accessToken);
    } else {
      await _secure.delete(key: _accessKey);
    }
    if (refreshToken != null && refreshToken.isNotEmpty) {
      await _secure.write(key: _refreshKey, value: refreshToken);
    } else {
      await _secure.delete(key: _refreshKey);
    }
  }

  Future<void> clearTokens() async {
    await _secure.delete(key: _accessKey);
    await _secure.delete(key: _refreshKey);
  }

  Future<bool> hasCompletedOnboarding() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getBool(_onboardingKey) ?? false;
  }

  Future<void> markOnboardingComplete() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_onboardingKey, true);
  }

  Future<String> getPreferredCurrency() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_currencyKey) ?? 'NGN';
  }

  Future<void> setPreferredCurrency(String currency) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_currencyKey, currency);
  }

  Future<void> savePendingPaymentId(String? paymentId) async {
    final prefs = await SharedPreferences.getInstance();
    if (paymentId == null) {
      await prefs.remove(_pendingPaymentKey);
    } else {
      await prefs.setString(_pendingPaymentKey, paymentId);
    }
  }

  Future<String?> getPendingPaymentId() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_pendingPaymentKey);
  }
}
