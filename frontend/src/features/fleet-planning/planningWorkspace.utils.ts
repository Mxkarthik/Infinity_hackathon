import type { LineString, MultiLineString } from 'geojson';
import type { LngLatTuple } from '@/components/map/map.types';
import type {
  RoutingFetchResult,
  SimulatedStrategy,
  SimulationStatus,
} from '@/types/optimization.types';
import type { StaticTruckPlacement } from './visualization/Fleet3DLayer';
import { computeBearingDeg } from './visualization/RouteTrackLayers';

export interface AssistantVisibilityInput {
  simulationStatus: 'idle' | 'loading' | 'success' | 'error';
  responseStatus: SimulationStatus | null;
  isDismissed: boolean;
}

/**
 * Assistant panel opens strictly AFTER a valid successful simulation response.
 * Remains hidden in idle, loading, error, or no_feasible_plan states, or if manually dismissed.
 */
export function isAssistantVisibleForSimulation({
  simulationStatus,
  responseStatus,
  isDismissed,
}: AssistantVisibilityInput): boolean {
  return (
    simulationStatus === 'success' &&
    responseStatus === 'success' &&
    !isDismissed
  );
}

/**
 * Duplicate submission guard preventing overlapping simulation evaluations.
 */
export function shouldBlockDuplicateSimulation(
  simulationStatus: 'idle' | 'loading' | 'success' | 'error',
): boolean {
  return simulationStatus === 'loading';
}

/**
 * Builds EXACTLY ONE stationary 3D origin truck anchored strictly to the real WGS84 origin.
 * Never creates a duplicate destination truck instance on the selected-trip map.
 * (No interpolated fake GPS movement along routes.)
 */
export function buildStationaryTruckPlacements(
  origin: LngLatTuple | null,
  destination: LngLatTuple | null,
): StaticTruckPlacement[] {
  if (!origin) {
    return [];
  }
  const heading = destination ? computeBearingDeg(origin, destination) : 84;
  return [
    {
      id: 'truck-origin',
      coordinates: origin,
      headingDeg: heading,
      targetWidthPx: 80,
    },
  ];
}

/**
 * Extracts flattened [lng, lat] vertices from a GeoJSON LineString or MultiLineString.
 */
export function flattenRouteCoordinates(
  geometry: LineString | MultiLineString,
): LngLatTuple[] {
  if (geometry.type === 'LineString') {
    const out: LngLatTuple[] = [];
    for (const pt of geometry.coordinates) {
      if (Array.isArray(pt) && typeof pt[0] === 'number' && typeof pt[1] === 'number') {
        out.push([pt[0], pt[1]]);
      }
    }
    return out;
  }
  const out: LngLatTuple[] = [];
  for (const line of geometry.coordinates) {
    for (const pt of line) {
      if (Array.isArray(pt) && typeof pt[0] === 'number' && typeof pt[1] === 'number') {
        out.push([pt[0], pt[1]]);
      }
    }
  }
  return out;
}

/**
 * Computes approximate route arc-length midpoint [lng, lat] for anchoring callout labels.
 */
export function computeRouteMidpoint(
  geometry: LineString | MultiLineString,
): LngLatTuple | null {
  const pts = flattenRouteCoordinates(geometry);
  if (pts.length === 0) return null;
  if (pts.length === 1) return pts[0] ?? null;

  let totalLen = 0;
  const cum: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (!a || !b) continue;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    totalLen += Math.hypot(dx, dy);
    cum.push(totalLen);
  }
  const half = totalLen / 2;
  for (let i = 1; i < cum.length; i++) {
    const c = cum[i] ?? 0;
    if (c >= half) {
      const a = pts[i - 1];
      const b = pts[i];
      const prev = cum[i - 1] ?? 0;
      if (!a || !b || c === prev) return a ?? b ?? null;
      const t = (half - prev) / (c - prev);
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
  }
  return pts[Math.floor(pts.length / 2)] ?? null;
}

/**
 * Computes geographic bounding box spanning real route geometry + origin + destination + terminal.
 */
export function computeCorridorBounds(
  origin: LngLatTuple | null,
  destination: LngLatTuple | null,
  routingResult: RoutingFetchResult | null,
  selectedOsrmRouteId: string | null,
): readonly [LngLatTuple, LngLatTuple] | null {
  const points: LngLatTuple[] = [];
  if (origin) {
    points.push([origin[0] - 0.024, origin[1]]);
    points.push(origin);
  }
  if (destination) {
    points.push(destination);
    // Account for terminal footprint & gantry crane boom so the terminal never clips the right edge
    points.push([destination[0] + 0.044, destination[1] + 0.028]);
  }
  if (routingResult?.status === 'available' && routingResult.routes.length > 0) {
    const active =
      routingResult.routes.find((r) => r.routeId === selectedOsrmRouteId) ??
      routingResult.routes[0];
    if (active) {
      points.push(...flattenRouteCoordinates(active.geometry));
    }
  }
  if (points.length === 0) return null;

  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  for (const [lng, lat] of points) {
    if (lng < minLng) minLng = lng;
    if (lat < minLat) minLat = lat;
    if (lng > maxLng) maxLng = lng;
    if (lat > maxLat) maxLat = lat;
  }
  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ];
}

/**
 * Selects real corridor distance strictly from evaluator output or genuine OSRM geometry.
 * Never returns hardcoded reference values.
 */
export function resolveActiveDistanceKm(
  recommendedStrategy: SimulatedStrategy | null,
  routingResult: RoutingFetchResult | null,
  selectedOsrmRouteId: string | null,
): number | null {
  if (recommendedStrategy) {
    return recommendedStrategy.distanceKm;
  }
  if (routingResult?.status === 'available' && routingResult.routes.length > 0) {
    const match =
      routingResult.routes.find((r) => r.routeId === selectedOsrmRouteId) ??
      routingResult.routes[0];
    return match ? match.distanceKm : null;
  }
  return null;
}
