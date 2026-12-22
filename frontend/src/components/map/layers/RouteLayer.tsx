import { useEffect } from 'react';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { MAP_LAYER_IDS, MAP_SOURCE_IDS } from '../map.config';
import type { RouteFeatureCollection } from '../map.types';

export interface RouteLayerProps {
  map: MapLibreMap | null;
  isLoaded: boolean;
  data: RouteFeatureCollection;
  visible: boolean;
}

/**
 * Reusable MapLibre layer supporting LineString and MultiLineString route geometries.
 * Prepared for Phase 04 optimization output — receives empty data in Phase 02 so
 * no fabricated road routes are displayed.
 */
export function RouteLayer({ map, isLoaded, data, visible }: RouteLayerProps) {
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

    if (!map.getLayer(MAP_LAYER_IDS.routesCasing)) {
      map.addLayer({
        id: MAP_LAYER_IDS.routesCasing,
        type: 'line',
        source: MAP_SOURCE_IDS.routes,
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#ffffff',
          'line-width': 7,
          'line-opacity': 0.85,
        },
      });
    }

    if (!map.getLayer(MAP_LAYER_IDS.routesLine)) {
      map.addLayer({
        id: MAP_LAYER_IDS.routesLine,
        type: 'line',
        source: MAP_SOURCE_IDS.routes,
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': ['coalesce', ['get', 'strokeColor'], '#0f6b6b'],
          'line-width': 4,
          'line-opacity': 0.95,
        },
      });
    }

    return () => {
      if (!map.getStyle()) {
        return;
      }
      if (map.getLayer(MAP_LAYER_IDS.routesLine)) {
        map.removeLayer(MAP_LAYER_IDS.routesLine);
      }
      if (map.getLayer(MAP_LAYER_IDS.routesCasing)) {
        map.removeLayer(MAP_LAYER_IDS.routesCasing);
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
    if (map.getLayer(MAP_LAYER_IDS.routesCasing)) {
      map.setLayoutProperty(MAP_LAYER_IDS.routesCasing, 'visibility', visibilityValue);
    }
    if (map.getLayer(MAP_LAYER_IDS.routesLine)) {
      map.setLayoutProperty(MAP_LAYER_IDS.routesLine, 'visibility', visibilityValue);
    }
  }, [map, isLoaded, visible]);

  return null;
}
