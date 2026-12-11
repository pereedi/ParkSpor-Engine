import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/storage/token_storage.dart';
import '../../../core/theme/app_colors.dart';
import '../data/booking_models.dart';
import '../data/booking_repository.dart';
import '../providers/bookings_provider.dart';

class PaymentVerifyScreen extends ConsumerStatefulWidget {
  final String paymentId;
  const PaymentVerifyScreen({super.key, required this.paymentId});

  @override
  ConsumerState<PaymentVerifyScreen> createState() =>
      _PaymentVerifyScreenState();
}

class _PaymentVerifyScreenState extends ConsumerState<PaymentVerifyScreen> {
  bool _checking = true;
  PaymentStatusResult? _status;
  String? _error;

  @override
  void initState() {
    super.initState();
    _verify();
  }

  Future<void> _verify() async {
    setState(() {
      _checking = true;
      _error = null;
    });
    try {
      final result = await ref
          .read(bookingRepositoryProvider)
          .verifyPayment(widget.paymentId);
      if (!mounted) return;
      setState(() {
        _status = result;
        _checking = false;
      });
      if (result.status == 'success') {
        await ref.read(tokenStorageProvider).savePendingPaymentId(null);
        await ref.read(bookingsProvider.notifier).refresh();
      }
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.message;
        _checking = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'Unable to verify payment status right now.';
        _checking = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final isSuccess = _status?.status == 'success';
    final isFailed = _status?.status == 'failed';

    return Scaffold(
      backgroundColor: ParkSpotColors.surface,
      appBar: AppBar(title: const Text('Payment Verification')),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Card(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (_checking) ...[
                    const CircularProgressIndicator(),
                    const SizedBox(height: 18),
                    const Text(
                      'Verifying payment with server...',
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 6),
                    const Text(
                      'Bookings are confirmed only after gateway verification.',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 13,
                        color: ParkSpotColors.onSurfaceVariant,
                      ),
                    ),
                  ] else if (isSuccess) ...[
                    const CircleAvatar(
                      radius: 32,
                      backgroundColor: ParkSpotColors.secondaryContainer,
                      child: Icon(
                        Icons.verified_rounded,
                        color: ParkSpotColors.secondary,
                        size: 36,
                      ),
                    ),
                    const SizedBox(height: 16),
                    const Text(
                      'Payment Confirmed!',
                      style: TextStyle(
                        fontSize: 21,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      'Reference: ${_status!.providerReference}',
                      style: const TextStyle(
                        fontSize: 12.5,
                        color: ParkSpotColors.onSurfaceVariant,
                      ),
                    ),
                    const SizedBox(height: 20),
                    ElevatedButton.icon(
                      onPressed: () => context.go('/passes'),
                      icon: const Icon(Icons.qr_code_2_rounded),
                      label: const Text('Open QR Gate Pass'),
                    ),
                  ] else if (isFailed) ...[
                    const CircleAvatar(
                      radius: 32,
                      backgroundColor: ParkSpotColors.errorContainer,
                      child: Icon(
                        Icons.error_outline_rounded,
                        color: ParkSpotColors.error,
                        size: 36,
                      ),
                    ),
                    const SizedBox(height: 16),
                    const Text(
                      'Payment Not Completed',
                      style: TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 8),
                    const Text(
                      'The payment gateway reported a declined or cancelled transaction.',
                      textAlign: TextAlign.center,
                      style: TextStyle(color: ParkSpotColors.onSurfaceVariant),
                    ),
                    const SizedBox(height: 18),
                    ElevatedButton(
                      onPressed: () => context.go('/passes'),
                      child: const Text('Back to Bookings'),
                    ),
                  ] else ...[
                    const CircleAvatar(
                      radius: 32,
                      backgroundColor: ParkSpotColors.amberBg,
                      child: Icon(
                        Icons.hourglass_top_rounded,
                        color: ParkSpotColors.amber,
                        size: 34,
                      ),
                    ),
                    const SizedBox(height: 16),
                    const Text(
                      'Awaiting Payment Confirmation',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 19,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      _error ??
                          'Finish checkout in your browser, then tap below to re-verify server-side.',
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontSize: 13,
                        color: ParkSpotColors.onSurfaceVariant,
                      ),
                    ),
                    const SizedBox(height: 18),
                    ElevatedButton.icon(
                      onPressed: _verify,
                      icon: const Icon(Icons.refresh_rounded),
                      label: const Text('Verify Payment Now'),
                    ),
                    const SizedBox(height: 10),
                    TextButton(
                      onPressed: () => context.go('/passes'),
                      child: const Text('Go to Passes'),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
