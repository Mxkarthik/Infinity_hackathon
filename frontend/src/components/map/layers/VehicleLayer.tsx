import { useEffect } from 'react';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { MAP_LAYER_IDS, MAP_SOURCE_IDS } from '../map.config';
import type { VehicleFeatureCollection } from '../map.types';

export interface VehicleLayerProps {
  map: MapLibreMap | null;
  isLoaded: boolean;
  data: VehicleFeatureCollection;
  visible: boolean;
}

/**
 * Reusable MapLibre layer scaffold for future fleet vehicle markers (Phase 03+).
 * Receives an empty FeatureCollection during Phase 02 — no fabricated vehicles shown.
 */
export function VehicleLayer({ map, isLoaded, data, visible }: VehicleLayerProps) {
  useEffect(() => {
    if (!map || !isLoaded) {
      return;
    }

    if (!map.getSource(MAP_SOURCE_IDS.vehicles)) {
      map.addSource(MAP_SOURCE_IDS.vehicles, {
        type: 'geojson',
        data,
      });
    }

    if (!map.getLayer(MAP_LAYER_IDS.vehiclesCircle)) {
      map.addLayer({
        id: MAP_LAYER_IDS.vehiclesCircle,
        type: 'circle',
        source: MAP_SOURCE_IDS.vehicles,
        paint: {
          'circle-radius': 7,
          'circle-color': '#0f172a',
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
        },
      });
    }

    if (!map.getLayer(MAP_LAYER_IDS.vehiclesLabel)) {
      map.addLayer({
        id: MAP_LAYER_IDS.vehiclesLabel,
        type: 'symbol',
        source: MAP_SOURCE_IDS.vehicles,
        layout: {
          'text-field': ['get', 'label'],
          'text-font': ['Noto Sans Regular'],
          'text-size': 10,
          'text-offset': [0, 1.3],
          'text-anchor': 'top',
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
      if (map.getLayer(MAP_LAYER_IDS.vehiclesLabel)) {
        map.removeLayer(MAP_LAYER_IDS.vehiclesLabel);
      }
      if (map.getLayer(MAP_LAYER_IDS.vehiclesCircle)) {
        map.removeLayer(MAP_LAYER_IDS.vehiclesCircle);
      }
      if (map.getSource(MAP_SOURCE_IDS.vehicles)) {
        map.removeSource(MAP_SOURCE_IDS.vehicles);
      }
    };
  }, [map, isLoaded]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!map || !isLoaded) {
      return;
    }
    const source = map.getSource(MAP_SOURCE_IDS.vehicles) as GeoJSONSource | undefined;
    source?.setData(data);
  }, [map, isLoaded, data]);

  useEffect(() => {
    if (!map || !isLoaded) {
      return;
    }
    const visibilityValue = visible ? 'visible' : 'none';
    if (map.getLayer(MAP_LAYER_IDS.vehiclesCircle)) {
      map.setLayoutProperty(MAP_LAYER_IDS.vehiclesCircle, 'visibility', visibilityValue);
    }
    if (map.getLayer(MAP_LAYER_IDS.vehiclesLabel)) {
      map.setLayoutProperty(MAP_LAYER_IDS.vehiclesLabel, 'visibility', visibilityValue);
    }
  }, [map, isLoaded, visible]);

  return null;
}
