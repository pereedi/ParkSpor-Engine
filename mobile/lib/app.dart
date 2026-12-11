import 'dart:async';
import 'package:app_links/app_links.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'core/router/app_router.dart';
import 'core/storage/token_storage.dart';
import 'core/theme/app_theme.dart';
import 'features/auth/providers/auth_provider.dart';

class ParkSpotApp extends ConsumerStatefulWidget {
  const ParkSpotApp({super.key});

  @override
  ConsumerState<ParkSpotApp> createState() => _ParkSpotAppState();
}

class _ParkSpotAppState extends ConsumerState<ParkSpotApp> {
  final AppLinks _appLinks = AppLinks();
  StreamSubscription<Uri>? _linkSub;

  @override
  void initState() {
    super.initState();
    _initDeepLinks();
  }

  Future<void> _initDeepLinks() async {
    try {
      final initialUri = await _appLinks.getInitialLink();
      if (initialUri != null) {
        await _handleDeepLink(initialUri);
      }
      _linkSub = _appLinks.uriLinkStream.listen(_handleDeepLink);
    } catch (_) {
      // Ignore platform channel errors in headless widget tests
    }
  }

  Future<void> _handleDeepLink(Uri uri) async {
    if (uri.scheme != 'parkspot') return;

    // 1. OAuth callback: parkspot://auth-callback#access_token=...&refresh_token=...
    //    or KingsChat:   parkspot://auth-callback?code=...&provider=kingschat
    if (uri.host == 'auth-callback') {
      final fragmentParams = Uri.splitQueryString(uri.fragment);
      final accessToken =
          fragmentParams['access_token'] ?? uri.queryParameters['access_token'];
      final refreshToken = fragmentParams['refresh_token'] ??
          uri.queryParameters['refresh_token'];
      final code = uri.queryParameters['code'];
      final provider = uri.queryParameters['provider'];

      try {
        if (accessToken != null && accessToken.isNotEmpty) {
          await ref.read(authProvider.notifier).applyExternalSession(
                accessToken: accessToken,
                refreshToken: refreshToken,
              );
          ref.read(appRouterProvider).go('/explore');
        } else if (code != null &&
            code.isNotEmpty &&
            provider == 'kingschat') {
          await ref.read(authProvider.notifier).exchangeKingsChatCode(code);
          ref.read(appRouterProvider).go('/explore');
        }
      } catch (_) {
        // Keep user on current screen if callback exchange fails
      }
      return;
    }

    // 2. Payment checkout return: parkspot://checkout/verify?paymentId=...
    if (uri.host == 'checkout') {
      final paymentId = uri.queryParameters['paymentId'] ??
          await ref.read(tokenStorageProvider).getPendingPaymentId();
      if (paymentId != null && paymentId.isNotEmpty) {
        ref.read(appRouterProvider).go('/checkout/verify/$paymentId');
      } else {
        ref.read(appRouterProvider).go('/passes');
      }
    }
  }

  @override
  void dispose() {
    _linkSub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final router = ref.watch(appRouterProvider);
    return MaterialApp.router(
      title: 'ParkSpot',
      debugShowCheckedModeBanner: false,
      theme: ParkSpotTheme.light,
      routerConfig: router,
    );
  }
}
