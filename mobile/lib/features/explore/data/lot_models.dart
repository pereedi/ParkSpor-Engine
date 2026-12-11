import 'package:intl/intl.dart';
import 'package:latlong2/latlong.dart';

class LotPrice {
  final String plan; // hourly | daily | monthly
  final double amountNgn;
  final double amountEspees;
  final bool isEspeesOverride;

  const LotPrice({
    required this.plan,
    required this.amountNgn,
    required this.amountEspees,
    required this.isEspeesOverride,
  });

  factory LotPrice.fromJson(Map<String, dynamic> json) {
    return LotPrice(
      plan: (json['plan'] as String?) ?? 'hourly',
      amountNgn: (json['amountNgn'] as num?)?.toDouble() ?? 0,
      amountEspees: (json['amountEspees'] as num?)?.toDouble() ?? 0,
      isEspeesOverride: (json['isEspeesOverride'] as bool?) ?? false,
    );
  }

  String format(String currency) {
    if (currency == 'ESP') {
      return '${amountEspees.toStringAsFixed(2)} ESP';
    }
    final fmt = NumberFormat('#,##0', 'en_NG');
    return '₦${fmt.format(amountNgn.round())}';
  }

  String get shortPlanSuffix => switch (plan) {
        'hourly' => '/hr',
        'daily' => '/day',
        'monthly' => '/mo',
        _ => '',
      };
}

class WalkingMetrics {
  final int distanceMeters;
  final int durationSeconds;
  final bool isApproximate;
  final String provider;

  const WalkingMetrics({
    required this.distanceMeters,
    required this.durationSeconds,
    required this.isApproximate,
    required this.provider,
  });

  factory WalkingMetrics.fromJson(Map<String, dynamic> json) {
    return WalkingMetrics(
      distanceMeters: (json['distanceMeters'] as num?)?.round() ?? 0,
      durationSeconds: (json['durationSeconds'] as num?)?.round() ?? 0,
      isApproximate: (json['isApproximate'] as bool?) ?? false,
      provider: (json['provider'] as String?) ?? 'straight_line',
    );
  }

  int get minutes => (durationSeconds / 60).ceil().clamp(1, 999);

  String get label {
    final dist = distanceMeters >= 1000
        ? '${(distanceMeters / 1000).toStringAsFixed(1)} km'
        : '$distanceMeters m';
    return '$minutes min walk • $dist${isApproximate ? ' (approx)' : ''}';
  }
}

class LotSummary {
  final String id;
  final String name;
  final String type; // lot | garage | street | driveway
  final LatLng entrance;
  final List<LatLng> areaPolygon;
  final int capacity;
  final int? spotsFree;
  final String availabilityStatus; // available | filling_up | full
  final String address;
  final String city;
  final String countryCode;
  final List<LotPrice> prices;
  final double? straightLineMeters;
  final WalkingMetrics? walking;
  final Map<String, dynamic> features;

  const LotSummary({
    required this.id,
    required this.name,
    required this.type,
    required this.entrance,
    this.areaPolygon = const [],
    required this.capacity,
    this.spotsFree,
    required this.availabilityStatus,
    required this.address,
    required this.city,
    required this.countryCode,
    this.prices = const [],
    this.straightLineMeters,
    this.walking,
    this.features = const {},
  });

  bool get hasEvCharging {
    final ev = features['ev_charging'] ?? features['evCharging'] ?? features['ev'];
    if (ev is bool) return ev;
    if (ev is num) return ev > 0;
    return false;
  }

  LotPrice? get primaryPrice {
    if (prices.isEmpty) return null;
    for (final p in prices) {
      if (p.plan == 'hourly') return p;
    }
    return prices.first;
  }

  String distanceLabel() {
    if (walking != null) return walking!.label;
    if (straightLineMeters != null) {
      final m = straightLineMeters!.round();
      return m >= 1000
          ? '${(m / 1000).toStringAsFixed(1)} km away'
          : '$m m away';
    }
    return city;
  }

