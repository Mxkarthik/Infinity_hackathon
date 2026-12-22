import { useEffect, useMemo, useRef } from 'react';
import type {
  ExpressionSpecification,
  GeoJSONSource,
  Map as MapLibreMap,
  MapLayerMouseEvent,
} from 'maplibre-gl';
import {
  FREIGHT_STATUS_COLORS,
  MAP_LAYER_IDS,
  MAP_SOURCE_IDS,
} from '../map.config';
import type {
  DestinationFeatureCollection,
  FreightFeatureCollection,
} from '../map.types';

export interface FreightLayerProps {
  map: MapLibreMap | null;
  isLoaded: boolean;
  data: FreightFeatureCollection;
  selectedFreightId: string | null;
  selectedDestinationData: DestinationFeatureCollection;
  visible: boolean;
  onSelectFreight?: (freightId: string | null) => void;
}

const FREIGHT_LAYER_LIST = [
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

const STATUS_COLOR_EXPRESSION: ExpressionSpecification = [
  'match',
  ['get', 'availabilityStatus'],
  'confirmed',
  FREIGHT_STATUS_COLORS.confirmed,
  'available',
  FREIGHT_STATUS_COLORS.available,
  'unconfirmed',
  FREIGHT_STATUS_COLORS.unconfirmed,
  'unavailable',
  FREIGHT_STATUS_COLORS.unavailable,
  '#64748b',
];

/**
 * Renders clustered freight pickup markers, highlighted active pickup marker,
 * and the selected shipment's destination marker.
 *
 * Intentionally does NOT draw fabricated road lines between pickup and destination.
 */
export function FreightLayer({
  map,
  isLoaded,
  data,
  selectedFreightId,
  selectedDestinationData,
  visible,
  onSelectFreight,
}: FreightLayerProps) {
  const onSelectFreightRef = useRef(onSelectFreight);

  useEffect(() => {
    onSelectFreightRef.current = onSelectFreight;
  }, [onSelectFreight]);

  // Isolate selected freight into its own non-clustered highlight source so it stays
  // prominently highlighted even at overview zoom levels where clusters are active.
  const selectedHighlightData = useMemo<FreightFeatureCollection>(() => {
    if (!selectedFreightId) {
      return { type: 'FeatureCollection', features: [] };
    }
    const matched = data.features.filter(
      (feature) => feature.properties.id === selectedFreightId,
    );
    return { type: 'FeatureCollection', features: matched };
  }, [data, selectedFreightId]);

  useEffect(() => {
    if (!map || !isLoaded) {
      return;
    }

    if (!map.getSource(MAP_SOURCE_IDS.freight)) {
      map.addSource(MAP_SOURCE_IDS.freight, {
        type: 'geojson',
        data,
        cluster: true,
        clusterMaxZoom: 12,
        clusterRadius: 42,
      });
    }

    if (!map.getSource(MAP_SOURCE_IDS.freightHighlight)) {
      map.addSource(MAP_SOURCE_IDS.freightHighlight, {
        type: 'geojson',
        data: selectedHighlightData,
      });
    }

    if (!map.getSource(MAP_SOURCE_IDS.selectedDestination)) {
      map.addSource(MAP_SOURCE_IDS.selectedDestination, {
        type: 'geojson',
        data: selectedDestinationData,
      });
    }

    // 1. Cluster circles
    if (!map.getLayer(MAP_LAYER_IDS.freightClusters)) {
      map.addLayer({
        id: MAP_LAYER_IDS.freightClusters,
        type: 'circle',
        source: MAP_SOURCE_IDS.freight,
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': '#0f172a',
          'circle-radius': [
            'step',
            ['get', 'point_count'],
            16,
            4,
            20,
            10,
            24,
          ],
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#ffffff',
          'circle-opacity': 0.92,
        },
      });
    }

    // 2. Cluster count label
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

    // 3. Unclustered freight marker halo
    if (!map.getLayer(MAP_LAYER_IDS.freightUnclusteredHalo)) {
      map.addLayer({
        id: MAP_LAYER_IDS.freightUnclusteredHalo,
        type: 'circle',
        source: MAP_SOURCE_IDS.freight,
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': STATUS_COLOR_EXPRESSION,
          'circle-opacity': 0.18,
          'circle-radius': 14,
        },
      });
    }

    // 4. Unclustered freight marker dot
    if (!map.getLayer(MAP_LAYER_IDS.freightUnclustered)) {
      map.addLayer({
        id: MAP_LAYER_IDS.freightUnclustered,
        type: 'circle',
        source: MAP_SOURCE_IDS.freight,
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': STATUS_COLOR_EXPRESSION,
          'circle-radius': 8,
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#ffffff',
        },
      });
    }

    // 5. Unclustered freight ID label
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
          'text-offset': [0, -1.65],
          'text-anchor': 'bottom',
          'text-allow-overlap': false,
        },
        paint: {
          'text-color': '#0f172a',
          'text-halo-color': '#ffffff',
          'text-halo-width': 1.5,
        },
      });
    }

    // 6. Selected destination marker (shown when a freight opportunity is selected)
    if (!map.getLayer(MAP_LAYER_IDS.destinationRing)) {
      map.addLayer({
        id: MAP_LAYER_IDS.destinationRing,
        type: 'circle',
        source: MAP_SOURCE_IDS.selectedDestination,
        paint: {
          'circle-color': '#ffffff',
          'circle-radius': 12,
          'circle-stroke-width': 3,
          'circle-stroke-color': '#0f6b6b',
        },
      });
    }

    if (!map.getLayer(MAP_LAYER_IDS.destinationCore)) {
      map.addLayer({
        id: MAP_LAYER_IDS.destinationCore,
        type: 'circle',
        source: MAP_SOURCE_IDS.selectedDestination,
        paint: {
          'circle-color': '#0f6b6b',
          'circle-radius': 4,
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
          'text-color': '#0a4d4d',
          'text-halo-color': '#ffffff',
          'text-halo-width': 1.75,
        },
      });
    }

    // 7. Selected freight pickup highlight (always rendered on top)
    if (!map.getLayer(MAP_LAYER_IDS.freightSelectedRing)) {
      map.addLayer({
        id: MAP_LAYER_IDS.freightSelectedRing,
        type: 'circle',
        source: MAP_SOURCE_IDS.freightHighlight,
        paint: {
          'circle-color': STATUS_COLOR_EXPRESSION,
          'circle-opacity': 0.24,
          'circle-radius': 20,
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#0f172a',
        },
      });
    }

    if (!map.getLayer(MAP_LAYER_IDS.freightSelectedCore)) {
      map.addLayer({
        id: MAP_LAYER_IDS.freightSelectedCore,
        type: 'circle',
        source: MAP_SOURCE_IDS.freightHighlight,
        paint: {
          'circle-color': STATUS_COLOR_EXPRESSION,
          'circle-radius': 10,
          'circle-stroke-width': 3,
          'circle-stroke-color': '#ffffff',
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
          'text-color': '#0f172a',
          'text-halo-color': '#ffffff',
          'text-halo-width': 1.75,
        },
      });
    }

    // Cluster click handler — smoothly expands cluster using MapLibre v6 Promise API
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

      void source
        .getClusterExpansionZoom(clusterId)
        .then((zoom) => {
          map.easeTo({
            center: [lng, lat],
            zoom: Math.min(zoom + 0.5, 14),
            duration: 500,
          });
        })
        .catch(() => {
          map.easeTo({
            center: [lng, lat],
            zoom: Math.min(map.getZoom() + 2, 14),
            duration: 450,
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

    const handleMouseEnter = () => {
      map.getCanvas().style.cursor = 'pointer';
    };

    const handleMouseLeave = () => {
      map.getCanvas().style.cursor = '';
    };

    map.on('click', MAP_LAYER_IDS.freightClusters, handleClusterClick);
    map.on('click', MAP_LAYER_IDS.freightUnclustered, handleMarkerClick);
    map.on('click', MAP_LAYER_IDS.freightSelectedCore, handleMarkerClick);
    map.on('mouseenter', MAP_LAYER_IDS.freightClusters, handleMouseEnter);
    map.on('mouseleave', MAP_LAYER_IDS.freightClusters, handleMouseLeave);
    map.on('mouseenter', MAP_LAYER_IDS.freightUnclustered, handleMouseEnter);
    map.on('mouseleave', MAP_LAYER_IDS.freightUnclustered, handleMouseLeave);
    map.on('mouseenter', MAP_LAYER_IDS.freightSelectedCore, handleMouseEnter);
    map.on('mouseleave', MAP_LAYER_IDS.freightSelectedCore, handleMouseLeave);

    return () => {
      map.off('click', MAP_LAYER_IDS.freightClusters, handleClusterClick);
      map.off('click', MAP_LAYER_IDS.freightUnclustered, handleMarkerClick);
      map.off('click', MAP_LAYER_IDS.freightSelectedCore, handleMarkerClick);
      map.off('mouseenter', MAP_LAYER_IDS.freightClusters, handleMouseEnter);
      map.off('mouseleave', MAP_LAYER_IDS.freightClusters, handleMouseLeave);
      map.off('mouseenter', MAP_LAYER_IDS.freightUnclustered, handleMouseEnter);
      map.off('mouseleave', MAP_LAYER_IDS.freightUnclustered, handleMouseLeave);
      map.off('mouseenter', MAP_LAYER_IDS.freightSelectedCore, handleMouseEnter);
      map.off('mouseleave', MAP_LAYER_IDS.freightSelectedCore, handleMouseLeave);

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
  }, [map, isLoaded]); // eslint-disable-line react-hooks/exhaustive-deps

  // Update main freight source data in-place
  useEffect(() => {
    if (!map || !isLoaded) {
      return;
    }
    const source = map.getSource(MAP_SOURCE_IDS.freight) as GeoJSONSource | undefined;
    source?.setData(data);
  }, [map, isLoaded, data]);

  // Update selected freight highlight source in-place
  useEffect(() => {
    if (!map || !isLoaded) {
      return;
    }
    const source = map.getSource(MAP_SOURCE_IDS.freightHighlight) as
      | GeoJSONSource
      | undefined;
    source?.setData(selectedHighlightData);
  }, [map, isLoaded, selectedHighlightData]);

  // Update selected destination marker source in-place
  useEffect(() => {
    if (!map || !isLoaded) {
      return;
    }
    const source = map.getSource(MAP_SOURCE_IDS.selectedDestination) as
      | GeoJSONSource
      | undefined;
    source?.setData(selectedDestinationData);
  }, [map, isLoaded, selectedDestinationData]);

  // Sync visibility across all freight & selection layers
  useEffect(() => {
    if (!map || !isLoaded) {
      return;
    }
    const visibilityValue = visible ? 'visible' : 'none';
    for (const layerId of FREIGHT_LAYER_LIST) {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', visibilityValue);
      }
    }
  }, [map, isLoaded, visible]);

  return null;
}
