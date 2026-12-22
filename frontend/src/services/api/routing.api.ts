import { localRequest } from './strategy.api';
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
const ANAKAPALLI_REF = { lng: 83.0012, lat: 17.6952 };
const VIZAG_REF = { lng: 83.26, lat: 17.69 };

const CORRIDOR_WAYPOINTS: ReadonlyArray<{
  routeId: string;
  label: string;
  waypoint: readonly [number, number];
}> = [
  {
    routeId: 'OSRM-ALT-NH16',
    label: 'NH16 Sabbavaram–Pendurthi Bypass',
    waypoint: [83.112, 17.752],
  },
  {
    routeId: 'OSRM-ALT-COASTAL',
    label: 'Parawada–Lankelapalem Coastal Corridor',
    waypoint: [83.095, 17.624],
  },
];

function isNearPoint(
  pt: GeoCoordinates,
  ref: { lng: number; lat: number },
  tolDeg = 0.08,
): boolean {
  return (
    Math.abs(pt.longitude - ref.lng) <= tolDeg &&
    Math.abs(pt.latitude - ref.lat) <= tolDeg
  );
}

function isAnakapalliVizagCorridor(
  origin: GeoCoordinates,
  destination: GeoCoordinates,
): boolean {
  return (
    (isNearPoint(origin, ANAKAPALLI_REF) && isNearPoint(destination, VIZAG_REF)) ||
    (isNearPoint(destination, ANAKAPALLI_REF) && isNearPoint(origin, VIZAG_REF))
  );
}

async function fetchSingleWaypointRoute(
  baseUrl: string,
  origin: GeoCoordinates,
  waypoint: readonly [number, number],
  destination: GeoCoordinates,
  routeId: string,
  label: string,
  signal: AbortSignal,
): Promise<RoutingProviderRoute | null> {
  const wpUrl =
    `${baseUrl}/route/v1/driving/${origin.longitude},${origin.latitude};` +
    `${waypoint[0]},${waypoint[1]};${destination.longitude},${destination.latitude}` +
    '?overview=full&geometries=geojson&steps=false';
  try {
    const res = await fetch(wpUrl, {
      method: 'GET',
      signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as OsrmResponsePayload;
    const first = Array.isArray(data.routes)
      ? (data.routes[0] as OsrmRoutePayload | undefined)
      : undefined;
    if (
      data.code !== 'Ok' ||
      !first ||
      !isValidLineGeometry(first.geometry) ||
      typeof first.distance !== 'number' ||
      typeof first.duration !== 'number'
    ) {
      return null;
    }
    return {
      routeId,
      geometry: first.geometry,
      distanceKm: Math.round((first.distance / 1000) * 10) / 10,
      durationMinutes: Math.round(first.duration / 60),
      source: 'OSRM public driving endpoint',
      profile: 'driving (not truck-verified)',
      isTruckVerified: false,
      label,
    };
  } catch {
    return null;
  }
}

function geometryHash(geometry: LineString | MultiLineString): string {
  const pts =
    geometry.type === 'LineString' ? geometry.coordinates : geometry.coordinates.flat();
  if (pts.length === 0) return '0';
  const step = Math.max(1, Math.floor(pts.length / 10));
  const out: string[] = [];
  for (let i = 0; i < pts.length; i += step) {
    const p = pts[i];
    if (p && typeof p[0] === 'number' && typeof p[1] === 'number') {
      out.push(`${p[0].toFixed(3)},${p[1].toFixed(3)}`);
    }
  }
  return `${pts.length}:${out.join('|')}`;
}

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

    // If OSRM returned a single route on the Anakapalli <-> Visakhapatnam corridor,
    // query genuine alternative highway corridors (NH16 Sabbavaram bypass & Parawada coastal).
    if (validRoutes.length < 2 && isAnakapalliVizagCorridor(origin, destination)) {
      const seenHashes = new Set(validRoutes.map((r) => geometryHash(r.geometry)));
      const altCandidates = await Promise.all(
        CORRIDOR_WAYPOINTS.map((wp) =>
          fetchSingleWaypointRoute(
            baseUrl,
            origin,
            wp.waypoint,
            destination,
            wp.routeId,
            wp.label,
            timeoutController.signal,
          ),
        ),
      );
      for (const alt of altCandidates) {
        if (!alt) continue;
        const h = geometryHash(alt.geometry);
        if (!seenHashes.has(h)) {
          seenHashes.add(h);
          validRoutes.push(alt);
        }
      }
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

/** Independent live TomTom corridor preview; never substitutes synthetic geometry. */
export async function fetchTomTomRoutes(origin: GeoCoordinates, destination: GeoCoordinates): Promise<RoutingFetchResult> {
  const unavailable = {status:'unavailable' as const,routes:[],sourceUrl:'TomTom',fromCache:false};
  try {
    const result = await localRequest('/api/v1/optimization/routes/live',{origin,destination});
    const routes: RoutingProviderRoute[] = (Array.isArray(result?.routes) ? result.routes : []).flatMap((r: Record<string, unknown>,i: number) => {
      if (!isValidLineGeometry(r.routeGeometry) || typeof r.routeId !== 'string' || typeof r.distanceKm !== 'number' ||
          typeof r.travelDurationMinutes !== 'number' || !Number.isFinite(r.distanceKm) || !Number.isFinite(r.travelDurationMinutes)) return [];
      return [{routeId:r.routeId,geometry:r.routeGeometry,distanceKm:Math.round(r.distanceKm*10)/10,
        durationMinutes:Math.round(r.travelDurationMinutes),source:'TomTom',profile:'truck (unverified dimensions / clearance)',isTruckVerified:false,
        flowStatus:typeof r.flowStatus==="string"?r.flowStatus:undefined,
        trafficSegments:Array.isArray(r.trafficSegments) ? r.trafficSegments.filter(s => s && Number.isInteger(s.start) && Number.isInteger(s.end) && s.start>=0 && s.end>s.start && (s.speedRatio===null || (typeof s.speedRatio==='number' && Number.isFinite(s.speedRatio) && s.speedRatio>=0 && s.speedRatio<=1))) : [],
        trafficExpiresAtIso:typeof r.trafficExpiresAtIso==='string' ? r.trafficExpiresAtIso : null,
        trafficDelayMinutes:typeof r.trafficDelayMinutes === 'number' ? r.trafficDelayMinutes : null,
        estimatedArrivalTimeIso:typeof r.estimatedArrivalTimeIso === 'string' ? r.estimatedArrivalTimeIso : undefined,
        label:i===0?'TomTom route preview':`TomTom alternative ${i}`}];
    });
    return routes.length ? {status:'available',routes,sourceUrl:'TomTom',fromCache:false} : {...unavailable,message:'TomTom returned no valid route.'};
  } catch (error) {
    return {...unavailable,message:error instanceof Error ? error.message : 'TomTom route unavailable.'};
  }
}

export async function refreshTomTomTraffic(routeId:string): Promise<Pick<RoutingProviderRoute,'routeId'|'trafficSegments'|'trafficExpiresAtIso'|'flowStatus'>> {
  try {return await localRequest('/api/v1/optimization/routes/traffic',{routeId});}
  catch {return {routeId,trafficSegments:[],trafficExpiresAtIso:null,flowStatus:'refresh_unavailable'};}
}
