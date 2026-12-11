import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/theme/app_colors.dart';
import '../auth/providers/auth_provider.dart';

class OnboardingScreen extends ConsumerStatefulWidget {
  const OnboardingScreen({super.key});

  @override
  ConsumerState<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends ConsumerState<OnboardingScreen> {
  final PageController _pageController = PageController();
  int _pageIndex = 0;

  @override
  void dispose() {
    _pageController.dispose();
    super.dispose();
  }

  Future<void> _finishToExplore() async {
    await ref.read(authProvider.notifier).completeOnboarding();
    if (mounted) context.go('/explore');
  }

  Future<void> _goToLogin() async {
    await ref.read(authProvider.notifier).completeOnboarding();
    if (mounted) context.go('/login');
  }

  void _nextStep() {
    if (_pageIndex < 2) {
      _pageController.nextPage(
        duration: const Duration(milliseconds: 320),
        curve: Curves.easeOutCubic,
      );
    } else {
      _finishToExplore();
    }
  }

  void _prevStep() {
    if (_pageIndex > 0) {
      _pageController.previousPage(
        duration: const Duration(milliseconds: 280),
        curve: Curves.easeOutCubic,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final ctaLabel = switch (_pageIndex) {
      0 => 'Next',
      1 => 'Continue to Smart Routes',
      _ => 'Start Exploring',
    };

    return Scaffold(
      backgroundColor: ParkSpotColors.surface,
      body: SafeArea(
        child: Column(
          children: [
            // Top bar
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 4),
              child: Row(
                children: [
                  if (_pageIndex > 0)
                    _CircleIconButton(
                      icon: Icons.arrow_back_rounded,
                      onTap: _prevStep,
                    )
                  else
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Container(
                          width: 34,
                          height: 34,
                          decoration: BoxDecoration(
                            color: ParkSpotColors.primary,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: const Icon(
                            Icons.local_parking_rounded,
                            color: Colors.white,
                            size: 20,
                          ),
                        ),
                        const SizedBox(width: 8),
                        const Text(
                          'ParkSpot',
                          style: TextStyle(
                            fontSize: 17,
                            fontWeight: FontWeight.w800,
                            color: ParkSpotColors.onSurface,
                            letterSpacing: -0.3,
                          ),
                        ),
                      ],
                    ),
                  const Spacer(),
                  if (_pageIndex > 0)
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 6,
                      ),
                      decoration: BoxDecoration(
                        color: ParkSpotColors.surfaceContainer,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Container(
                            width: 7,
                            height: 7,
                            decoration: const BoxDecoration(
                              color: ParkSpotColors.secondary,
                              shape: BoxShape.circle,
                            ),
                          ),
                          const SizedBox(width: 6),
                          Text(
                            'STEP ${_pageIndex + 1} OF 3',
                            style: const TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              color: ParkSpotColors.primary,
                              letterSpacing: 0.4,
                            ),
                          ),
                        ],
                      ),
                    ),
                  if (_pageIndex > 0) const Spacer(),
                  TextButton(
                    onPressed: _finishToExplore,
                    style: TextButton.styleFrom(
                      backgroundColor: ParkSpotColors.surfaceContainerLow,
                      foregroundColor: ParkSpotColors.onSurfaceVariant,
                      padding: const EdgeInsets.symmetric(
                        horizontal: 16,
                        vertical: 8,
                      ),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(999),
                      ),
                    ),
                    child: const Text(
                      'Skip',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ],
              ),
            ),

            // Carousel pages
            Expanded(
              child: PageView(
                controller: _pageController,
                onPageChanged: (i) => setState(() => _pageIndex = i),
                children: const [
                  _OnboardingStepOne(),
                  _OnboardingStepTwo(),
                  _OnboardingStepThree(),
                ],
              ),
            ),

            // Bottom pagination + CTA + Log in link
            Padding(
              padding: const EdgeInsets.fromLTRB(24, 8, 24, 20),
              child: Column(
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: List.generate(3, (i) {
                      final active = i == _pageIndex;
                      return AnimatedContainer(
                        duration: const Duration(milliseconds: 240),
                        margin: const EdgeInsets.symmetric(horizontal: 4),
                        width: active ? 28 : 8,
                        height: 8,
                        decoration: BoxDecoration(
                          color: active
                              ? ParkSpotColors.primaryContainer
                              : ParkSpotColors.outlineVariant,
                          borderRadius: BorderRadius.circular(999),
                        ),
                      );
                    }),
                  ),
                  const SizedBox(height: 18),
                  Row(
                    children: [
                      if (_pageIndex > 0) ...[
                        SizedBox(
                          width: 54,
                          height: 54,
                          child: OutlinedButton(
                            onPressed: _prevStep,
                            style: OutlinedButton.styleFrom(
                              padding: EdgeInsets.zero,
                              backgroundColor: ParkSpotColors.surfaceContainerLow,
                              side: BorderSide.none,
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(16),
                              ),
                            ),
                            child: const Icon(
                              Icons.chevron_left_rounded,
                              color: ParkSpotColors.onSurface,
                            ),
                          ),
                        ),
                        const SizedBox(width: 12),
                      ],
                      Expanded(
                        child: SizedBox(
                          height: 54,
                          child: ElevatedButton(
                            onPressed: _nextStep,
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                Text(ctaLabel),
                                const SizedBox(width: 8),
                                const Icon(Icons.arrow_forward_rounded, size: 18),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      const Text(
                        'Already have an account? ',
                        style: TextStyle(
                          fontSize: 13.5,
                          color: ParkSpotColors.onSurfaceVariant,
                        ),
                      ),
                      GestureDetector(
                        onTap: _goToLogin,
                        child: const Text(
                          'Log in',
                          style: TextStyle(
                            fontSize: 13.5,
                            fontWeight: FontWeight.w800,
                            color: ParkSpotColors.primary,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _OnboardingStepOne extends StatelessWidget {
  const _OnboardingStepOne();

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 10),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _AerialGridHeroCard(),
          const SizedBox(height: 24),
          const _StepTag(
            icon: Icons.radar_rounded,
            label: 'STEP 1 OF 3  •  AERIAL RECON',
          ),
          const SizedBox(height: 14),
          const Text(
            'See parking from above',
            style: TextStyle(
              fontSize: 28,
              fontWeight: FontWeight.w800,
              color: ParkSpotColors.onSurface,
              letterSpacing: -0.6,
              height: 1.15,
            ),
          ),
          const SizedBox(height: 12),
          const Text(
            'Discover open street, lot, and multi-level garage spaces across Lagos & Ogun with aerial mapping and clear lot outlines.',
            style: TextStyle(
              fontSize: 15,
              color: ParkSpotColors.onSurfaceVariant,
              height: 1.5,
            ),
          ),
          const SizedBox(height: 20),
          const Wrap(
            spacing: 10,
            runSpacing: 10,
            children: [
              _FeaturePill(
                icon: Icons.satellite_alt_rounded,
                label: 'Satellite Precision',
                iconColor: ParkSpotColors.primaryContainer,
              ),
              _FeaturePill(
                icon: Icons.near_me_outlined,
                label: 'Live GPS Outlines',
                iconColor: ParkSpotColors.secondary,
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _OnboardingStepTwo extends StatelessWidget {
  const _OnboardingStepTwo();

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 10),
      child: Column(
        children: [
          _SensorsHeroCard(),
          const SizedBox(height: 22),
          const _StepTag(
            icon: Icons.sensors_rounded,
            label: 'REAL-TIME SENSORS',
          ),
          const SizedBox(height: 12),
          const Text(
            'Know before you go',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 28,
              fontWeight: FontWeight.w800,
              color: ParkSpotColors.onSurface,
              letterSpacing: -0.6,
              height: 1.15,
            ),
          ),
          const SizedBox(height: 10),
          const Text(
            'Never circle the block again. Instant green, amber, and red availability badges show exact open counts per floor before you arrive.',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 15,
              color: ParkSpotColors.onSurfaceVariant,
              height: 1.5,
            ),
          ),
          const SizedBox(height: 18),
          const Wrap(
            alignment: WrapAlignment.center,
            spacing: 10,
            runSpacing: 10,
            children: [
              _FeaturePill(
                icon: Icons.wifi_tethering_rounded,
                label: 'Live Sensor Feeds',
                iconColor: ParkSpotColors.secondary,
              ),
              _FeaturePill(
                icon: Icons.layers_rounded,
                label: 'Per-Level Counts',
                iconColor: ParkSpotColors.primaryContainer,
              ),
              _FeaturePill(
                icon: Icons.ev_station_rounded,
                label: 'EV Detection',
                iconColor: ParkSpotColors.amber,
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _OnboardingStepThree extends StatelessWidget {
  const _OnboardingStepThree();

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 10),
      child: Column(
        children: [
          _SmartRoutesHeroCard(),
          const SizedBox(height: 22),
          const _StepTag(
            icon: Icons.directions_walk_rounded,
            label: 'SMART ROUTES & PASSES',
          ),
          const SizedBox(height: 12),
          const Text(
            'Walk less, park smarter',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 28,
              fontWeight: FontWeight.w800,
              color: ParkSpotColors.onSurface,
              letterSpacing: -0.6,
              height: 1.15,
            ),
          ),
          const SizedBox(height: 10),
          const Text(
            'Compare real walking times to your destination, reserve in NGN or Espees, and walk straight in with a verified QR gate pass.',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 15,
              color: ParkSpotColors.onSurfaceVariant,
              height: 1.5,
            ),
          ),
          const SizedBox(height: 18),
          const Wrap(
            alignment: WrapAlignment.center,
            spacing: 10,
            runSpacing: 10,
            children: [
              _FeaturePill(
                icon: Icons.directions_walk_rounded,
                label: 'Door-to-Door Walk',
                iconColor: ParkSpotColors.primaryContainer,
              ),
              _FeaturePill(
                icon: Icons.qr_code_2_rounded,
                label: 'Verified QR Pass',
                iconColor: ParkSpotColors.secondary,
              ),
              _FeaturePill(
                icon: Icons.payments_outlined,
                label: 'NGN & Espees',
                iconColor: ParkSpotColors.amber,
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _AerialGridHeroCard extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Container(
      height: 265,
      width: double.infinity,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(24),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFFEAFBF1), Color(0xFFE4ECFF), Color(0xFFDCE7FF)],
        ),
        border: Border.all(
          color: ParkSpotColors.outlineVariant.withAlpha(110),
        ),
        boxShadow: [
          BoxShadow(
            color: ParkSpotColors.primary.withAlpha(18),
            blurRadius: 24,
            offset: const Offset(0, 12),
          ),
        ],
      ),
      child: Stack(
        children: [
          // Subtle aerial street grid
          Positioned.fill(
            child: ClipRRect(
              borderRadius: BorderRadius.circular(24),
              child: CustomPaint(painter: _GridBackgroundPainter()),
            ),
          ),
          // Center aerial lot cluster illustration
          Center(
            child: Transform.rotate(
              angle: -0.06,
              child: Container(
                width: 196,
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: Colors.white.withAlpha(235),
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(
                    color: ParkSpotColors.secondary.withAlpha(110),
                    width: 1.5,
                  ),
                  boxShadow: [
                    BoxShadow(
                      color: ParkSpotColors.primary.withAlpha(20),
                      blurRadius: 18,
                      offset: const Offset(0, 8),
                    ),
                  ],
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        _BayMiniTile(color: ParkSpotColors.secondary, label: 'A1'),
                        _BayMiniTile(color: ParkSpotColors.secondary, label: 'A2'),
                        _BayMiniTile(color: ParkSpotColors.outlineVariant, label: 'A3'),
                        _BayMiniTile(color: ParkSpotColors.secondary, label: 'EV'),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Container(
                      height: 12,
                      decoration: BoxDecoration(
                        color: ParkSpotColors.surfaceContainerHigh,
                        borderRadius: BorderRadius.circular(6),
                      ),
                    ),
                    const SizedBox(height: 10),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        _BayMiniTile(color: ParkSpotColors.outlineVariant, label: 'B1'),
                        _BayMiniTile(color: ParkSpotColors.secondary, label: 'B2'),
                        _BayMiniTile(color: ParkSpotColors.secondary, label: 'B3'),
                        _BayMiniTile(color: ParkSpotColors.amber, label: 'B4'),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
          // Top-left live badge
          Positioned(
            top: 14,
            left: 14,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(999),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withAlpha(14),
                    blurRadius: 8,
                    offset: const Offset(0, 3),
                  ),
                ],
              ),
              child: const Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  CircleAvatar(
                    radius: 4,
                    backgroundColor: ParkSpotColors.secondary,
                  ),
                  SizedBox(width: 7),
                  Text(
                    'REAL-TIME GRID',
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w800,
                      color: ParkSpotColors.onSurface,
                      letterSpacing: 0.4,
                    ),
                  ),
                ],
              ),
            ),
          ),
          // Bottom-right spots pill
          Positioned(
            bottom: 14,
            right: 14,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(999),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withAlpha(18),
                    blurRadius: 12,
                    offset: const Offset(0, 4),
                  ),
                ],
              ),
              child: const Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    'P',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w900,
                      color: ParkSpotColors.secondary,
                    ),
                  ),
                  SizedBox(width: 7),
                  Text(
                    'Live Satellite View',
                    style: TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                      color: ParkSpotColors.onSurface,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _SensorsHeroCard extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(24),
        border: Border.all(
          color: ParkSpotColors.outlineVariant.withAlpha(100),
        ),
        boxShadow: [
          BoxShadow(
            color: ParkSpotColors.primary.withAlpha(16),
            blurRadius: 22,
            offset: const Offset(0, 10),
          ),
        ],
      ),
      child: Column(
        children: [
          Container(
            height: 210,
            padding: const EdgeInsets.all(16),
            decoration: const BoxDecoration(
              borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [Color(0xFFE7EFFD), Color(0xFFDCE5FA)],
              ),
            ),
            child: Stack(
              children: [
                Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    _LevelStatusBar(
                      label: 'Level 1 • Ground',
                      statusText: 'Available',
                      color: ParkSpotColors.secondary,
                      fill: 0.78,
                    ),
                    const SizedBox(height: 10),
                    _LevelStatusBar(
                      label: 'Level 2 • Mezzanine',
                      statusText: 'Filling Up',
                      color: ParkSpotColors.amber,
                      fill: 0.32,
                    ),
                    const SizedBox(height: 10),
                    _LevelStatusBar(
                      label: 'Level 3 • Rooftop EV',
                      statusText: 'Reserved',
                      color: ParkSpotColors.error,
                      fill: 0.1,
                    ),
                  ],
                ),
                Positioned(
                  bottom: 0,
                  right: 0,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 8,
                    ),
                    decoration: BoxDecoration(
                      color: ParkSpotColors.primaryContainer,
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: const Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          'Realtime Sync',
                          style: TextStyle(
                            fontSize: 10,
                            color: ParkSpotColors.primaryFixed,
                          ),
                        ),
                        Text(
                          'Live Floor Feed',
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w800,
                            color: Colors.white,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
          // Status legend bar matching screenshot 2
          const Padding(
            padding: EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceAround,
              children: [
                _LegendDot(color: ParkSpotColors.secondary, label: 'Available'),
                _LegendDot(color: ParkSpotColors.amber, label: 'Limited'),
                _LegendDot(color: ParkSpotColors.error, label: 'Full'),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _SmartRoutesHeroCard extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Container(
      height: 252,
      width: double.infinity,
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(24),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [ParkSpotColors.primary, ParkSpotColors.primaryContainer],
        ),
        boxShadow: [
          BoxShadow(
            color: ParkSpotColors.primary.withAlpha(45),
            blurRadius: 24,
            offset: const Offset(0, 12),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                decoration: BoxDecoration(
                  color: Colors.white.withAlpha(28),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: const Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.directions_walk, color: ParkSpotColors.secondaryContainer, size: 14),
                    SizedBox(width: 5),
                    Text(
                      '3 MIN WALK TO ENTRANCE',
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        color: Colors.white,
                      ),
                    ),
                  ],
                ),
              ),
              const Spacer(),
              const Icon(Icons.qr_code_2_rounded, color: Colors.white, size: 28),
            ],
          ),
          const Spacer(),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.white.withAlpha(22),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: Colors.white.withAlpha(38)),
            ),
            child: const Row(
              children: [
                CircleAvatar(
                  radius: 20,
                  backgroundColor: ParkSpotColors.secondaryContainer,
                  child: Icon(
                    Icons.verified_rounded,
                    color: ParkSpotColors.onSecondaryFixed,
                  ),
                ),
                SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Verified Gate Pass & Turn-by-Turn Walk',
                        style: TextStyle(
                          color: Colors.white,
                          fontWeight: FontWeight.w700,
                          fontSize: 13.5,
                        ),
                      ),
                      SizedBox(height: 3),
                      Text(
                        'Pay securely with Paystack (NGN) or Espees (ESP).',
                        style: TextStyle(
                          color: ParkSpotColors.primaryFixed,
                          fontSize: 12,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _BayMiniTile extends StatelessWidget {
  final Color color;
  final String label;
  const _BayMiniTile({required this.color, required this.label});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 36,
      height: 44,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: color.withAlpha(35),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: color, width: 1.4),
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w800,
          color: color == ParkSpotColors.outlineVariant
              ? ParkSpotColors.onSurfaceVariant
              : color,
        ),
      ),
    );
  }
}

class _LevelStatusBar extends StatelessWidget {
  final String label;
  final String statusText;
  final Color color;
  final double fill;

  const _LevelStatusBar({
    required this.label,
    required this.statusText,
    required this.color,
    required this.fill,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: Colors.white.withAlpha(235),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        children: [
          Row(
            children: [
              CircleAvatar(radius: 4, backgroundColor: color),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  label,
                  style: const TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    color: ParkSpotColors.onSurface,
                  ),
                ),
              ),
              Text(
                statusText,
                style: TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w700,
                  color: color,
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          ClipRRect(
            borderRadius: BorderRadius.circular(999),
            child: LinearProgressIndicator(
              value: fill,
              minHeight: 5,
              backgroundColor: ParkSpotColors.surfaceContainerHigh,
              valueColor: AlwaysStoppedAnimation<Color>(color),
            ),
          ),
        ],
      ),
    );
  }
}

class _LegendDot extends StatelessWidget {
  final Color color;
  final String label;
  const _LegendDot({required this.color, required this.label});

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        CircleAvatar(radius: 5, backgroundColor: color),
        const SizedBox(width: 6),
        Text(
          label,
          style: const TextStyle(
            fontSize: 12.5,
            fontWeight: FontWeight.w600,
            color: ParkSpotColors.onSurface,
          ),
        ),
      ],
    );
  }
}

class _StepTag extends StatelessWidget {
  final IconData icon;
  final String label;
  const _StepTag({required this.icon, required this.label});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      decoration: BoxDecoration(
        color: ParkSpotColors.surfaceContainer,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 14, color: ParkSpotColors.primaryContainer),
          const SizedBox(width: 6),
          Text(
            label,
            style: const TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w800,
              color: ParkSpotColors.primaryContainer,
              letterSpacing: 0.4,
            ),
          ),
        ],
      ),
    );
  }
}

