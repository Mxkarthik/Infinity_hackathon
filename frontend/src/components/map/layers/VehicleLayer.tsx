import { useEffect, useRef } from 'react';
import type {
  ExpressionSpecification,
  GeoJSONSource,
  Map as MapLibreMap,
  MapLayerMouseEvent,
} from 'maplibre-gl';
import { MAP_LAYER_IDS, MAP_SOURCE_IDS } from '../map.config';
import type { VehicleFeatureCollection } from '../map.types';

export interface VehicleLayerProps {
  map: MapLibreMap | null;
  isLoaded: boolean;
  data: VehicleFeatureCollection;
  visible: boolean;
  onSelectVehicle?: (vehicleId: string | null) => void;
}

const VEHICLE_STATUS_COLOR: ExpressionSpecification = [
  'match',
  ['get', 'status'],
  'eligible',
  '#059669',
  'pending_verification',
  '#d97706',
  'ineligible',
  '#dc2626',
  '#0f172a',
];

const SELECTED_RING_LAYER_ID = 'vahaniq-vehicles-selected-ring';

/**
 * Reusable MapLibre layer rendering fleet vehicle locations with eligibility
 * semantics (emerald: eligible, amber: pending verification, red: ineligible)
 * and a distinct dark highlight ring for the selected/pinned vehicle.
 */
export function VehicleLayer({
  map,
  isLoaded,
  data,
  visible,
  onSelectVehicle,
}: VehicleLayerProps) {
  const onSelectVehicleRef = useRef(onSelectVehicle);

  useEffect(() => {
    onSelectVehicleRef.current = onSelectVehicle;
  }, [onSelectVehicle]);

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

    if (!map.getLayer(SELECTED_RING_LAYER_ID)) {
      map.addLayer({
        id: SELECTED_RING_LAYER_ID,
        type: 'circle',
        source: MAP_SOURCE_IDS.vehicles,
        filter: ['==', ['get', 'isSelected'], true],
        paint: {
          'circle-radius': 16,
          'circle-color': VEHICLE_STATUS_COLOR,
          'circle-opacity': 0.22,
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#0f172a',
        },
      });
    }

    if (!map.getLayer(MAP_LAYER_IDS.vehiclesCircle)) {
      map.addLayer({
        id: MAP_LAYER_IDS.vehiclesCircle,
        type: 'circle',
        source: MAP_SOURCE_IDS.vehicles,
        paint: {
          'circle-radius': 8,
          'circle-color': VEHICLE_STATUS_COLOR,
          'circle-stroke-width': 2.5,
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
          'text-offset': [0, 1.35],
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

    const handleClick = (event: MapLayerMouseEvent) => {
      const feature = event.features?.[0];
      const vehicleId = feature?.properties?.['id'];
      if (typeof vehicleId === 'string') {
        onSelectVehicleRef.current?.(vehicleId);
      }
    };

    const handleEnter = () => {
      map.getCanvas().style.cursor = 'pointer';
    };

    const handleLeave = () => {
      map.getCanvas().style.cursor = '';
    };

    map.on('click', MAP_LAYER_IDS.vehiclesCircle, handleClick);
    map.on('mouseenter', MAP_LAYER_IDS.vehiclesCircle, handleEnter);
    map.on('mouseleave', MAP_LAYER_IDS.vehiclesCircle, handleLeave);

    return () => {
      map.off('click', MAP_LAYER_IDS.vehiclesCircle, handleClick);
      map.off('mouseenter', MAP_LAYER_IDS.vehiclesCircle, handleEnter);
      map.off('mouseleave', MAP_LAYER_IDS.vehiclesCircle, handleLeave);

      if (!map.getStyle()) {
        return;
      }
      if (map.getLayer(MAP_LAYER_IDS.vehiclesLabel)) {
        map.removeLayer(MAP_LAYER_IDS.vehiclesLabel);
      }
      if (map.getLayer(MAP_LAYER_IDS.vehiclesCircle)) {
        map.removeLayer(MAP_LAYER_IDS.vehiclesCircle);
      }
      if (map.getLayer(SELECTED_RING_LAYER_ID)) {
        map.removeLayer(SELECTED_RING_LAYER_ID);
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
    for (const layerId of [
      SELECTED_RING_LAYER_ID,
      MAP_LAYER_IDS.vehiclesCircle,
      MAP_LAYER_IDS.vehiclesLabel,
    ]) {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', visibilityValue);
      }
    }
  }, [map, isLoaded, visible]);

  return null;
}
