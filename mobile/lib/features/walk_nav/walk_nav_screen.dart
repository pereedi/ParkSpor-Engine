import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/theme/app_colors.dart';
import '../booking/data/booking_models.dart';
import '../booking/data/booking_repository.dart';
import '../booking/providers/bookings_provider.dart';
import '../explore/providers/explore_provider.dart';

class WalkNavScreen extends ConsumerStatefulWidget {
  const WalkNavScreen({super.key});

  @override
  ConsumerState<WalkNavScreen> createState() => _WalkNavScreenState();
}

class _WalkNavScreenState extends ConsumerState<WalkNavScreen> {
  bool _reverse = false; // false = Lot -> Destination, true = Find My Car
  bool _loading = false;
  WalkRouteData? _route;
  String? _error;
  String? _lastLotId;

  Future<void> _loadRoute(String lotId, {bool? reverseOverride}) async {
    final dest = ref.read(exploreProvider).center;
    final rev = reverseOverride ?? _reverse;
    setState(() {
      _loading = true;
      _error = null;
      _lastLotId = lotId;
    });
    try {
      final data = await ref.read(bookingRepositoryProvider).getWalkRoute(
            lotId: lotId,
            destLat: dest.latitude,
            destLng: dest.longitude,
            reverse: rev,
          );
      if (!mounted) return;
      setState(() {
        _route = data;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'Unable to calculate walking route right now.';
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final bookings = ref.watch(bookingsProvider);
    final explore = ref.watch(exploreProvider);
    final activePass = bookings.primaryConfirmedPass;
    final fallbackLot =
        explore.selectedLot ?? (explore.nearestLots.isNotEmpty ? explore.nearestLots.first : null);
    final targetLotId = activePass?.lotId ?? fallbackLot?.id;

    if (targetLotId != null && targetLotId != _lastLotId && !_loading) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _loadRoute(targetLotId);
      });
    }

    if (targetLotId == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Walk Navigation')),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(28),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(
                  Icons.directions_walk_rounded,
                  size: 56,
                  color: ParkSpotColors.primary,
                ),
                const SizedBox(height: 14),
                const Text(
                  'No parking lot selected yet',
                  style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 8),
                const Text(
                  'Select or reserve a parking lot on the Explore map to get door-to-door walking directions.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: ParkSpotColors.onSurfaceVariant),
                ),
                const SizedBox(height: 18),
                ElevatedButton(
                  onPressed: () => context.go('/explore'),
                  child: const Text('Explore Map'),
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
        title: Text(_reverse ? 'Find My Car' : 'Walk to Destination'),
        actions: [
          IconButton(
            tooltip: 'Refresh route',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () => _loadRoute(targetLotId),
          ),
        ],
      ),
      body: Column(
        children: [
          // Toggle bar: Walk to Destination vs Find My Car
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 10),
            child: Row(
              children: [
                Expanded(
                  child: ChoiceChip(
                    label: const Center(child: Text('To Destination')),
                    selected: !_reverse,
                    onSelected: (_) {
                      setState(() => _reverse = false);
                      _loadRoute(targetLotId, reverseOverride: false);
                    },
                    selectedColor: ParkSpotColors.primary,
                    labelStyle: TextStyle(
                      fontWeight: FontWeight.w700,
                      color: !_reverse ? Colors.white : ParkSpotColors.onSurface,
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: ChoiceChip(
                    label: const Center(child: Text('Find My Car')),
                    selected: _reverse,
                    onSelected: (_) {
                      setState(() => _reverse = true);
                      _loadRoute(targetLotId, reverseOverride: true);
                    },
                    selectedColor: ParkSpotColors.primary,
                    labelStyle: TextStyle(
                      fontWeight: FontWeight.w700,
                      color: _reverse ? Colors.white : ParkSpotColors.onSurface,
                    ),
                  ),
                ),
              ],
            ),
          ),

          // Map with walking polyline
          SizedBox(
            height: 245,
            child: _route == null
                ? const Center(child: CircularProgressIndicator())
                : FlutterMap(
                    options: MapOptions(
                      initialCenter: _route!.origin,
                      initialZoom: 15.2,
                    ),
                    children: [
                      TileLayer(
                        urlTemplate:
                            'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                        userAgentPackageName: 'ng.parkspot.mobile',
                      ),
                      if (_route!.polyline.length >= 2)
                        PolylineLayer(
                          polylines: [
                            Polyline(
                              points: _route!.polyline,
                              color: ParkSpotColors.primaryContainer,
                              strokeWidth: 5,
                            ),
                          ],
                        ),
                      MarkerLayer(
                        markers: [
                          Marker(
                            point: _route!.origin,
                            width: 38,
                            height: 38,
                            child: const CircleAvatar(
                              backgroundColor: ParkSpotColors.secondary,
                              child: Icon(
                                Icons.directions_walk_rounded,
                                color: Colors.white,
                                size: 20,
                              ),
                            ),
                          ),
                          Marker(
                            point: _route!.destination,
                            width: 38,
                            height: 38,
                            child: const CircleAvatar(
                              backgroundColor: ParkSpotColors.primary,
                              child: Icon(
                                Icons.flag_rounded,
                                color: Colors.white,
                                size: 20,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
          ),

          // Summary & Turn-by-Turn Steps
          Expanded(
            child: _loading && _route == null
                ? const Center(child: CircularProgressIndicator())
                : _error != null
                    ? Center(
                        child: Text(
                          _error!,
                          style: const TextStyle(color: ParkSpotColors.error),
                        ),
                      )
                    : _route == null
                        ? const SizedBox.shrink()
                        : ListView(
                            padding: const EdgeInsets.all(16),
                            children: [
                              Card(
                                child: Padding(
                                  padding: const EdgeInsets.all(14),
                                  child: Row(
                                    children: [
                                      const CircleAvatar(
                                        backgroundColor:
                                            ParkSpotColors.primaryFixed,
                                        child: Icon(
                                          Icons.directions_walk_rounded,
                                          color: ParkSpotColors.primary,
                                        ),
                                      ),
                                      const SizedBox(width: 12),
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: [
                                            Text(
                                              '${_route!.minutes} min walk  •  ${_route!.distanceMeters} m',
                                              style: const TextStyle(
                                                fontSize: 16,
                                                fontWeight: FontWeight.w800,
                                              ),
                                            ),
                                            Text(
                                              _route!.isApproximate
                                                  ? 'Approximate straight-line guidance (${_route!.lotName})'
                                                  : 'Walking route via ${_route!.provider} (${_route!.lotName})',
                                              style: const TextStyle(
                                                fontSize: 12,
                                                color: ParkSpotColors
                                                    .onSurfaceVariant,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                              const SizedBox(height: 10),
                              ..._route!.steps.asMap().entries.map((entry) {
                                final idx = entry.key + 1;
                                final step = entry.value;
                                return Card(
                                  margin: const EdgeInsets.only(bottom: 8),
                                  child: ListTile(
                                    leading: CircleAvatar(
                                      radius: 15,
                                      backgroundColor:
                                          ParkSpotColors.surfaceContainer,
                                      child: Text(
                                        '$idx',
                                        style: const TextStyle(
                                          fontSize: 12,
                                          fontWeight: FontWeight.w800,
                                          color: ParkSpotColors.primary,
                                        ),
                                      ),
                                    ),
                                    title: Text(
                                      step.instruction,
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w700,
                                        fontSize: 14,
                                      ),
                                    ),
                                    subtitle: Text(
                                      '${step.distanceMeters} m',
                                      style: const TextStyle(fontSize: 12),
                                    ),
                                  ),
                                );
                              }),
                            ],
                          ),
          ),
        ],
      ),
    );
  }
}