class _FeaturePill extends StatelessWidget {
  final IconData icon;
  final String label;
  final Color iconColor;

  const _FeaturePill({
    required this.icon,
    required this.label,
    required this.iconColor,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 9),
      decoration: BoxDecoration(
        color: ParkSpotColors.surfaceContainerLow,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: ParkSpotColors.outlineVariant.withAlpha(80),
        ),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 16, color: iconColor),
          const SizedBox(width: 7),
          Text(
            label,
            style: const TextStyle(
              fontSize: 12.5,
              fontWeight: FontWeight.w700,
              color: ParkSpotColors.onSurface,
            ),
          ),
        ],
      ),
    );
  }
}

class _CircleIconButton extends StatelessWidget {
  final IconData icon;
  final VoidCallback onTap;
  const _CircleIconButton({required this.icon, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(999),
      child: Container(
        width: 40,
        height: 40,
        decoration: const BoxDecoration(
          color: ParkSpotColors.surfaceContainerLow,
          shape: BoxShape.circle,
        ),
        child: Icon(icon, size: 20, color: ParkSpotColors.onSurface),
      ),
    );
  }
}

class _GridBackgroundPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = ParkSpotColors.primary.withAlpha(18)
      ..strokeWidth = 1;
    const step = 28.0;
    for (double x = 0; x < size.width; x += step) {
      canvas.drawLine(Offset(x, 0), Offset(x, size.height), paint);
    }
    for (double y = 0; y < size.height; y += step) {
      canvas.drawLine(Offset(0, y), Offset(size.width, y), paint);
    }
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
