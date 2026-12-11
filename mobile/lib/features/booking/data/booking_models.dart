import 'package:intl/intl.dart';
import 'package:latlong2/latlong.dart';

class BookingItem {
  final String id;
  final String userId;
  final String lotId;
  final String lotName;
  final String lotAddress;
  final String? levelId;
  final String? levelName;
  final String? bayId;
  final String? bayLabel;
  final String? vehicleId;
  final String? vehiclePlate;
  final int spotsCount;
  final String currency;
  final DateTime startsAt;
  final DateTime endsAt;
  final String status; // pending_payment | confirmed | cancelled | expired | completed
  final String? qrToken;
  final DateTime? holdExpiresAt;
  final double totalNgn;
  final double totalEspees;
  final DateTime createdAt;

  const BookingItem({
    required this.id,
    required this.userId,
    required this.lotId,
    required this.lotName,
    required this.lotAddress,
    this.levelId,
    this.levelName,
    this.bayId,
    this.bayLabel,
    this.vehicleId,
    this.vehiclePlate,
    required this.spotsCount,
    required this.currency,
    required this.startsAt,
    required this.endsAt,
    required this.status,
    this.qrToken,
    this.holdExpiresAt,
    required this.totalNgn,
    required this.totalEspees,
    required this.createdAt,
  });

  bool get isActive => status == 'confirmed' || status == 'pending_payment';

  String formattedTotal([String? overrideCurrency]) {
    final c = overrideCurrency ?? currency;
    if (c == 'ESP') {
      return '${totalEspees.toStringAsFixed(2)} ESP';
    }
    final fmt = NumberFormat('#,##0', 'en_NG');
    return '₦${fmt.format(totalNgn.round())}';
  }

  factory BookingItem.fromJson(Map<String, dynamic> json) {
    return BookingItem(
      id: json['id'] as String,
      userId: (json['userId'] as String?) ?? '',
      lotId: (json['lotId'] as String?) ?? '',
      lotName: (json['lotName'] as String?) ?? 'Parking Lot',
      lotAddress: (json['lotAddress'] as String?) ?? '',
      levelId: json['levelId'] as String?,
      levelName: json['levelName'] as String?,
      bayId: json['bayId'] as String?,
      bayLabel: json['bayLabel'] as String?,
      vehicleId: json['vehicleId'] as String?,
      vehiclePlate: json['vehiclePlate'] as String?,
      spotsCount: (json['spotsCount'] as num?)?.toInt() ?? 1,
      currency: (json['currency'] as String?) ?? 'NGN',
      startsAt: DateTime.tryParse((json['startsAt'] as String?) ?? '') ??
          DateTime.now(),
      endsAt: DateTime.tryParse((json['endsAt'] as String?) ?? '') ??
          DateTime.now(),
      status: (json['status'] as String?) ?? 'pending_payment',
      qrToken: json['qrToken'] as String?,
      holdExpiresAt: json['holdExpiresAt'] != null
          ? DateTime.tryParse(json['holdExpiresAt'] as String)
          : null,
      totalNgn: (json['totalNgn'] as num?)?.toDouble() ?? 0,
      totalEspees: (json['totalEspees'] as num?)?.toDouble() ?? 0,
      createdAt: DateTime.tryParse((json['createdAt'] as String?) ?? '') ??
          DateTime.now(),
    );
  }
}

class PaymentInitResult {
  final String paymentId;
  final String bookingId;
  final String provider; // paystack | espees
  final String currency;
  final double amount;
  final String status;
  final String providerReference;
  final String authorizationUrl;

  const PaymentInitResult({
    required this.paymentId,
    required this.bookingId,
    required this.provider,
    required this.currency,
    required this.amount,
    required this.status,
    required this.providerReference,
    required this.authorizationUrl,
  });

  factory PaymentInitResult.fromJson(Map<String, dynamic> json) {
    return PaymentInitResult(
      paymentId: (json['paymentId'] as String?) ?? (json['id'] as String? ?? ''),
      bookingId: (json['bookingId'] as String?) ?? '',
      provider: (json['provider'] as String?) ?? 'paystack',
      currency: (json['currency'] as String?) ?? 'NGN',
      amount: (json['amount'] as num?)?.toDouble() ?? 0,
      status: (json['status'] as String?) ?? 'pending',
      providerReference: (json['providerReference'] as String?) ?? '',
      authorizationUrl: (json['authorizationUrl'] as String?) ?? '',
    );
  }
}

