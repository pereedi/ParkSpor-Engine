export enum UserRole {
  Driver = 'driver',
  Owner = 'owner',
  Admin = 'admin',
}

export enum CurrencyCode {
  NGN = 'NGN',
  ESP = 'ESP',
}

export enum IdentityProvider {
  Email = 'email',
  Google = 'google',
  KingsChat = 'kingschat',
}

export enum LotType {
  Lot = 'lot',
  Garage = 'garage',
  Street = 'street',
  Driveway = 'driveway',
}

export enum VehicleType {
  Ev = 'ev',
  Sedan = 'sedan',
  Suv = 'suv',
  Motorcycle = 'motorcycle',
  Van = 'van',
}

export enum BayStatus {
  Available = 'available',
  Occupied = 'occupied',
  Reserved = 'reserved',
}

export enum PaymentPurpose {
  Booking = 'booking',
  Extension = 'extension',
}

export enum LotStatus {
  Pending = 'pending',
  Active = 'active',
  Rejected = 'rejected',
}

export enum PricePlan {
  Hourly = 'hourly',
  Daily = 'daily',
  Monthly = 'monthly',
}

export enum BookingStatus {
  PendingPayment = 'pending_payment',
  Confirmed = 'confirmed',
  Cancelled = 'cancelled',
  Expired = 'expired',
  Completed = 'completed',
}

export enum PaymentProviderName {
  Paystack = 'paystack',
  Espees = 'espees',
}

export enum PaymentStatus {
  Pending = 'pending',
  Success = 'success',
  Failed = 'failed',
}

export enum AvailabilityReportType {
  FoundSpot = 'found_spot',
  SpotsAvailable = 'spots_available',
  LotFull = 'lot_full',
}

export enum AvailabilityBadge {
  Available = 'available',
  FillingUp = 'filling_up',
  Full = 'full',
}

export interface GeoCoordinates {
  lat: number;
  lng: number;
}

export interface ProfileRow {
  id: string;
  display_name: string | null;
  phone: string | null;
  role: UserRole;
  preferred_currency: CurrencyCode;
  created_at: string;
  updated_at: string;
}

export interface IdentityRow {
  id: string;
  user_id: string;
  provider: IdentityProvider;
  provider_user_id: string;
  email: string | null;
  created_at: string;
}

export interface ParkingLotRow {
  id: string;
  owner_id: string | null;
  name: string;
  type: LotType;
  entrance_lng: number;
  entrance_lat: number;
  area_geojson?: Record<string, unknown> | null;
  capacity: number;
  spots_free: number | null;
  address: string;
  city: string;
  state: string | null;
  country_code: string;
  timezone: string;
  open_time: string | null;
  close_time: string | null;
  features: Record<string, unknown>;
  photos: string[];
  api_key_hash?: string | null;
  status: LotStatus;
  source: string;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LotLevelRow {
  id: string;
  lot_id: string;
  name: string;
  capacity: number;
  spots_free: number;
  updated_at: string;
}

export interface LotPriceRow {
  id: string;
  lot_id: string;
  plan: PricePlan;
  amount_ngn: string;
  espees_amount: string | null;
  created_at: string;
  updated_at: string;
}

export interface AppSettingRow {
  key: string;
  value: string;
  updated_at: string;
}

export interface BookingRow {
  id: string;
  user_id: string;
  lot_id: string;
  level_id: string | null;
  vehicle_id?: string | null;
  bay_id?: string | null;
  spots_count: number;
  currency: CurrencyCode;
  starts_at: string;
  ends_at: string;
  status: BookingStatus;
  qr_token: string | null;
  hold_expires_at: string | null;
  total_ngn: string;
  total_espees: string;
  created_at: string;
  updated_at: string;
}

export interface PaymentRow {
  id: string;
  booking_id: string;
  user_id: string;
  provider: PaymentProviderName;
  currency: CurrencyCode;
  amount: string;
  status: PaymentStatus;
  purpose?: PaymentPurpose;
  metadata?: Record<string, unknown>;
  provider_reference: string;
  raw_payload: Record<string, unknown>;
  reconciliation_flag: string | null;
  created_at: string;
  confirmed_at: string | null;
}

export interface VehicleRow {
  id: string;
  user_id: string;
  nickname: string;
  plate_number: string;
  vehicle_type: VehicleType;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface LotBayRow {
  id: string;
  lot_id: string;
  level_id: string | null;
  label: string;
  is_ev: boolean;
  ev_power_kw: number | null;
  status: BayStatus;
  updated_at: string;
}

export interface ReviewRow {
  id: string;
  lot_id: string;
  user_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  updated_at: string;
}

export interface AvailabilityReportRow {
  id: string;
  lot_id: string;
  user_id: string;
  type: AvailabilityReportType;
  created_at: string;
}

export interface CoverageRequestRow {
  id: string;
  email_or_user: string;
  city: string;
  country_code: string;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
}

export interface SavedPlaceRow {
  id: string;
  user_id: string;
  label: string;
  lng: number;
  lat: number;
  created_at: string;
}
