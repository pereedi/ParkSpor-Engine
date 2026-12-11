import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_exception.dart';
import '../../auth/providers/auth_provider.dart';
import '../data/vehicle_models.dart';
import '../data/vehicles_repository.dart';

class VehiclesState {
  final List<VehicleItem> vehicles;
  final bool loading;
  final String? error;

  const VehiclesState({
    this.vehicles = const [],
    this.loading = false,
    this.error,
  });

  VehicleItem? get defaultVehicle {
    if (vehicles.isEmpty) return null;
    for (final v in vehicles) {
      if (v.isDefault) return v;
    }
    return vehicles.first;
  }

  VehiclesState copyWith({
    List<VehicleItem>? vehicles,
    bool? loading,
    String? error,
    bool clearError = false,
  }) {
    return VehiclesState(
      vehicles: vehicles ?? this.vehicles,
      loading: loading ?? this.loading,
      error: clearError ? null : (error ?? this.error),
    );
  }
}

final vehiclesProvider =
    StateNotifierProvider<VehiclesNotifier, VehiclesState>((ref) {
  final repo = ref.watch(vehiclesRepositoryProvider);
  final isAuth = ref.watch(authProvider.select((s) => s.isAuthenticated));
  return VehiclesNotifier(repo, isAuth);
});

class VehiclesNotifier extends StateNotifier<VehiclesState> {
  final VehiclesRepository _repo;
  final bool _isAuth;

  VehiclesNotifier(this._repo, this._isAuth) : super(const VehiclesState()) {
    if (_isAuth) refresh();
  }

  Future<void> refresh() async {
    if (!_isAuth) {
      state = const VehiclesState();
      return;
    }
    state = state.copyWith(loading: true, clearError: true);
    try {
      final list = await _repo.listVehicles();
      state = state.copyWith(vehicles: list, loading: false);
    } on ApiException catch (e) {
      state = state.copyWith(loading: false, error: e.message);
    } catch (_) {
      state = state.copyWith(loading: false, error: 'Unable to load vehicles.');
    }
  }

  Future<void> addVehicle({
    required String nickname,
    required String plateNumber,
    required String vehicleType,
    bool isDefault = false,
  }) async {
    await _repo.createVehicle(
      nickname: nickname,
      plateNumber: plateNumber,
      vehicleType: vehicleType,
      isDefault: isDefault,
    );
    await refresh();
  }

  Future<void> setDefault(String id) async {
    await _repo.updateVehicle(id, isDefault: true);
    await refresh();
  }

  Future<void> deleteVehicle(String id) async {
    await _repo.deleteVehicle(id);
    await refresh();
  }
}
