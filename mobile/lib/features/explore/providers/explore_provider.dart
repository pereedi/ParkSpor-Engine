import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';
import '../../../core/network/api_exception.dart';
import '../../auth/providers/auth_provider.dart';
import '../data/explore_repository.dart';
import '../data/lot_models.dart';

enum LotFilterCategory { all, ev, garage, lot, street, driveway }

enum ExploreListMode { nearest, advice }

class ExploreState {
  static const defaultLagos = LatLng(6.4281, 3.4219);

  final LatLng center;
  final String locationLabel;
  final bool satelliteView;
  final LotFilterCategory filter;
  final ExploreListMode mode;
  final int radiusMeters;
  final List<LotSummary> nearestLots;
  final List<LotSummary> viewportLots;
  final List<AdviceRecommendation> advice;
  final CoverageInfo? coverage;
  final List<SavedPlace> savedPlaces;
  final String? selectedLotId;
  final bool loading;
  final bool adviceLoading;
  final bool locating;
  final String? error;

  const ExploreState({
    this.center = defaultLagos,
    this.locationLabel = 'Victoria Island, Lagos',
    this.satelliteView = true,
    this.filter = LotFilterCategory.all,
    this.mode = ExploreListMode.nearest,
    this.radiusMeters = 5000,
    this.nearestLots = const [],
    this.viewportLots = const [],
    this.advice = const [],
    this.coverage,
    this.savedPlaces = const [],
    this.selectedLotId,
    this.loading = false,
    this.adviceLoading = false,
    this.locating = false,
    this.error,
  });

  List<LotSummary> get mergedMapLots {
    final map = <String, LotSummary>{};
    for (final l in viewportLots) {
      map[l.id] = l;
    }
    for (final l in nearestLots) {
      map[l.id] = l;
    }
    return _applyFilter(map.values.toList());
  }

  List<LotSummary> get filteredNearestLots => _applyFilter(nearestLots);

  LotSummary? get selectedLot {
    if (selectedLotId == null) return null;
    for (final l in mergedMapLots) {
      if (l.id == selectedLotId) return l;
    }
    return null;
  }

  List<LotSummary> _applyFilter(List<LotSummary> source) {
    if (filter == LotFilterCategory.all) return source;
    return source.where((lot) {
      return switch (filter) {
        LotFilterCategory.all => true,
        LotFilterCategory.ev => lot.hasEvCharging,
        LotFilterCategory.garage => lot.type == 'garage',
        LotFilterCategory.lot => lot.type == 'lot',
        LotFilterCategory.street => lot.type == 'street',
        LotFilterCategory.driveway => lot.type == 'driveway',
      };
    }).toList();
  }

  ExploreState copyWith({
    LatLng? center,
    String? locationLabel,
    bool? satelliteView,
    LotFilterCategory? filter,
    ExploreListMode? mode,
    int? radiusMeters,
    List<LotSummary>? nearestLots,
    List<LotSummary>? viewportLots,
    List<AdviceRecommendation>? advice,
    CoverageInfo? coverage,
    List<SavedPlace>? savedPlaces,
    String? selectedLotId,
    bool clearSelectedLot = false,
    bool? loading,
    bool? adviceLoading,
    bool? locating,
    String? error,
    bool clearError = false,
  }) {
    return ExploreState(
      center: center ?? this.center,
      locationLabel: locationLabel ?? this.locationLabel,
      satelliteView: satelliteView ?? this.satelliteView,
      filter: filter ?? this.filter,
      mode: mode ?? this.mode,
      radiusMeters: radiusMeters ?? this.radiusMeters,
      nearestLots: nearestLots ?? this.nearestLots,
      viewportLots: viewportLots ?? this.viewportLots,
      advice: advice ?? this.advice,
      coverage: coverage ?? this.coverage,
      savedPlaces: savedPlaces ?? this.savedPlaces,
      selectedLotId:
          clearSelectedLot ? null : (selectedLotId ?? this.selectedLotId),
      loading: loading ?? this.loading,
      adviceLoading: adviceLoading ?? this.adviceLoading,
      locating: locating ?? this.locating,
      error: clearError ? null : (error ?? this.error),
    );
  }
}

final exploreProvider =
    StateNotifierProvider<ExploreNotifier, ExploreState>((ref) {
  final repo = ref.watch(exploreRepositoryProvider);
  final isAuth = ref.watch(authProvider.select((s) => s.isAuthenticated));
  return ExploreNotifier(repo, isAuth);
});

