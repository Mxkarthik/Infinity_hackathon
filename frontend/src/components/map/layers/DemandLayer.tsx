import { useEffect, useRef } from 'react';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { MAP_LAYER_IDS, MAP_SOURCE_IDS } from '../map.config';
import type { DemandFeatureCollection, MapTheme } from '../map.types';
import {
  MAP_FOUNDATION_TOKENS,
  MAP_OPERATIONAL_COLORS,
} from '../theme/mapTheme.tokens';

export interface DemandLayerProps {
  map: MapLibreMap | null;
  isLoaded: boolean;
  styleVersion: number;
  mapTheme: MapTheme;
  data: DemandFeatureCollection;
  visible: boolean;
}

const DEMAND_LAYER_LIST = [
  MAP_LAYER_IDS.demandCircles,
  MAP_LAYER_IDS.demandConfirmedRing,
  MAP_LAYER_IDS.demandLabels,
] as const;

/**
 * Zoom-aware regional demand halos:
 * - Regional zoom (z <= 8): clearly aggregated demand halos + city forecast labels
 * - City zoom (z >= 10): automatically reduces opacity so freight markers and road context dominate
 */
export function DemandLayer({
  map,
  isLoaded,
  styleVersion,
  mapTheme,
  data,
  visible,
}: DemandLayerProps) {
  const dataRef = useRef(data);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  useEffect(() => {
    if (!map || !isLoaded || styleVersion === 0) {
      return;
    }

    if (!map.getSource(MAP_SOURCE_IDS.demand)) {
      map.addSource(MAP_SOURCE_IDS.demand, {
        type: 'geojson',
        data: dataRef.current,
      });
    }

    const isDark = mapTheme === 'dark';
    const foundation = MAP_FOUNDATION_TOKENS[mapTheme];
    const haloAccent = isDark
      ? MAP_OPERATIONAL_COLORS.selectedRouteDark
      : MAP_OPERATIONAL_COLORS.selectedRouteLight;

    if (!map.getLayer(MAP_LAYER_IDS.demandCircles)) {
      map.addLayer({
        id: MAP_LAYER_IDS.demandCircles,
        type: 'circle',
        source: MAP_SOURCE_IDS.demand,
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            5,
            ['interpolate', ['linear'], ['get', 'forecastDemandKg'], 0, 17, 25_000, 24, 45_000, 31],
            8,
            ['interpolate', ['linear'], ['get', 'forecastDemandKg'], 0, 26, 25_000, 38, 45_000, 49],
            12,
            ['interpolate', ['linear'], ['get', 'forecastDemandKg'], 0, 40, 25_000, 56, 45_000, 73],
          ],
          'circle-color': haloAccent,
          // Fade opacity at city zoom so individual freight & road detail stay sharp
          'circle-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            5,
            isDark ? 0.22 : 0.2,
            9.5,
            isDark ? 0.14 : 0.12,
            12,
            0.05,
          ],
          'circle-stroke-width': 1.5,
          'circle-stroke-color': isDark ? '#14B8A6' : '#0B5E56',
          'circle-stroke-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            5,
            isDark ? 0.62 : 0.56,
            11,
            0.28,
          ],
        },
      });
    }

    if (!map.getLayer(MAP_LAYER_IDS.demandConfirmedRing)) {
      map.addLayer({
        id: MAP_LAYER_IDS.demandConfirmedRing,
        type: 'circle',
        source: MAP_SOURCE_IDS.demand,
        filter: ['>', ['get', 'confirmedCargoKg'], 0],
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 12, 8, 18, 12, 26],
          'circle-color': MAP_OPERATIONAL_COLORS.freightConfirmed,
          'circle-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.2, 11, 0.07],
          'circle-stroke-width': 1.6,
          'circle-stroke-color': isDark ? '#10B981' : '#046C4E',
          'circle-stroke-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.68, 11, 0.34],
        },
      });
    }

    if (!map.getLayer(MAP_LAYER_IDS.demandLabels)) {
      map.addLayer({
        id: MAP_LAYER_IDS.demandLabels,
        type: 'symbol',
        source: MAP_SOURCE_IDS.demand,
        layout: {
          'text-field': [
            'concat',
            ['to-string', ['/', ['get', 'forecastDemandKg'], 1000]],
            ' t demand',
          ],
          'text-size': ['interpolate', ['linear'], ['zoom'], 5, 10, 10, 11],
          'text-font': ['Noto Sans Regular'],
          'text-offset': [0, 2.85],
          'text-anchor': 'top',
          'text-allow-overlap': false,
          'text-padding': 6,
          'symbol-avoid-edges': true,
        },
        paint: {
          'text-color': foundation.primaryLabel,
          'text-halo-color': foundation.labelHalo,
          'text-halo-width': 1.6,
        },
      });
    }

    return () => {
      if (!map.getStyle()) {
        return;
      }
      for (const layerId of DEMAND_LAYER_LIST) {
        if (map.getLayer(layerId)) {
          map.removeLayer(layerId);
        }
      }
      if (map.getSource(MAP_SOURCE_IDS.demand)) {
        map.removeSource(MAP_SOURCE_IDS.demand);
      }
    };
  }, [map, isLoaded, styleVersion, mapTheme]);

  useEffect(() => {
    if (!map || !isLoaded || styleVersion === 0) {
      return;
    }
    const source = map.getSource(MAP_SOURCE_IDS.demand) as GeoJSONSource | undefined;
    source?.setData(data);
  }, [map, isLoaded, styleVersion, data]);

  useEffect(() => {
    if (!map || !isLoaded || styleVersion === 0) {
      return;
    }
    const visibilityValue = visible ? 'visible' : 'none';
    for (const layerId of DEMAND_LAYER_LIST) {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', visibilityValue);
      }
    }
  }, [map, isLoaded, styleVersion, visible]);

  return null;
}
