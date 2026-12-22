import { envConfig } from '@/config';
import type { FreightAvailabilityStatus } from '@/types';
import type {
  LngLatTuple,
  MapLayerVisibility,
  MapRegionId,
  MapTheme,
  RegionDefinition,
} from './map.types';

/** Default vector basemap URLs — OpenFreeMap Positron (light) & Dark (configurable via env) */
export const DEFAULT_MAP_STYLE_URL = envConfig.mapStyleUrl;
export const DEFAULT_MAP_DARK_STYLE_URL = envConfig.mapDarkStyleUrl;

export function getMapStyleUrlForTheme(theme: MapTheme): string {
  return theme === 'dark' ? DEFAULT_MAP_DARK_STYLE_URL : DEFAULT_MAP_STYLE_URL;
}

/** Fallback overview center positioned tightly across Hyderabad, Anakapalli, and Visakhapatnam */
export const DEFAULT_OVERVIEW_CENTER: LngLatTuple = [80.82, 17.56];
export const DEFAULT_OVERVIEW_ZOOM = 6.3;

/** Approximate regional map centers — [longitude, latitude] */
export const REGION_DEFINITIONS: readonly RegionDefinition[] = [
  {
    id: 'all',
    label: 'All Regions',
    shortLabel: 'All',
    center: DEFAULT_OVERVIEW_CENTER,
    zoom: DEFAULT_OVERVIEW_ZOOM,
  },
  {
    id: 'Anakapalli',
    label: 'Anakapalli',
    shortLabel: 'Anakapalli',
    center: [83.0039, 17.6913],
    zoom: 11.4,
    stateLabel: 'Andhra Pradesh',
  },
  {
    id: 'Visakhapatnam',
    label: 'Visakhapatnam',
    shortLabel: 'Vizag',
    center: [83.2185, 17.6868],
    zoom: 11.4,
    stateLabel: 'Andhra Pradesh',
  },
  {
    id: 'Hyderabad',
    label: 'Hyderabad',
    shortLabel: 'Hyderabad',
    center: [78.4867, 17.385],
    zoom: 11.2,
    stateLabel: 'Telangana',
  },
] as const;

export const REGION_BY_ID: Record<MapRegionId, RegionDefinition> = {
  all: REGION_DEFINITIONS[0] as RegionDefinition,
  Anakapalli: REGION_DEFINITIONS[1] as RegionDefinition,
  Visakhapatnam: REGION_DEFINITIONS[2] as RegionDefinition,
  Hyderabad: REGION_DEFINITIONS[3] as RegionDefinition,
};

/**
 * Freight marker status palette:
 * - Confirmed: #059669
 * - Available: #2563EB
 * - Unconfirmed: #D97706
 * - Unavailable: #64748B
 * - Selected: #0D9488
 */
export const FREIGHT_STATUS_COLORS: Record<FreightAvailabilityStatus, string> = {
  confirmed: '#059669',
  available: '#2563eb',
  unconfirmed: '#d97706',
  unavailable: '#64748b',
};

export const FREIGHT_SELECTED_COLOR = '#0d9488';

export const FREIGHT_STATUS_LABELS: Record<FreightAvailabilityStatus, string> = {
  confirmed: 'Benchmark confirmed',
  available: 'Available quote',
  unconfirmed: 'Unconfirmed',
  unavailable: 'Unavailable',
};

export const DEFAULT_LAYER_VISIBILITY: MapLayerVisibility = {
  freight: true,
  demand: true,
  vehicles: false,
  routes: false,
};

export const MAP_SOURCE_IDS = {
  freight: 'vahaniq-freight-source',
  freightHighlight: 'vahaniq-freight-highlight-source',
  selectedDestination: 'vahaniq-selected-destination-source',
  demand: 'vahaniq-demand-source',
  vehicles: 'vahaniq-vehicles-source',
  routes: 'vahaniq-routes-source',
} as const;

export const MAP_LAYER_IDS = {
  demandCircles: 'vahaniq-demand-circles',
  demandConfirmedRing: 'vahaniq-demand-confirmed-ring',
  demandLabels: 'vahaniq-demand-labels',
  routesLine: 'vahaniq-routes-line',
  routesCasing: 'vahaniq-routes-casing',
  vehiclesCircle: 'vahaniq-vehicles-circle',
  vehiclesLabel: 'vahaniq-vehicles-label',
  freightClusters: 'vahaniq-freight-clusters',
  freightClusterCount: 'vahaniq-freight-cluster-count',
  freightUnclusteredHalo: 'vahaniq-freight-unclustered-halo',
  freightUnclustered: 'vahaniq-freight-unclustered',
  freightUnclusteredLabel: 'vahaniq-freight-unclustered-label',
  freightSelectedRing: 'vahaniq-freight-selected-ring',
  freightSelectedCore: 'vahaniq-freight-selected-core',
  freightSelectedLabel: 'vahaniq-freight-selected-label',
  destinationRing: 'vahaniq-destination-ring',
  destinationCore: 'vahaniq-destination-core',
  destinationLabel: 'vahaniq-destination-label',
} as const;
