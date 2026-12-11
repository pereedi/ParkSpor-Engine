import 'package:flutter/material.dart';
import 'app_colors.dart';

class ParkSpotTheme {
  static ThemeData get light {
    return ThemeData(
      useMaterial3: true,
      scaffoldBackgroundColor: ParkSpotColors.surface,
      colorScheme: const ColorScheme.light(
        primary: ParkSpotColors.primary,
        primaryContainer: ParkSpotColors.primaryContainer,
        onPrimary: ParkSpotColors.onPrimary,
        secondary: ParkSpotColors.secondary,
        secondaryContainer: ParkSpotColors.secondaryContainer,
        onSecondary: ParkSpotColors.onSecondary,
        surface: ParkSpotColors.surface,
        onSurface: ParkSpotColors.onSurface,
        error: ParkSpotColors.error,
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: ParkSpotColors.surface,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        foregroundColor: ParkSpotColors.onSurface,
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: ParkSpotColors.primaryContainer,
          foregroundColor: ParkSpotColors.onPrimary,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
          ),
          textStyle: const TextStyle(
            fontWeight: FontWeight.w700,
            fontSize: 15,
          ),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: ParkSpotColors.surfaceContainerLowest,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 14,
          vertical: 14,
        ),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide(
            color: ParkSpotColors.outlineVariant.withAlpha(140),
          ),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide(
            color: ParkSpotColors.outlineVariant.withAlpha(140),
          ),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(
            color: ParkSpotColors.primary,
            width: 1.5,
          ),
        ),
      ),
    );
  }
}
