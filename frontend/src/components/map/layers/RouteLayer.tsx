import { useEffect, useRef } from 'react';
import type {
  GeoJSONSource,
  Map as MapLibreMap,
  MapLayerMouseEvent,
} from 'maplibre-gl';
import { MAP_LAYER_IDS, MAP_SOURCE_IDS } from '../map.config';
import type { MapTheme, RouteFeatureCollection } from '../map.types';
import {
  MAP_FOUNDATION_TOKENS,
  MAP_OPERATIONAL_COLORS,
} from '../theme/mapTheme.tokens';

export interface RouteLayerProps {
  map: MapLibreMap | null;
  isLoaded: boolean;
  styleVersion: number;
  mapTheme: MapTheme;
  data: RouteFeatureCollection;
  visible: boolean;
  onSelectRoute?: (routeId: string | null) => void;
}

const ALT_LAYER_ID = 'vahaniq-routes-alt-line';
const PREVIOUS_LAYER_ID = 'fleetai-routes-previous-line';
const PROPOSED_LAYER_ID = 'fleetai-routes-proposed-line';
const RETURN_LAYER_ID = 'fleetai-routes-return-line';
const INFEASIBLE_LAYER_ID = 'fleetai-routes-infeasible-line';

const ALL_ROUTE_LAYERS = [
  ALT_LAYER_ID,
  PREVIOUS_LAYER_ID,
  INFEASIBLE_LAYER_ID,
  RETURN_LAYER_ID,
  PROPOSED_LAYER_ID,
  MAP_LAYER_IDS.routesCasing,
  MAP_LAYER_IDS.routesLine,
] as const;

/**
 * Consistent Fleet AI route comparison visualization:
 * - Outbound / selected optimized route: solid #0D9488 (#2DD4BF dark) w/ casing (4–6px)
 * - Alternative / previous strategy: muted slate #64748B thinner line
 * - Proposed (awaiting confirmation): dashed teal
 * - Return journey opportunity: distinct dashed purple #8B5CF6
 * - Infeasible: dashed red #DC2626
 * Never fabricates live traffic delay segments.
 */
