import { useEffect, useRef } from 'react';
import type { GeoJSONSource, Map as MapLibreMap, MapLayerMouseEvent } from 'maplibre-gl';
import { MAP_LAYER_IDS, MAP_SOURCE_IDS } from '../map.config';
import type { DemandFeatureCollection, MapRegionId, MapTheme } from '../map.types';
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
  selectedRegion?: MapRegionId;
  demandVariant?: 'overview' | 'verified' | 'nationwide';
  visible: boolean;
  onSelectDemandRegion?: (region: string) => void;
}

const MACRO_CIRCLE_LAYER_ID = 'vahaniq-demand-macro-circles';
const MACRO_LABEL_LAYER_ID = 'vahaniq-demand-macro-labels';

const DEMAND_LAYER_LIST = [
  MACRO_CIRCLE_LAYER_ID,
  MACRO_LABEL_LAYER_ID,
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
  selectedRegion = 'all',
  demandVariant = 'overview',
  visible,
  onSelectDemandRegion,
}: DemandLayerProps) {
  const dataRef = useRef(data);
  const onSelectRef = useRef(onSelectDemandRegion);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  useEffect(() => {
    onSelectRef.current = onSelectDemandRegion;
  }, [onSelectDemandRegion]);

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
    const isVerified = demandVariant === 'verified';
    const isNationwide = demandVariant === 'nationwide';
    const isProportional = isVerified || isNationwide;

    if (isNationwide && !map.getLayer(MACRO_CIRCLE_LAYER_ID)) {
      map.addLayer({
        id: MACRO_CIRCLE_LAYER_ID,
        type: 'circle',
        source: MAP_SOURCE_IDS.demand,
        maxzoom: 5.6,
        filter: ['==', ['get', 'zoomLevel'], 'macro'],
        paint: {
          'circle-radius': [
            'max',
            22,
            ['min', 56, ['*', 1.85, ['sqrt', ['coalesce', ['get', 'eligibleActiveTonnes'], 0]]]],
          ],
          'circle-color': '#0D9488',
          'circle-opacity': isDark ? 0.22 : 0.2,
          'circle-stroke-width': 1.5,
          'circle-stroke-color': isDark ? '#14B8A6' : '#087E74',
          'circle-stroke-opacity': 0.88,
        },
      });
    }

    if (isNationwide && !map.getLayer(MACRO_LABEL_LAYER_ID)) {
      map.addLayer({
        id: MACRO_LABEL_LAYER_ID,
        type: 'symbol',
        source: MAP_SOURCE_IDS.demand,
        maxzoom: 5.6,
        filter: ['==', ['get', 'zoomLevel'], 'macro'],
        layout: {
          'text-field': [
            'concat',
            ['get', 'region'],
            '\n',
            ['to-string', ['coalesce', ['get', 'eligibleActiveTonnes'], 0]],
            ' t',
          ],
          'text-size': 10.5,
          'text-font': ['Noto Sans Regular'],
          'text-allow-overlap': false,
          'text-padding': 6,
        },
        paint: {
          'text-color': foundation.primaryLabel,
          'text-halo-color': foundation.labelHalo,
          'text-halo-width': 1.6,
        },
      });
    }

    if (!map.getLayer(MAP_LAYER_IDS.demandCircles)) {
      map.addLayer({
        id: MAP_LAYER_IDS.demandCircles,
        type: 'circle',
        source: MAP_SOURCE_IDS.demand,
        ...(isNationwide
          ? {
              minzoom: 5.6,
              filter: ['==', ['get', 'zoomLevel'], 'city'],
            }
          : {}),
        paint: isProportional
          ? {
              // Proportional area scaling: Radius = scalingFactor * sqrt(demandTonnes) with readable bounds
              'circle-radius': [
                'interpolate',
                ['linear'],
                ['zoom'],
                5,
                ['max', 12, ['min', 36, ['*', 2.6, ['sqrt', ['coalesce', ['get', 'eligibleActiveTonnes'], 0]]]]],
                8,
                ['max', 15, ['min', 44, ['*', 3.4, ['sqrt', ['coalesce', ['get', 'eligibleActiveTonnes'], 0]]]]],
                12,
                ['max', 18, ['min', 52, ['*', 4.4, ['sqrt', ['coalesce', ['get', 'eligibleActiveTonnes'], 0]]]]],
              ],
              'circle-color': '#0D9488',
              'circle-opacity': isDark ? 0.22 : 0.2,
              'circle-stroke-width': 1.5,
              'circle-stroke-color': isDark ? '#14B8A6' : '#087E74',
              'circle-stroke-opacity': 0.85,
            }
          : {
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

    // Verified & nationwide modes avoid excessive concentric rings
    if (!isProportional && !map.getLayer(MAP_LAYER_IDS.demandConfirmedRing)) {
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
        ...(isNationwide
          ? {
              minzoom: 5.6,
              filter: ['==', ['get', 'zoomLevel'], 'city'],
            }
          : {}),
        layout: {
          'text-field': isNationwide
            ? [
                'concat',
                ['get', 'region'],
                ' · ',
                ['to-string', ['coalesce', ['get', 'eligibleActiveTonnes'], 0]],
                ' t',
              ]
            : isVerified
              ? [
                  'concat',
                  ['to-string', ['coalesce', ['get', 'eligibleActiveTonnes'], 0]],
                  ' t active',
                ]
              : [
                  'concat',
                  ['to-string', ['/', ['get', 'forecastDemandKg'], 1000]],
                  ' t demand',
                ],
          'text-size': ['interpolate', ['linear'], ['zoom'], 5, 10, 10, 11],
          'text-font': ['Noto Sans Regular'],
          'text-offset': [0, 2.25],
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

    const handleDemandClick = (event: MapLayerMouseEvent) => {
      const region = event.features?.[0]?.properties?.['region'];
      if (typeof region === 'string' && onSelectRef.current) {
        onSelectRef.current(region);
      }
    };
    const handleMouseEnter = () => {
      if (onSelectRef.current) {
        map.getCanvas().style.cursor = 'pointer';
      }
    };
    const handleMouseLeave = () => {
      if (onSelectRef.current) {
        map.getCanvas().style.cursor = '';
      }
    };

    map.on('click', MACRO_CIRCLE_LAYER_ID, handleDemandClick);
    map.on('click', MAP_LAYER_IDS.demandCircles, handleDemandClick);
    map.on('click', MAP_LAYER_IDS.demandConfirmedRing, handleDemandClick);
    map.on('mouseenter', MACRO_CIRCLE_LAYER_ID, handleMouseEnter);
    map.on('mouseleave', MACRO_CIRCLE_LAYER_ID, handleMouseLeave);
    map.on('mouseenter', MAP_LAYER_IDS.demandCircles, handleMouseEnter);
    map.on('mouseleave', MAP_LAYER_IDS.demandCircles, handleMouseLeave);

    return () => {
      if (!map.getStyle()) {
        return;
      }
      map.off('click', MACRO_CIRCLE_LAYER_ID, handleDemandClick);
      map.off('click', MAP_LAYER_IDS.demandCircles, handleDemandClick);
      map.off('click', MAP_LAYER_IDS.demandConfirmedRing, handleDemandClick);
      map.off('mouseenter', MACRO_CIRCLE_LAYER_ID, handleMouseEnter);
      map.off('mouseleave', MACRO_CIRCLE_LAYER_ID, handleMouseLeave);
      map.off('mouseenter', MAP_LAYER_IDS.demandCircles, handleMouseEnter);
      map.off('mouseleave', MAP_LAYER_IDS.demandCircles, handleMouseLeave);
      for (const layerId of DEMAND_LAYER_LIST) {
        if (map.getLayer(layerId)) {
          map.removeLayer(layerId);
        }
      }
      if (map.getSource(MAP_SOURCE_IDS.demand)) {
        map.removeSource(MAP_SOURCE_IDS.demand);
      }
    };
  }, [map, isLoaded, styleVersion, mapTheme, demandVariant]);

  // Highlight selected regional demand circle smoothly without recreating layers
  useEffect(() => {
    if (!map || !isLoaded || styleVersion === 0) return;
    const isDark = mapTheme === 'dark';
    const isVerified = demandVariant === 'verified' || demandVariant === 'nationwide';
    const activeRegion = selectedRegion !== 'all' ? String(selectedRegion) : '';
    for (const layerId of [MAP_LAYER_IDS.demandCircles, MACRO_CIRCLE_LAYER_ID]) {
      if (map.getLayer(layerId)) {
        map.setPaintProperty(layerId, 'circle-stroke-width', [
          'case',
          ['==', ['get', 'region'], activeRegion],
          2.6,
          1.5,
        ]);
        map.setPaintProperty(layerId, 'circle-opacity', [
          'case',
          ['==', ['get', 'region'], activeRegion],
          isDark ? 0.3 : 0.28,
          isVerified
            ? isDark
              ? 0.22
              : 0.2
            : ['interpolate', ['linear'], ['zoom'], 5, isDark ? 0.22 : 0.2, 9.5, isDark ? 0.14 : 0.12, 12, 0.05],
        ]);
      }
    }
  }, [map, isLoaded, styleVersion, mapTheme, demandVariant, selectedRegion]);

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
