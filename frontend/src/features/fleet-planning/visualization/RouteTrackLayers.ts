import type { Feature, FeatureCollection, LineString, MultiLineString } from 'geojson';
import type { GeoJSONSource, Map as MapLibreMap, MapLayerMouseEvent } from 'maplibre-gl';
import type { MapTheme } from '@/components/map/map.types';
import type { RoutingFetchResult, RoutingProviderRoute } from '@/types/optimization.types';

const SRC_PRIMARY = 'fp-route-primary-src';
const SRC_TRAFFIC = 'fp-route-traffic-src';
const SRC_SHORTEST = 'fp-route-shortest-src';
const SRC_ALT_COST = 'fp-route-alt-cost-src';
const SRC_ALT_DIST = 'fp-route-alt-dist-src';
const CHEVRON_ICON_ID = 'fp-route-chevron';

const LAYER_IDS = [
  'fp-route-alt-dist-casing',
  'fp-route-alt-dist-dash',
  'fp-route-alt-cost-casing',
  'fp-route-alt-cost-dash',
  'fp-route-shortest-casing',
  'fp-route-shortest-core',
  'fp-route-primary-glow',
  'fp-route-primary-casing',
  'fp-route-primary-core',
  'fp-route-primary-highlight',
  'fp-route-primary-chevrons',
] as const;

export type ClassifiedRouteRole =
  | 'optimized'
  | 'shortest'
  | 'higher_cost'
  | 'longer_distance';

export interface ClassifiedRoadRoute {
  route: RoutingProviderRoute;
  role: ClassifiedRouteRole;
  isAlsoShortest: boolean;
}

function geometrySignature(geometry: LineString | MultiLineString): string {
  const coords =
    geometry.type === 'LineString'
      ? geometry.coordinates
      : geometry.coordinates.flat();
  if (coords.length === 0) return 'empty';
  const step = Math.max(1, Math.floor(coords.length / 12));
  const sampled: string[] = [];
  for (let i = 0; i < coords.length; i += step) {
    const pt = coords[i];
    if (pt && typeof pt[0] === 'number' && typeof pt[1] === 'number') {
      sampled.push(`${pt[0].toFixed(4)},${pt[1].toFixed(4)}`);
    }
  }
  const last = coords[coords.length - 1];
  if (last && typeof last[0] === 'number' && typeof last[1] === 'number') {
    sampled.push(`${last[0].toFixed(4)},${last[1].toFixed(4)}`);
  }
  return `${coords.length}:${sampled.join('|')}`;
}

/**
 * Deduplicates identical road geometries returned by the routing provider
 * and classifies distinct routes into optimized, shortest, longer-distance, or higher-cost roles.
 */
export function classifyAndDeduplicateRoutes(
  routes: readonly RoutingProviderRoute[],
  selectedRouteId: string | null,
): ClassifiedRoadRoute[] {
  if (routes.length === 0) return [];

  const seenSignatures = new Set<string>();
  const unique: RoutingProviderRoute[] = [];
  for (const r of routes) {
    const sig = geometrySignature(r.geometry);
    if (seenSignatures.has(sig)) continue;
    seenSignatures.add(sig);
    unique.push(r);
  }
  if (unique.length === 0) return [];

  const primary =
    unique.find((r) => r.routeId === selectedRouteId) ?? unique[0]!;

  let shortest = unique[0]!;
  for (const r of unique) {
    if (r.distanceKm < shortest.distanceKm) {
      shortest = r;
    }
  }

  const isPrimaryAlsoShortest = primary.routeId === shortest.routeId;
  const result: ClassifiedRoadRoute[] = [
    {
      route: primary,
      role: 'optimized',
      isAlsoShortest: isPrimaryAlsoShortest,
    },
  ];

  for (const r of unique) {
    if (r.routeId === primary.routeId) continue;
    if (r.routeId === shortest.routeId && !isPrimaryAlsoShortest) {
      result.push({
        route: r,
        role: 'shortest',
        isAlsoShortest: true,
      });
      continue;
    }
    const role: ClassifiedRouteRole =
      r.distanceKm > primary.distanceKm ? 'longer_distance' : 'higher_cost';
    result.push({
      route: r,
      role,
      isAlsoShortest: false,
    });
  }

  return result;
}

