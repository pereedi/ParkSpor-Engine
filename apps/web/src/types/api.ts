export type UserRole = 'driver' | 'owner' | 'admin';
export type CurrencyCode = 'NGN' | 'ESP';
export type LotType = 'lot' | 'garage' | 'street';
export type LotStatus = 'pending' | 'active' | 'rejected';
export type AvailabilityStatus = 'available' | 'filling_up' | 'full';
export type PricePlan = 'hourly' | 'daily' | 'monthly';
export type BookingStatus =
  | 'pending_payment'
  | 'confirmed'
  | 'cancelled'
  | 'expired'
  | 'completed';
export type PaymentProviderName = 'paystack' | 'espees';
export type PaymentStatus = 'pending' | 'success' | 'failed';
export type AvailabilityReportType = 'found_spot' | 'spots_available' | 'lot_full';

export interface ApiErrorEnvelope {
  statusCode: number;
  error: string;
  message: string | string[];
  path: string;
  timestamp: string;
  requestId?: string;
}

export interface UserProfile {
  id: string;
  email: string | null;
  displayName: string | null;
  phone: string | null;
  role: UserRole;
  preferredCurrency: CurrencyCode;
}

export interface LinkedIdentity {
  provider: 'email' | 'google' | 'kingschat';
  providerUserId: string;
  email: string | null;
  createdAt: string;
}

export interface AuthSessionResponse {
  accessToken: string | null;
  refreshToken: string | null;
  expiresIn: number | null;
  tokenType: string;
  user: UserProfile;
}

export interface AuthProvidersResponse {
  email: { enabled: boolean; status: 'active' };
  google: { enabled: boolean; status: 'active' };
  kingschat: {
    enabled: boolean;
    status: 'active' | 'coming_soon';
    message?: string;
  };
}

export interface MeResponse {
  profile: UserProfile;
  identities: LinkedIdentity[];
}

export interface LotPrice {
  plan: PricePlan;
  amountNgn: number;
  amountEspees: number;
  isEspeesOverride: boolean;
}

export interface WalkingMetrics {
  distanceMeters: number;
  durationSeconds: number;
  isApproximate: boolean;
  provider: string;
}

export interface LotSummary {
  id: string;
  name: string;
  type: LotType;
  entrance: { lat: number; lng: number };
  areaGeoJson?: {
    type: 'Polygon';
    coordinates: number[][][];
  } | null;
  capacity: number;
  spotsFree: number | null;
  availabilityStatus: AvailabilityStatus;
  address: string;
  city: string;
  countryCode: string;
  prices: LotPrice[];
  straightLineMeters?: number;
  walking?: WalkingMetrics;
}

export interface LotLevel {
  id: string;
  name: string;
  capacity: number;
  spotsFree: number;
  availabilityStatus: AvailabilityStatus;
  updatedAt: string;
}

export interface LotDetail extends LotSummary {
  state: string | null;
  timezone: string;
  openTime: string | null;
  closeTime: string | null;
  features: Record<string, unknown>;
  photos: string[];
  levels: LotLevel[];
  espeesPerNgn: number;
  ratingSummary: {
    averageRating: number | null;
    reviewCount: number;
  };
}

export interface LotLevelsResponse {
  lotId: string;
  totalCapacity: number;
  totalSpotsFree: number | null;
  availabilityStatus: AvailabilityStatus;
  levels: LotLevel[];
  crowdSignal: {
    windowMinutes: number;
    foundSpot: number;
    spotsAvailable: number;
    lotFull: number;
    note: string;
  };
  realtime: {
    table: string;
    schema: string;
    filter: string;
  };
}

export interface AdviceRecommendation {
  rank: number;
  score: number;
  reason: string;
  lot: LotSummary;
}

export interface GeocodeResultItem {
  placeName: string;
  lat: number;
  lng: number;
  city?: string | null;
  countryCode?: string | null;
}

export interface CoverageResponse {
  covered: boolean;
  activeLotsWithinRadius: number;
  radiusMeters: number;
  nearestLotDistanceMeters: number | null;
  nearestCoveredCity: string | null;
  nearestCountryCode: string | null;
}

export interface Booking {
  id: string;
  userId: string;
  lotId: string;
  lotName?: string;
  lotAddress?: string;
  levelId: string | null;
  levelName?: string | null;
  spotsCount: number;
  currency: CurrencyCode;
  startsAt: string;
  endsAt: string;
  status: BookingStatus;
  qrToken: string | null;
  holdExpiresAt: string | null;
  totalNgn: number;
  totalEspees: number;
  createdAt: string;
}

export interface InitiatePaymentResponse {
  paymentId: string;
  bookingId: string;
  provider: PaymentProviderName;
  currency: CurrencyCode;
  amount: number;
  status: PaymentStatus;
  providerReference: string;
  authorizationUrl: string;
}

export interface PaymentStatusResponse {
  id: string;
  bookingId: string;
  provider: PaymentProviderName;
  currency: CurrencyCode;
  amount: number;
  status: PaymentStatus;
  providerReference: string;
  confirmedAt: string | null;
  createdAt: string;
  bookingStatus: BookingStatus | null;
  qrToken: string | null;
}

export interface ReviewItem {
  id: string;
  lotId: string;
  userId: string;
  authorName: string | null;
  rating: number;
  comment: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SavedPlace {
  id: string;
  userId: string;
  label: string;
  location: { lat: number; lng: number };
  createdAt: string;
}

export interface OwnerStatsResponse {
  occupancy: {
    totalLots: number;
    activeLots: number;
    pendingLots: number;
    totalCapacity: number;
    totalSpotsFree: number;
    occupiedSpots: number;
    occupancyRatePercent: number;
  };
  bookings: {
    total: number;
    confirmed: number;
    completed: number;
    pendingPayment: number;
    cancelled: number;
  };
  earningsByCurrency: Record<string, number>;
  averageStay: {
    minutes: number;
    hours: number;
  };
}
