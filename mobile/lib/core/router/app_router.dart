import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../features/account/account_screen.dart';
import '../../features/auth/presentation/login_screen.dart';
import '../../features/auth/presentation/signup_screen.dart';
import '../../features/auth/providers/auth_provider.dart';
import '../../features/booking/presentation/booking_checkout_screen.dart';
import '../../features/booking/presentation/payment_verify_screen.dart';
import '../../features/explore/presentation/explore_map_screen.dart';
import '../../features/lot_detail/presentation/lot_detail_screen.dart';
import '../../features/onboarding/onboarding_screen.dart';
import '../../features/passes/passes_screen.dart';
import '../../features/walk_nav/walk_nav_screen.dart';
import '../theme/app_colors.dart';

final appRouterProvider = Provider<GoRouter>((ref) {
  final authState = ref.watch(authProvider);

  return GoRouter(
    initialLocation: authState.onboardingDone ? '/explore' : '/onboarding',
    redirect: (context, state) {
      if (!authState.initialized) return null;
      final path = state.uri.path;
      if (!authState.onboardingDone &&
          path != '/onboarding' &&
          path != '/login' &&
          path != '/signup') {
        return '/onboarding';
      }
      return null;
    },
    routes: [
      GoRoute(
        path: '/onboarding',
        builder: (context, state) => const OnboardingScreen(),
      ),
      GoRoute(
        path: '/login',
        builder: (context, state) => const LoginScreen(),
      ),
      GoRoute(
        path: '/signup',
        builder: (context, state) => const SignupScreen(),
      ),
      GoRoute(
        path: '/lots/:id',
        builder: (context, state) {
          final id = state.pathParameters['id'] ?? '';
          return LotDetailScreen(lotId: id);
        },
      ),
      GoRoute(
        path: '/lots/:id/book',
        builder: (context, state) {
          final id = state.pathParameters['id'] ?? '';
          return BookingCheckoutScreen(
            lotId: id,
            levelId: state.uri.queryParameters['levelId'],
            bayId: state.uri.queryParameters['bayId'],
          );
        },
      ),
      GoRoute(
        path: '/checkout/verify/:paymentId',
        builder: (context, state) {
          final paymentId = state.pathParameters['paymentId'] ?? '';
          return PaymentVerifyScreen(paymentId: paymentId);
        },
      ),
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) {
          return _DriverNavShell(navigationShell: navigationShell);
        },
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/explore',
                builder: (context, state) => const ExploreMapScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/passes',
                builder: (context, state) => const PassesScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/walk',
                builder: (context, state) => const WalkNavScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/account',
                builder: (context, state) => const AccountScreen(),
              ),
            ],
          ),
        ],
      ),
    ],
  );
});

class _DriverNavShell extends StatelessWidget {
  final StatefulNavigationShell navigationShell;
  const _DriverNavShell({required this.navigationShell});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: navigationShell,
      bottomNavigationBar: NavigationBar(
        selectedIndex: navigationShell.currentIndex,
        onDestinationSelected: (index) {
          navigationShell.goBranch(
            index,
            initialLocation: index == navigationShell.currentIndex,
          );
        },
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.map_outlined),
            selectedIcon: Icon(Icons.map_rounded, color: ParkSpotColors.primary),
            label: 'Explore',
          ),
          NavigationDestination(
            icon: Icon(Icons.qr_code_2_outlined),
            selectedIcon:
                Icon(Icons.qr_code_2_rounded, color: ParkSpotColors.primary),
            label: 'Passes',
          ),
          NavigationDestination(
            icon: Icon(Icons.directions_walk_outlined),
            selectedIcon: Icon(
              Icons.directions_walk_rounded,
              color: ParkSpotColors.primary,
            ),
            label: 'Walk',
          ),
          NavigationDestination(
            icon: Icon(Icons.person_outline_rounded),
            selectedIcon:
                Icon(Icons.person_rounded, color: ParkSpotColors.primary),
            label: 'Account',
          ),
        ],
      ),
    );
  }
}
