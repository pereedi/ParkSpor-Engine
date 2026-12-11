import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../core/network/api_exception.dart';
import '../../core/theme/app_colors.dart';
import '../auth/providers/auth_provider.dart';
import '../booking/data/booking_models.dart';
import '../booking/providers/bookings_provider.dart';

class PassesScreen extends ConsumerStatefulWidget {
  const PassesScreen({super.key});

  @override
  ConsumerState<PassesScreen> createState() => _PassesScreenState();
}

class _PassesScreenState extends ConsumerState<PassesScreen> {
  String? _busyBookingId;

  Future<void> _extendBooking(BookingItem booking) async {
    final currency = ref.read(authProvider).currency;
    final hours = await showModalBottomSheet<int>(
      context: context,
      backgroundColor: ParkSpotColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Extend Parking Session',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 6),
            Text(
              'Choose extra hours to add (checkout in $currency).',
              style: const TextStyle(
                fontSize: 13,
                color: ParkSpotColors.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: 16),
            Wrap(
              spacing: 10,
              runSpacing: 10,
              children: [1, 2, 3, 4].map((h) {
                return ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    minimumSize: const Size(74, 46),
                  ),
                  onPressed: () => Navigator.pop(ctx, h),
                  child: Text('+$h hr'),
                );
              }).toList(),
            ),
          ],
        ),
      ),
    );
    if (hours == null || !mounted) return;

    setState(() => _busyBookingId = booking.id);
    try {
      final payment = await ref.read(bookingsProvider.notifier).extendBooking(
            bookingId: booking.id,
            extraHours: hours,
            currency: currency,
          );
      if (payment.authorizationUrl.isNotEmpty) {
        final uri = Uri.tryParse(payment.authorizationUrl);
        if (uri != null) {
          await launchUrl(uri, mode: LaunchMode.externalApplication);
        }
      }
      if (mounted) {
        context.push('/checkout/verify/${payment.paymentId}');
      }
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.message)));
      }
    } finally {
      if (mounted) setState(() => _busyBookingId = null);
    }
  }

  Future<void> _resumePending(BookingItem booking) async {
    setState(() => _busyBookingId = booking.id);
    try {
      final payment = await ref.read(bookingsProvider.notifier).resumePayment(
            bookingId: booking.id,
            currency: booking.currency,
          );
      if (payment.authorizationUrl.isNotEmpty) {
        final uri = Uri.tryParse(payment.authorizationUrl);
        if (uri != null) {
          await launchUrl(uri, mode: LaunchMode.externalApplication);
        }
      }
      if (mounted) {
        context.push('/checkout/verify/${payment.paymentId}');
      }
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.message)));
      }
    } finally {
      if (mounted) setState(() => _busyBookingId = null);
    }
  }

  Future<void> _completeBooking(BookingItem booking) async {
    setState(() => _busyBookingId = booking.id);
    try {
      await ref.read(bookingsProvider.notifier).completeBooking(booking.id);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Session completed and spot released.')),
        );
      }
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.message)));
      }
    } finally {
      if (mounted) setState(() => _busyBookingId = null);
    }
  }

  Future<void> _cancelBooking(BookingItem booking) async {
    setState(() => _busyBookingId = booking.id);
    try {
      await ref.read(bookingsProvider.notifier).cancelBooking(booking.id);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Booking cancelled.')),
        );
      }
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.message)));
      }
    } finally {
      if (mounted) setState(() => _busyBookingId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(authProvider);
    final state = ref.watch(bookingsProvider);
    final timeFmt = DateFormat('MMM d, h:mm a');

    if (!auth.isAuthenticated) {
      return Scaffold(
        appBar: AppBar(title: const Text('Gate Passes')),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(28),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(
                  Icons.qr_code_2_rounded,
                  size: 56,
                  color: ParkSpotColors.primary,
                ),
                const SizedBox(height: 14),
                const Text(
                  'Sign in to view your passes',
                  style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 8),
                const Text(
                  'Your verified QR gate passes, active holds, and parking receipts will appear here.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: ParkSpotColors.onSurfaceVariant),
                ),
                const SizedBox(height: 18),
                ElevatedButton(
                  onPressed: () => context.go('/login'),
                  child: const Text('Log in'),
                ),
              ],
            ),
          ),
        ),
      );
    }

    return Scaffold(
      backgroundColor: ParkSpotColors.surface,
      appBar: AppBar(
        title: const Text('Gate Passes'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () => ref.read(bookingsProvider.notifier).refresh(),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () => ref.read(bookingsProvider.notifier).refresh(),
        child: state.loading && state.bookings.isEmpty
            ? const Center(child: CircularProgressIndicator())
            : ListView(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
                children: [
                  if (state.error != null)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: Text(
                        state.error!,
                        style: const TextStyle(color: ParkSpotColors.error),
                      ),
                    ),
                  if (state.activeBookings.isEmpty)
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(22),
                        child: Column(
                          children: [
                            const Icon(
                              Icons.local_parking_rounded,
                              size: 42,
                              color: ParkSpotColors.primaryContainer,
                            ),
                            const SizedBox(height: 10),
                            const Text(
                              'No active parking pass',
                              style: TextStyle(
                                fontSize: 17,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            const SizedBox(height: 6),
                            const Text(
                              'Find a nearby parking lot on the aerial map to reserve a spot.',
                              textAlign: TextAlign.center,
                              style: TextStyle(
                                fontSize: 13,
                                color: ParkSpotColors.onSurfaceVariant,
                              ),
                            ),
                            const SizedBox(height: 14),
                            ElevatedButton(
                              onPressed: () => context.go('/explore'),
                              child: const Text('Explore Parking Map'),
                            ),
                          ],
                        ),
                      ),
                    )
                  else
                    ...state.activeBookings.map((b) {
                      final busy = _busyBookingId == b.id;
                      final confirmed = b.status == 'confirmed';
                      return Card(
                        margin: const EdgeInsets.only(bottom: 14),
                        child: Padding(
                          padding: const EdgeInsets.all(18),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Row(
                                children: [
                                  Container(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 10,
                                      vertical: 4,
                                    ),
                                    decoration: BoxDecoration(
                                      color: confirmed
                                          ? ParkSpotColors.secondaryContainer
                                              .withAlpha(90)
                                          : ParkSpotColors.amberBg,
                                      borderRadius: BorderRadius.circular(999),
                                    ),
                                    child: Text(
                                      confirmed
                                          ? 'CONFIRMED PASS'
                                          : 'PENDING PAYMENT',
                                      style: TextStyle(
                                        fontSize: 11,
                                        fontWeight: FontWeight.w800,
                                        color: confirmed
                                            ? ParkSpotColors.secondary
                                            : ParkSpotColors.amber,
                                      ),
                                    ),
                                  ),
                                  const Spacer(),
                                  Text(
                                    b.formattedTotal(),
                                    style: const TextStyle(
                                      fontSize: 16,
                                      fontWeight: FontWeight.w800,
                                      color: ParkSpotColors.primary,
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 10),
                              Text(
                                b.lotName,
                                style: const TextStyle(
                                  fontSize: 19,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                              if (b.lotAddress.isNotEmpty)
                                Text(
                                  b.lotAddress,
                                  style: const TextStyle(
                                    fontSize: 13,
                                    color: ParkSpotColors.onSurfaceVariant,
                                  ),
                                ),
                              const SizedBox(height: 10),
                              Text(
                                '${timeFmt.format(b.startsAt.toLocal())} → ${timeFmt.format(b.endsAt.toLocal())}',
                                style: const TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                              if (b.levelName != null || b.bayLabel != null)
                                Padding(
                                  padding: const EdgeInsets.only(top: 4),
                                  child: Text(
                                    [
                                      if (b.levelName != null) b.levelName!,
                                      if (b.bayLabel != null)
                                        'Bay ${b.bayLabel!}',
                                      '${b.spotsCount} spot${b.spotsCount > 1 ? 's' : ''}',
                                    ].join('  •  '),
                                    style: const TextStyle(
                                      fontSize: 12.5,
                                      color: ParkSpotColors.primaryContainer,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                ),
                              if (confirmed &&
                                  b.qrToken != null &&
                                  b.qrToken!.isNotEmpty) ...[
                                const SizedBox(height: 16),
                                Center(
                                  child: Container(
                                    padding: const EdgeInsets.all(14),
                                    decoration: BoxDecoration(
                                      color: Colors.white,
                                      borderRadius: BorderRadius.circular(18),
                                      border: Border.all(
                                        color: ParkSpotColors.outlineVariant
                                            .withAlpha(110),
                                      ),
                                    ),
                                    child: QrImageView(
                                      data: b.qrToken!,
                                      version: QrVersions.auto,
                                      size: 176,
                                      eyeStyle: const QrEyeStyle(
                                        eyeShape: QrEyeShape.square,
                                        color: ParkSpotColors.primary,
                                      ),
                                      dataModuleStyle: const QrDataModuleStyle(
                                        dataModuleShape:
                                            QrDataModuleShape.square,
                                        color: ParkSpotColors.onSurface,
                                      ),
                                    ),
                                  ),
                                ),
                                const SizedBox(height: 8),
                                const Text(
                                  'Show this verified QR pass at the parking entrance.',
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                    fontSize: 12,
                                    color: ParkSpotColors.onSurfaceVariant,
                                  ),
                                ),
                                const SizedBox(height: 14),
                                Row(
                                  children: [
                                    Expanded(
                                      child: ElevatedButton.icon(
                                        onPressed: busy
                                            ? null
                                            : () => context.go('/walk'),
                                        icon: const Icon(
                                          Icons.directions_walk_rounded,
                                          size: 18,
                                        ),
                                        label: const Text('Walk Nav'),
                                      ),
                                    ),
                                    const SizedBox(width: 10),
                                    Expanded(
                                      child: OutlinedButton.icon(
                                        onPressed: busy
                                            ? null
                                            : () => _extendBooking(b),
                                        icon: const Icon(
                                          Icons.more_time_rounded,
                                          size: 18,
                                        ),
                                        label: const Text('Extend'),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 8),
                                Row(
                                  children: [
                                    Expanded(
                                      child: TextButton(
                                        onPressed: busy
                                            ? null
                                            : () => _completeBooking(b),
                                        child: const Text('Complete Session'),
                                      ),
                                    ),
                                    Expanded(
                                      child: TextButton(
                                        onPressed: busy
                                            ? null
                                            : () => _cancelBooking(b),
                                        style: TextButton.styleFrom(
                                          foregroundColor: ParkSpotColors.error,
                                        ),
                                        child: const Text('Cancel'),
                                      ),
                                    ),
                                  ],
                                ),
                              ] else ...[
                                const SizedBox(height: 14),
                                Row(
                                  children: [
                                    Expanded(
                                      child: ElevatedButton(
                                        onPressed: busy
                                            ? null
                                            : () => _resumePending(b),
                                        child: const Text('Complete Payment'),
                                      ),
                                    ),
                                    const SizedBox(width: 10),
                                    OutlinedButton(
                                      onPressed: busy
                                          ? null
                                          : () => _cancelBooking(b),
                                      child: const Text('Cancel'),
                                    ),
                                  ],
                                ),
                              ],
                            ],
                          ),
                        ),
                      );
                    }),
                  if (state.pastBookings.isNotEmpty) ...[
                    const SizedBox(height: 12),
                    const Text(
                      'PAST BOOKINGS',
                      style: TextStyle(
                        fontSize: 11.5,
                        fontWeight: FontWeight.w800,
                        color: ParkSpotColors.outline,
                        letterSpacing: 0.6,
                      ),
                    ),
                    const SizedBox(height: 8),
                    ...state.pastBookings.map(
                      (b) => Card(
                        margin: const EdgeInsets.only(bottom: 8),
                        child: ListTile(
                          title: Text(
                            b.lotName,
                            style: const TextStyle(fontWeight: FontWeight.w700),
                          ),
                          subtitle: Text(
                            '${timeFmt.format(b.startsAt.toLocal())}  •  ${b.status.toUpperCase()}',
                            style: const TextStyle(fontSize: 12),
                          ),
                          trailing: Text(
                            b.formattedTotal(),
                            style: const TextStyle(
                              fontWeight: FontWeight.w800,
                              color: ParkSpotColors.primary,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ],
              ),
      ),
    );
  }
}
