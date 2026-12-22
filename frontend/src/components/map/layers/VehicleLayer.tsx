import { useEffect, useRef } from 'react';
import type {
  ExpressionSpecification,
  GeoJSONSource,
  Map as MapLibreMap,
  MapLayerMouseEvent,
} from 'maplibre-gl';
import { MAP_LAYER_IDS, MAP_SOURCE_IDS } from '../map.config';
import type { MapTheme, VehicleFeatureCollection } from '../map.types';
import { ensureMapMarkerIcons, MAP_ICON_IDS } from '../utils/markerIcons';

export interface VehicleLayerProps {
  map: MapLibreMap | null;
  isLoaded: boolean;
  styleVersion: number;
  mapTheme: MapTheme;
  data: VehicleFeatureCollection;
  visible: boolean;
  onSelectVehicle?: (vehicleId: string | null) => void;
}

const VEHICLE_ICON_EXPRESSION: ExpressionSpecification = [
  'match',
  ['get', 'status'],
  'eligible',
  MAP_ICON_IDS.vehicleEligible,
  'pending_verification',
  MAP_ICON_IDS.vehiclePending,
  'ineligible',
  MAP_ICON_IDS.vehicleIneligible,
  MAP_ICON_IDS.vehicleEligible,
];

const SELECTED_RING_LAYER_ID = 'vahaniq-vehicles-selected-ring';

/**
 * Renders fleet vehicle positions with crisp truck symbol icons, eligibility semantics,
 * and adaptive light/dark labels + selection ring.
 */
export function VehicleLayer({
  map,
  isLoaded,
  styleVersion,
  mapTheme,
  data,
  visible,
  onSelectVehicle,
}: VehicleLayerProps) {
  const onSelectVehicleRef = useRef(onSelectVehicle);
  const dataRef = useRef(data);

  useEffect(() => {
    onSelectVehicleRef.current = onSelectVehicle;
  }, [onSelectVehicle]);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  useEffect(() => {
    if (!map || !isLoaded || styleVersion === 0) {
      return;
    }

    ensureMapMarkerIcons(map);

    if (!map.getSource(MAP_SOURCE_IDS.vehicles)) {
      map.addSource(MAP_SOURCE_IDS.vehicles, {
        type: 'geojson',
        data: dataRef.current,
      });
    }

    const isDark = mapTheme === 'dark';

    if (!map.getLayer(SELECTED_RING_LAYER_ID)) {
      map.addLayer({
        id: SELECTED_RING_LAYER_ID,
        type: 'circle',
        source: MAP_SOURCE_IDS.vehicles,
        filter: ['==', ['get', 'isSelected'], true],
        paint: {
          'circle-radius': 19,
          'circle-color': '#0d9488',
          'circle-opacity': 0.22,
          'circle-stroke-width': 2,
          'circle-stroke-color': isDark ? '#2dd4bf' : '#0d9488',
        },
      });
    }

    if (!map.getLayer(MAP_LAYER_IDS.vehiclesCircle)) {
      map.addLayer({
        id: MAP_LAYER_IDS.vehiclesCircle,
        type: 'symbol',
        source: MAP_SOURCE_IDS.vehicles,
        layout: {
          'icon-image': VEHICLE_ICON_EXPRESSION,
          'icon-size': 0.88,
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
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
          'text-offset': [0, 1.45],
          'text-anchor': 'top',
          'text-allow-overlap': false,
        },
        paint: {
          'text-color': isDark ? '#f1f5f9' : '#071827',
          'text-halo-color': isDark ? '#0b1623' : '#f8fafc',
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
  }, [map, isLoaded, styleVersion, mapTheme]);

  useEffect(() => {
    if (!map || !isLoaded || styleVersion === 0) {
      return;
    }
    const source = map.getSource(MAP_SOURCE_IDS.vehicles) as GeoJSONSource | undefined;
    source?.setData(data);
  }, [map, isLoaded, styleVersion, data]);

  useEffect(() => {
    if (!map || !isLoaded || styleVersion === 0) {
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
  }, [map, isLoaded, styleVersion, visible]);

  return null;
}
