import type { Map as MapLibreMap } from 'maplibre-gl';
import { applyBasemapThemeOverrides } from '@/components/map/utils/basemapStyle';
import type { MapAppearance } from '@/components/map/theme/mapTheme.tokens';

type PaintPropName = Parameters<MapLibreMap['setPaintProperty']>[1];
type PaintPropValue = Parameters<MapLibreMap['setPaintProperty']>[2];

export const FLEET_PLANNING_MAP_PALETTE = {
  land: '#E6EEE8',
  vegetation: '#BCD8C5',
  water: '#91CDDE',
  waterway: '#72B8CE',
  localRoads: '#FAFCFD',
  majorRoads: '#E5CE91',
  highwayCasing: '#CDB575',
  labels: '#334155',
  labelHalo: '#F5FAF6',
  boundary: '#9EB2A6',
} as const;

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
    // Skip properties not supported on this layer schema
  }
}

/**
 * Opt-in Fleet Planning basemap color grading — applied strictly on /fleet-planning.
 * Leaves Overview, Freight Demand, Simulation, and Return Journey styles unchanged.
 * Uses only verified OpenFreeMap Positron & Dark style layers; never alters real geography.
 */
export function applyFleetPlanningBasemapStyle(
  map: MapLibreMap,
  theme: MapAppearance,
): void {
  // Always apply base Fleet AI label hierarchy first
  applyBasemapThemeOverrides(map, theme);

  if (theme === 'dark' || !map.getStyle()) {
    return;
  }

  const p = FLEET_PLANNING_MAP_PALETTE;

  // Soft sage/pale mint land & muted green vegetation
  safeSetPaint(map, 'background', 'background-color', p.land);
  safeSetPaint(map, 'park', 'fill-color', p.vegetation);
  safeSetPaint(map, 'landcover_wood', 'fill-color', p.vegetation);
  safeSetPaint(map, 'landuse_residential', 'fill-color', '#DCE8DE');
  safeSetPaint(map, 'building', 'fill-color', '#D1DFD4');
  safeSetPaint(map, 'building', 'fill-opacity', 0.36);

  // Soft aqua-blue coastline & water bodies
  safeSetPaint(map, 'water', 'fill-color', p.water);
  safeSetPaint(map, 'waterway', 'line-color', p.waterway);

  // Clean white local roads & warm subtle national highway emphasis
  safeSetPaint(map, 'highway_minor', 'line-color', p.localRoads);
  safeSetPaint(map, 'highway_major_casing', 'line-color', '#D8E3DB');
  safeSetPaint(map, 'highway_major_inner', 'line-color', '#FBFDFC');
  safeSetPaint(map, 'highway_major_subtle', 'line-color', p.localRoads);
  safeSetPaint(map, 'highway_motorway_casing', 'line-color', p.highwayCasing);
  safeSetPaint(map, 'highway_motorway_inner', 'line-color', p.majorRoads);
  safeSetPaint(map, 'highway_motorway_bridge_casing', 'line-color', p.highwayCasing);
  safeSetPaint(map, 'highway_motorway_bridge_inner', 'line-color', p.majorRoads);

  // Restrained administrative boundaries & dark slate labels
  safeSetPaint(map, 'boundary_3', 'line-color', '#B7C8BC');
  safeSetPaint(map, 'boundary_2', 'line-color', p.boundary);
  safeSetPaint(map, 'label_city', 'text-color', p.labels);
  safeSetPaint(map, 'label_city', 'text-halo-color', p.labelHalo);
  safeSetPaint(map, 'label_city_capital', 'text-color', '#10242D');
  safeSetPaint(map, 'label_city_capital', 'text-halo-color', p.labelHalo);
  safeSetPaint(map, 'label_town', 'text-color', '#475569');
  safeSetPaint(map, 'label_town', 'text-halo-color', p.labelHalo);

  // Reduce micro-label clutter so corridor hubs & 3D assets command immediate hierarchy
  for (const noisyLayer of ['label_village', 'label_other']) {
    try {
      if (map.getLayer(noisyLayer)) {
        map.setLayoutProperty(noisyLayer, 'visibility', 'none');
      }
    } catch {
      // Ignore if layer missing in alternate style
    }
  }
}
