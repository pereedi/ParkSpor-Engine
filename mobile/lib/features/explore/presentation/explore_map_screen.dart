import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/config/app_config.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/widgets/availability_badge.dart';
import '../../../core/widgets/currency_toggle.dart';
import '../../auth/providers/auth_provider.dart';
import '../data/explore_repository.dart';
import '../data/lot_models.dart';
import '../providers/explore_provider.dart';
import 'location_picker_sheet.dart';

class ExploreMapScreen extends ConsumerStatefulWidget {
  const ExploreMapScreen({super.key});

  @override
  ConsumerState<ExploreMapScreen> createState() => _ExploreMapScreenState();
}

class _ExploreMapScreenState extends ConsumerState<ExploreMapScreen> {
  final MapController _mapController = MapController();
  Timer? _boundsDebounce;

  @override
  void dispose() {
    _boundsDebounce?.cancel();
    _mapController.dispose();
    super.dispose();
  }

  String _tileUrl(bool satellite) {
    if (satellite) {
      if (AppConfig.mapboxPublicToken.isNotEmpty) {
        return 'https://api.mapbox.com/styles/v1/mapbox/satellite-streets-v12/tiles/256/{z}/{x}/{y}@2x?access_token=${AppConfig.mapboxPublicToken}';
      }
      return 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
    }
    return 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  }

  Color _statusColor(String status) => switch (status) {
        'available' => ParkSpotColors.secondary,
        'filling_up' => ParkSpotColors.amber,
        _ => ParkSpotColors.error,
      };

