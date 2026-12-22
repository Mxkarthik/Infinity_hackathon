import type { Map as MapLibreMap } from 'maplibre-gl';
import type { FeatureCollection, LineString, MultiLineString, Point } from 'geojson';
import type {
  MarketPricingEstimate,
  VehicleClassId,
} from '@/services/api/pricing.api';
import type { CorridorHub, FreightAvailabilityStatus } from '@/types';
import type { MapAppearance } from './theme/mapTheme.tokens';

/** GeoJSON coordinate order: [longitude, latitude] */
export type LngLatTuple = readonly [longitude: number, latitude: number];

export type MapRegionId = 'all' | CorridorHub | (string & {});

export type MapTheme = MapAppearance;

export type RouteVisualKind =
  | 'outbound'
  | 'alternative'
  | 'previous'
  | 'proposed'
  | 'return'
  | 'infeasible';

/**
 * Reserved extension points for future external integrations (no fabricated data).
 * Do not populate with synthetic live traffic or toll charges.
 */
export type FutureMapOverlaySlot =
  | 'traffic'
  | 'incidents'
  | 'tolls'
  | 'truck_restrictions'
  | 'fuel_stops';

export interface RegionDefinition {
  readonly id: MapRegionId;
  readonly label: string;
  readonly shortLabel: string;
  readonly center: LngLatTuple;
  readonly zoom: number;
  readonly stateLabel?: string;
  readonly groupLabel?: string;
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
  eligibleActiveTonnes?: number;
  availableQuotedTonnes?: number;
  eligibleOpportunityCount?: number;
  zoomLevel?: 'macro' | 'city';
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
  routeKind?: RouteVisualKind;
  strokeColor?: string;
  source?: string;
}

export interface MarketPricingPopupState {
  status: 'idle' | 'loading' | 'ready' | 'unavailable';
  estimate: MarketPricingEstimate | null;
  errorMessage?: string | null;
  selectedDestination: string;
  selectedVehicleClassId: VehicleClassId;
  availableDestinations: readonly string[];
  onChangeDestination?: (destination: string) => void;
  onChangeVehicleClass?: (vehicleClassId: VehicleClassId) => void;
  onRetry?: () => void;
}

export interface SelectedFreightPopupDetails {
  id: string;
  origin: string;
  destination: string;
  cargoCategory: string;
  weightKg: number;
  quotedRevenueInr: number;
  availabilityStatus: FreightAvailabilityStatus;
  pickupWindowLabel?: string;
  dataSourceLabel?: string;
  verificationStatus?: string;
  isSynthetic: boolean;
  marketPricing?: MarketPricingPopupState | null;
}

export interface RouteSummaryOverlayData {
  strategyLabel: string;
  distanceKm: number;
  durationMinutes: number;
  expenditureInr: number;
  contributionInr?: number | null;
  provenanceLabel: string;
  comparison?: {
    previousCostInr: number;
    costDeltaInr: number;
    durationDeltaMinutes: number;
    previousLabel?: string;
  } | null;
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

export interface MapInstanceContext {
  map: MapLibreMap | null;
  isLoaded: boolean;
  styleVersion: number;
  mapTheme: MapTheme;
}

export interface MapViewProps {
  initialCenter: LngLatTuple;
  initialZoom: number;
  initialPitch?: number;
  initialBearing?: number;
  styleUrl?: string;
  darkStyleUrl?: string;
  mapTheme?: MapTheme;
  onMapThemeChange?: (theme: MapTheme) => void;
  styleTransform?: (map: MapLibreMap, theme: MapTheme) => void;
  onMapInstanceChange?: (context: MapInstanceContext) => void;
  freightGeoJson: FreightFeatureCollection;
  demandGeoJson?: DemandFeatureCollection;
  vehicleGeoJson?: VehicleFeatureCollection;
  routeGeoJson?: RouteFeatureCollection;
  selectedDestinationGeoJson?: DestinationFeatureCollection;
  selectedFreightId?: string | null;
  selectedFreightDetails?: SelectedFreightPopupDetails | null;
  routeSummaryOverlay?: RouteSummaryOverlayData | null;
  onPlanSelectedFreight?: (freightId: string) => void;
  layerVisibility?: MapLayerVisibility;
  focusTarget?: MapFocusTarget | null;
  regions?: readonly RegionDefinition[];
  selectedRegion?: MapRegionId;
  onSelectFreight?: (freightId: string | null) => void;
  onSelectDemandRegion?: (region: string) => void;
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
  showHoverTooltip?: boolean;
  /** Opt-in miniature 3D truck markers inside translucent circles (Overview page) */
  freightMarkerVariant?: 'badge' | 'truck3d';
  /** Opt-in verified proportional demand circles (Freight Demand page) */
  demandVariant?: 'overview' | 'verified' | 'nationwide';
  /** Opt-in searchable grouped region selector inside MapControlDock (Overview page) */
  searchableRegions?: boolean;
  /** Reposition appearance/navigation stack to upper-left when a right floating panel is present */
  controlsSide?: 'split' | 'left';
  /** Measured camera padding offset applied only on viewport fly/fit commands */
  cameraPadding?: {
    top?: number;
    right?: number;
    bottom?: number;
    left?: number;
  };
  /** Horizontal offset (px) keeping popups and route summary clear of an expanded right floating panel */
  rightOverlayOffsetPx?: number;
  /** Horizontal offset (px) shifting the bottom-right MapControlDock left of an expanded Freight Explorer */
  rightDockOffsetPx?: number;
  className?: string;
}
