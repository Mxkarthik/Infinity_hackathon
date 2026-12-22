/**
 * Shared domain interfaces for freight, fleet, demand, and future optimization modules.
 * No business calculations or fabricated optimization recommendations live here.
 */

export type CorridorHub = 'Anakapalli' | 'Visakhapatnam' | 'Hyderabad';

export type VehicleOwnershipType = 'leased' | 'spot';

export type DataSourceMode = 'mock' | 'api';

export type FreightAvailabilityStatus =
  | 'confirmed'
  | 'available'
  | 'unconfirmed'
  | 'unavailable';

export type FreightVerificationStatus =
  | 'verified_demo'
  | 'pending_verification'
  | 'unverified';

export interface GeoCoordinates {
  latitude: number;
  longitude: number;
}

export interface FreightOpportunity {
  id: string;
  origin: CorridorHub | string;
  originCoordinates: GeoCoordinates;
  destination: CorridorHub | string;
  destinationCoordinates: GeoCoordinates;
  cargoCategory: string;
  /** Authoritative cargo weight in kilograms */
  weightKg: number;
  /** Quoted freight revenue in INR */
  quotedRevenueInr: number;
  currency: string;
  pickupWindowStart: string;
  pickupWindowEnd: string;
  deliveryDeadline: string;
  deliveryAllowanceMinutes: number;
  requiredVehicleType: string;
  availabilityStatus: FreightAvailabilityStatus;
  verificationStatus: FreightVerificationStatus;
  dataSource: string;
  timestamp: string;
  isSynthetic: boolean;
  /** Optional annotation for key hackathon demo records */
  demoTag?: string;
}

export interface RegionalDemandRecord {
  region: CorridorHub;
  center: GeoCoordinates;
  /** Derived or validated confirmed cargo weight in kilograms */
  confirmedCargoKg: number;
  /** Synthetic regional demand placeholder — not an ML model output */
  forecastDemandKg: number;
  isSynthetic: boolean;
  forecastLabel: string;
}

export interface FleetVehicle {
  id: string;
  registrationCode: string;
  ownershipType: VehicleOwnershipType;
  vehicleClass: string;
  capacityTons: number;
  currentHub: CorridorHub | string;
  availabilityStatus: 'available' | 'assigned' | 'in_transit' | 'maintenance';
  dailyFixedCost?: number;
  perKmRate?: number;
}

export interface CargoDemand {
  id: string;
  corridorOrigin: CorridorHub | string;
  corridorDestination: CorridorHub | string;
  periodStart: string;
  periodEnd: string;
  forecastTons: number;
  confirmedTons: number;
  utilizationPercent?: number;
  validationStatus: 'pending' | 'validated' | 'flagged';
  source: 'forecast_model' | 'confirmed_booking' | 'manual_override';
}

export interface RouteCandidate {
  id: string;
  label: string;
  origin: CorridorHub | string;
  destination: CorridorHub | string;
  distanceKm: number;
  estimatedDurationMinutes: number;
  waypoints: GeoCoordinates[];
  meetsDeadline: boolean;
  tollCount?: number;
  roadSummary?: string;
}

export interface TripCostBreakdown {
  currency: string;
  fuelCost: number;
  tollCost: number;
  driverCost: number;
  leaseAllocationCost: number;
  spotHireCost: number;
  overheadCost: number;
  totalIncrementalCost: number;
}

export interface ReturnLoadEstimate {
  id: string;
  origin: CorridorHub | string;
  destination: CorridorHub | string;
  historicalMatchRatePercent: number;
  sampleTripCount: number;
  matchedTripCount: number;
  estimatedRevenue?: number;
  currency: string;
  isConfirmed: boolean;
}

export interface TransportationStrategy {
  id: string;
  freightOpportunityId: string;
  selectedVehicleId: string;
  vehicleOwnershipType: VehicleOwnershipType;
  routeCandidateId: string;
  revenue: number;
  costBreakdown: TripCostBreakdown;
  tripContribution: number;
  estimatedDurationMinutes: number;
  meetsDeliveryWindow: boolean;
  returnLoadEstimate?: ReturnLoadEstimate;
  generatedAt: string;
}

export interface DecisionRevision {
  id: string;
  revisionNumber: number;
  previousStrategyId: string | null;
  revisedStrategyId: string;
  triggerSource: 'initial_plan' | 'voice_agent' | 'manual_update' | 'demand_shift';
  changeSummary: string;
  confirmedByOwner: boolean;
  costDelta: number;
  contributionDelta: number;
  currency: string;
  createdAt: string;
}
