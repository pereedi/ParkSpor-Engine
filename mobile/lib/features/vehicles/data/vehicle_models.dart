class VehicleItem {
  final String id;
  final String nickname;
  final String plateNumber;
  final String vehicleType; // sedan | suv | ev | motorcycle | van
  final bool isDefault;

  const VehicleItem({
    required this.id,
    required this.nickname,
    required this.plateNumber,
    required this.vehicleType,
    required this.isDefault,
  });

  factory VehicleItem.fromJson(Map<String, dynamic> json) {
    return VehicleItem(
      id: json['id'] as String,
      nickname: (json['nickname'] as String?) ?? 'My Car',
      plateNumber: (json['plateNumber'] as String?) ?? '',
      vehicleType: (json['vehicleType'] as String?) ?? 'sedan',
      isDefault: (json['isDefault'] as bool?) ?? false,
    );
  }
}