function createChevronImageData(): ImageData {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(10, 7);
    ctx.lineTo(22, 16);
    ctx.lineTo(10, 25);
    ctx.stroke();
    return ctx.getImageData(0, 0, size, size);
  }
  return new ImageData(size, size);
}

/**
 * Computes approximate forward bearing (degrees clockwise from North) between two WGS84 points.
 */
export function computeBearingDeg(
  from: readonly [number, number],
  to: readonly [number, number],
): number {
  const [lng1, lat1] = from;
  const [lng2, lat2] = to;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLambda = toRad(lng2 - lng1);
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export interface MountRouteTrackOptions {
  routingResult: RoutingFetchResult | null;
  selectedRouteId: string | null;
  highlightedRouteId?: string | null;
  visible: boolean;
  mapTheme: MapTheme;
  trafficNow?: number;
  trafficThresholds?: {green:number;yellow:number};
  onSelectAltRoute?: (routeId: string) => void;
}

function toFeatureCollection(
  items: readonly ClassifiedRoadRoute[],
): FeatureCollection<LineString | MultiLineString> {
  return {
    type: 'FeatureCollection',
    features: items.map(
      ({ route, role }): Feature<LineString | MultiLineString> => ({
        type: 'Feature',
        properties: { routeId: route.routeId, label: route.label, role },
        geometry: route.geometry,
      }),
    ),
  };
}

export const TRAFFIC_COLORS = {green:'#16A34A',yellow:'#EAB308',red:'#DC2626',gray:'#94A3B8'} as const;

export function trafficFeatures(route: RoutingProviderRoute, now=Date.now(), thresholds={green:0.8,yellow:0.5}): FeatureCollection<LineString | MultiLineString> {
  const fallback: FeatureCollection<LineString | MultiLineString> = {type:'FeatureCollection',features:[
    {type:'Feature',geometry:route.geometry,properties:{color:TRAFFIC_COLORS.gray}},
  ]};
  if(route.geometry.type!=='LineString' || !route.trafficExpiresAtIso ||
    !(Date.parse(route.trafficExpiresAtIso)>now)) return fallback;
  const points=route.geometry.coordinates;
  const ratios:(number|null)[]=Array(Math.max(0,points.length-1)).fill(null);
  for(const section of route.trafficSegments ?? []) {
    const {start,end,speedRatio}=section;
    if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<=start||end>=points.length||
      typeof speedRatio!=='number'||!Number.isFinite(speedRatio)||speedRatio<0||speedRatio>1) continue;
    // For overlapping provider sections retain the lowest supported speed ratio.
    for(let i=start;i<end;i++) ratios[i]=ratios[i]===null?speedRatio:Math.min(ratios[i]!,speedRatio);
  }
  const color=(ratio:number|null)=>ratio===null?TRAFFIC_COLORS.gray:ratio>=thresholds.green?TRAFFIC_COLORS.green:ratio>=thresholds.yellow?TRAFFIC_COLORS.yellow:TRAFFIC_COLORS.red;
  const features: Feature<LineString>[]=[];
  let start=0;
  for(let i=1;i<=ratios.length;i++) {
    if(i===ratios.length || color(ratios[i]!)!==color(ratios[start]!)) {
      features.push({type:'Feature',geometry:{type:'LineString',coordinates:points.slice(start,i+1)},properties:{color:color(ratios[start]!)}});
      start=i;
    }
  }
  return features.length?{type:'FeatureCollection',features}:fallback;
}

function upsertGeoJsonSource(
  map: MapLibreMap,
  sourceId: string,
  data: FeatureCollection<LineString | MultiLineString>,
): void {
  const existing = map.getSource(sourceId) as GeoJSONSource | undefined;
  if (existing) {
    existing.setData(data);
  } else {
    map.addSource(sourceId, { type: 'geojson', data });
  }
}

