import { GeoCoordinates } from '../database/database.types';

export const ROUTING_PROVIDER = Symbol('ROUTING_PROVIDER');
export const MAX_ROUTED_CANDIDATES = 5;

export interface WalkingRouteResult {
  distanceMeters: number;
  durationSeconds: number;
  isApproximate: boolean;
  provider: string;
}

export interface WalkStepItem {
  instruction: string;
  detail: string;
  distanceMeters: number;
  durationSeconds: number;
  maneuver: string;
}

export interface WalkingDirectionsResult extends WalkingRouteResult {
  polyline: GeoCoordinates[];
  steps: WalkStepItem[];
}

export interface RoutingProvider {
  readonly name: string;
  getWalkingRoute(
    origin: GeoCoordinates,
    destination: GeoCoordinates,
  ): Promise<WalkingRouteResult>;
  getWalkingDirections?(
    origin: GeoCoordinates,
    destination: GeoCoordinates,
  ): Promise<WalkingDirectionsResult>;
}

/**
 * Computes Haversine straight-line distance in meters when PostGIS distance isn't pre-supplied.
 */
export function haversineDistanceMeters(
  a: GeoCoordinates,
  b: GeoCoordinates,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusMeters = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * earthRadiusMeters * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Fallback walking estimate from straight-line distance:
 * Uses a 1.30 urban street detour factor and 1.33 m/s (~4.8 km/h) walking speed.
 * Always marks `isApproximate: true`.
 */
export function estimateApproximateWalkingRoute(
  straightLineMeters: number,
): WalkingRouteResult {
  const safeStraightLine = Math.max(0, straightLineMeters);
  const estimatedWalkMeters = Math.round(safeStraightLine * 1.3);
  const estimatedDurationSeconds = Math.round(estimatedWalkMeters / 1.33);

  return {
    distanceMeters: estimatedWalkMeters,
    durationSeconds: estimatedDurationSeconds,
    isApproximate: true,
    provider: 'straight_line_fallback',
  };
}

export function estimateApproximateWalkingDirections(
  origin: GeoCoordinates,
  destination: GeoCoordinates,
  originLabel = 'Parking Entrance',
  destinationLabel = 'Destination',
): WalkingDirectionsResult {
  const straightMeters = haversineDistanceMeters(origin, destination);
  const summary = estimateApproximateWalkingRoute(straightMeters);
  return {
    ...summary,
    polyline: [origin, destination],
    steps: [
      {
        instruction: `Head toward ${destinationLabel}`,
        detail: `Approximate straight-line path from ${originLabel} (${summary.distanceMeters} m).`,
        distanceMeters: summary.distanceMeters,
        durationSeconds: summary.durationSeconds,
        maneuver: 'depart',
      },
      {
        instruction: `Arrive at ${destinationLabel}`,
        detail: 'You have reached your destination.',
        distanceMeters: 0,
        durationSeconds: 0,
        maneuver: 'arrive',
      },
    ],
  };
}
