import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:latlong2/latlong.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../auth/providers/auth_provider.dart';
import '../data/explore_repository.dart';
import '../data/lot_models.dart';
import '../providers/explore_provider.dart';

class LocationPickerResult {
  final LatLng location;
  final String label;
  const LocationPickerResult({required this.location, required this.label});
}

class LocationPickerSheet extends ConsumerStatefulWidget {
  const LocationPickerSheet({super.key});

  @override
  ConsumerState<LocationPickerSheet> createState() =>
      _LocationPickerSheetState();
}

class _LocationPickerSheetState extends ConsumerState<LocationPickerSheet> {
  final _searchController = TextEditingController();
  Timer? _debounce;
  bool _searching = false;
  List<GeocodeResult> _results = [];
  String? _searchError;

  static const _quickHubs = [
    ('Victoria Island, Lagos', LatLng(6.4281, 3.4219)),
    ('Ikeja GRA, Lagos', LatLng(6.5833, 3.3500)),
    ('Lekki Phase 1, Lagos', LatLng(6.4474, 3.4723)),
    ('Abeokuta, Ogun State', LatLng(7.1475, 3.3619)),
  ];

  @override
  void dispose() {
    _debounce?.cancel();
    _searchController.dispose();
    super.dispose();
  }

  void _onQueryChanged(String value) {
    _debounce?.cancel();
    final trimmed = value.trim();
    if (trimmed.length < 2) {
      setState(() {
        _results = [];
        _searchError = null;
      });
      return;
    }

    _debounce = Timer(const Duration(milliseconds: 350), () async {
      if (!mounted) return;
      setState(() {
        _searching = true;
        _searchError = null;
      });
      try {
        final items = await ref.read(exploreRepositoryProvider).geocode(trimmed);
        if (!mounted) return;
        setState(() {
          _results = items;
          _searching = false;
        });
      } on ApiException catch (e) {
        if (!mounted) return;
        setState(() {
          _searchError = e.message;
          _searching = false;
        });
      } catch (_) {
        if (!mounted) return;
        setState(() {
          _searchError = 'Search unavailable right now.';
          _searching = false;
        });
      }
    });
  }