class ExploreNotifier extends StateNotifier<ExploreState> {
  final ExploreRepository _repo;
  final bool _isAuthenticated;

  ExploreNotifier(this._repo, this._isAuthenticated)
      : super(const ExploreState()) {
    loadForLocation(state.center, label: state.locationLabel);
    if (_isAuthenticated) {
      refreshSavedPlaces();
    }
  }

  Future<void> loadForLocation(LatLng target, {String? label}) async {
    state = state.copyWith(
      center: target,
      locationLabel: label ?? state.locationLabel,
      loading: true,
      clearError: true,
      clearSelectedLot: true,
    );

    try {
      final results = await Future.wait([
        _repo.getNearestLots(
          lat: target.latitude,
          lng: target.longitude,
          radius: state.radiusMeters,
        ),
        _repo.checkCoverage(
          lat: target.latitude,
          lng: target.longitude,
        ),
      ]);

      state = state.copyWith(
        nearestLots: results[0] as List<LotSummary>,
        coverage: results[1] as CoverageInfo,
        loading: false,
      );

      if (state.mode == ExploreListMode.advice) {
        await loadAdvice();
      }
    } on ApiException catch (e) {
      state = state.copyWith(loading: false, error: e.message);
    } catch (_) {
      state = state.copyWith(
        loading: false,
        error: 'Unable to reach ParkSpot API. Check your connection.',
      );
    }
  }

  Future<void> loadViewportBounds(LatLngBounds bounds) async {
    try {
      final lots = await _repo.getLotsInBounds(
        north: bounds.north,
        south: bounds.south,
        east: bounds.east,
        west: bounds.west,
      );
      state = state.copyWith(viewportLots: lots);
    } catch (_) {
      // Viewport refresh is best-effort while panning
    }
  }

  Future<void> loadAdvice() async {
    state = state.copyWith(adviceLoading: true);
    try {
      final recs = await _repo.getAdvice(
        lat: state.center.latitude,
        lng: state.center.longitude,
        destLat: state.center.latitude,
        destLng: state.center.longitude,
        radius: state.radiusMeters,
      );
      state = state.copyWith(advice: recs, adviceLoading: false);
    } catch (_) {
      state = state.copyWith(adviceLoading: false);
    }
  }

  Future<void> setMode(ExploreListMode mode) async {
    state = state.copyWith(mode: mode);
    if (mode == ExploreListMode.advice) {
      await loadAdvice();
    }
  }

  void setFilter(LotFilterCategory filter) {
    state = state.copyWith(filter: filter);
  }

  void toggleSatelliteView() {
    state = state.copyWith(satelliteView: !state.satelliteView);
  }

  void selectLot(String? lotId) {
    state = state.copyWith(
      selectedLotId: lotId,
      clearSelectedLot: lotId == null,
    );
  }

  Future<String?> useCurrentGpsLocation() async {
    state = state.copyWith(locating: true, clearError: true);
    try {
      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) {
        state = state.copyWith(locating: false);
        return 'Location services are disabled on this device.';
      }

      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        state = state.copyWith(locating: false);
        return 'Location permission denied. Enable it in Settings or search an address.';
      }

      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 10),
        ),
      );
      state = state.copyWith(locating: false);
      await loadForLocation(
        LatLng(pos.latitude, pos.longitude),
        label: 'Current GPS Location',
      );
      return null;
    } catch (_) {
      state = state.copyWith(locating: false);
      return 'Could not get GPS fix. Try searching a landmark instead.';
    }
  }

  Future<void> refreshSavedPlaces() async {
    if (!_isAuthenticated) return;
    try {
      final places = await _repo.getSavedPlaces();
      state = state.copyWith(savedPlaces: places);
    } catch (_) {
      // Non-blocking
    }
  }

  Future<void> saveCurrentLocation(String label) async {
    final created = await _repo.createSavedPlace(
      label: label,
      lat: state.center.latitude,
      lng: state.center.longitude,
    );
    state = state.copyWith(savedPlaces: [created, ...state.savedPlaces]);
  }

  Future<void> deleteSavedPlace(String id) async {
    await _repo.deleteSavedPlace(id);
    state = state.copyWith(
      savedPlaces: state.savedPlaces.where((p) => p.id != id).toList(),
    );
  }
}
