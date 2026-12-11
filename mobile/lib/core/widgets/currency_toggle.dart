import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../features/auth/providers/auth_provider.dart';
import '../theme/app_colors.dart';

class CurrencyToggle extends ConsumerWidget {
  final String? currency;
  final ValueChanged<String>? onChanged;

  const CurrencyToggle({
    super.key,
    this.currency,
    this.onChanged,
  });

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final activeCurrency =
        currency ?? ref.watch(authProvider.select((s) => s.currency));

    return Container(
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(
        color: ParkSpotColors.surfaceContainerLow,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(
          color: ParkSpotColors.outlineVariant.withAlpha(120),
        ),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: ['NGN', 'ESP'].map((code) {
          final active = activeCurrency == code;
          return GestureDetector(
            onTap: () {
              if (onChanged != null) {
                onChanged!(code);
              } else {
                ref.read(authProvider.notifier).setCurrency(code);
              }
            },
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                color: active
                    ? ParkSpotColors.primaryContainer
                    : Colors.transparent,
                borderRadius: BorderRadius.circular(999),
              ),
              child: Text(
                code,
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
                  color: active
                      ? ParkSpotColors.onPrimary
                      : ParkSpotColors.onSurfaceVariant,
                ),
              ),
            ),
          );
        }).toList(),
      ),
    );
  }
}
