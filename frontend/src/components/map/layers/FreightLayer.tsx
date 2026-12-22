import { useEffect, useMemo, useRef } from 'react';
import type {
  ExpressionSpecification,
  GeoJSONSource,
  Map as MapLibreMap,
  MapLayerMouseEvent,
} from 'maplibre-gl';
import { MAP_LAYER_IDS, MAP_SOURCE_IDS } from '../map.config';
import type {
  DestinationFeatureCollection,
  FreightFeatureCollection,
  FreightFeatureProperties,
  MapTheme,
} from '../map.types';
import { MAP_FOUNDATION_TOKENS } from '../theme/mapTheme.tokens';
import { ensureMapMarkerIcons, MAP_ICON_IDS } from '../utils/markerIcons';

export interface FreightHoverInfo {
  properties: FreightFeatureProperties;
  x: number;
  y: number;
}

export interface FreightLayerProps {
  map: MapLibreMap | null;
  isLoaded: boolean;
  styleVersion: number;
  mapTheme: MapTheme;
  data: FreightFeatureCollection;
  selectedFreightId: string | null;
  selectedDestinationData: DestinationFeatureCollection;
  visible: boolean;
  onSelectFreight?: (freightId: string | null) => void;
  onHoverFreight?: (info: FreightHoverInfo | null) => void;
}

const CLUSTER_HALO_LAYER_ID = 'fleetai-freight-cluster-halo';

const FREIGHT_LAYER_LIST = [
  CLUSTER_HALO_LAYER_ID,
  MAP_LAYER_IDS.freightClusters,
  MAP_LAYER_IDS.freightClusterCount,
  MAP_LAYER_IDS.freightUnclusteredHalo,
  MAP_LAYER_IDS.freightUnclustered,
  MAP_LAYER_IDS.freightUnclusteredLabel,
  MAP_LAYER_IDS.freightSelectedRing,
  MAP_LAYER_IDS.freightSelectedCore,
  MAP_LAYER_IDS.freightSelectedLabel,
  MAP_LAYER_IDS.destinationRing,
  MAP_LAYER_IDS.destinationCore,
  MAP_LAYER_IDS.destinationLabel,
] as const;

const STATUS_ICON_EXPRESSION: ExpressionSpecification = [
  'match',
  ['get', 'availabilityStatus'],
  'confirmed',
  MAP_ICON_IDS.freightConfirmed,
  'available',
  MAP_ICON_IDS.freightAvailable,
  'unconfirmed',
  MAP_ICON_IDS.freightUnconfirmed,
  'unavailable',
  MAP_ICON_IDS.freightUnavailable,
  MAP_ICON_IDS.freightUnavailable,
];

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Freight pickup markers & concentric clusters (actual GeoJSON record count —
 * distinct from regional cargo demand tonnage), plus compact hover preview.
 */
