import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/widgets/availability_badge.dart';
import '../../../core/widgets/currency_toggle.dart';
import '../../auth/providers/auth_provider.dart';
import '../data/lot_detail_models.dart';
import '../providers/lot_detail_provider.dart';

class LotDetailScreen extends ConsumerStatefulWidget {
  final String lotId;
  const LotDetailScreen({super.key, required this.lotId});

  @override
  ConsumerState<LotDetailScreen> createState() => _LotDetailScreenState();
}

class _LotDetailScreenState extends ConsumerState<LotDetailScreen> {
  bool _submittingReport = false;

  Color _statusColor(String status) => switch (status) {
        'available' => ParkSpotColors.secondary,
        'filling_up' => ParkSpotColors.amber,
        _ => ParkSpotColors.error,
      };

  Future<void> _submitReport(String type, String label) async {
    final isAuth = ref.read(authProvider).isAuthenticated;
    if (!isAuth) {
      context.push('/login');
      return;
    }

    setState(() => _submittingReport = true);
    try {
      await ref.read(lotDetailProvider(widget.lotId).notifier).submitReport(type);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Reported "$label" — thanks for helping drivers!')),
        );
      }
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.message)));
      }
    } finally {
      if (mounted) setState(() => _submittingReport = false);
    }
  }

  Future<void> _openReviewDialog({ReviewItem? existing}) async {
    final isAuth = ref.read(authProvider).isAuthenticated;
    if (!isAuth) {
      context.push('/login');
      return;
    }

    var rating = existing?.rating ?? 5;
    final commentController = TextEditingController(text: existing?.comment ?? '');

    final saved = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: ParkSpotColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) {
        return StatefulBuilder(
          builder: (ctx, setModalState) {
            return Padding(
              padding: EdgeInsets.fromLTRB(
                20,
                20,
                20,
                MediaQuery.of(ctx).viewInsets.bottom + 24,
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    existing != null ? 'Edit your review' : 'Write a review',
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: List.generate(5, (index) {
                      final star = index + 1;
                      return IconButton(
                        iconSize: 34,
                        onPressed: () => setModalState(() => rating = star),
                        icon: Icon(
                          star <= rating
                              ? Icons.star_rounded
                              : Icons.star_outline_rounded,
                          color: ParkSpotColors.amber,
                        ),
                      );
                    }),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: commentController,
                    maxLines: 3,
                    decoration: const InputDecoration(
                      labelText: 'Share lighting, security, or entrance tips',
                    ),
                  ),
                  const SizedBox(height: 16),
                  ElevatedButton(
                    onPressed: () => Navigator.pop(ctx, true),
                    child: Text(existing != null ? 'Update Review' : 'Post Review'),
                  ),
                ],
              ),
            );
          },
        );
      },
    );

    if (saved == true && mounted) {
      try {
        await ref.read(lotDetailProvider(widget.lotId).notifier).saveReview(
              existingReviewId: existing?.id,
              rating: rating,
              comment: commentController.text,
            );
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(
                existing != null ? 'Review updated.' : 'Review posted!',
              ),
            ),
          );
        }
      } on ApiException catch (e) {
        if (mounted) {
          ScaffoldMessenger.of(context)
              .showSnackBar(SnackBar(content: Text(e.message)));
        }
      }
    }
    commentController.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(lotDetailProvider(widget.lotId));
    final auth = ref.watch(authProvider);
    final currency = auth.currency;
    final detail = state.detail;

    return Scaffold(
      backgroundColor: ParkSpotColors.surface,
      appBar: AppBar(
        title: Text(detail?.summary.name ?? 'Parking Lot'),
        actions: const [
          Padding(
            padding: EdgeInsets.only(right: 12),
            child: Center(child: CurrencyToggle()),
          ),
        ],
      ),
      body: state.loading && detail == null
          ? const Center(child: CircularProgressIndicator())
          : state.error != null && detail == null
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          state.error!,
                          textAlign: TextAlign.center,
                          style: const TextStyle(color: ParkSpotColors.error),
                        ),
                        const SizedBox(height: 12),
                        ElevatedButton(
                          onPressed: () => ref
                              .read(lotDetailProvider(widget.lotId).notifier)
                              .loadAll(),
                          child: const Text('Retry'),
                        ),
                      ],
                    ),
                  ),
                )
              : _buildContent(context, state, detail!, auth, currency),
      bottomNavigationBar: detail == null
          ? null
          : SafeArea(
              child: Container(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 12),
                decoration: BoxDecoration(
                  color: Colors.white,
                  border: Border(
                    top: BorderSide(
                      color: ParkSpotColors.outlineVariant.withAlpha(90),
                    ),
                  ),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            detail.summary.primaryPrice != null
                                ? '${detail.summary.primaryPrice!.format(currency)}${detail.summary.primaryPrice!.shortPlanSuffix}'
                                : 'View Rates',
                            style: const TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w800,
                              color: ParkSpotColors.primary,
                            ),
                          ),
                          Text(
                            state.selectedBayId != null
                                ? 'Selected bay ready'
                                : '${detail.summary.spotsFree ?? detail.summary.capacity} spots available',
                            style: const TextStyle(
                              fontSize: 12,
                              color: ParkSpotColors.onSurfaceVariant,
                            ),
                          ),
                        ],
                      ),
                    ),
                    SizedBox(
                      width: 170,
                      child: ElevatedButton(
                        onPressed: detail.summary.availabilityStatus == 'full'
                            ? null
                            : () {
                                if (!auth.isAuthenticated) {
                                  context.push('/login');
                                  return;
                                }
                                final qp = <String, String>{};
                                if (state.selectedLevelId != null) {
                                  qp['levelId'] = state.selectedLevelId!;
                                }
                                if (state.selectedBayId != null) {
                                  qp['bayId'] = state.selectedBayId!;
                                }
                                final uri = Uri(
                                  path: '/lots/${widget.lotId}/book',
                                  queryParameters: qp.isEmpty ? null : qp,
                                );
                                context.push(uri.toString());
                              },
                        child: Text(
                          detail.summary.availabilityStatus == 'full'
                              ? 'Lot Full'
                              : 'Reserve Spot',
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
    );
  }

  Widget _buildContent(
    BuildContext context,
    LotDetailState state,
    LotDetail detail,
    AuthState auth,
    String currency,
  ) {
    final lot = detail.summary;
    final myReview = auth.user == null
        ? null
        : state.reviews.cast<ReviewItem?>().firstWhere(
              (r) => r?.userId == auth.user!.id,
              orElse: () => null,
            );

    return RefreshIndicator(
      onRefresh: () =>
          ref.read(lotDetailProvider(widget.lotId).notifier).loadAll(),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
        children: [
          // 1. Photos or Hero Summary Card
          if (detail.photos.isNotEmpty) ...[
            SizedBox(
              height: 190,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: detail.photos.length,
                separatorBuilder: (_, __) => const SizedBox(width: 10),
                itemBuilder: (_, i) => ClipRRect(
                  borderRadius: BorderRadius.circular(18),
                  child: Image.network(
                    detail.photos[i],
                    width: 280,
                    height: 190,
                    fit: BoxFit.cover,
                    errorBuilder: (_, __, ___) => Container(
                      width: 280,
                      color: ParkSpotColors.surfaceContainer,
                      child: const Icon(Icons.local_parking_rounded, size: 48),
                    ),
                  ),
                ),
              ),
            ),
            const SizedBox(height: 14),
          ],
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      AvailabilityBadge(
                        status: lot.availabilityStatus,
                        spotsFree: lot.spotsFree,
                      ),
                      const SizedBox(width: 8),
                      if (state.realtimeConnected)
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 4,
                          ),
                          decoration: BoxDecoration(
                            color: ParkSpotColors.surfaceContainer,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: const Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              CircleAvatar(
                                radius: 3.5,
                                backgroundColor: ParkSpotColors.secondary,
                              ),
                              SizedBox(width: 5),
                              Text(
                                'LIVE',
                                style: TextStyle(
                                  fontSize: 10,
                                  fontWeight: FontWeight.w800,
                                  color: ParkSpotColors.primary,
                                ),
                              ),
                            ],
                          ),
                        ),
                      const Spacer(),
                      if (detail.averageRating != null)
                        Row(
                          children: [
                            const Icon(
                              Icons.star_rounded,
                              size: 18,
                              color: ParkSpotColors.amber,
                            ),
                            const SizedBox(width: 3),
                            Text(
                              '${detail.averageRating!.toStringAsFixed(1)} (${detail.reviewCount})',
                              style: const TextStyle(
                                fontWeight: FontWeight.w800,
                                fontSize: 13,
                              ),
                            ),
                          ],
                        ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Text(
                    lot.name,
                    style: const TextStyle(
                      fontSize: 21,
                      fontWeight: FontWeight.w800,
                      color: ParkSpotColors.onSurface,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    '${lot.address}, ${lot.city}',
                    style: const TextStyle(
                      fontSize: 13.5,
                      color: ParkSpotColors.onSurfaceVariant,
                    ),
                  ),
                  if (detail.openTime != null && detail.closeTime != null) ...[
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        const Icon(
                          Icons.schedule_rounded,
                          size: 15,
                          color: ParkSpotColors.primaryContainer,
                        ),
                        const SizedBox(width: 6),
                        Text(
                          'Open ${detail.openTime} – ${detail.closeTime}',
                          style: const TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ],
                    ),
                  ],
                  if (lot.features.isNotEmpty) ...[
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 8,
                      runSpacing: 6,
                      children: lot.features.entries
                          .where((e) => e.value == true || e.value is num)
                          .map((e) {
                        final label = e.key
                            .replaceAll('_', ' ')
                            .split(' ')
                            .map((w) => w.isEmpty
                                ? ''
                                : '${w[0].toUpperCase()}${w.substring(1)}')
                            .join(' ');
                        return Chip(
                          visualDensity: VisualDensity.compact,
                          label: Text(
                            label,
                            style: const TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        );
                      }).toList(),
                    ),
                  ],
                ],
              ),
            ),
          ),

          // 2. Live Per-Level Occupancy
          if (state.levels.isNotEmpty) ...[
            const SizedBox(height: 16),
            const _SectionHeader(
              title: 'Live Floor Levels',
              subtitle: 'Tap a floor to select where you prefer to park',
            ),
            const SizedBox(height: 8),
            ...state.levels.map((level) {
              final selected = level.id == state.selectedLevelId;
              final color = _statusColor(level.availabilityStatus);
              return Card(
                margin: const EdgeInsets.only(bottom: 8),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                  side: BorderSide(
                    color: selected
                        ? ParkSpotColors.primary
                        : ParkSpotColors.outlineVariant.withAlpha(80),
                    width: selected ? 2 : 1,
                  ),
                ),
                child: InkWell(
                  borderRadius: BorderRadius.circular(16),
                  onTap: () => ref
                      .read(lotDetailProvider(widget.lotId).notifier)
                      .selectLevel(level.id),
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                level.name,
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 14.5,
                                ),
                              ),
                            ),
                            Text(
                              '${level.spotsFree} / ${level.capacity} free',
                              style: TextStyle(
                                fontWeight: FontWeight.w800,
                                fontSize: 13,
                                color: color,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        ClipRRect(
                          borderRadius: BorderRadius.circular(999),
                          child: LinearProgressIndicator(
                            value: level.freeRatio,
                            minHeight: 7,
                            backgroundColor:
                                ParkSpotColors.surfaceContainerHigh,
                            valueColor: AlwaysStoppedAnimation<Color>(color),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              );
            }),
          ],

          // 3. Individual Bays Picker (when configured for this lot)
          if (state.visibleBays.isNotEmpty) ...[
            const SizedBox(height: 16),
            const _SectionHeader(
              title: 'Select a Bay (Optional)',
              subtitle: 'Live bay grid synced from sensors & bookings',
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: state.visibleBays.map((bay) {
                final selected = bay.id == state.selectedBayId;
                final available = bay.isSelectable;
                final bg = selected
                    ? ParkSpotColors.primary
                    : !available
                        ? ParkSpotColors.surfaceContainerHighest
                        : bay.isEv
                            ? ParkSpotColors.primaryFixed
                            : ParkSpotColors.secondaryContainer.withAlpha(75);
                final fg = selected
                    ? Colors.white
                    : !available
                        ? ParkSpotColors.outline
                        : bay.isEv
                            ? ParkSpotColors.primary
                            : ParkSpotColors.secondary;

                return InkWell(
                  borderRadius: BorderRadius.circular(12),
                  onTap: available
                      ? () => ref
                          .read(lotDetailProvider(widget.lotId).notifier)
                          .selectBay(selected ? null : bay.id)
                      : null,
                  child: Container(
                    width: 82,
                    padding: const EdgeInsets.symmetric(
                      vertical: 10,
                      horizontal: 8,
                    ),
                    decoration: BoxDecoration(
                      color: bg,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: selected
                            ? ParkSpotColors.primary
                            : fg.withAlpha(110),
                      ),
                    ),
                    child: Column(
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            if (bay.isEv)
                              Padding(
                                padding: const EdgeInsets.only(right: 3),
                                child: Icon(
                                  Icons.bolt_rounded,
                                  size: 13,
                                  color: fg,
                                ),
                              ),
                            Text(
                              bay.label,
                              style: TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w800,
                                color: fg,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 2),
                        Text(
                          available
                              ? (bay.isEv && bay.evPowerKw != null
                                  ? '${bay.evPowerKw} kW'
                                  : 'Open')
                              : bay.status,
                          style: TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w600,
                            color: fg,
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              }).toList(),
            ),
          ],

          // 4. Dual-Currency Pricing
          if (lot.prices.isNotEmpty) ...[
            const SizedBox(height: 18),
            const _SectionHeader(
              title: 'Rates (NGN & Espees)',
              subtitle: 'Choose NGN (Paystack) or Espees (ESP) at checkout',
            ),
            const SizedBox(height: 8),
            Row(
              children: lot.prices.map((p) {
                return Expanded(
                  child: Card(
                    margin: const EdgeInsets.only(right: 8),
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            p.plan.toUpperCase(),
                            style: const TextStyle(
                              fontSize: 10.5,
                              fontWeight: FontWeight.w800,
                              color: ParkSpotColors.outline,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            p.format(currency),
                            style: const TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w800,
                              color: ParkSpotColors.primary,
                            ),
                          ),
                          Text(
                            currency == 'NGN'
                                ? p.format('ESP')
                                : p.format('NGN'),
                            style: const TextStyle(
                              fontSize: 11.5,
                              color: ParkSpotColors.onSurfaceVariant,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                );
              }).toList(),
            ),
          ],

          // 5. Crowd Availability Reports
          const SizedBox(height: 18),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Community Signal',
                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    state.crowdSignal.total > 0
                        ? 'Last ${state.crowdSignal.windowMinutes}m: ${state.crowdSignal.spotsAvailable} open, ${state.crowdSignal.foundSpot} found spot, ${state.crowdSignal.lotFull} full.'
                        : 'At this lot right now? Share a quick update for other drivers.',
                    style: const TextStyle(
                      fontSize: 12.5,
                      color: ParkSpotColors.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      ActionChip(
                        avatar: const Icon(Icons.check_circle_outline, size: 16),
                        label: const Text('Found Spot'),
                        onPressed: _submittingReport
                            ? null
                            : () => _submitReport('found_spot', 'Found Spot'),
                      ),
                      ActionChip(
                        avatar: const Icon(Icons.local_parking_rounded, size: 16),
                        label: const Text('Spots Open'),
                        onPressed: _submittingReport
                            ? null
                            : () => _submitReport(
                                  'spots_available',
                                  'Spots Open',
                                ),
                      ),
                      ActionChip(
                        avatar: const Icon(Icons.block_rounded, size: 16),
                        label: const Text('Lot Full'),
                        onPressed: _submittingReport
                            ? null
                            : () => _submitReport('lot_full', 'Lot Full'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),

          // 6. Driver Reviews
          const SizedBox(height: 18),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'Reviews (${state.reviews.length})',
                style: const TextStyle(
                  fontSize: 16.5,
                  fontWeight: FontWeight.w800,
                ),
              ),
              TextButton.icon(
                onPressed: () => _openReviewDialog(existing: myReview),
                icon: Icon(
                  myReview != null ? Icons.edit_outlined : Icons.rate_review_outlined,
                  size: 17,
                ),
                label: Text(myReview != null ? 'Edit mine' : 'Write review'),
              ),
            ],
          ),
          if (state.reviews.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 12),
              child: Text(
                'No driver reviews yet. Be the first to review this parking lot.',
                style: TextStyle(
                  fontSize: 13,
                  color: ParkSpotColors.onSurfaceVariant,
                ),
              ),
            )
          else
            ...state.reviews.map((rev) {
              final isMine = auth.user?.id == rev.userId;
              return Card(
                margin: const EdgeInsets.only(bottom: 8),
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Text(
                            rev.authorName?.isNotEmpty == true
                                ? rev.authorName!
                                : 'ParkSpot Driver',
                            style: const TextStyle(
                              fontWeight: FontWeight.w700,
                              fontSize: 13.5,
                            ),
                          ),
                          const Spacer(),
                          Row(
                            children: List.generate(
                              5,
                              (i) => Icon(
                                i < rev.rating
                                    ? Icons.star_rounded
                                    : Icons.star_outline_rounded,
                                size: 15,
                                color: ParkSpotColors.amber,
                              ),
                            ),
                          ),
                          if (isMine)
                            IconButton(
                              visualDensity: VisualDensity.compact,
                              icon: const Icon(
                                Icons.delete_outline_rounded,
                                size: 18,
                                color: ParkSpotColors.error,
                              ),
                              onPressed: () async {
                                await ref
                                    .read(lotDetailProvider(widget.lotId).notifier)
                                    .deleteReview(rev.id);
                              },
                            ),
                        ],
                      ),
                      if (rev.comment != null && rev.comment!.isNotEmpty) ...[
                        const SizedBox(height: 6),
                        Text(
                          rev.comment!,
                          style: const TextStyle(
                            fontSize: 13,
                            color: ParkSpotColors.onSurfaceVariant,
                            height: 1.4,
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              );
            }),
        ],
      ),
    );
  }
}

class _SectionHeader extends StatelessWidget {
  final String title;
  final String subtitle;
  const _SectionHeader({required this.title, required this.subtitle});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: const TextStyle(
            fontSize: 16.5,
            fontWeight: FontWeight.w800,
            color: ParkSpotColors.onSurface,
          ),
        ),
        Text(
          subtitle,
          style: const TextStyle(
            fontSize: 12.5,
            color: ParkSpotColors.onSurfaceVariant,
          ),
        ),
      ],
    );
  }
}
