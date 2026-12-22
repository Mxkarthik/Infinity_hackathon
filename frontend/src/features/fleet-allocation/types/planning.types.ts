import type {
  CorridorHub,
  DataSourceMode,
  FreightVerificationStatus,
  GeoCoordinates,
  VehicleOwnershipType,
} from '@/types';

export type FleetFuelType = 'diesel' | 'petrol' | 'not_applicable';

export type FleetAvailabilityStatus =
  | 'available'
  | 'in_transit'
  | 'maintenance'
  | 'unconfirmed'
  | 'unavailable';

export type DriverAvailabilityStatus =
  | 'available'
  | 'on_trip'
  | 'unconfirmed'
  | 'standby'
  | 'unavailable';

export type DriverProviderType = 'owner_provided' | 'vendor_provided';

export type VehicleEligibilityStatus =
  | 'eligible'
  | 'pending_verification'
  | 'ineligible';

export type VehicleSelectionMode = 'automatic' | 'leased_only' | 'spot_only';

export type ShipmentInputMode = 'existing_freight' | 'manual';

export type UnknownMonetaryState =
  | 'pending_route_evaluation'
  | 'unknown'
  | 'tracked_separately'
  | 'specified';

export interface SpotQuotation {
  quotationId: string;
  amountInr: number;
  currency: 'INR';
  applicableScope: 'specific_shipment' | 'corridor_lane' | 'regional';
  applicableFreightIds: readonly string[];
  applicableOriginHub?: CorridorHub | string;
  applicableDestinationHub?: CorridorHub | string;
  validUntilIso: string;
  includedExpenses: readonly string[];
  excludedExpenses: readonly string[];
  verificationStatus: FreightVerificationStatus;
}

export interface FleetCandidateRecord {
  id: string;
  ownershipType: VehicleOwnershipType;
  vehicleType: string;
  payloadCapacityKg: number;
  fuelType: FleetFuelType;
  /** Applicable mileage in km/l; null for spot vehicles where vendor quotes all-in rate */
  mileageKmPerLitre: number | null;
  currentHub: CorridorHub | string;
  coordinates: GeoCoordinates;
  availabilityStatus: FleetAvailabilityStatus;
  driverId: string | null;
  spotQuotation: SpotQuotation | null;
  dataSource: string;
  verificationStatus: FreightVerificationStatus;
  isSynthetic: boolean;
}

export interface DriverRecord {
  driverId: string;
  vehicleId: string;
  providerType: DriverProviderType;
  availabilityStatus: DriverAvailabilityStatus;
  earliestAvailableDepartureIso: string | null;
  /** Remaining permitted duty minutes if verified/provided; null otherwise (do not assume compliance) */
  remainingPermittedDutyMinutes: number | null;
  verificationStatus: FreightVerificationStatus;
  notes?: string;
  isSynthetic: boolean;
}

export interface LaneDemandRecord {
  shipmentId: string | null;
  origin: CorridorHub | string;
  destination: CorridorHub | string;
  /** Confirmed cargo in kilograms (included within forecastLaneDemandKg) */
  confirmedCargoKg: number;
  /** Synthetic lane-specific forecast demand in kilograms (includes confirmedCargoKg) */
  forecastLaneDemandKg: number;
  isSynthetic: boolean;
  dataSource: string;
  disclaimer: string;
}

export interface ShipmentInput {
  shipmentId: string;
  sourceMode: ShipmentInputMode;
  origin: CorridorHub | string;
  destination: CorridorHub | string;
  originCoordinates: GeoCoordinates;
  destinationCoordinates: GeoCoordinates;
  cargoCategory: string;
  /** Confirmed cargo weight in kilograms */
  confirmedCargoKg: number;
  /** Quoted freight revenue in INR (tracked strictly separately from trip cost) */
  freightRevenueInr: number;
  requiredVehicleCategory: string;
  pickupWindowStartIso: string;
  deliveryDeadlineIso: string;
  loadingUnloadingMinutes: number;
  notes: string;
  isSynthetic: boolean;
}

export interface DemandInput {
  confirmedCargoKg: number;
  forecastLaneDemandKg: number;
  /** Derived unconfirmed remainder (max(0, forecast - confirmed)) */
  unconfirmedForecastRemainderKg: number;
  scope: 'lane_specific';
  isSynthetic: boolean;
  disclaimer: string;
}

