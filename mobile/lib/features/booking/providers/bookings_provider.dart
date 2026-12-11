import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/storage/token_storage.dart';
import '../../auth/providers/auth_provider.dart';
import '../data/booking_models.dart';
import '../data/booking_repository.dart';

class BookingsState {
  final List<BookingItem> bookings;
  final bool loading;
  final String? error;

  const BookingsState({
    this.bookings = const [],
    this.loading = false,
    this.error,
  });

  List<BookingItem> get activeBookings =>
      bookings.where((b) => b.isActive).toList();

  List<BookingItem> get pastBookings =>
      bookings.where((b) => !b.isActive).toList();

  BookingItem? get primaryConfirmedPass {
    for (final b in bookings) {
      if (b.status == 'confirmed') return b;
    }
    return null;
  }

  BookingsState copyWith({
    List<BookingItem>? bookings,
    bool? loading,
    String? error,
    bool clearError = false,
  }) {
    return BookingsState(
      bookings: bookings ?? this.bookings,
      loading: loading ?? this.loading,
      error: clearError ? null : (error ?? this.error),
    );
  }
}

final bookingsProvider =
    StateNotifierProvider<BookingsNotifier, BookingsState>((ref) {
  final repo = ref.watch(bookingRepositoryProvider);
  final storage = ref.watch(tokenStorageProvider);
  final isAuth = ref.watch(authProvider.select((s) => s.isAuthenticated));
  return BookingsNotifier(repo, storage, isAuth);
});

class BookingsNotifier extends StateNotifier<BookingsState> {
  final BookingRepository _repo;
  final TokenStorage _storage;
  final bool _isAuth;

  BookingsNotifier(this._repo, this._storage, this._isAuth)
      : super(const BookingsState()) {
    if (_isAuth) {
      refresh();
    }
  }

  Future<void> refresh() async {
    if (!_isAuth) {
      state = const BookingsState();
      return;
    }
    state = state.copyWith(loading: true, clearError: true);
    try {
      final list = await _repo.getMyBookings();
      state = state.copyWith(bookings: list, loading: false);
    } on ApiException catch (e) {
      state = state.copyWith(loading: false, error: e.message);
    } catch (_) {
      state = state.copyWith(
        loading: false,
        error: 'Unable to load bookings.',
      );
    }
  }

  Future<PaymentInitResult> createAndInitiatePayment({
    required String lotId,
    String? levelId,
    String? bayId,
    String? vehicleId,
    required DateTime startsAt,
    required DateTime endsAt,
    int spotsCount = 1,
    required String currency,
  }) async {
    final booking = await _repo.createBooking(
      lotId: lotId,
      levelId: levelId,
      bayId: bayId,
      vehicleId: vehicleId,
      startsAt: startsAt,
      endsAt: endsAt,
      spotsCount: spotsCount,
      currency: currency,
    );
    final payment = await _repo.initiatePayment(
      bookingId: booking.id,
      currency: currency,
    );
    await _storage.savePendingPaymentId(payment.paymentId);
    await refresh();
    return payment;
  }

  Future<PaymentInitResult> resumePayment({
    required String bookingId,
    required String currency,
  }) async {
    final payment = await _repo.initiatePayment(
      bookingId: bookingId,
      currency: currency,
    );
    await _storage.savePendingPaymentId(payment.paymentId);
    return payment;
  }

  Future<PaymentInitResult> extendBooking({
    required String bookingId,
    required int extraHours,
    required String currency,
  }) async {
    final payment = await _repo.extendBooking(
      bookingId: bookingId,
      extraHours: extraHours,
      currency: currency,
    );
    await _storage.savePendingPaymentId(payment.paymentId);
    return payment;
  }

  Future<void> cancelBooking(String bookingId) async {
    await _repo.cancelBooking(bookingId);
    await refresh();
  }

  Future<void> completeBooking(String bookingId) async {
    await _repo.completeBooking(bookingId);
    await refresh();
  }
}
