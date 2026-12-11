import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../core/config/app_config.dart';
import '../../../core/network/api_exception.dart';
import '../data/lot_detail_models.dart';
import '../data/lot_detail_repository.dart';

class LotDetailState {
  final LotDetail? detail;
  final List<LotLevel> levels;
  final List<LotBay> bays;
  final CrowdSignal crowdSignal;
  final List<ReviewItem> reviews;
  final String? selectedLevelId;
  final String? selectedBayId;
  final bool realtimeConnected;
  final bool loading;
  final String? error;

  const LotDetailState({
    this.detail,
    this.levels = const [],
    this.bays = const [],
    this.crowdSignal = const CrowdSignal(),
    this.reviews = const [],
    this.selectedLevelId,
    this.selectedBayId,
    this.realtimeConnected = false,
    this.loading = true,
    this.error,
  });

  List<LotBay> get visibleBays {
    if (selectedLevelId == null) return bays;
    final byLevel = bays.where((b) => b.levelId == selectedLevelId).toList();
    return byLevel.isNotEmpty ? byLevel : bays;
  }

  LotDetailState copyWith({
    LotDetail? detail,
    List<LotLevel>? levels,
    List<LotBay>? bays,
    CrowdSignal? crowdSignal,
    List<ReviewItem>? reviews,
    String? selectedLevelId,
    bool clearSelectedLevel = false,
    String? selectedBayId,
    bool clearSelectedBay = false,
    bool? realtimeConnected,
    bool? loading,
    String? error,
    bool clearError = false,
  }) {
    return LotDetailState(
      detail: detail ?? this.detail,
      levels: levels ?? this.levels,
      bays: bays ?? this.bays,
      crowdSignal: crowdSignal ?? this.crowdSignal,
      reviews: reviews ?? this.reviews,
      selectedLevelId: clearSelectedLevel
          ? null
          : (selectedLevelId ?? this.selectedLevelId),
      selectedBayId:
          clearSelectedBay ? null : (selectedBayId ?? this.selectedBayId),
      realtimeConnected: realtimeConnected ?? this.realtimeConnected,
      loading: loading ?? this.loading,
      error: clearError ? null : (error ?? this.error),
    );
  }
}

final lotDetailProvider = StateNotifierProvider.autoDispose
    .family<LotDetailNotifier, LotDetailState, String>((ref, lotId) {
  return LotDetailNotifier(ref.watch(lotDetailRepositoryProvider), lotId);
});

class LotDetailNotifier extends StateNotifier<LotDetailState> {
  final LotDetailRepository _repo;
  final String _lotId;
  RealtimeChannel? _channel;

  LotDetailNotifier(this._repo, this._lotId) : super(const LotDetailState()) {
    loadAll();
    _subscribeRealtime();
  }

  Future<void> loadAll() async {
    state = state.copyWith(loading: true, clearError: true);
    try {
      final results = await Future.wait([
        _repo.getLotDetail(_lotId),
        _repo.getLotLevels(_lotId),
        _repo.getLotBays(_lotId),
        _repo.getReviews(_lotId),
      ]);

      final detail = results[0] as LotDetail;
      final (levels, signal) = results[1] as (List<LotLevel>, CrowdSignal);
      final bays = results[2] as List<LotBay>;
      final reviews = results[3] as List<ReviewItem>;

      final effectiveLevels = levels.isNotEmpty ? levels : detail.levels;

      state = state.copyWith(
        detail: detail,
        levels: effectiveLevels,
        crowdSignal: signal,
        bays: bays,
        reviews: reviews,
        selectedLevelId: state.selectedLevelId ??
            (effectiveLevels.isNotEmpty ? effectiveLevels.first.id : null),
        loading: false,
      );
    } on ApiException catch (e) {
      state = state.copyWith(loading: false, error: e.message);
    } catch (_) {
      state = state.copyWith(
        loading: false,
        error: 'Unable to load parking lot details.',
      );
    }
  }

  Future<void> refreshLiveOccupancy() async {
    try {
      final results = await Future.wait([
        _repo.getLotLevels(_lotId),
        _repo.getLotBays(_lotId),
      ]);
      final (levels, signal) = results[0] as (List<LotLevel>, CrowdSignal);
      final bays = results[1] as List<LotBay>;
      if (!mounted) return;
      state = state.copyWith(
        levels: levels,
        crowdSignal: signal,
        bays: bays,
      );
    } catch (_) {
      // Keep existing snapshot on transient realtime refresh error
    }
  }

  void _subscribeRealtime() {
    if (!AppConfig.hasSupabaseConfig) return;
    try {
      final client = Supabase.instance.client;
      _channel = client
          .channel('lot-live-$_lotId')
          .onPostgresChanges(
            event: PostgresChangeEvent.all,
            schema: 'public',
            table: 'lot_levels',
            filter: PostgresChangeFilter(
              type: PostgresChangeFilterType.eq,
              column: 'lot_id',
              value: _lotId,
            ),
            callback: (_) => refreshLiveOccupancy(),
          )
          .onPostgresChanges(
            event: PostgresChangeEvent.all,
            schema: 'public',
            table: 'lot_bays',
            filter: PostgresChangeFilter(
              type: PostgresChangeFilterType.eq,
              column: 'lot_id',
              value: _lotId,
            ),
            callback: (_) => refreshLiveOccupancy(),
          )
          .subscribe((status, [error]) {
        if (!mounted) return;
        state = state.copyWith(
          realtimeConnected: status == RealtimeSubscribeStatus.subscribed,
        );
      });
    } catch (_) {
      // Supabase not initialized (e.g. unit tests)
    }
  }

  void selectLevel(String? levelId) {
    state = state.copyWith(
      selectedLevelId: levelId,
      clearSelectedLevel: levelId == null,
      clearSelectedBay: true,
    );
  }

  void selectBay(String? bayId) {
    state = state.copyWith(
      selectedBayId: bayId,
      clearSelectedBay: bayId == null,
    );
  }

  Future<void> submitReport(String type) async {
    await _repo.submitAvailabilityReport(lotId: _lotId, type: type);
    await refreshLiveOccupancy();
  }

  Future<void> saveReview({
    String? existingReviewId,
    required int rating,
    String? comment,
  }) async {
    if (existingReviewId != null) {
      await _repo.updateReview(
        reviewId: existingReviewId,
        rating: rating,
        comment: comment,
      );
    } else {
      await _repo.createReview(
        lotId: _lotId,
        rating: rating,
        comment: comment,
      );
    }
    await loadAll();
  }

  Future<void> deleteReview(String reviewId) async {
    await _repo.deleteReview(reviewId);
    await loadAll();
  }

  @override
  void dispose() {
    if (_channel != null) {
      try {
        Supabase.instance.client.removeChannel(_channel!);
      } catch (_) {}
    }
    super.dispose();
  }
}
