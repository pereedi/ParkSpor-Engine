import 'package:flutter/material.dart';
import '../theme/app_colors.dart';

class AvailabilityBadge extends StatelessWidget {
  final String status; // available | filling_up | full
  final int? spotsFree;

  const AvailabilityBadge({
    super.key,
    required this.status,
    this.spotsFree,
  });

  @override
  Widget build(BuildContext context) {
    final (Color bg, Color dot, Color text, String label) = switch (status) {
      'full' => (
        ParkSpotColors.errorContainer,
        ParkSpotColors.error,
        ParkSpotColors.error,
        'Full',
      ),
      'filling_up' => (
        ParkSpotColors.amberBg,
        ParkSpotColors.amber,
        const Color(0xFF92400E),
        'Limited',
      ),
      _ => (
        ParkSpotColors.secondaryContainer.withAlpha(110),
        ParkSpotColors.secondary,
        ParkSpotColors.onSecondaryFixed,
        'Available',
      ),
    };

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 7,
            height: 7,
            decoration: BoxDecoration(color: dot, shape: BoxShape.circle),
          ),
          const SizedBox(width: 5),
          Text(
            spotsFree != null ? '$spotsFree $label' : label,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w700,
              color: text,
            ),
          ),
        ],
      ),
    );
  }
}
