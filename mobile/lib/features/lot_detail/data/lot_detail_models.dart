import '../../explore/data/lot_models.dart';

class LotLevel {
  final String id;
  final String name;
  final int capacity;
  final int spotsFree;
  final String availabilityStatus;
  final String? updatedAt;

  const LotLevel({
    required this.id,
    required this.name,
    required this.capacity,
    required this.spotsFree,
    required this.availabilityStatus,
    this.updatedAt,
  });

  double get freeRatio => capacity > 0 ? (spotsFree / capacity).clamp(0, 1) : 0;

  factory LotLevel.fromJson(Map<String, dynamic> json) {
    return LotLevel(
      id: json['id'] as String,
      name: (json['name'] as String?) ?? 'Level',
      capacity: (json['capacity'] as num?)?.toInt() ?? 0,
      spotsFree: (json['spotsFree'] as num?)?.toInt() ?? 0,
      availabilityStatus:
          (json['availabilityStatus'] as String?) ?? 'available',
      updatedAt: json['updatedAt'] as String?,
    );
  }
}

class LotBay {
  final String id;
  final String lotId;
  final String? levelId;
  final String? levelName;
  final String label;
  final bool isEv;
  final int? evPowerKw;
  final String status; // available | occupied | reserved | maintenance

  const LotBay({
    required this.id,
    required this.lotId,
    this.levelId,
    this.levelName,
    required this.label,
    required this.isEv,
    this.evPowerKw,
    required this.status,
  });

  bool get isSelectable => status == 'available';

  factory LotBay.fromJson(Map<String, dynamic> json) {
    return LotBay(
      id: json['id'] as String,
      lotId: (json['lotId'] as String?) ?? '',
      levelId: json['levelId'] as String?,
      levelName: json['levelName'] as String?,
      label: (json['label'] as String?) ?? '',
      isEv: (json['isEv'] as bool?) ?? false,
      evPowerKw: (json['evPowerKw'] as num?)?.toInt(),
      status: (json['status'] as String?) ?? 'available',
    );
  }
}

class CrowdSignal {
  final int windowMinutes;
  final int foundSpot;
  final int spotsAvailable;
  final int lotFull;
  final String note;

  const CrowdSignal({
    this.windowMinutes = 30,
    this.foundSpot = 0,
    this.spotsAvailable = 0,
    this.lotFull = 0,
    this.note = '',
  });

  int get total => foundSpot + spotsAvailable + lotFull;

  factory CrowdSignal.fromJson(Map<String, dynamic> json) {
    return CrowdSignal(
      windowMinutes: (json['windowMinutes'] as num?)?.toInt() ?? 30,
      foundSpot: (json['foundSpot'] as num?)?.toInt() ?? 0,
      spotsAvailable: (json['spotsAvailable'] as num?)?.toInt() ?? 0,
      lotFull: (json['lotFull'] as num?)?.toInt() ?? 0,
      note: (json['note'] as String?) ?? '',
    );
  }
}

class ReviewItem {
  final String id;
  final String lotId;
  final String userId;
  final String? authorName;
  final int rating;
  final String? comment;
  final String createdAt;

  const ReviewItem({
    required this.id,
    required this.lotId,
    required this.userId,
    this.authorName,
    required this.rating,
    this.comment,
    required this.createdAt,
  });

  factory ReviewItem.fromJson(Map<String, dynamic> json) {
    return ReviewItem(
      id: json['id'] as String,
      lotId: (json['lotId'] as String?) ?? '',
      userId: (json['userId'] as String?) ?? '',
      authorName: json['authorName'] as String?,
      rating: (json['rating'] as num?)?.toInt() ?? 5,
      comment: json['comment'] as String?,
      createdAt: (json['createdAt'] as String?) ?? '',
    );
  }
}

class LotDetail {
  final LotSummary summary;
  final String? openTime;
  final String? closeTime;
  final List<String> photos;
  final List<LotLevel> levels;
  final double espeesPerNgn;
  final double? averageRating;
  final int reviewCount;

  const LotDetail({
    required this.summary,
    this.openTime,
    this.closeTime,
    this.photos = const [],
    this.levels = const [],
    this.espeesPerNgn = 0.001,
    this.averageRating,
    this.reviewCount = 0,
  });

  factory LotDetail.fromJson(Map<String, dynamic> json) {
    final summary = LotSummary.fromJson(json);
    final ratingMap = json['ratingSummary'] is Map
        ? Map<String, dynamic>.from(json['ratingSummary'] as Map)
        : const <String, dynamic>{};

    return LotDetail(
      summary: summary,
      openTime: json['openTime'] as String?,
      closeTime: json['closeTime'] as String?,
      photos: ((json['photos'] as List?) ?? [])
          .map((e) => e.toString())
          .where((s) => s.isNotEmpty)
          .toList(),
      levels: ((json['levels'] as List?) ?? [])
          .map((e) => LotLevel.fromJson(Map<String, dynamic>.from(e as Map)))
          .toList(),
      espeesPerNgn: (json['espeesPerNgn'] as num?)?.toDouble() ?? 0.001,
      averageRating: (ratingMap['averageRating'] as num?)?.toDouble(),
      reviewCount: (ratingMap['reviewCount'] as num?)?.toInt() ?? 0,
    );
  }
}
