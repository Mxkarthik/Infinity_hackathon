import { useEffect } from 'react';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { MAP_LAYER_IDS, MAP_SOURCE_IDS } from '../map.config';
import type { DemandFeatureCollection } from '../map.types';

export interface DemandLayerProps {
  map: MapLibreMap | null;
  isLoaded: boolean;
  data: DemandFeatureCollection;
  visible: boolean;
}

const DEMAND_LAYER_LIST = [
  MAP_LAYER_IDS.demandCircles,
  MAP_LAYER_IDS.demandConfirmedRing,
  MAP_LAYER_IDS.demandLabels,
] as const;

/**
 * Renders toggleable proportional circles representing synthetic regional demand.
 * Visually separated from individual freight markers and confirmed cargo counts.
 */
export function DemandLayer({ map, isLoaded, data, visible }: DemandLayerProps) {
  useEffect(() => {
    if (!map || !isLoaded) {
      return;
    }

    if (!map.getSource(MAP_SOURCE_IDS.demand)) {
      map.addSource(MAP_SOURCE_IDS.demand, {
        type: 'geojson',
        data,
      });
    }

    // Proportional forecast demand circle (soft teal/slate translucent halo)
    if (!map.getLayer(MAP_LAYER_IDS.demandCircles)) {
      map.addLayer({
        id: MAP_LAYER_IDS.demandCircles,
        type: 'circle',
        source: MAP_SOURCE_IDS.demand,
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['get', 'forecastDemandKg'],
            0,
            18,
            25_000,
            30,
            30_000,
            36,
            45_000,
            46,
            60_000,
            54,
          ],
          'circle-color': '#0d7a78',
          'circle-opacity': 0.14,
          'circle-stroke-width': 1.5,
          'circle-stroke-color': '#0f6b6b',
          'circle-stroke-opacity': 0.55,
        },
      });
    }

    // Inner ring only when confirmed cargo exists in the region
    if (!map.getLayer(MAP_LAYER_IDS.demandConfirmedRing)) {
      map.addLayer({
        id: MAP_LAYER_IDS.demandConfirmedRing,
        type: 'circle',
        source: MAP_SOURCE_IDS.demand,
        filter: ['>', ['get', 'confirmedCargoKg'], 0],
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['get', 'confirmedCargoKg'],
            0,
            10,
            8_000,
            18,
            20_000,
            26,
          ],
          'circle-color': '#059669',
          'circle-opacity': 0.16,
          'circle-stroke-width': 2,
          'circle-stroke-color': '#059669',
          'circle-stroke-opacity': 0.75,
        },
      });
    }

    // Region forecast label placed below the proportional demand circle
    if (!map.getLayer(MAP_LAYER_IDS.demandLabels)) {
      map.addLayer({
        id: MAP_LAYER_IDS.demandLabels,
        type: 'symbol',
        source: MAP_SOURCE_IDS.demand,
        layout: {
          'text-field': [
            'concat',
            ['get', 'region'],
            '\n',
            ['to-string', ['/', ['get', 'forecastDemandKg'], 1000]],
            ' t forecast',
          ],
          'text-size': 11,
          'text-font': ['Noto Sans Regular'],
          'text-offset': [0, 3.1],
          'text-anchor': 'top',
          'text-allow-overlap': false,
        },
        paint: {
          'text-color': '#0f172a',
          'text-halo-color': '#ffffff',
          'text-halo-width': 1.5,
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
  }, [map, isLoaded]); // eslint-disable-line react-hooks/exhaustive-deps

  // Update source data without recreating the source or map
  useEffect(() => {
    if (!map || !isLoaded) {
      return;
    }
    const source = map.getSource(MAP_SOURCE_IDS.demand) as GeoJSONSource | undefined;
    source?.setData(data);
  }, [map, isLoaded, data]);

  // Toggle visibility
  useEffect(() => {
    if (!map || !isLoaded) {
      return;
    }
    const visibilityValue = visible ? 'visible' : 'none';
    for (const layerId of DEMAND_LAYER_LIST) {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', visibilityValue);
      }
    }
  }, [map, isLoaded, visible]);

  return null;
}
