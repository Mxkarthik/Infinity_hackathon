import type { FeatureCollection, LineString, MultiLineString, Point } from 'geojson';
import type { CorridorHub, FreightAvailabilityStatus } from '@/types';

/** GeoJSON coordinate order: [longitude, latitude] */
export type LngLatTuple = readonly [longitude: number, latitude: number];

export type MapRegionId = 'all' | CorridorHub;

export interface RegionDefinition {
  readonly id: MapRegionId;
  readonly label: string;
  readonly shortLabel: string;
  readonly center: LngLatTuple;
  readonly zoom: number;
  readonly stateLabel?: string;
}

export interface FreightFeatureProperties {
  id: string;
  origin: string;
  destination: string;
  cargoCategory: string;
  weightKg: number;
  quotedRevenueInr: number;
  availabilityStatus: FreightAvailabilityStatus;
  verificationStatus: string;
  isSynthetic: boolean;
}

export interface DestinationFeatureProperties {
  freightId: string;
  destination: string;
  origin: string;
  availabilityStatus: FreightAvailabilityStatus;
}

export interface DemandFeatureProperties {
  region: string;
  confirmedCargoKg: number;
  forecastDemandKg: number;
  isSynthetic: boolean;
}

export interface VehicleFeatureProperties {
  id: string;
  label: string;
  ownershipType: 'leased' | 'spot';
  status: string;
  isSelected?: boolean;
}

export interface RouteFeatureProperties {
  id: string;
  label: string;
  isRecommended?: boolean;
  isSelected?: boolean;
  strokeColor?: string;
  source?: string;
}

export type FreightFeatureCollection = FeatureCollection<Point, FreightFeatureProperties>;
export type DestinationFeatureCollection = FeatureCollection<Point, DestinationFeatureProperties>;
export type DemandFeatureCollection = FeatureCollection<Point, DemandFeatureProperties>;
export type VehicleFeatureCollection = FeatureCollection<Point, VehicleFeatureProperties>;
export type RouteFeatureCollection = FeatureCollection<
  LineString | MultiLineString,
  RouteFeatureProperties
>;

export interface MapLayerVisibility {
  freight: boolean;
  demand: boolean;
  vehicles: boolean;
  routes: boolean;
}

export type MapFocusTarget =
  | {
      kind: 'point';
      center: LngLatTuple;
      zoom: number;
      requestId: number;
    }
  | {
      kind: 'bounds';
      bounds: readonly [LngLatTuple, LngLatTuple];
      padding?: number;
      maxZoom?: number;
      requestId: number;
    };

export interface MapErrorInfo {
  code: 'STYLE_LOAD_ERROR' | 'TILE_LOAD_WARNING' | 'INIT_ERROR' | 'WEBGL_UNSUPPORTED';
  message: string;
  recoverable: boolean;
}

export interface MapViewProps {
  initialCenter: LngLatTuple;
  initialZoom: number;
  styleUrl?: string;
  freightGeoJson: FreightFeatureCollection;
  demandGeoJson?: DemandFeatureCollection;
  vehicleGeoJson?: VehicleFeatureCollection;
  routeGeoJson?: RouteFeatureCollection;
  selectedDestinationGeoJson?: DestinationFeatureCollection;
  selectedFreightId?: string | null;
  layerVisibility?: MapLayerVisibility;
  focusTarget?: MapFocusTarget | null;
  regions?: readonly RegionDefinition[];
  selectedRegion?: MapRegionId;
  onSelectFreight?: (freightId: string | null) => void;
  onSelectVehicle?: (vehicleId: string | null) => void;
  onMapClickCoordinates?: (coords: LngLatTuple) => void;
  isPickingCoordinates?: boolean;
  onRegionChange?: (region: MapRegionId) => void;
  onToggleLayer?: (layerKey: keyof MapLayerVisibility) => void;
  onResetViewport?: () => void;
  onMapReady?: () => void;
  onMapError?: (error: MapErrorInfo) => void;
  showControls?: boolean;
  showLegend?: boolean;
  className?: string;
}
