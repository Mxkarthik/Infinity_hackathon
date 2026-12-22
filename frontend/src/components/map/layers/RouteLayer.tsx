import { useEffect, useRef } from 'react';
import type {
  GeoJSONSource,
  Map as MapLibreMap,
  MapLayerMouseEvent,
} from 'maplibre-gl';
import { MAP_LAYER_IDS, MAP_SOURCE_IDS } from '../map.config';
import type { RouteFeatureCollection } from '../map.types';

export interface RouteLayerProps {
  map: MapLibreMap | null;
  isLoaded: boolean;
  data: RouteFeatureCollection;
  visible: boolean;
  onSelectRoute?: (routeId: string | null) => void;
}

const ALT_LAYER_ID = 'vahaniq-routes-alt-line';

/**
 * Reusable MapLibre layer supporting GeoJSON LineString and MultiLineString geometries.
 * - Recommended/selected routes render in prominent teal with crisp white casing.
 * - Alternative routes render in muted slate/blue behind the primary route.
 * Receives empty data whenever verified road geometry is unavailable.
 */
export function RouteLayer({
  map,
  isLoaded,
  data,
  visible,
  onSelectRoute,
}: RouteLayerProps) {
  const onSelectRef = useRef(onSelectRoute);

  useEffect(() => {
    onSelectRef.current = onSelectRoute;
  }, [onSelectRoute]);

  useEffect(() => {
    if (!map || !isLoaded) {
      return;
    }

    if (!map.getSource(MAP_SOURCE_IDS.routes)) {
      map.addSource(MAP_SOURCE_IDS.routes, {
        type: 'geojson',
        data,
      });
    }

    // Alternative routes rendered underneath in muted slate/blue
    if (!map.getLayer(ALT_LAYER_ID)) {
      map.addLayer({
        id: ALT_LAYER_ID,
        type: 'line',
        source: MAP_SOURCE_IDS.routes,
        filter: ['all', ['!=', ['get', 'isRecommended'], true], ['!=', ['get', 'isSelected'], true]],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': ['coalesce', ['get', 'strokeColor'], '#64748b'],
          'line-width': 3.5,
          'line-opacity': 0.6,
          'line-dasharray': [2, 1.5],
        },
      });
    }

    // White casing for primary/selected route
    if (!map.getLayer(MAP_LAYER_IDS.routesCasing)) {
      map.addLayer({
        id: MAP_LAYER_IDS.routesCasing,
        type: 'line',
        source: MAP_SOURCE_IDS.routes,
        filter: ['any', ['==', ['get', 'isRecommended'], true], ['==', ['get', 'isSelected'], true]],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#ffffff',
          'line-width': 8.5,
          'line-opacity': 0.92,
        },
      });
    }

    // Primary/selected route stroke in prominent teal
    if (!map.getLayer(MAP_LAYER_IDS.routesLine)) {
      map.addLayer({
        id: MAP_LAYER_IDS.routesLine,
        type: 'line',
        source: MAP_SOURCE_IDS.routes,
        filter: ['any', ['==', ['get', 'isRecommended'], true], ['==', ['get', 'isSelected'], true]],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': ['coalesce', ['get', 'strokeColor'], '#0f6b6b'],
          'line-width': 5,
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

    map.on('click', MAP_LAYER_IDS.routesLine, handleClick);
    map.on('click', ALT_LAYER_ID, handleClick);
    map.on('mouseenter', MAP_LAYER_IDS.routesLine, handleEnter);
    map.on('mouseleave', MAP_LAYER_IDS.routesLine, handleLeave);
    map.on('mouseenter', ALT_LAYER_ID, handleEnter);
    map.on('mouseleave', ALT_LAYER_ID, handleLeave);

    return () => {
      map.off('click', MAP_LAYER_IDS.routesLine, handleClick);
      map.off('click', ALT_LAYER_ID, handleClick);
      map.off('mouseenter', MAP_LAYER_IDS.routesLine, handleEnter);
      map.off('mouseleave', MAP_LAYER_IDS.routesLine, handleLeave);
      map.off('mouseenter', ALT_LAYER_ID, handleEnter);
      map.off('mouseleave', ALT_LAYER_ID, handleLeave);

      if (!map.getStyle()) {
        return;
      }
      for (const layerId of [
        MAP_LAYER_IDS.routesLine,
        MAP_LAYER_IDS.routesCasing,
        ALT_LAYER_ID,
      ]) {
        if (map.getLayer(layerId)) {
          map.removeLayer(layerId);
        }
      }
      if (map.getSource(MAP_SOURCE_IDS.routes)) {
        map.removeSource(MAP_SOURCE_IDS.routes);
      }
    };
  }, [map, isLoaded]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!map || !isLoaded) {
      return;
    }
    const source = map.getSource(MAP_SOURCE_IDS.routes) as GeoJSONSource | undefined;
    source?.setData(data);
  }, [map, isLoaded, data]);

  useEffect(() => {
    if (!map || !isLoaded) {
      return;
    }
    const visibilityValue = visible ? 'visible' : 'none';
    for (const layerId of [
      MAP_LAYER_IDS.routesLine,
      MAP_LAYER_IDS.routesCasing,
      ALT_LAYER_ID,
    ]) {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', visibilityValue);
      }
    }
  }, [map, isLoaded, visible]);

  return null;
}