/**
 * Mounts classified, deduplicated road geometry layers:
 * - Selected road: solid route-specific traffic colors with contrasting casing
 * - Other actual geometries: muted, dotted alternatives below the selected road
 */
export function mountRouteTrackLayers(
  map: MapLibreMap,
  options: MountRouteTrackOptions,
): () => void {
  const {
    routingResult,
    selectedRouteId,
    highlightedRouteId = null,
    visible,
    mapTheme,
    onSelectAltRoute, trafficNow = Date.now(), trafficThresholds,
  } = options;

  const removeAll = () => {
    for (const id of LAYER_IDS) {
      if (map.getLayer(id)) {
        map.removeLayer(id);
      }
    }
    for (const srcId of [SRC_PRIMARY, SRC_TRAFFIC, SRC_SHORTEST, SRC_ALT_COST, SRC_ALT_DIST]) {
      if (map.getSource(srcId)) {
        map.removeSource(srcId);
      }
    }
  };

  if (
    !visible ||
    !routingResult ||
    routingResult.status !== 'available' ||
    routingResult.routes.length === 0
  ) {
    removeAll();
    return () => undefined;
  }

  const classified = classifyAndDeduplicateRoutes(
    routingResult.routes,
    selectedRouteId,
  );
  if (classified.length === 0) {
    removeAll();
    return () => undefined;
  }

  const primaryItems = classified.filter((c) => c.role === 'optimized');
  const shortestItems = classified.filter((c) => c.role === 'shortest');
  const altCostItems = classified.filter((c) => c.role === 'higher_cost');
  const altDistItems = classified.filter((c) => c.role === 'longer_distance');

  if (!map.hasImage(CHEVRON_ICON_ID)) {
    map.addImage(CHEVRON_ICON_ID, createChevronImageData(), { pixelRatio: 2 });
  }

  upsertGeoJsonSource(map, SRC_ALT_DIST, toFeatureCollection(altDistItems));
  upsertGeoJsonSource(map, SRC_ALT_COST, toFeatureCollection(altCostItems));
  upsertGeoJsonSource(map, SRC_SHORTEST, toFeatureCollection(shortestItems));
  upsertGeoJsonSource(map, SRC_PRIMARY, toFeatureCollection(primaryItems));
  upsertGeoJsonSource(map, SRC_TRAFFIC, trafficFeatures(primaryItems[0]!.route,trafficNow,trafficThresholds));

  const isDark = mapTheme === 'dark';
  const casingColor = isDark ? '#0F172A' : '#FFFFFF';

  // 1. Longer-distance / higher-cost alternative (#C18B35 muted amber dotted line, 3.5px, [1, 2])
  if (!map.getLayer('fp-route-alt-dist-casing')) {
    map.addLayer({
      id: 'fp-route-alt-dist-casing',
      type: 'line',
      source: SRC_ALT_DIST,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': casingColor,
        'line-width': 3.5,
        'line-opacity': 0.88,
      },
    });
  }
  if (!map.getLayer('fp-route-alt-dist-dash')) {
    map.addLayer({
      id: 'fp-route-alt-dist-dash',
      type: 'line',
      source: SRC_ALT_DIST,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#8496AB',
        'line-width': [
          'case',
          ['==', ['get', 'routeId'], highlightedRouteId ?? ''],
          3.2,
          2.3,
        ],
        'line-dasharray': [1, 2],
        'line-opacity': 0.9,
      },
    });
  } else {
    map.setPaintProperty('fp-route-alt-dist-dash', 'line-width', [
      'case',
      ['==', ['get', 'routeId'], highlightedRouteId ?? ''],
      3.2,
      2.3,
    ]);
  }

  // 2. Alternative route (#64748B dotted slate-gray, 3.5px, opacity 0.90, [1, 2])
  if (!map.getLayer('fp-route-alt-cost-casing')) {
    map.addLayer({
      id: 'fp-route-alt-cost-casing',
      type: 'line',
      source: SRC_ALT_COST,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': casingColor,
        'line-width': 3.5,
        'line-opacity': 0.88,
      },
    });
  }
  if (!map.getLayer('fp-route-alt-cost-dash')) {
    map.addLayer({
      id: 'fp-route-alt-cost-dash',
      type: 'line',
      source: SRC_ALT_COST,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': isDark ? '#94A3B8' : '#64748B',
        'line-width': [
          'case',
          ['==', ['get', 'routeId'], highlightedRouteId ?? ''],
          3.2,
          2.3,
        ],
        'line-dasharray': [1, 2],
        'line-opacity': 0.9,
      },
    });
  } else {
    map.setPaintProperty('fp-route-alt-cost-dash', 'line-width', [
      'case',
      ['==', ['get', 'routeId'], highlightedRouteId ?? ''],
      3.2,
      2.3,
    ]);
  }

  // 3. Shortest-distance alternative when geographically distinct (dotted slate/blue so recommended emerald stays #1)
  if (!map.getLayer('fp-route-shortest-casing')) {
    map.addLayer({
      id: 'fp-route-shortest-casing',
      type: 'line',
      source: SRC_SHORTEST,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': casingColor,
        'line-width': 3.5,
        'line-opacity': 0.88,
      },
    });
  }
  if (!map.getLayer('fp-route-shortest-core')) {
    map.addLayer({
      id: 'fp-route-shortest-core',
      type: 'line',
      source: SRC_SHORTEST,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#64748B',
        'line-width': [
          'case',
          ['==', ['get', 'routeId'], highlightedRouteId ?? ''],
          3.2,
          2.3,
        ],
        'line-dasharray': [1, 2],
        'line-opacity': 0.9,
      },
    });
  }

  // 4. Selected route: one contrasting outline and traffic-colored solid core.
  map.addLayer({
    id:'fp-route-primary-casing',type:'line',source:SRC_PRIMARY,
    layout:{'line-cap':'round','line-join':'round'},
    paint:{'line-color':isDark?'#0F172A':'#FFFFFF','line-width':9,'line-opacity':0.98},
  });
  map.addLayer({
    id:'fp-route-primary-core',type:'line',source:SRC_TRAFFIC,
    layout:{'line-cap':'butt','line-join':'round'},
    paint:{'line-color':['get','color'],'line-width':6.5,'line-opacity':1},
  });
  if (!map.getLayer('fp-route-primary-chevrons')) {
    map.addLayer({
      id: 'fp-route-primary-chevrons',
      type: 'symbol',
      source: SRC_PRIMARY,
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 90,
        'icon-image': CHEVRON_ICON_ID,
        'icon-size': 0.54,
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'icon-rotation-alignment': 'map',
      },
      paint: {
        'icon-opacity': 0.92,
      },
    });
  }

  const clickableAltLayers = [
    'fp-route-shortest-core',
    'fp-route-alt-cost-dash',
    'fp-route-alt-dist-dash',
  ] as const;

  const handleAltClick = (event: MapLayerMouseEvent) => {
    // Shared road portions must not accidentally switch the selected route.
    if(map.queryRenderedFeatures(event.point,{layers:['fp-route-primary-core']}).length) return;
    const clickedId = event.features?.[0]?.properties?.routeId;
    if (typeof clickedId === 'string' && onSelectAltRoute) {
      onSelectAltRoute(clickedId);
    }
  };
  const handleEnter = () => {
    map.getCanvas().style.cursor = 'pointer';
  };
  const handleLeave = () => {
    map.getCanvas().style.cursor = '';
  };

  for (const layerId of clickableAltLayers) {
    map.on('click', layerId, handleAltClick);
    map.on('mouseenter', layerId, handleEnter);
    map.on('mouseleave', layerId, handleLeave);
  }

  return () => {
    for (const layerId of clickableAltLayers) {
      map.off('click', layerId, handleAltClick);
      map.off('mouseenter', layerId, handleEnter);
      map.off('mouseleave', layerId, handleLeave);
    }
    removeAll();
  };
}