  Future<void> _useGps() async {
    final err = await ref.read(exploreProvider.notifier).useCurrentGpsLocation();
    if (!mounted) return;
    if (err != null) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(err)));
    } else {
      final st = ref.read(exploreProvider);
      Navigator.of(context).pop(
        LocationPickerResult(location: st.center, label: st.locationLabel),
      );
    }
  }

  Future<void> _promptSaveCurrent() async {
    final controller = TextEditingController();
    final label = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Save current map location'),
        content: TextField(
          controller: controller,
          autofocus: true,
          decoration: const InputDecoration(
            labelText: 'Label (e.g. Office, Home)',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, controller.text.trim()),
            child: const Text('Save'),
          ),
        ],
      ),
    );
    controller.dispose();
    if (label == null || label.isEmpty) return;
    try {
      await ref.read(exploreProvider.notifier).saveCurrentLocation(label);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Saved "$label" to your places.')),
        );
      }
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.message)),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final explore = ref.watch(exploreProvider);
    final isAuthenticated =
        ref.watch(authProvider.select((s) => s.isAuthenticated));

    return DraggableScrollableSheet(
      initialChildSize: 0.78,
      minChildSize: 0.5,
      maxChildSize: 0.94,
      expand: false,
      builder: (context, scrollController) {
        return Container(
          decoration: const BoxDecoration(
            color: ParkSpotColors.surface,
            borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
          ),
          child: Column(
            children: [
              const SizedBox(height: 10),
              Container(
                width: 42,
                height: 4,
                decoration: BoxDecoration(
                  color: ParkSpotColors.outlineVariant,
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 14, 20, 10),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Text(
                      'Choose destination',
                      style: TextStyle(
                        fontSize: 19,
                        fontWeight: FontWeight.w800,
                        color: ParkSpotColors.onSurface,
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _searchController,
                      onChanged: _onQueryChanged,
                      textInputAction: TextInputAction.search,
                      decoration: InputDecoration(
                        hintText: 'Search address, landmark, or area...',
                        prefixIcon: const Icon(Icons.search_rounded),
                        suffixIcon: _searching
                            ? const Padding(
                                padding: EdgeInsets.all(12),
                                child: SizedBox(
                                  width: 18,
                                  height: 18,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                  ),
                                ),
                              )
                            : _searchController.text.isNotEmpty
                                ? IconButton(
                                    icon: const Icon(Icons.close_rounded),
                                    onPressed: () {
                                      _searchController.clear();
                                      _onQueryChanged('');
                                    },
                                  )
                                : null,
                      ),
                    ),
                    const SizedBox(height: 10),
                    OutlinedButton.icon(
                      onPressed: explore.locating ? null : _useGps,
                      icon: explore.locating
                          ? const SizedBox(
                              width: 16,
                              height: 16,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(Icons.my_location_rounded, size: 18),
                      label: const Text('Use my current GPS location'),
                    ),
                  ],
                ),
              ),
              Expanded(
                child: ListView(
                  controller: scrollController,
                  padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
                  children: [
                    if (_searchError != null)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: Text(
                          _searchError!,
                          style: const TextStyle(
                            color: ParkSpotColors.error,
                            fontSize: 13,
                          ),
                        ),
                      ),
                    if (_results.isNotEmpty) ...[
                      const _SectionTitle('Search Results'),
                      ..._results.map(
                        (item) => ListTile(
                          contentPadding: EdgeInsets.zero,
                          leading: const CircleAvatar(
                            backgroundColor: ParkSpotColors.primaryFixed,
                            child: Icon(
                              Icons.place_rounded,
                              color: ParkSpotColors.primary,
                              size: 18,
                            ),
                          ),
                          title: Text(
                            item.placeName,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontWeight: FontWeight.w600,
                              fontSize: 14,
                            ),
                          ),
                          subtitle: item.city != null
                              ? Text(item.city!)
                              : null,
                          onTap: () => Navigator.of(context).pop(
                            LocationPickerResult(
                              location: LatLng(item.lat, item.lng),
                              label: item.placeName,
                            ),
                          ),
                        ),
                      ),
                      const Divider(height: 24),
                    ],
                    if (isAuthenticated) ...[
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const _SectionTitle('Saved Places'),
                          TextButton.icon(
                            onPressed: _promptSaveCurrent,
                            icon: const Icon(Icons.bookmark_add_outlined, size: 16),
                            label: const Text('Save current'),
                          ),
                        ],
                      ),
                      if (explore.savedPlaces.isEmpty)
                        const Padding(
                          padding: EdgeInsets.only(bottom: 12),
                          child: Text(
                            'No saved places yet. Save your office or frequent stops for one-tap parking search.',
                            style: TextStyle(
                              fontSize: 13,
                              color: ParkSpotColors.onSurfaceVariant,
                            ),
                          ),
                        )
                      else
                        ...explore.savedPlaces.map(
                          (place) => ListTile(
                            contentPadding: EdgeInsets.zero,
                            leading: const CircleAvatar(
                              backgroundColor: ParkSpotColors.surfaceContainer,
                              child: Icon(
                                Icons.bookmark_rounded,
                                color: ParkSpotColors.primary,
                                size: 18,
                              ),
                            ),
                            title: Text(
                              place.label,
                              style: const TextStyle(fontWeight: FontWeight.w700),
                            ),
                            trailing: IconButton(
                              icon: const Icon(
                                Icons.delete_outline_rounded,
                                size: 18,
                                color: ParkSpotColors.outline,
                              ),
                              onPressed: () => ref
                                  .read(exploreProvider.notifier)
                                  .deleteSavedPlace(place.id),
                            ),
                            onTap: () => Navigator.of(context).pop(
                              LocationPickerResult(
                                location: place.location,
                                label: place.label,
                              ),
                            ),
                          ),
                        ),
                      const Divider(height: 24),
                    ],
                    const _SectionTitle('Lagos & Ogun Hubs'),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: _quickHubs.map((hub) {
                        return ActionChip(
                          avatar: const Icon(
                            Icons.location_city_rounded,
                            size: 16,
                            color: ParkSpotColors.primary,
                          ),
                          label: Text(
                            hub.$1,
                            style: const TextStyle(
                              fontWeight: FontWeight.w600,
                              fontSize: 12.5,
                            ),
                          ),
                          onPressed: () => Navigator.of(context).pop(
                            LocationPickerResult(
                              location: hub.$2,
                              label: hub.$1,
                            ),
                          ),
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 16),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: ParkSpotColors.surfaceContainerLow,
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: const Row(
                        children: [
                          Icon(
                            Icons.touch_app_rounded,
                            size: 18,
                            color: ParkSpotColors.primaryContainer,
                          ),
                          SizedBox(width: 10),
                          Expanded(
                            child: Text(
                              'Tip: Long-press anywhere on the aerial map to drop a destination pin.',
                              style: TextStyle(
                                fontSize: 12.5,
                                color: ParkSpotColors.onSurfaceVariant,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}

class _SectionTitle extends StatelessWidget {
  final String text;
  const _SectionTitle(this.text);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Text(
        text.toUpperCase(),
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
