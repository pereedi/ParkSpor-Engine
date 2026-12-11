import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/storage/token_storage.dart';
import '../data/auth_models.dart';
import '../data/auth_repository.dart';

class AuthState {
  final bool initialized;
  final bool onboardingDone;
  final UserProfile? user;
  final List<LinkedIdentity> identities;
  final AuthProvidersInfo providers;
  final String currency; // NGN | ESP

  const AuthState({
    this.initialized = false,
    this.onboardingDone = false,
    this.user,
    this.identities = const [],
    this.providers = const AuthProvidersInfo(),
    this.currency = 'NGN',
  });

  bool get isAuthenticated => user != null;

  AuthState copyWith({
    bool? initialized,
    bool? onboardingDone,
    UserProfile? user,
    bool clearUser = false,
    List<LinkedIdentity>? identities,
    AuthProvidersInfo? providers,
    String? currency,
  }) {
    return AuthState(
      initialized: initialized ?? this.initialized,
      onboardingDone: onboardingDone ?? this.onboardingDone,
      user: clearUser ? null : (user ?? this.user),
      identities: clearUser ? const [] : (identities ?? this.identities),
      providers: providers ?? this.providers,
      currency: currency ?? this.currency,
    );
  }
}

final authProvider = StateNotifierProvider<AuthNotifier, AuthState>((ref) {
  return AuthNotifier(
    ref.watch(authRepositoryProvider),
    ref.watch(tokenStorageProvider),
  );
});

class AuthNotifier extends StateNotifier<AuthState> {
  final AuthRepository _repo;
  final TokenStorage _storage;

  AuthNotifier(this._repo, this._storage) : super(const AuthState()) {
    _bootstrap();
  }

  Future<void> _bootstrap() async {
    final onboardingDone = await _storage.hasCompletedOnboarding();
    final savedCurrency = await _storage.getPreferredCurrency();
    var providers = const AuthProvidersInfo();

    try {
      providers = await _repo.getProviders();
    } catch (_) {
      // Offline fallback uses safe defaults
    }

    final token = await _storage.getAccessToken();
    if (token != null && token.isNotEmpty) {
      try {
        final (profile, identities) = await _repo.getMe();
        state = state.copyWith(
          initialized: true,
          onboardingDone: onboardingDone,
          user: profile,
          identities: identities,
          providers: providers,
          currency: profile.preferredCurrency,
        );
        return;
      } catch (_) {
        await _storage.clearTokens();
      }
    }

    state = state.copyWith(
      initialized: true,
      onboardingDone: onboardingDone,
      providers: providers,
      currency: savedCurrency,
      clearUser: true,
    );
  }

  Future<void> completeOnboarding() async {
    await _storage.markOnboardingComplete();
    state = state.copyWith(onboardingDone: true);
  }

  Future<void> login(String email, String password) async {
    final session = await _repo.login(email: email, password: password);
    await _storage.saveTokens(
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
    );
    await _storage.setPreferredCurrency(session.user.preferredCurrency);
    await refreshMe();
  }

  Future<AuthSession> signUp({
    required String email,
    required String password,
    String? displayName,
    String? phone,
    String preferredCurrency = 'NGN',
  }) async {
    final session = await _repo.signUp(
      email: email,
      password: password,
      displayName: displayName,
      phone: phone,
      preferredCurrency: preferredCurrency,
    );
    if (session.accessToken != null && session.accessToken!.isNotEmpty) {
      await _storage.saveTokens(
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
      );
      await refreshMe();
    }
    return session;
  }

  Future<void> applyExternalSession({
    required String accessToken,
    String? refreshToken,
  }) async {
    await _storage.saveTokens(
      accessToken: accessToken,
      refreshToken: refreshToken,
    );
    await refreshMe();
  }

  Future<void> exchangeKingsChatCode(String code) async {
    final session = await _repo.exchangeKingsChatCode(code);
    if (session.accessToken != null) {
      await applyExternalSession(
        accessToken: session.accessToken!,
        refreshToken: session.refreshToken,
      );
    }
  }

  Future<void> refreshMe() async {
    final (profile, identities) = await _repo.getMe();
    await _storage.setPreferredCurrency(profile.preferredCurrency);
    state = state.copyWith(
      user: profile,
      identities: identities,
      currency: profile.preferredCurrency,
    );
  }

  Future<void> setCurrency(String currency) async {
    await _storage.setPreferredCurrency(currency);
    state = state.copyWith(currency: currency);
    if (state.isAuthenticated) {
      try {
        final updated = await _repo.updateProfile(preferredCurrency: currency);
        state = state.copyWith(user: updated, currency: updated.preferredCurrency);
      } catch (_) {
        // Keep local toggle even if profile sync fails offline
      }
    }
  }

  Future<void> updateProfile({
    String? displayName,
    String? phone,
    String? preferredCurrency,
  }) async {
    final updated = await _repo.updateProfile(
      displayName: displayName,
      phone: phone,
      preferredCurrency: preferredCurrency,
    );
    await _storage.setPreferredCurrency(updated.preferredCurrency);
    state = state.copyWith(
      user: updated,
      currency: updated.preferredCurrency,
    );
  }

  Future<void> logout() async {
    await _storage.clearTokens();
    state = state.copyWith(clearUser: true);
  }
}