export function FreightLayer({
  map,
  isLoaded,
  styleVersion,
  mapTheme,
  data,
  selectedFreightId,
  selectedDestinationData,
  visible,
  onSelectFreight,
  onHoverFreight,
}: FreightLayerProps) {
  const onSelectFreightRef = useRef(onSelectFreight);
  const onHoverFreightRef = useRef(onHoverFreight);
  const dataRef = useRef(data);
  const selectedDestRef = useRef(selectedDestinationData);

  useEffect(() => {
    onSelectFreightRef.current = onSelectFreight;
    onHoverFreightRef.current = onHoverFreight;
  }, [onSelectFreight, onHoverFreight]);

  const selectedHighlightData = useMemo<FreightFeatureCollection>(() => {
    if (!selectedFreightId) {
      return { type: 'FeatureCollection', features: [] };
    }
    const matched = data.features.filter(
      (feature) => feature.properties.id === selectedFreightId,
    );
    return { type: 'FeatureCollection', features: matched };
  }, [data, selectedFreightId]);

  const selectedHighlightRef = useRef(selectedHighlightData);

  useEffect(() => {
    dataRef.current = data;
    selectedDestRef.current = selectedDestinationData;
    selectedHighlightRef.current = selectedHighlightData;
  }, [data, selectedDestinationData, selectedHighlightData]);

  useEffect(() => {
    if (!map || !isLoaded || styleVersion === 0) {
      return;
    }

    ensureMapMarkerIcons(map);

    if (!map.getSource(MAP_SOURCE_IDS.freight)) {
      map.addSource(MAP_SOURCE_IDS.freight, {
        type: 'geojson',
        data: dataRef.current,
        cluster: true,
        clusterMaxZoom: 12,
        clusterRadius: 42,
      });
    }

    if (!map.getSource(MAP_SOURCE_IDS.freightHighlight)) {
      map.addSource(MAP_SOURCE_IDS.freightHighlight, {
        type: 'geojson',
        data: selectedHighlightRef.current,
      });
    }

    if (!map.getSource(MAP_SOURCE_IDS.selectedDestination)) {
      map.addSource(MAP_SOURCE_IDS.selectedDestination, {
        type: 'geojson',
        data: selectedDestRef.current,
      });
    }

    const isDark = mapTheme === 'dark';
    const foundation = MAP_FOUNDATION_TOKENS[mapTheme];

    // 1. Soft concentric outer ring around freight clusters
    if (!map.getLayer(CLUSTER_HALO_LAYER_ID)) {
      map.addLayer({
        id: CLUSTER_HALO_LAYER_ID,
        type: 'circle',
        source: MAP_SOURCE_IDS.freight,
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': isDark ? '#2DD4BF' : '#0D9488',
          'circle-opacity': 0.22,
          'circle-radius': ['step', ['get', 'point_count'], 21, 4, 24, 10, 27],
        },
      });
    }

    // 2. Inner cluster badge (30–42px diameter)
    if (!map.getLayer(MAP_LAYER_IDS.freightClusters)) {
      map.addLayer({
        id: MAP_LAYER_IDS.freightClusters,
        type: 'circle',
        source: MAP_SOURCE_IDS.freight,
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': foundation.clusterFill,
          'circle-radius': ['step', ['get', 'point_count'], 15, 4, 18, 10, 21],
          'circle-stroke-width': 2,
          'circle-stroke-color': foundation.clusterStroke,
          'circle-opacity': 0.96,
        },
      });
    }

    // 3. Actual freight record count
    if (!map.getLayer(MAP_LAYER_IDS.freightClusterCount)) {
      map.addLayer({
        id: MAP_LAYER_IDS.freightClusterCount,
        type: 'symbol',
        source: MAP_SOURCE_IDS.freight,
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-font': ['Noto Sans Regular'],
          'text-size': 12,
          'text-allow-overlap': true,
        },
        paint: {
          'text-color': '#ffffff',
        },
      });
    }

    // 4. Unclustered package markers
    if (!map.getLayer(MAP_LAYER_IDS.freightUnclustered)) {
      map.addLayer({
        id: MAP_LAYER_IDS.freightUnclustered,
        type: 'symbol',
        source: MAP_SOURCE_IDS.freight,
        filter: ['!', ['has', 'point_count']],
        layout: {
          'icon-image': STATUS_ICON_EXPRESSION,
          'icon-size': 0.9,
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });
    }

    // 5. Compact freight ID label
    if (!map.getLayer(MAP_LAYER_IDS.freightUnclusteredLabel)) {
      map.addLayer({
        id: MAP_LAYER_IDS.freightUnclusteredLabel,
        type: 'symbol',
        source: MAP_SOURCE_IDS.freight,
        filter: ['!', ['has', 'point_count']],
        layout: {
          'text-field': ['get', 'id'],
          'text-font': ['Noto Sans Regular'],
          'text-size': 10,
          'text-offset': [0, -1.7],
          'text-anchor': 'bottom',
          'text-allow-overlap': false,
        },
        paint: {
          'text-color': foundation.primaryLabel,
          'text-halo-color': foundation.labelHalo,
          'text-halo-width': 1.5,
        },
      });
    }

    // 6. Selected destination marker (contrasting flag)
    if (!map.getLayer(MAP_LAYER_IDS.destinationCore)) {
      map.addLayer({
        id: MAP_LAYER_IDS.destinationCore,
        type: 'symbol',
        source: MAP_SOURCE_IDS.selectedDestination,
        layout: {
          'icon-image': isDark
            ? MAP_ICON_IDS.destinationDark
            : MAP_ICON_IDS.destinationLight,
          'icon-size': 0.95,
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });
    }

    if (!map.getLayer(MAP_LAYER_IDS.destinationLabel)) {
      map.addLayer({
        id: MAP_LAYER_IDS.destinationLabel,
        type: 'symbol',
        source: MAP_SOURCE_IDS.selectedDestination,
        layout: {
          'text-field': ['concat', 'Drop: ', ['get', 'destination']],
          'text-font': ['Noto Sans Regular'],
          'text-size': 11,
          'text-offset': [0, 1.55],
          'text-anchor': 'top',
          'text-allow-overlap': true,
        },
        paint: {
          'text-color': isDark ? '#e2e8f0' : '#071827',
          'text-halo-color': foundation.labelHalo,
          'text-halo-width': 1.75,
        },
      });
    }

    // 7. Selected pickup highlight (#0D9488 double ring)
    if (!map.getLayer(MAP_LAYER_IDS.freightSelectedCore)) {
      map.addLayer({
        id: MAP_LAYER_IDS.freightSelectedCore,
        type: 'symbol',
        source: MAP_SOURCE_IDS.freightHighlight,
        layout: {
          'icon-image': MAP_ICON_IDS.freightSelected,
          'icon-size': 1.0,
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });
    }

    if (!map.getLayer(MAP_LAYER_IDS.freightSelectedLabel)) {
      map.addLayer({
        id: MAP_LAYER_IDS.freightSelectedLabel,
        type: 'symbol',
        source: MAP_SOURCE_IDS.freightHighlight,
        layout: {
          'text-field': ['concat', 'Pickup: ', ['get', 'id']],
          'text-font': ['Noto Sans Regular'],
          'text-size': 11,
          'text-offset': [0, -2.0],
          'text-anchor': 'bottom',
          'text-allow-overlap': true,
        },
        paint: {
          'text-color': isDark ? '#5eead4' : '#0a6d65',
          'text-halo-color': foundation.labelHalo,
          'text-halo-width': 1.75,
        },
      });
    }

    const handleClusterClick = (event: MapLayerMouseEvent) => {
      const feature = event.features?.[0];
      const clusterId = feature?.properties?.['cluster_id'];
      if (typeof clusterId !== 'number' || feature?.geometry.type !== 'Point') {
        return;
      }

      const source = map.getSource(MAP_SOURCE_IDS.freight) as GeoJSONSource | undefined;
      if (!source) {
        return;
      }

      const [lng, lat] = feature.geometry.coordinates;
      if (typeof lng !== 'number' || typeof lat !== 'number') {
        return;
      }

      const duration = prefersReducedMotion() ? 0 : 480;
      void source
        .getClusterExpansionZoom(clusterId)
        .then((zoom) => {
          map.easeTo({
            center: [lng, lat],
            zoom: Math.min(zoom + 0.5, 14),
            duration,
          });
        })
        .catch(() => {
          map.easeTo({
            center: [lng, lat],
            zoom: Math.min(map.getZoom() + 2, 14),
            duration,
          });
        });
    };

    const handleMarkerClick = (event: MapLayerMouseEvent) => {
      const feature = event.features?.[0];
      const freightId = feature?.properties?.['id'];
      if (typeof freightId === 'string') {
        onSelectFreightRef.current?.(freightId);
      }
    };

    const handleMarkerHover = (event: MapLayerMouseEvent) => {
      map.getCanvas().style.cursor = 'pointer';
      const feature = event.features?.[0];
      const props = feature?.properties as Partial<FreightFeatureProperties> | undefined;
      if (props && typeof props.id === 'string' && props.origin && props.destination) {
        onHoverFreightRef.current?.({
          properties: {
            id: props.id,
            origin: props.origin,
            destination: props.destination,
            cargoCategory: props.cargoCategory ?? 'Freight',
            weightKg: Number(props.weightKg ?? 0),
            quotedRevenueInr: Number(props.quotedRevenueInr ?? 0),
            availabilityStatus: props.availabilityStatus ?? 'available',
            verificationStatus: props.verificationStatus ?? 'demo',
            isSynthetic: Boolean(props.isSynthetic),
          },
          x: event.point.x,
          y: event.point.y,
        });
      }
    };

    const handleMarkerLeave = () => {
      map.getCanvas().style.cursor = '';
      onHoverFreightRef.current?.(null);
    };

    const handleClusterEnter = () => {
      map.getCanvas().style.cursor = 'pointer';
    };

    const handleClusterLeave = () => {
      map.getCanvas().style.cursor = '';
    };

    map.on('click', MAP_LAYER_IDS.freightClusters, handleClusterClick);
    map.on('click', MAP_LAYER_IDS.freightUnclustered, handleMarkerClick);
    map.on('click', MAP_LAYER_IDS.freightSelectedCore, handleMarkerClick);
    map.on('mouseenter', MAP_LAYER_IDS.freightClusters, handleClusterEnter);
    map.on('mouseleave', MAP_LAYER_IDS.freightClusters, handleClusterLeave);
    map.on('mousemove', MAP_LAYER_IDS.freightUnclustered, handleMarkerHover);
    map.on('mouseleave', MAP_LAYER_IDS.freightUnclustered, handleMarkerLeave);
    map.on('mousemove', MAP_LAYER_IDS.freightSelectedCore, handleMarkerHover);
    map.on('mouseleave', MAP_LAYER_IDS.freightSelectedCore, handleMarkerLeave);

    return () => {
      map.off('click', MAP_LAYER_IDS.freightClusters, handleClusterClick);
      map.off('click', MAP_LAYER_IDS.freightUnclustered, handleMarkerClick);
      map.off('click', MAP_LAYER_IDS.freightSelectedCore, handleMarkerClick);
      map.off('mouseenter', MAP_LAYER_IDS.freightClusters, handleClusterEnter);
      map.off('mouseleave', MAP_LAYER_IDS.freightClusters, handleClusterLeave);
      map.off('mousemove', MAP_LAYER_IDS.freightUnclustered, handleMarkerHover);
      map.off('mouseleave', MAP_LAYER_IDS.freightUnclustered, handleMarkerLeave);
      map.off('mousemove', MAP_LAYER_IDS.freightSelectedCore, handleMarkerHover);
      map.off('mouseleave', MAP_LAYER_IDS.freightSelectedCore, handleMarkerLeave);

      if (!map.getStyle()) {
        return;
      }

      for (const layerId of FREIGHT_LAYER_LIST) {
        if (map.getLayer(layerId)) {
          map.removeLayer(layerId);
        }
      }
      if (map.getSource(MAP_SOURCE_IDS.selectedDestination)) {
        map.removeSource(MAP_SOURCE_IDS.selectedDestination);
      }
      if (map.getSource(MAP_SOURCE_IDS.freightHighlight)) {
        map.removeSource(MAP_SOURCE_IDS.freightHighlight);
      }
      if (map.getSource(MAP_SOURCE_IDS.freight)) {
        map.removeSource(MAP_SOURCE_IDS.freight);
      }
    };
  }, [map, isLoaded, styleVersion, mapTheme]);

  useEffect(() => {
    if (!map || !isLoaded || styleVersion === 0) {
      return;
    }
    const source = map.getSource(MAP_SOURCE_IDS.freight) as GeoJSONSource | undefined;
    source?.setData(data);
  }, [map, isLoaded, styleVersion, data]);

  useEffect(() => {
    if (!map || !isLoaded || styleVersion === 0) {
      return;
    }
    const source = map.getSource(MAP_SOURCE_IDS.freightHighlight) as
      | GeoJSONSource
      | undefined;
    source?.setData(selectedHighlightData);
  }, [map, isLoaded, styleVersion, selectedHighlightData]);

  useEffect(() => {
    if (!map || !isLoaded || styleVersion === 0) {
      return;
    }
    const source = map.getSource(MAP_SOURCE_IDS.selectedDestination) as
      | GeoJSONSource
      | undefined;
    source?.setData(selectedDestinationData);
  }, [map, isLoaded, styleVersion, selectedDestinationData]);

  useEffect(() => {
    if (!map || !isLoaded || styleVersion === 0) {
      return;
    }
    const visibilityValue = visible ? 'visible' : 'none';
    for (const layerId of FREIGHT_LAYER_LIST) {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', visibilityValue);
      }
    }
  }, [map, isLoaded, styleVersion, visible]);

  return null;
}
