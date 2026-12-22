import type { LineString, MultiLineString } from 'geojson';
import { isValidLngLat } from '@/components/map/utils/geojson';
import { envConfig } from '@/config';
import type { GeoCoordinates } from '@/types';
import type {
  RoutingFetchResult,
  RoutingProviderRoute,
} from '@/types/optimization.types';

const ROUTING_TIMEOUT_MS = 10_000;
const routeCache = new Map<string, RoutingFetchResult>();

interface OsrmRoutePayload {
  geometry?: unknown;
  distance?: unknown;
  duration?: unknown;
}

interface OsrmResponsePayload {
  code?: unknown;
  routes?: unknown;
}

function isValidLineGeometry(
  geometry: unknown,
): geometry is LineString | MultiLineString {
  if (typeof geometry !== 'object' || geometry === null) {
    return false;
  }
  const g = geometry as { type?: unknown; coordinates?: unknown };
  if (g.type === 'LineString' && Array.isArray(g.coordinates) && g.coordinates.length >= 2) {
    return g.coordinates.every(
      (pt) =>
        Array.isArray(pt) &&
        pt.length >= 2 &&
        typeof pt[0] === 'number' &&
        typeof pt[1] === 'number' &&
        isValidLngLat(pt[0], pt[1]),
    );
  }
  if (
    g.type === 'MultiLineString' &&
    Array.isArray(g.coordinates) &&
    g.coordinates.length >= 1
  ) {
    return g.coordinates.every(
      (line) =>
        Array.isArray(line) &&
        line.length >= 2 &&
        line.every(
          (pt) =>
            Array.isArray(pt) &&
            pt.length >= 2 &&
            typeof pt[0] === 'number' &&
            typeof pt[1] === 'number' &&
            isValidLngLat(pt[0], pt[1]),
        ),
    );
  }
  return false;
}

function buildCacheKey(origin: GeoCoordinates, destination: GeoCoordinates): string {
  return `${origin.longitude.toFixed(4)},${origin.latitude.toFixed(4)};${destination.longitude.toFixed(4)},${destination.latitude.toFixed(4)}`;
}

/**
 * Fetches road route geometry from the configurable OSRM-compatible endpoint.
 *
 * IMPORTANT:
 * - Best-effort development demonstration service only.
 * - Public "driving" profile is NOT a verified heavy-truck routing profile.
 * - Never fabricates straight-line routes when unavailable.
 * - Supports cancellation, timeout, caching, and strict GeoJSON validation.
 */
export async function fetchRoadRoutes(
  origin: GeoCoordinates,
  destination: GeoCoordinates,
  signal?: AbortSignal,
): Promise<RoutingFetchResult> {
  if (
    !isValidLngLat(origin.longitude, origin.latitude) ||
    !isValidLngLat(destination.longitude, destination.latitude)
  ) {
    return {
      status: 'error',
      routes: [],
      sourceUrl: envConfig.routingBaseUrl,
      message: 'Invalid origin or destination coordinates for routing request.',
      fromCache: false,
    };
  }

  const baseUrl = envConfig.routingBaseUrl.replace(/\/$/, '');
  const path =
    `/route/v1/driving/${origin.longitude},${origin.latitude};` +
    `${destination.longitude},${destination.latitude}` +
    `?overview=full&geometries=geojson&alternatives=true&steps=false`;
  const url = `${baseUrl}${path}`;

  const cacheKey = `${baseUrl}|${buildCacheKey(origin, destination)}`;
  const cached = routeCache.get(cacheKey);
  if (cached) {
    return { ...cached, fromCache: true };
  }

  const timeoutController = new AbortController();
  const timeoutId = globalThis.setTimeout(() => {
    timeoutController.abort();
  }, ROUTING_TIMEOUT_MS);

  const forwardAbort = () => timeoutController.abort();
  signal?.addEventListener('abort', forwardAbort);

  try {
    const response = await fetch(url, {
      method: 'GET',
      signal: timeoutController.signal,
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      return {
        status: 'unavailable',
        routes: [],
        sourceUrl: baseUrl,
        message: `Routing provider returned HTTP ${response.status}. Showing markers without fabricated road lines.`,
        fromCache: false,
      };
    }

    const payload = (await response.json()) as OsrmResponsePayload;
    if (payload.code !== 'Ok' || !Array.isArray(payload.routes)) {
      return {
        status: 'unavailable',
        routes: [],
        sourceUrl: baseUrl,
        message: 'Routing provider returned no valid road route geometry.',
        fromCache: false,
      };
    }

    const validRoutes: RoutingProviderRoute[] = [];
    for (let i = 0; i < payload.routes.length; i++) {
      const r = payload.routes[i] as OsrmRoutePayload;
      if (
        isValidLineGeometry(r.geometry) &&
        typeof r.distance === 'number' &&
        Number.isFinite(r.distance) &&
        typeof r.duration === 'number' &&
        Number.isFinite(r.duration)
      ) {
        validRoutes.push({
          routeId: `OSRM-${i + 1}`,
          geometry: r.geometry,
          distanceKm: Math.round((r.distance / 1000) * 10) / 10,
          durationMinutes: Math.round(r.duration / 60),
          source: 'OSRM public driving endpoint',
          profile: 'driving (not truck-verified)',
          isTruckVerified: false,
          label: i === 0 ? 'OSRM primary driving path' : `OSRM alternative ${i}`,
        });
      }
    }

    if (validRoutes.length === 0) {
      return {
        status: 'unavailable',
        routes: [],
        sourceUrl: baseUrl,
        message: 'No valid GeoJSON road geometry received from routing provider.',
        fromCache: false,
      };
    }

    const result: RoutingFetchResult = {
      status: 'available',
      routes: validRoutes,
      sourceUrl: baseUrl,
      fromCache: false,
    };
    routeCache.set(cacheKey, result);
    return result;
  } catch (error) {
    const isAbort =
      error instanceof Error &&
      (error.name === 'AbortError' || signal?.aborted === true);
    if (signal?.aborted) {
      throw error;
    }
    return {
      status: 'error',
      routes: [],
      sourceUrl: baseUrl,
      message: isAbort
        ? 'Routing request timed out. Displaying origin and destination markers only.'
        : 'Unable to reach routing provider. Displaying origin and destination markers only.',
      fromCache: false,
    };
  } finally {
    globalThis.clearTimeout(timeoutId);
    signal?.removeEventListener('abort', forwardAbort);
  }
}

export function clearRoutingCache(): void {
  routeCache.clear();
}
