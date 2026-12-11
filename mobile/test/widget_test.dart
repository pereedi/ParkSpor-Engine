import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parkspot_mobile/core/theme/app_theme.dart';
import 'package:parkspot_mobile/features/auth/presentation/login_screen.dart';
import 'package:parkspot_mobile/features/auth/presentation/signup_screen.dart';
import 'package:parkspot_mobile/features/onboarding/onboarding_screen.dart';

void main() {
  testWidgets('Onboarding renders 3-step carousel and advances through steps',
      (WidgetTester tester) async {
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: ParkSpotTheme.light,
          home: const OnboardingScreen(),
        ),
      ),
    );

    expect(find.text('See parking from above'), findsOneWidget);
    expect(find.text('Next'), findsOneWidget);

    await tester.tap(find.text('Next'));
    await tester.pumpAndSettle();

    expect(find.text('Know before you go'), findsOneWidget);
    expect(find.text('Continue to Smart Routes'), findsOneWidget);

    await tester.tap(find.text('Continue to Smart Routes'));
    await tester.pumpAndSettle();

    expect(find.text('Walk less, park smarter'), findsOneWidget);
    expect(find.text('Start Exploring'), findsOneWidget);
  });

  testWidgets('LoginScreen validates empty fields and shows KingsChat Coming Soon',
      (WidgetTester tester) async {
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: ParkSpotTheme.light,
          home: const LoginScreen(),
        ),
      ),
    );

    expect(find.text('Welcome back'), findsOneWidget);
    expect(find.text('Coming Soon'), findsOneWidget);

    await tester.tap(find.widgetWithText(ElevatedButton, 'Log in'));
    await tester.pumpAndSettle();

    expect(find.text('Email is required.'), findsOneWidget);
    expect(find.text('Password is required.'), findsOneWidget);
  });

  testWidgets('SignupScreen validates email, password length, and confirmation',
      (WidgetTester tester) async {
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: ParkSpotTheme.light,
          home: const SignupScreen(),
        ),
      ),
    );

    await tester.enterText(
      find.widgetWithText(TextFormField, 'Full name'),
      'Tunde Adeyemi',
    );
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Email address'),
      'not-an-email',
    );
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Password'),
      'short',
    );
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Confirm password'),
      'different',
    );

    await tester.ensureVisible(
      find.widgetWithText(ElevatedButton, 'Create Account'),
    );
    await tester.tap(find.widgetWithText(ElevatedButton, 'Create Account'));
    await tester.pumpAndSettle();

    expect(find.text('Enter a valid email address.'), findsOneWidget);
    expect(
      find.text('Password must be at least 8 characters.'),
      findsOneWidget,
    );
    expect(find.text('Passwords do not match.'), findsOneWidget);
  });
}