  Future<void> _openLocationPicker() async {
    final result = await showModalBottomSheet<LocationPickerResult>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => const LocationPickerSheet(),
    );
    if (result == null || !mounted) return;
    _mapController.move(result.location, 15.0);
    await ref
        .read(exploreProvider.notifier)
        .loadForLocation(result.location, label: result.label);
  }

  Future<void> _recenterOnGps() async {
    final err = await ref.read(exploreProvider.notifier).useCurrentGpsLocation();
    if (!mounted) return;
    if (err != null) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(err)));
    } else {
      final center = ref.read(exploreProvider).center;
      _mapController.move(center, 15.2);
    }
  }

  void _onMapEvent(MapEvent event) {
    if (event is MapEventMoveEnd || event is MapEventFlingAnimationEnd) {
      _boundsDebounce?.cancel();
      _boundsDebounce = Timer(const Duration(milliseconds: 450), () {
        if (!mounted) return;
        final bounds = _mapController.camera.visibleBounds;
        ref.read(exploreProvider.notifier).loadViewportBounds(bounds);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final explore = ref.watch(exploreProvider);
    final currency = ref.watch(authProvider.select((s) => s.currency));
    final mapLots = explore.mergedMapLots;

    return Scaffold(
      body: Stack(
        children: [
          // 1. Live Interactive Aerial / Street Map
          FlutterMap(
            mapController: _mapController,
            options: MapOptions(
              initialCenter: explore.center,
              initialZoom: 14.2,
              onMapEvent: _onMapEvent,
              onTap: (_, __) =>
                  ref.read(exploreProvider.notifier).selectLot(null),
              onLongPress: (_, latLng) async {
                await ref.read(exploreProvider.notifier).loadForLocation(
                      latLng,
                      label:
                          'Dropped pin (${latLng.latitude.toStringAsFixed(4)}, ${latLng.longitude.toStringAsFixed(4)})',
                    );
              },
            ),
            children: [
              TileLayer(
                urlTemplate: _tileUrl(explore.satelliteView),
                userAgentPackageName: 'ng.parkspot.mobile',
                maxZoom: 19,
              ),
              // GeoJSON Parking Lot Polygons
              PolygonLayer(
                polygons: mapLots
                    .where((lot) => lot.areaPolygon.length >= 3)
                    .map((lot) {
                  final color = _statusColor(lot.availabilityStatus);
                  final selected = lot.id == explore.selectedLotId;
                  return Polygon(
                    points: lot.areaPolygon,
                    color: color.withAlpha(selected ? 115 : 65),
                    borderColor: selected ? Colors.white : color,
                    borderStrokeWidth: selected ? 3 : 2,
                  );
                }).toList(),
              ),
              // Markers: Destination Pin + Parking Lot Price/Status Pins
              MarkerLayer(
                markers: [
                  Marker(
                    point: explore.center,
                    width: 44,
                    height: 44,
                    child: Container(
                      decoration: BoxDecoration(
                        color: ParkSpotColors.primary,
                        shape: BoxShape.circle,
                        border: Border.all(color: Colors.white, width: 3),
                        boxShadow: [
                          BoxShadow(
                            color: Colors.black.withAlpha(70),
                            blurRadius: 8,
                          ),
                        ],
                      ),
                      child: const Icon(
                        Icons.flag_rounded,
                        color: Colors.white,
                        size: 20,
                      ),
                    ),
                  ),
                  ...mapLots.map((lot) {
                    final selected = lot.id == explore.selectedLotId;
                    final color = _statusColor(lot.availabilityStatus);
                    final price = lot.primaryPrice;
                    return Marker(
                      point: lot.entrance,
                      width: 112,
                      height: 40,
                      child: GestureDetector(
                        onTap: () => ref
                            .read(exploreProvider.notifier)
                            .selectLot(lot.id),
                        child: AnimatedScale(
                          scale: selected ? 1.12 : 1.0,
                          duration: const Duration(milliseconds: 160),
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 9,
                              vertical: 5,
                            ),
                            decoration: BoxDecoration(
                              color: selected
                                  ? ParkSpotColors.primary
                                  : Colors.white,
                              borderRadius: BorderRadius.circular(999),
                              border: Border.all(
                                color: selected ? Colors.white : color,
                                width: 2,
                              ),
                              boxShadow: [
                                BoxShadow(
                                  color: Colors.black.withAlpha(55),
                                  blurRadius: 8,
                                  offset: const Offset(0, 3),
                                ),
                              ],
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                Container(
                                  width: 8,
                                  height: 8,
                                  decoration: BoxDecoration(
                                    color: color,
                                    shape: BoxShape.circle,
                                  ),
                                ),
                                const SizedBox(width: 5),
                                Flexible(
                                  child: Text(
                                    price != null
                                        ? price.format(currency)
                                        : '${lot.spotsFree ?? lot.capacity} free',
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 11.5,
                                      fontWeight: FontWeight.w800,
                                      color: selected
                                          ? Colors.white
                                          : ParkSpotColors.onSurface,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    );
                  }),
                ],
              ),
            ],
          ),

          // 2. Floating Top Search Bar + Currency Toggle + Category Filter Chips
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(14, 10, 14, 0),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Material(
                          elevation: 4,
                          shadowColor: Colors.black26,
                          borderRadius: BorderRadius.circular(16),
                          color: Colors.white,
                          child: InkWell(
                            borderRadius: BorderRadius.circular(16),
                            onTap: _openLocationPicker,
                            child: Padding(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 14,
                                vertical: 12,
                              ),
                              child: Row(
                                children: [
                                  const Icon(
                                    Icons.search_rounded,
                                    color: ParkSpotColors.primary,
                                    size: 20,
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: Text(
                                      explore.locationLabel,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 14,
                                        fontWeight: FontWeight.w700,
                                        color: ParkSpotColors.onSurface,
                                      ),
                                    ),
                                  ),
                                  const Icon(
                                    Icons.tune_rounded,
                                    size: 18,
                                    color: ParkSpotColors.outline,
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      const Material(
                        elevation: 4,
                        shadowColor: Colors.black26,
                        borderRadius: BorderRadius.all(Radius.circular(999)),
                        color: Colors.white,
                        child: CurrencyToggle(),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  // Category filter chips
                  SizedBox(
                    height: 36,
                    child: ListView(
                      scrollDirection: Axis.horizontal,
                      children: LotFilterCategory.values.map((cat) {
                        final active = explore.filter == cat;
                        final label = switch (cat) {
                          LotFilterCategory.all => 'All',
                          LotFilterCategory.ev => 'EV Charging',
                          LotFilterCategory.garage => 'Garage',
                          LotFilterCategory.lot => 'Lot',
                          LotFilterCategory.street => 'Street',
                          LotFilterCategory.driveway => 'Driveway',
                        };
                        return Padding(
                          padding: const EdgeInsets.only(right: 8),
                          child: ChoiceChip(
                            label: Text(label),
                            selected: active,
                            onSelected: (_) => ref
                                .read(exploreProvider.notifier)
                                .setFilter(cat),
                            backgroundColor: Colors.white.withAlpha(240),
                            selectedColor: ParkSpotColors.primary,
                            labelStyle: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: active
                                  ? Colors.white
                                  : ParkSpotColors.onSurface,
                            ),
                            side: BorderSide.none,
                            elevation: 2,
                          ),
                        );
                      }).toList(),
                    ),
                  ),
                ],
              ),
            ),
          ),

          // 3. Map Controls (Aerial/Street toggle + GPS recenter)
          Positioned(
            right: 14,
            top: 150,
            child: Column(
              children: [
                _MapActionButton(
                  icon: explore.satelliteView
                      ? Icons.layers_rounded
                      : Icons.satellite_alt_rounded,
                  tooltip: explore.satelliteView
                      ? 'Switch to Street Map'
                      : 'Switch to Aerial Satellite',
                  onTap: () =>
                      ref.read(exploreProvider.notifier).toggleSatelliteView(),
                ),
                const SizedBox(height: 10),
                _MapActionButton(
                  icon: Icons.my_location_rounded,
                  loading: explore.locating,
                  tooltip: 'Use current GPS location',
                  onTap: _recenterOnGps,
                ),
              ],
            ),
          ),

          // 4. Selected Lot Quick Preview Card (above bottom sheet)
          if (explore.selectedLot != null)
            Positioned(
              left: 14,
              right: 14,
              bottom: MediaQuery.of(context).size.height * 0.34,
              child: _SelectedLotPreviewCard(
                lot: explore.selectedLot!,
                currency: currency,
                onClose: () =>
                    ref.read(exploreProvider.notifier).selectLot(null),
                onOpenDetail: () =>
                    context.push('/lots/${explore.selectedLot!.id}'),
              ),
            ),

          // 5. Draggable Bottom Sheet (Nearest Lots + Smart Advice + Coverage Notify)
          DraggableScrollableSheet(
            initialChildSize: 0.32,
            minChildSize: 0.16,
            maxChildSize: 0.78,
            builder: (context, scrollController) {
              return Container(
                decoration: BoxDecoration(
                  color: ParkSpotColors.surface,
                  borderRadius:
                      const BorderRadius.vertical(top: Radius.circular(24)),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withAlpha(35),
                      blurRadius: 18,
                      offset: const Offset(0, -4),
                    ),
                  ],
                ),
                child: Column(
                  children: [
                    const SizedBox(height: 10),
                    Container(
                      width: 40,
                      height: 4,
                      decoration: BoxDecoration(
                        color: ParkSpotColors.outlineVariant,
                        borderRadius: BorderRadius.circular(999),
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                      child: Row(
                        children: [
                          Expanded(
                            child: _ModeTabButton(
                              label:
                                  'Nearest (${explore.filteredNearestLots.length})',
                              icon: Icons.near_me_rounded,
                              active: explore.mode == ExploreListMode.nearest,
                              onTap: () => ref
                                  .read(exploreProvider.notifier)
                                  .setMode(ExploreListMode.nearest),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: _ModeTabButton(
                              label: 'Top 3 Advice',
                              icon: Icons.auto_awesome_rounded,
                              active: explore.mode == ExploreListMode.advice,
                              onTap: () => ref
                                  .read(exploreProvider.notifier)
                                  .setMode(ExploreListMode.advice),
                            ),
                          ),
                        ],
                      ),
                    ),
                    Expanded(
                      child: RefreshIndicator(
                        onRefresh: () => ref
                            .read(exploreProvider.notifier)
                            .loadForLocation(explore.center),
                        child: _buildSheetList(
                          context,
                          scrollController,
                          explore,
                          currency,
                        ),
                      ),
                    ),
                  ],
                ),
              );
            },
          ),
        ],
      ),
    );
  }

  Widget _buildSheetList(
    BuildContext context,
    ScrollController controller,
    ExploreState explore,
    String currency,
  ) {
    if (explore.loading && explore.nearestLots.isEmpty) {
      return const Center(child: CircularProgressIndicator());
    }

    final children = <Widget>[];

    if (explore.error != null) {
      children.add(
        Container(
          margin: const EdgeInsets.only(bottom: 12),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: ParkSpotColors.errorContainer,
            borderRadius: BorderRadius.circular(14),
          ),
          child: Row(
            children: [
              const Icon(Icons.wifi_off_rounded, color: ParkSpotColors.error),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  explore.error!,
                  style: const TextStyle(
                    color: ParkSpotColors.error,
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              TextButton(
                onPressed: () => ref
                    .read(exploreProvider.notifier)
                    .loadForLocation(explore.center),
                child: const Text('Retry'),
              ),
            ],
          ),
        ),
      );
    }

    if (explore.coverage != null && !explore.coverage!.covered) {
      children.add(_CoverageNotifyCard(coverage: explore.coverage!));
    }

    if (explore.mode == ExploreListMode.advice) {
      if (explore.adviceLoading) {
        children.add(
          const Padding(
            padding: EdgeInsets.all(24),
            child: Center(child: CircularProgressIndicator()),
          ),
        );
      } else if (explore.advice.isEmpty) {
        children.add(
          const Padding(
            padding: EdgeInsets.all(20),
            child: Text(
              'No parking recommendations found within this radius. Try zooming out or choosing a Lagos / Ogun hub.',
              textAlign: TextAlign.center,
              style: TextStyle(color: ParkSpotColors.onSurfaceVariant),
            ),
          ),
        );
      } else {
        for (final rec in explore.advice) {
          children.add(
            _LotListCard(
              lot: rec.lot,
              currency: currency,
              rankBadge: '#${rec.rank} Pick',
              reasonText: rec.reason,
              onTap: () => context.push('/lots/${rec.lot.id}'),
            ),
          );
        }
      }
    } else {
      final lots = explore.filteredNearestLots;
      if (lots.isEmpty && explore.error == null) {
        children.add(
          const Padding(
            padding: EdgeInsets.all(20),
            child: Text(
              'No active parking lots match this filter near your selected location.',
              textAlign: TextAlign.center,
              style: TextStyle(color: ParkSpotColors.onSurfaceVariant),
            ),
          ),
        );
      } else {
        for (final lot in lots) {
          children.add(
            _LotListCard(
              lot: lot,
              currency: currency,
              onTap: () => context.push('/lots/${lot.id}'),
            ),
          );
        }
      }
    }

    return ListView(
      controller: controller,
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 28),
      children: children,
    );
  }
}

class _MapActionButton extends StatelessWidget {
  final IconData icon;
  final String tooltip;
  final VoidCallback onTap;
  final bool loading;

  const _MapActionButton({
    required this.icon,
    required this.tooltip,
    required this.onTap,
    this.loading = false,
  });

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: Material(
        elevation: 4,
        shadowColor: Colors.black26,
        shape: const CircleBorder(),
        color: Colors.white,
        child: InkWell(
          customBorder: const CircleBorder(),
          onTap: loading ? null : onTap,
          child: SizedBox(
            width: 44,
            height: 44,
            child: Center(
              child: loading
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : Icon(icon, color: ParkSpotColors.primary, size: 22),
            ),
          ),
        ),
      ),
    );
  }
}

class _ModeTabButton extends StatelessWidget {
  final String label;
  final IconData icon;
  final bool active;
  final VoidCallback onTap;

  const _ModeTabButton({
    required this.label,
    required this.icon,
    required this.active,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 12),
        decoration: BoxDecoration(
          color: active
              ? ParkSpotColors.primary
              : ParkSpotColors.surfaceContainerLow,
          borderRadius: BorderRadius.circular(14),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              icon,
              size: 16,
              color: active ? Colors.white : ParkSpotColors.primary,
            ),
            const SizedBox(width: 6),
            Flexible(
              child: Text(
                label,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  color: active ? Colors.white : ParkSpotColors.onSurface,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SelectedLotPreviewCard extends StatelessWidget {
  final LotSummary lot;
  final String currency;
  final VoidCallback onClose;
  final VoidCallback onOpenDetail;

  const _SelectedLotPreviewCard({
    required this.lot,
    required this.currency,
    required this.onClose,
    required this.onOpenDetail,
  });

  @override
  Widget build(BuildContext context) {
    final price = lot.primaryPrice;
    return Material(
      elevation: 8,
      shadowColor: Colors.black38,
      borderRadius: BorderRadius.circular(18),
      color: Colors.white,
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(
                    children: [
                      AvailabilityBadge(
                        status: lot.availabilityStatus,
                        spotsFree: lot.spotsFree,
                      ),
                      const SizedBox(width: 8),
                      Text(
                        lot.type.toUpperCase(),
                        style: const TextStyle(
                          fontSize: 10.5,
                          fontWeight: FontWeight.w800,
                          color: ParkSpotColors.outline,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    lot.name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 15.5,
                      fontWeight: FontWeight.w800,
                      color: ParkSpotColors.onSurface,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    '${lot.distanceLabel()}${price != null ? '  •  ${price.format(currency)}${price.shortPlanSuffix}' : ''}',
                    style: const TextStyle(
                      fontSize: 12.5,
                      color: ParkSpotColors.onSurfaceVariant,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 10),
            Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                IconButton(
                  visualDensity: VisualDensity.compact,
                  onPressed: onClose,
                  icon: const Icon(Icons.close_rounded, size: 18),
                ),
                ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    minimumSize: const Size(76, 36),
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                  ),
                  onPressed: onOpenDetail,
                  child: const Text('View', style: TextStyle(fontSize: 12.5)),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _LotListCard extends StatelessWidget {
  final LotSummary lot;
  final String currency;
  final String? rankBadge;
  final String? reasonText;
  final VoidCallback onTap;

  const _LotListCard({
    required this.lot,
    required this.currency,
    this.rankBadge,
    this.reasonText,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final price = lot.primaryPrice;
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  if (rankBadge != null) ...[
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: ParkSpotColors.primary,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        rankBadge!,
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w800,
                          color: Colors.white,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                  ],
                  AvailabilityBadge(
                    status: lot.availabilityStatus,
                    spotsFree: lot.spotsFree,
                  ),
                  const Spacer(),
                  if (price != null)
                    Text(
                      '${price.format(currency)}${price.shortPlanSuffix}',
                      style: const TextStyle(
                        fontSize: 14.5,
                        fontWeight: FontWeight.w800,
                        color: ParkSpotColors.primary,
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 8),
              Text(
                lot.name,
                style: const TextStyle(
                  fontSize: 15.5,
                  fontWeight: FontWeight.w800,
                  color: ParkSpotColors.onSurface,
                ),
              ),
              const SizedBox(height: 3),
              Text(
                lot.address.isNotEmpty ? '${lot.address}, ${lot.city}' : lot.city,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 12.5,
                  color: ParkSpotColors.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  const Icon(
                    Icons.directions_walk_rounded,
                    size: 15,
                    color: ParkSpotColors.primaryContainer,
                  ),
                  const SizedBox(width: 4),
                  Text(
                    lot.distanceLabel(),
                    style: const TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w600,
                      color: ParkSpotColors.onSurface,
                    ),
                  ),
                  const Spacer(),
                  if (lot.hasEvCharging)
                    const Padding(
                      padding: EdgeInsets.only(right: 6),
                      child: Icon(
                        Icons.ev_station_rounded,
                        size: 16,
                        color: ParkSpotColors.secondary,
                      ),
                    ),
                  Text(
                    lot.type.toUpperCase(),
                    style: const TextStyle(
                      fontSize: 10.5,
                      fontWeight: FontWeight.w700,
                      color: ParkSpotColors.outline,
                    ),
                  ),
                ],
              ),
              if (reasonText != null && reasonText!.isNotEmpty) ...[
                const SizedBox(height: 8),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 7,
                  ),
                  decoration: BoxDecoration(
                    color: ParkSpotColors.surfaceContainerLow,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Text(
                    reasonText!,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: ParkSpotColors.primaryContainer,
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _CoverageNotifyCard extends ConsumerStatefulWidget {
  final CoverageInfo coverage;
  const _CoverageNotifyCard({required this.coverage});

  @override
  ConsumerState<_CoverageNotifyCard> createState() =>
      _CoverageNotifyCardState();
}

class _CoverageNotifyCardState extends ConsumerState<_CoverageNotifyCard> {
  final _emailController = TextEditingController();
  final _cityController = TextEditingController();
  bool _submitting = false;
  bool _submitted = false;

  @override
  void initState() {
    super.initState();
    final email = ref.read(authProvider).user?.email;
    if (email != null) _emailController.text = email;
  }

  @override
  void dispose() {
    _emailController.dispose();
    _cityController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_emailController.text.trim().isEmpty ||
        _cityController.text.trim().isEmpty) {
      return;
    }
    setState(() => _submitting = true);
    try {
      await ref.read(exploreRepositoryProvider).notifyCoverage(
            emailOrUser: _emailController.text.trim(),
            city: _cityController.text.trim(),
          );
      if (mounted) setState(() => _submitted = true);
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.message)));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: ParkSpotColors.amberBg,
        borderRadius: BorderRadius.circular(16),
      ),
      child: _submitted
          ? const Row(
              children: [
                Icon(Icons.check_circle, color: ParkSpotColors.secondary),
                SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Got it! We will notify you when ParkSpot launches in this area.',
                    style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
                  ),
                ),
              ],
            )
          : Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'ParkSpot is expanding here soon',
                  style: TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 14,
                    color: ParkSpotColors.onSurface,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  widget.coverage.nearestCoveredCity != null
                      ? 'No active lots in this exact area yet. Nearest covered city: ${widget.coverage.nearestCoveredCity}.'
                      : 'No active lots in this exact area yet. Leave your email to be notified.',
                  style: const TextStyle(fontSize: 12.5),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _emailController,
                  decoration: const InputDecoration(
                    hintText: 'Your email address',
                    isDense: true,
                  ),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: _cityController,
                  decoration: const InputDecoration(
                    hintText: 'City / Area name',
                    isDense: true,
                  ),
                ),
                const SizedBox(height: 10),
                ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    minimumSize: const Size(double.infinity, 42),
                  ),
                  onPressed: _submitting ? null : _submit,
                  child: Text(_submitting ? 'Saving...' : 'Notify me'),
                ),
              ],
            ),
    );
  }
}
