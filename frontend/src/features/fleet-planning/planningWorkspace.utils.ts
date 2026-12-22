import type { LngLatTuple } from '@/components/map/map.types';
import type {
  RoutingFetchResult,
  SimulatedStrategy,
  SimulationStatus,
} from '@/types/optimization.types';
import type { StaticTruckPlacement } from './visualization/StaticTruckLayer';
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
 * Builds stationary 3D truck coordinates anchored strictly to real WGS84 endpoints
 * (NO interpolated fake GPS motion along routes).
 */
export function buildStationaryTruckPlacements(
  origin: LngLatTuple | null,
  destination: LngLatTuple | null,
  includeDestinationTruck: boolean,
): StaticTruckPlacement[] {
  const placements: StaticTruckPlacement[] = [];
  const heading =
    origin && destination ? computeBearingDeg(origin, destination) : 78;

  if (origin) {
    placements.push({
      id: 'truck-origin',
      coordinates: origin,
      headingDeg: heading,
    });
  }

  if (includeDestinationTruck && destination) {
    // Slightly offset west of destination gantry crane so both 3D assets read cleanly
    placements.push({
      id: 'truck-destination',
      coordinates: [destination[0] - 0.018, destination[1] - 0.004],
      headingDeg: heading,
    });
  }

  return placements;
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