  factory LotSummary.fromJson(Map<String, dynamic> json) {
    final entranceMap = json['entrance'] as Map<String, dynamic>? ?? {};
    final lat = (entranceMap['lat'] as num?)?.toDouble() ?? 6.4281;
    final lng = (entranceMap['lng'] as num?)?.toDouble() ?? 3.4219;

    final polygonPoints = <LatLng>[];
    final area = json['areaGeoJson'] as Map<String, dynamic>?;
    if (area != null && area['type'] == 'Polygon') {
      final coords = area['coordinates'] as List?;
      if (coords != null && coords.isNotEmpty && coords.first is List) {
        for (final pt in (coords.first as List)) {
          if (pt is List && pt.length >= 2) {
            final pLng = (pt[0] as num).toDouble();
            final pLat = (pt[1] as num).toDouble();
            polygonPoints.add(LatLng(pLat, pLng));
          }
        }
      }
    }

    return LotSummary(
      id: json['id'] as String,
      name: (json['name'] as String?) ?? 'Parking Lot',
      type: (json['type'] as String?) ?? 'lot',
      entrance: LatLng(lat, lng),
      areaPolygon: polygonPoints,
      capacity: (json['capacity'] as num?)?.toInt() ?? 0,
      spotsFree: (json['spotsFree'] as num?)?.toInt(),
      availabilityStatus:
          (json['availabilityStatus'] as String?) ?? 'available',
      address: (json['address'] as String?) ?? '',
      city: (json['city'] as String?) ?? '',
      countryCode: (json['countryCode'] as String?) ?? 'NG',
      prices: ((json['prices'] as List?) ?? [])
          .map((e) => LotPrice.fromJson(e as Map<String, dynamic>))
          .toList(),
      straightLineMeters: (json['straightLineMeters'] as num?)?.toDouble(),
      walking: json['walking'] is Map<String, dynamic>
          ? WalkingMetrics.fromJson(json['walking'] as Map<String, dynamic>)
          : null,
      features: json['features'] is Map
          ? Map<String, dynamic>.from(json['features'] as Map)
          : const {},
    );
  }
}

class AdviceRecommendation {
  final int rank;
  final double score;
  final String reason;
  final LotSummary lot;

  const AdviceRecommendation({
    required this.rank,
    required this.score,
    required this.reason,
    required this.lot,
  });

  factory AdviceRecommendation.fromJson(Map<String, dynamic> json) {
    return AdviceRecommendation(
      rank: (json['rank'] as num?)?.toInt() ?? 1,
      score: (json['score'] as num?)?.toDouble() ?? 0,
      reason: (json['reason'] as String?) ?? '',
      lot: LotSummary.fromJson(json['lot'] as Map<String, dynamic>),
    );
  }
}

class GeocodeResult {
  final String placeName;
  final double lat;
  final double lng;
  final String? city;
  final String? countryCode;

  const GeocodeResult({
    required this.placeName,
    required this.lat,
    required this.lng,
    this.city,
    this.countryCode,
  });

  factory GeocodeResult.fromJson(Map<String, dynamic> json) {
    return GeocodeResult(
      placeName: (json['placeName'] as String?) ?? '',
      lat: (json['lat'] as num).toDouble(),
      lng: (json['lng'] as num).toDouble(),
      city: json['city'] as String?,
      countryCode: json['countryCode'] as String?,
    );
  }
}

class CoverageInfo {
  final bool covered;
  final int activeLotsWithinRadius;
  final int radiusMeters;
  final double? nearestLotDistanceMeters;
  final String? nearestCoveredCity;
  final String? nearestCountryCode;

  const CoverageInfo({
    required this.covered,
    required this.activeLotsWithinRadius,
    required this.radiusMeters,
    this.nearestLotDistanceMeters,
    this.nearestCoveredCity,
    this.nearestCountryCode,
  });

  factory CoverageInfo.fromJson(Map<String, dynamic> json) {
    return CoverageInfo(
      covered: (json['covered'] as bool?) ?? true,
      activeLotsWithinRadius:
          (json['activeLotsWithinRadius'] as num?)?.toInt() ?? 0,
      radiusMeters: (json['radiusMeters'] as num?)?.toInt() ?? 15000,
      nearestLotDistanceMeters:
          (json['nearestLotDistanceMeters'] as num?)?.toDouble(),
      nearestCoveredCity: json['nearestCoveredCity'] as String?,
      nearestCountryCode: json['nearestCountryCode'] as String?,
    );
  }
}

class SavedPlace {
  final String id;
  final String label;
  final LatLng location;

  const SavedPlace({
    required this.id,
    required this.label,
    required this.location,
  });

  factory SavedPlace.fromJson(Map<String, dynamic> json) {
    final loc = json['location'] as Map<String, dynamic>? ?? {};
    return SavedPlace(
      id: json['id'] as String,
      label: (json['label'] as String?) ?? 'Saved Place',
      location: LatLng(
        (loc['lat'] as num?)?.toDouble() ?? 6.4281,
        (loc['lng'] as num?)?.toDouble() ?? 3.4219,
      ),
    );
  }
}
