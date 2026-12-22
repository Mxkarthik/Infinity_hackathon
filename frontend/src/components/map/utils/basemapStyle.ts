import type { Map as MapLibreMap } from 'maplibre-gl';
import {
  MAP_FOUNDATION_TOKENS,
  type MapAppearance,
} from '../theme/mapTheme.tokens';

type PaintPropName = Parameters<MapLibreMap['setPaintProperty']>[1];
type PaintPropValue = Parameters<MapLibreMap['setPaintProperty']>[2];
type LayoutPropName = Parameters<MapLibreMap['setLayoutProperty']>[1];
type LayoutPropValue = Parameters<MapLibreMap['setLayoutProperty']>[2];

function safeSetPaint(
  map: MapLibreMap,
  layerId: string,
  property: PaintPropName,
  value: PaintPropValue,
): void {
  try {
    if (map.getLayer(layerId)) {
      map.setPaintProperty(layerId, property, value);
    }
  } catch {
    // Ignore unsupported paint properties across style variations
  }
}

function safeSetLayout(
  map: MapLibreMap,
  layerId: string,
  property: LayoutPropName,
  value: LayoutPropValue,
): void {
  try {
    if (map.getLayer(layerId)) {
      map.setLayoutProperty(layerId, property, value);
    }
  } catch {
    // Ignore unsupported layout properties across style variations
  }
}

function safeSetMinZoom(map: MapLibreMap, layerId: string, minZoom: number): void {
  try {
    if (map.getLayer(layerId)) {
      const layer = map.getLayer(layerId);
      if (layer) {
        map.setLayerZoomRange(layerId, minZoom, layer.maxzoom ?? 24);
      }
    }
  } catch {
    // Ignore if style layer doesn't support zoom range updates
  }
}

/**
 * Reusable basemap transformation utility verified against actual OpenFreeMap
 * Positron (55 layers) and Dark (47 layers) style schemas.
 * Uses centralized Fleet AI map foundation tokens and checks `map.getLayer(id)`.
 */
export function applyBasemapThemeOverrides(
  map: MapLibreMap,
  theme: MapAppearance,
): void {
  if (!map.getStyle()) {
    return;
  }

  const t = MAP_FOUNDATION_TOKENS[theme];

  if (theme === 'light') {
    safeSetPaint(map, 'background', 'background-color', t.land);
    safeSetPaint(map, 'water', 'fill-color', t.water);
    safeSetPaint(map, 'waterway', 'line-color', t.waterway);
    safeSetPaint(map, 'park', 'fill-color', t.park);
    safeSetPaint(map, 'landcover_wood', 'fill-color', t.park);
    safeSetPaint(map, 'landuse_residential', 'fill-color', t.residential);
    safeSetPaint(map, 'building', 'fill-color', t.building);
    safeSetPaint(map, 'building', 'fill-opacity', 0.42);

    safeSetPaint(map, 'highway_minor', 'line-color', t.roadMinor);
    safeSetPaint(map, 'highway_major_casing', 'line-color', t.secondaryDetail);
    safeSetPaint(map, 'highway_major_inner', 'line-color', t.roadMajor);
    safeSetPaint(map, 'highway_major_subtle', 'line-color', t.roadMinor);
    safeSetPaint(map, 'highway_motorway_casing', 'line-color', t.highwayCasing);
    safeSetPaint(map, 'highway_motorway_inner', 'line-color', t.highwayInner);
    safeSetPaint(map, 'highway_motorway_subtle', 'line-color', t.secondaryDetail);
    safeSetPaint(map, 'highway_motorway_bridge_casing', 'line-color', t.highwayCasing);
    safeSetPaint(map, 'highway_motorway_bridge_inner', 'line-color', t.highwayInner);

    safeSetPaint(map, 'boundary_3', 'line-color', t.secondaryDetail);
    safeSetPaint(map, 'boundary_2', 'line-color', t.boundary);

    safeSetLayout(map, 'highway-name-path', 'visibility', 'none');
    safeSetLayout(map, 'highway-name-minor', 'visibility', 'none');
    safeSetMinZoom(map, 'highway-name-major', 10);
    safeSetMinZoom(map, 'label_other', 12);
    safeSetMinZoom(map, 'label_village', 11);
    safeSetMinZoom(map, 'airport', 10);
    safeSetMinZoom(map, 'waterway_line_label', 11);

    safeSetPaint(map, 'label_city', 'text-color', t.primaryLabel);
    safeSetPaint(map, 'label_city', 'text-halo-color', t.labelHalo);
    safeSetPaint(map, 'label_city_capital', 'text-color', '#071827');
    safeSetPaint(map, 'label_city_capital', 'text-halo-color', t.labelHalo);
    safeSetPaint(map, 'label_town', 'text-color', t.secondaryLabel);
    return;
  }

  safeSetPaint(map, 'background', 'background-color', t.land);
  safeSetPaint(map, 'water', 'fill-color', t.water);
  safeSetPaint(map, 'waterway', 'line-color', t.waterway);
  safeSetPaint(map, 'landuse_park', 'fill-color', t.park);
  safeSetPaint(map, 'landcover_wood', 'fill-color', t.park);
  safeSetPaint(map, 'landuse_residential', 'fill-color', t.residential);
  safeSetPaint(map, 'building', 'fill-color', t.building);
  safeSetPaint(map, 'building', 'fill-opacity', 0.45);

  safeSetPaint(map, 'highway_minor', 'line-color', t.roadMinor);
  safeSetPaint(map, 'highway_major_casing', 'line-color', t.highwayCasing);
  safeSetPaint(map, 'highway_major_inner', 'line-color', t.roadMajor);
  safeSetPaint(map, 'highway_major_subtle', 'line-color', t.roadMinor);
  safeSetPaint(map, 'highway_motorway_casing', 'line-color', t.highwayCasing);
  safeSetPaint(map, 'highway_motorway_inner', 'line-color', t.highwayInner);
  safeSetPaint(map, 'highway_motorway_subtle', 'line-color', t.roadMajor);

  safeSetPaint(map, 'boundary_state', 'line-color', t.secondaryDetail);
  safeSetPaint(map, 'boundary_country_z5-', 'line-color', t.boundary);

  safeSetMinZoom(map, 'highway_name_other', 11);
  safeSetMinZoom(map, 'place_other', 12);
  safeSetMinZoom(map, 'place_suburb', 11);
  safeSetMinZoom(map, 'place_village', 11);

  safeSetPaint(map, 'place_city', 'text-color', t.primaryLabel);
  safeSetPaint(map, 'place_city', 'text-halo-color', t.labelHalo);
  safeSetPaint(map, 'place_city_large', 'text-color', '#F8FAFC');
  safeSetPaint(map, 'place_city_large', 'text-halo-color', t.labelHalo);
  safeSetPaint(map, 'place_town', 'text-color', t.secondaryLabel);
}