export interface OperationalCostInput {
  dieselPriceInrPerLitre: number | null;
  petrolPriceInrPerLitre: number | null;
  /** Optional override for mileage (km/l); null uses candidate-specific mileage */
  mileageOverrideKmPerLitre: number | null;
  driverVariableCostInrPerHour: number | null;
  loadingAndHandlingInr: number | null;
  tollCost: {
    status: Exclude<UnknownMonetaryState, 'tracked_separately'>;
    amountInr: number | null;
  };
  maintenanceCost: {
    status: Exclude<UnknownMonetaryState, 'pending_route_evaluation' | 'tracked_separately'>;
    amountInr: number | null;
  };
  fixedLeaseCost: {
    status: 'tracked_separately' | 'specified';
    amountInr: number | null;
  };
  isFuelPriceIllustrative: boolean;
}

export interface PlanningConstraints {
  hardConstraints: {
    earliestDepartureIso: string;
    deliveryAllowanceMinutes: number;
    latestDeliveryDeadlineIso: string;
    requiredVehicleCategory: string;
    minPayloadKg: number;
    requireAvailableDriver: boolean;
    requireAvailableVehicle: boolean;
    vehicleSelectionMode: VehicleSelectionMode;
    pinnedVehicleId: string | null;
    loadingUnloadingMinutes: number;
  };
  preferences: {
    maxBudgetInr: number | null;
    allowTollRoads: boolean;
  };
}

export interface VehicleEligibilityAssessment {
  vehicle: FleetCandidateRecord;
  driver: DriverRecord | null;
  status: VehicleEligibilityStatus;
  reasons: string[];
  warnings: string[];
  confirmedUtilizationPercent: number;
  remainingPayloadKg: number;
  potentialUtilizationPercent: number | null;
  requiresRepositioning: boolean;
  isQuotationApplicable: boolean | null;
  isQuotationExpired: boolean | null;
  isExcludedBySelectionMode: boolean;
  isPinned: boolean;
}

export type ValidationSeverity = 'blocking_error' | 'warning' | 'pending_info';

export interface PlanningValidationIssue {
  id: string;
  severity: ValidationSeverity;
  field: string;
  message: string;
}

export interface PlanningValidationResult {
  isValid: boolean;
  blockingErrors: PlanningValidationIssue[];
  warnings: PlanningValidationIssue[];
  pendingInfo: PlanningValidationIssue[];
  eligibleCount: number;
  pendingVerificationCount: number;
}

export interface PlanningRequestVehicleCandidate {
  vehicleId: string;
  ownershipType: VehicleOwnershipType;
  vehicleType: string;
  payloadCapacityKg: number;
  fuelType: FleetFuelType;
  effectiveMileageKmPerLitre: number | null;
  currentHub: string;
  coordinates: GeoCoordinates;
  eligibilityStatus: VehicleEligibilityStatus;
  requiresRepositioning: boolean;
  driver: {
    driverId: string | null;
    providerType: DriverProviderType | null;
    availabilityStatus: DriverAvailabilityStatus | null;
    remainingPermittedDutyMinutes: number | null;
  };
  spotQuotation: {
    quotationId: string;
    amountInr: number;
    validUntilIso: string;
    includedExpenses: readonly string[];
    excludedExpenses: readonly string[];
  } | null;
  isPinned: boolean;
}

export interface PlanningMetadata {
  planningMode?: "estimated";
  createdAtIso: string;
  source: 'manual' | 'voice_confirmed';
  dataSourceLabel: string;
  isSyntheticData: boolean;
  phase: 'phase_03_prepared';
  units: {
    weight: 'kg';
    distance: 'km';
    duration: 'minutes';
    fuelPrice: 'INR/litre';
    currency: 'INR';
    timestamps: 'ISO-8601';
  };
}

export interface PlanningRequest {
  requestId: string;
  schemaVersion: string;
  dataMode: DataSourceMode;
  shipment: ShipmentInput;
  demand: DemandInput;
  vehicleCandidates: PlanningRequestVehicleCandidate[];
  operationalCosts: OperationalCostInput;
  constraints: PlanningConstraints;
  objective: 'minimize_incremental_cost';
  metadata: PlanningMetadata;
}

/**
 * Shared update-proposal contract designed so manual edits and future voice-agent
 * proposals pass through the same owner-confirmation + validation pipeline.
 */
export type ProposablePlanningField =
  | 'deliveryAllowanceMinutes'
  | 'earliestDepartureIso'
  | 'maxBudgetInr'
  | 'allowTollRoads'
  | 'vehicleSelectionMode'
  | 'pinnedVehicleId'
  | 'confirmedCargoKg'
  | 'loadingUnloadingMinutes';

export interface PlanningUpdateProposal {
  id: string;
  source: 'manual' | 'voice';
  field: ProposablePlanningField;
  previousValue: string | number | boolean | null;
  proposedValue: string | number | boolean | null;
  confirmationRequired: boolean;
  status: 'pending_confirmation' | 'confirmed' | 'rejected';
  rationale?: string;
  createdAtIso: string;
}
