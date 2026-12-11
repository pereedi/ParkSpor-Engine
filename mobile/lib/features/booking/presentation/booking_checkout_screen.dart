import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../auth/providers/auth_provider.dart';
import '../../lot_detail/providers/lot_detail_provider.dart';
import '../../vehicles/providers/vehicles_provider.dart';
import '../providers/bookings_provider.dart';

class BookingCheckoutScreen extends ConsumerStatefulWidget {
  final String lotId;
  final String? levelId;
  final String? bayId;

  const BookingCheckoutScreen({
    super.key,
    required this.lotId,
    this.levelId,
    this.bayId,
  });

  @override
  ConsumerState<BookingCheckoutScreen> createState() =>
      _BookingCheckoutScreenState();
}

class _BookingCheckoutScreenState extends ConsumerState<BookingCheckoutScreen> {
  int _arrivalOffsetMinutes = 0; // 0, 15, 30, 60
  int _durationHours = 2;
  int _spotsCount = 1;
  String? _selectedVehicleId;
  String? _currencyOverride;
  bool _submitting = false;
  String? _error;

  Future<void> _submit(String currency, String? vehicleId) async {
    setState(() {
      _submitting = true;
      _error = null;
    });

    final now = DateTime.now();
    final startsAt = now.add(Duration(minutes: _arrivalOffsetMinutes));
    final endsAt = startsAt.add(Duration(hours: _durationHours));

    try {
      final payment =
          await ref.read(bookingsProvider.notifier).createAndInitiatePayment(
                lotId: widget.lotId,
                levelId: widget.levelId,
                bayId: widget.bayId,
                vehicleId: vehicleId,
                startsAt: startsAt,
                endsAt: endsAt,
                spotsCount: _spotsCount,
                currency: currency,
              );

      if (payment.authorizationUrl.isNotEmpty) {
        final uri = Uri.tryParse(payment.authorizationUrl);
        if (uri != null) {
          await launchUrl(uri, mode: LaunchMode.externalApplication);
        }
      }

      if (mounted) {
        context.go('/checkout/verify/${payment.paymentId}');
      }
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } catch (_) {
      setState(
        () => _error = 'Could not initiate reservation payment. Please retry.',
      );
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final lotState = ref.watch(lotDetailProvider(widget.lotId));
    final vehiclesState = ref.watch(vehiclesProvider);
    final activeVehicleId =
        _selectedVehicleId ?? vehiclesState.defaultVehicle?.id;
    final defaultCurrency = ref.watch(authProvider.select((s) => s.currency));
    final currency = _currencyOverride ?? defaultCurrency;
    final detail = lotState.detail;

    final hourlyPrice = detail?.summary.primaryPrice;
    final estNgn = (hourlyPrice?.amountNgn ?? 0) * _durationHours * _spotsCount;
    final estEsp =
        (hourlyPrice?.amountEspees ?? 0) * _durationHours * _spotsCount;
    final ngnFmt = NumberFormat('#,##0', 'en_NG');

    return Scaffold(
      backgroundColor: ParkSpotColors.surface,
      appBar: AppBar(title: const Text('Reserve & Pay')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 32),
        children: [
          if (detail != null)
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      detail.summary.name,
                      style: const TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${detail.summary.address}, ${detail.summary.city}',
                      style: const TextStyle(
                        fontSize: 13,
                        color: ParkSpotColors.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          const SizedBox(height: 16),
          if (_error != null) ...[
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: ParkSpotColors.errorContainer,
                borderRadius: BorderRadius.circular(14),
              ),
              child: Text(
                _error!,
                style: const TextStyle(
                  color: ParkSpotColors.error,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
            const SizedBox(height: 14),
          ],
          const _Label('ARRIVAL TIME'),
          Wrap(
            spacing: 8,
            children: [
              (0, 'Now'),
              (15, 'In 15 min'),
              (30, 'In 30 min'),
              (60, 'In 1 hr'),
            ].map((opt) {
              final active = _arrivalOffsetMinutes == opt.$1;
              return ChoiceChip(
                label: Text(opt.$2),
                selected: active,
                onSelected: (_) =>
                    setState(() => _arrivalOffsetMinutes = opt.$1),
                selectedColor: ParkSpotColors.primary,
                labelStyle: TextStyle(
                  fontWeight: FontWeight.w700,
                  color: active ? Colors.white : ParkSpotColors.onSurface,
                ),
              );
            }).toList(),
          ),
          const SizedBox(height: 18),
          const _Label('DURATION (HOURS)'),
          Card(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
              child: Row(
                children: [
                  IconButton(
                    onPressed: _durationHours > 1
                        ? () => setState(() => _durationHours--)
                        : null,
                    icon: const Icon(Icons.remove_circle_outline_rounded),
                  ),
                  Expanded(
                    child: Text(
                      '$_durationHours ${_durationHours == 1 ? 'hour' : 'hours'}',
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  IconButton(
                    onPressed: _durationHours < 12
                        ? () => setState(() => _durationHours++)
                        : null,
                    icon: const Icon(Icons.add_circle_outline_rounded),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 18),
          const _Label('SPOTS'),
          Card(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
              child: Row(
                children: [
                  IconButton(
                    onPressed: _spotsCount > 1
                        ? () => setState(() => _spotsCount--)
                        : null,
                    icon: const Icon(Icons.remove_circle_outline_rounded),
                  ),
                  Expanded(
                    child: Text(
                      '$_spotsCount ${_spotsCount == 1 ? 'spot' : 'spots'}',
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  IconButton(
                    onPressed: _spotsCount < 5
                        ? () => setState(() => _spotsCount++)
                        : null,
                    icon: const Icon(Icons.add_circle_outline_rounded),
                  ),
                ],
              ),
            ),
          ),
          if (vehiclesState.vehicles.isNotEmpty) ...[
            const SizedBox(height: 18),
            const _Label('VEHICLE'),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: vehiclesState.vehicles.map((v) {
                final active = activeVehicleId == v.id;
                return ChoiceChip(
                  label: Text('${v.nickname} (${v.plateNumber})'),
                  selected: active,
                  onSelected: (_) => setState(() => _selectedVehicleId = v.id),
                  selectedColor: ParkSpotColors.primary,
                  labelStyle: TextStyle(
                    fontWeight: FontWeight.w700,
                    color: active ? Colors.white : ParkSpotColors.onSurface,
                  ),
                );
              }).toList(),
            ),
          ],
          const SizedBox(height: 18),
          const _Label('PAYMENT GATEWAY & CURRENCY'),
          Row(
            children: [
              Expanded(
                child: _CurrencyChoiceCard(
                  title: 'NGN (Paystack)',
                  subtitle: '₦${ngnFmt.format(estNgn.round())}',
                  selected: currency == 'NGN',
                  onTap: () => setState(() => _currencyOverride = 'NGN'),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: _CurrencyChoiceCard(
                  title: 'Espees (ESP)',
                  subtitle: '${estEsp.toStringAsFixed(2)} ESP',
                  selected: currency == 'ESP',
                  onTap: () => setState(() => _currencyOverride = 'ESP'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 18),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: ParkSpotColors.surfaceContainerLow,
              borderRadius: BorderRadius.circular(14),
            ),
            child: const Row(
              children: [
                Icon(
                  Icons.verified_user_outlined,
                  size: 18,
                  color: ParkSpotColors.primaryContainer,
                ),
                SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'Your spot is held briefly while you complete checkout. Your QR gate pass is issued only after server-verified payment.',
                    style: TextStyle(
                      fontSize: 12.5,
                      color: ParkSpotColors.onSurfaceVariant,
                      height: 1.4,
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 22),
          ElevatedButton(
            onPressed:
                _submitting ? null : () => _submit(currency, activeVehicleId),
            child: _submitting
                ? const SizedBox(
                    height: 20,
                    width: 20,
                    child: CircularProgressIndicator(
                      strokeWidth: 2.2,
                      color: Colors.white,
                    ),
                  )
                : Text(
                    currency == 'ESP'
                        ? 'Hold & Pay with Espees'
                        : 'Hold & Pay with Paystack',
                  ),
          ),
        ],
      ),
    );
  }
}

class _Label extends StatelessWidget {
  final String text;
  const _Label(this.text);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Text(
        text,
        style: const TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w800,
          color: ParkSpotColors.outline,
          letterSpacing: 0.6,
        ),
      ),
    );
  }
}

class _CurrencyChoiceCard extends StatelessWidget {
  final String title;
  final String subtitle;
  final bool selected;
  final VoidCallback onTap;

  const _CurrencyChoiceCard({
    required this.title,
    required this.subtitle,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(16),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: selected ? ParkSpotColors.primaryFixed : Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: selected
                ? ParkSpotColors.primary
                : ParkSpotColors.outlineVariant.withAlpha(110),
            width: selected ? 2 : 1,
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              title,
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w800,
                color: selected
                    ? ParkSpotColors.primary
                    : ParkSpotColors.onSurface,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              subtitle,
              style: const TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w800,
                color: ParkSpotColors.onSurface,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
