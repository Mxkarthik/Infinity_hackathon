import type { Feature, FeatureCollection, LineString, MultiLineString } from 'geojson';
import type { GeoJSONSource, Map as MapLibreMap, MapLayerMouseEvent } from 'maplibre-gl';
import type { RoutingFetchResult } from '@/types/optimization.types';
import type { MapTheme } from '@/components/map/map.types';

const SRC_PRIMARY = 'fp-route-primary-src';
const SRC_ALT = 'fp-route-alt-src';
const CHEVRON_ICON_ID = 'fp-route-chevron';

const LAYER_IDS = [
  'fp-route-alt-casing',
  'fp-route-alt-dash',
  'fp-route-primary-glow',
  'fp-route-primary-casing',
  'fp-route-primary-core',
  'fp-route-primary-highlight',
  'fp-route-primary-chevrons',
] as const;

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

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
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
  visible: boolean;
  mapTheme: MapTheme;
  onSelectAltRoute?: (routeId: string) => void;
}

/**
 * Mounts layered emerald road geometry + directional white chevrons + dashed slate alternatives
 * strictly from genuine OSRM routing responses. Zero lines drawn when OSRM is unavailable.
 */
export function mountRouteTrackLayers(
  map: MapLibreMap,
  options: MountRouteTrackOptions,
): () => void {
  const { routingResult, selectedRouteId, visible, mapTheme, onSelectAltRoute } = options;

  const removeAll = () => {
    for (const id of LAYER_IDS) {
      if (map.getLayer(id)) {
        map.removeLayer(id);
      }
    }
    if (map.getSource(SRC_PRIMARY)) {
      map.removeSource(SRC_PRIMARY);
    }
    if (map.getSource(SRC_ALT)) {
      map.removeSource(SRC_ALT);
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

  const primary =
    routingResult.routes.find((r) => r.routeId === selectedRouteId) ??
    routingResult.routes[0];
  if (!primary) {
    removeAll();
    return () => undefined;
  }
  const alternatives = routingResult.routes.filter((r) => r.routeId !== primary.routeId);

  const primaryGeoJson: FeatureCollection<LineString | MultiLineString> = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { routeId: primary.routeId, label: primary.label },
        geometry: primary.geometry,
      },
    ],
  };

  const altGeoJson: FeatureCollection<LineString | MultiLineString> = {
    type: 'FeatureCollection',
    features: alternatives.map(
      (alt): Feature<LineString | MultiLineString> => ({
        type: 'Feature',
        properties: { routeId: alt.routeId, label: alt.label },
        geometry: alt.geometry,
      }),
    ),
  };

  if (!map.hasImage(CHEVRON_ICON_ID)) {
    map.addImage(CHEVRON_ICON_ID, createChevronImageData(), { pixelRatio: 2 });
  }

  // Upsert sources cleanly
  const existingAlt = map.getSource(SRC_ALT) as GeoJSONSource | undefined;
  if (existingAlt) {
    existingAlt.setData(altGeoJson);
  } else {
    map.addSource(SRC_ALT, { type: 'geojson', data: altGeoJson });
  }

  const existingPrimary = map.getSource(SRC_PRIMARY) as GeoJSONSource | undefined;
  if (existingPrimary) {
    existingPrimary.setData(primaryGeoJson);
  } else {
    map.addSource(SRC_PRIMARY, { type: 'geojson', data: primaryGeoJson });
  }

  const isDark = mapTheme === 'dark';

  // Alternative genuine road corridors (muted dashed slate with subtle casing)
  if (!map.getLayer('fp-route-alt-casing')) {
    map.addLayer({
      id: 'fp-route-alt-casing',
      type: 'line',
      source: SRC_ALT,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': isDark ? '#0F172A' : '#FFFFFF',
        'line-width': ['interpolate', ['linear'], ['zoom'], 7, 5, 12, 7.5],
        'line-opacity': 0.85,
      },
    });
  } else {
    map.setPaintProperty('fp-route-alt-casing', 'line-color', isDark ? '#0F172A' : '#FFFFFF');
  }

  if (!map.getLayer('fp-route-alt-dash')) {
    map.addLayer({
      id: 'fp-route-alt-dash',
      type: 'line',
      source: SRC_ALT,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': isDark ? '#94A3B8' : '#64748B',
        'line-width': ['interpolate', ['linear'], ['zoom'], 7, 2.5, 12, 3.6],
        'line-dasharray': [2.2, 2.2],
        'line-opacity': 0.9,
      },
    });
  }

  // Primary stacked emerald route track: glow -> casing -> core -> mint highlight -> chevrons
  if (!map.getLayer('fp-route-primary-glow')) {
    map.addLayer({
      id: 'fp-route-primary-glow',
      type: 'line',
      source: SRC_PRIMARY,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#2DD4BF',
        'line-width': ['interpolate', ['linear'], ['zoom'], 7, 13, 12, 20],
        'line-opacity': isDark ? 0.34 : 0.24,
        'line-blur': 6,
      },
    });
  }

  if (!map.getLayer('fp-route-primary-casing')) {
    map.addLayer({
      id: 'fp-route-primary-casing',
      type: 'line',
      source: SRC_PRIMARY,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#065F55',
        'line-width': ['interpolate', ['linear'], ['zoom'], 7, 8, 12, 11.5],
        'line-opacity': 0.96,
      },
    });
  }

  if (!map.getLayer('fp-route-primary-core')) {
    map.addLayer({
      id: 'fp-route-primary-core',
      type: 'line',
      source: SRC_PRIMARY,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#008F79',
        'line-width': ['interpolate', ['linear'], ['zoom'], 7, 5, 12, 7.5],
      },
    });
  }

  if (!map.getLayer('fp-route-primary-highlight')) {
    map.addLayer({
      id: 'fp-route-primary-highlight',
      type: 'line',
      source: SRC_PRIMARY,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#A5F3D0',
        'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1.3, 12, 2.1],
        'line-opacity': 0.72,
      },
    });
  }

  if (!map.getLayer('fp-route-primary-chevrons')) {
    map.addLayer({
      id: 'fp-route-primary-chevrons',
      type: 'symbol',
      source: SRC_PRIMARY,
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 84,
        'icon-image': CHEVRON_ICON_ID,
        'icon-size': 0.62,
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'icon-rotation-alignment': 'map',
      },
      paint: {
        'icon-opacity': 0.94,
      },
    });
  }

  // Click handler on alternative dashed routes to switch preview cleanly
  const handleAltClick = (event: MapLayerMouseEvent) => {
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

  map.on('click', 'fp-route-alt-dash', handleAltClick);
  map.on('mouseenter', 'fp-route-alt-dash', handleEnter);
  map.on('mouseleave', 'fp-route-alt-dash', handleLeave);

  // Subtle ambient glow breathing (stationary geometry — respects reduced-motion & hidden tabs)
  let pulseTimer: number | null = null;
  if (!prefersReducedMotion()) {
    const startMs = Date.now();
    const baseOpacity = isDark ? 0.3 : 0.22;
    pulseTimer = window.setInterval(() => {
      if (document.hidden || !map.getLayer('fp-route-primary-glow')) {
        return;
      }
      const wave = Math.sin((Date.now() - startMs) / 900);
      const opacity = baseOpacity + wave * 0.08;
      map.setPaintProperty('fp-route-primary-glow', 'line-opacity', opacity);
    }, 120);
  }

  return () => {
    if (pulseTimer !== null) {
      window.clearInterval(pulseTimer);
    }
    map.off('click', 'fp-route-alt-dash', handleAltClick);
    map.off('mouseenter', 'fp-route-alt-dash', handleEnter);
    map.off('mouseleave', 'fp-route-alt-dash', handleLeave);
    removeAll();
  };
}