class PaymentStatusResult {
  final String id;
  final String bookingId;
  final String provider;
  final String currency;
  final double amount;
  final String status; // pending | success | failed
  final String providerReference;
  final String? bookingStatus;
  final String? qrToken;

  const PaymentStatusResult({
    required this.id,
    required this.bookingId,
    required this.provider,
    required this.currency,
    required this.amount,
    required this.status,
    required this.providerReference,
    this.bookingStatus,
    this.qrToken,
  });

  factory PaymentStatusResult.fromJson(Map<String, dynamic> json) {
    return PaymentStatusResult(
      id: (json['id'] as String?) ?? '',
      bookingId: (json['bookingId'] as String?) ?? '',
      provider: (json['provider'] as String?) ?? 'paystack',
      currency: (json['currency'] as String?) ?? 'NGN',
      amount: (json['amount'] as num?)?.toDouble() ?? 0,
      status: (json['status'] as String?) ?? 'pending',
      providerReference: (json['providerReference'] as String?) ?? '',
      bookingStatus: json['bookingStatus'] as String?,
      qrToken: json['qrToken'] as String?,
    );
  }
}

class WalkStepItem {
  final String instruction;
  final int distanceMeters;
  final int durationSeconds;
  final String? maneuver;

  const WalkStepItem({
    required this.instruction,
    required this.distanceMeters,
    required this.durationSeconds,
    this.maneuver,
  });

  factory WalkStepItem.fromJson(Map<String, dynamic> json) {
    return WalkStepItem(
      instruction: (json['instruction'] as String?) ?? 'Continue walking',
      distanceMeters: (json['distanceMeters'] as num?)?.round() ?? 0,
      durationSeconds: (json['durationSeconds'] as num?)?.round() ?? 0,
      maneuver: json['maneuver'] as String?,
    );
  }
}

class WalkRouteData {
  final String lotId;
  final String lotName;
  final bool reverse;
  final LatLng origin;
  final LatLng destination;
  final int distanceMeters;
  final int durationSeconds;
  final bool isApproximate;
  final String provider;
  final List<LatLng> polyline;
  final List<WalkStepItem> steps;

  const WalkRouteData({
    required this.lotId,
    required this.lotName,
    required this.reverse,
    required this.origin,
    required this.destination,
    required this.distanceMeters,
    required this.durationSeconds,
    required this.isApproximate,
    required this.provider,
    required this.polyline,
    required this.steps,
  });

  int get minutes => (durationSeconds / 60).ceil().clamp(1, 999);

  factory WalkRouteData.fromJson(Map<String, dynamic> json) {
    LatLng parsePoint(dynamic raw) {
      if (raw is Map) {
        return LatLng(
          (raw['lat'] as num?)?.toDouble() ?? 6.4281,
          (raw['lng'] as num?)?.toDouble() ?? 3.4219,
        );
      }
      return const LatLng(6.4281, 3.4219);
    }

    final rawPoly = (json['polyline'] as List?) ?? [];
    final poly = rawPoly.map(parsePoint).toList();

    final rawSteps = (json['steps'] as List?) ?? [];
    final steps = rawSteps
        .map((e) => WalkStepItem.fromJson(Map<String, dynamic>.from(e as Map)))
        .toList();

    return WalkRouteData(
      lotId: (json['lotId'] as String?) ?? '',
      lotName: (json['lotName'] as String?) ?? 'Parking Lot',
      reverse: (json['reverse'] as bool?) ?? false,
      origin: parsePoint(json['origin']),
      destination: parsePoint(json['destination']),
      distanceMeters: (json['distanceMeters'] as num?)?.round() ?? 0,
      durationSeconds: (json['durationSeconds'] as num?)?.round() ?? 0,
      isApproximate: (json['isApproximate'] as bool?) ?? false,
      provider: (json['provider'] as String?) ?? 'straight_line',
      polyline: poly,
      steps: steps,
    );
  }
}