export function RouteLayer({
  map,
  isLoaded,
  styleVersion,
  mapTheme,
  data,
  visible,
  onSelectRoute,
}: RouteLayerProps) {
  const onSelectRef = useRef(onSelectRoute);
  const dataRef = useRef(data);

  useEffect(() => {
    onSelectRef.current = onSelectRoute;
  }, [onSelectRoute]);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  useEffect(() => {
    if (!map || !isLoaded || styleVersion === 0) {
      return;
    }

    if (!map.getSource(MAP_SOURCE_IDS.routes)) {
      map.addSource(MAP_SOURCE_IDS.routes, {
        type: 'geojson',
        data: dataRef.current,
      });
    }

    const isDark = mapTheme === 'dark';
    const foundation = MAP_FOUNDATION_TOKENS[mapTheme];
    const primaryDefault = isDark
      ? MAP_OPERATIONAL_COLORS.selectedRouteDark
      : MAP_OPERATIONAL_COLORS.selectedRouteLight;

    // 1. Previous strategy route (muted slate, secondary context)
    if (!map.getLayer(PREVIOUS_LAYER_ID)) {
      map.addLayer({
        id: PREVIOUS_LAYER_ID,
        type: 'line',
        source: MAP_SOURCE_IDS.routes,
        filter: ['==', ['get', 'routeKind'], 'previous'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': MAP_OPERATIONAL_COLORS.previousStrategyRoute,
          'line-width': 3.5,
          'line-opacity': isDark ? 0.6 : 0.7,
        },
      });
    }

    // 2. Alternative routes (muted slate, thinner)
    if (!map.getLayer(ALT_LAYER_ID)) {
      map.addLayer({
        id: ALT_LAYER_ID,
        type: 'line',
        source: MAP_SOURCE_IDS.routes,
        filter: [
          'all',
          ['!=', ['get', 'routeKind'], 'return'],
          ['!=', ['get', 'routeKind'], 'infeasible'],
          ['!=', ['get', 'routeKind'], 'previous'],
          ['!=', ['get', 'routeKind'], 'proposed'],
          ['!=', ['get', 'isRecommended'], true],
          ['!=', ['get', 'isSelected'], true],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['coalesce', ['get', 'strokeColor'], MAP_OPERATIONAL_COLORS.alternativeRoute],
          'line-width': 3,
          'line-opacity': isDark ? 0.55 : 0.65,
        },
      });
    }

    // 3. Infeasible routes (dashed red)
    if (!map.getLayer(INFEASIBLE_LAYER_ID)) {
      map.addLayer({
        id: INFEASIBLE_LAYER_ID,
        type: 'line',
        source: MAP_SOURCE_IDS.routes,
        filter: ['==', ['get', 'routeKind'], 'infeasible'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': MAP_OPERATIONAL_COLORS.unavailableBlocked,
          'line-width': 3,
          'line-opacity': 0.72,
          'line-dasharray': [1.6, 1.6],
        },
      });
    }

    // 4. Return journey route (distinct dashed purple/indigo #8B5CF6)
    if (!map.getLayer(RETURN_LAYER_ID)) {
      map.addLayer({
        id: RETURN_LAYER_ID,
        type: 'line',
        source: MAP_SOURCE_IDS.routes,
        filter: ['==', ['get', 'routeKind'], 'return'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': MAP_OPERATIONAL_COLORS.returnRoute,
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 3, 10, 4.5],
          'line-opacity': 0.92,
          'line-dasharray': [2.2, 1.6],
        },
      });
    }

    // 5. Proposed voice update route (awaiting confirmation — dashed teal)
    if (!map.getLayer(PROPOSED_LAYER_ID)) {
      map.addLayer({
        id: PROPOSED_LAYER_ID,
        type: 'line',
        source: MAP_SOURCE_IDS.routes,
        filter: ['==', ['get', 'routeKind'], 'proposed'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': primaryDefault,
          'line-width': 4,
          'line-opacity': 0.85,
          'line-dasharray': [1.8, 1.4],
        },
      });
    }

    // 6. Contrasting casing for selected / recommended outbound route
    if (!map.getLayer(MAP_LAYER_IDS.routesCasing)) {
      map.addLayer({
        id: MAP_LAYER_IDS.routesCasing,
        type: 'line',
        source: MAP_SOURCE_IDS.routes,
        filter: [
          'all',
          ['!=', ['get', 'routeKind'], 'return'],
          ['!=', ['get', 'routeKind'], 'infeasible'],
          ['!=', ['get', 'routeKind'], 'previous'],
          ['!=', ['get', 'routeKind'], 'proposed'],
          ['any', ['==', ['get', 'isRecommended'], true], ['==', ['get', 'isSelected'], true]],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': foundation.labelHalo,
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 7, 10, 9.5],
          'line-opacity': 0.94,
        },
      });
    }

    // 7. Primary outbound route rendered cleanly on top
    if (!map.getLayer(MAP_LAYER_IDS.routesLine)) {
      map.addLayer({
        id: MAP_LAYER_IDS.routesLine,
        type: 'line',
        source: MAP_SOURCE_IDS.routes,
        filter: [
          'all',
          ['!=', ['get', 'routeKind'], 'return'],
          ['!=', ['get', 'routeKind'], 'infeasible'],
          ['!=', ['get', 'routeKind'], 'previous'],
          ['!=', ['get', 'routeKind'], 'proposed'],
          ['any', ['==', ['get', 'isRecommended'], true], ['==', ['get', 'isSelected'], true]],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['coalesce', ['get', 'strokeColor'], primaryDefault],
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 4, 10, 6],
          'line-opacity': 0.98,
        },
      });
    }

    const handleClick = (event: MapLayerMouseEvent) => {
      const routeId = event.features?.[0]?.properties?.['id'];
      if (typeof routeId === 'string') {
        onSelectRef.current?.(routeId);
      }
    };
    const handleEnter = () => {
      map.getCanvas().style.cursor = 'pointer';
    };
    const handleLeave = () => {
      map.getCanvas().style.cursor = '';
    };

    const interactiveLayers = [
      MAP_LAYER_IDS.routesLine,
      ALT_LAYER_ID,
      RETURN_LAYER_ID,
      PREVIOUS_LAYER_ID,
    ];
    for (const layerId of interactiveLayers) {
      map.on('click', layerId, handleClick);
      map.on('mouseenter', layerId, handleEnter);
      map.on('mouseleave', layerId, handleLeave);
    }

    return () => {
      for (const layerId of interactiveLayers) {
        map.off('click', layerId, handleClick);
        map.off('mouseenter', layerId, handleEnter);
        map.off('mouseleave', layerId, handleLeave);
      }

      if (!map.getStyle()) {
        return;
      }
      for (const layerId of ALL_ROUTE_LAYERS) {
        if (map.getLayer(layerId)) {
          map.removeLayer(layerId);
        }
      }
      if (map.getSource(MAP_SOURCE_IDS.routes)) {
        map.removeSource(MAP_SOURCE_IDS.routes);
      }
    };
  }, [map, isLoaded, styleVersion, mapTheme]);

  useEffect(() => {
    if (!map || !isLoaded || styleVersion === 0) {
      return;
    }
    const source = map.getSource(MAP_SOURCE_IDS.routes) as GeoJSONSource | undefined;
    source?.setData(data);
  }, [map, isLoaded, styleVersion, data]);

  useEffect(() => {
    if (!map || !isLoaded || styleVersion === 0) {
      return;
    }
    const visibilityValue = visible ? 'visible' : 'none';
    for (const layerId of ALL_ROUTE_LAYERS) {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', visibilityValue);
      }
    }
  }, [map, isLoaded, styleVersion, visible]);

  return null;
}
