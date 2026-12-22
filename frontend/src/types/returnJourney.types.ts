import type {
  CorridorHub,
  DataSourceMode,
  FreightAvailabilityStatus,
  FreightVerificationStatus,
  GeoCoordinates,
} from '@/types';

export interface ReturnFreightOpportunity {
  id: string;
  origin: CorridorHub | string;
  originCoordinates: GeoCoordinates;
  destination: CorridorHub | string;
  destinationCoordinates: GeoCoordinates;
  cargoCategory: string;
  weightKg: number;
  quotedRevenueInr: number;
  currency: 'INR';
  pickupWindowStartIso: string;
  pickupWindowEndIso: string;
  deliveryDeadlineIso: string;
  requiredVehicleCategory: string;
  availabilityStatus: FreightAvailabilityStatus;
  verificationStatus: FreightVerificationStatus;
  estimatedRepositioningKm: number;
  reusedFromPhase02: boolean;
  dataSource: string;
  isSynthetic: true;
}

export type ReturnCompatibilityStatus =
  | 'compatible'
  | 'compatible_pending_confirmation'
  | 'incompatible';

export interface ReturnCompatibilityResult {
  freight: ReturnFreightOpportunity;
  status: ReturnCompatibilityStatus;
  isCompatible: boolean;
  reasons: string[];
  warnings: string[];
  returnCapacityUtilizationPercent: number;
  exceedsCapacity: boolean;
  matchesReturnDestination: boolean;
  timingStatus: 'feasible' | 'tight' | 'missed' | 'pending_review';
}

export interface ReturnHistoricalObservation {
  laneKey: string;
  returnFreightId: string | null;
  origin: string;
  destination: string;
  comparableJourneys: number;
  matchedJourneys: number;
  emptyJourneys: number;
  isSynthetic: true;
  disclaimer: string;
}

export interface ReturnLoadAssessmentResult {
  status: 'assessed' | 'insufficient_historical_data';
  matchRateProbability: number | null;
  emptyReturnProbability: number | null;
  sampleSize: number | null;
  matchedJourneys: number | null;
  emptyJourneys: number | null;
  probabilitySource: 'synthetic_historical' | 'what_if_override' | 'api_backend' | 'unavailable';
  disclaimer: string;
}

export interface ReturnLegCostBreakdown {
  currency: 'INR';
  distanceKm: number;
  durationMinutes: number;
  fuelInr: number | null;
  driverInr: number | null;
  tollInr: number;
  baseReturnOperationalInr: number;
  totalReturnExpenditureInr: number;
  isSameCostAssumptionForDemo: boolean;
}

export interface RoundTripFinancialSummary {
  currency: 'INR';
  outboundSimulationId: string;
  outboundStrategyId: string;
  outboundVehicleId: string;
  outboundRevenueInr: number;
  outboundExpenditureInr: number;
  outboundContributionInr: number;
  returnFreightId: string | null;
  returnCargoWeightKg: number;
  returnRevenueIfSecuredInr: number;
  returnCapacityUtilizationPercent: number;
  loadedReturnCost: ReturnLegCostBreakdown;
  emptyReturnCost: ReturnLegCostBreakdown;
  totalRoundTripExpenditureLoadedInr: number;
  totalRoundTripExpenditureEmptyInr: number;
  totalRoundTripExpenditureExpectedInr: number | null;
  loadedReturnContributionInr: number;
  emptyReturnContributionInr: number;
  loadedRoundTripContributionInr: number;
  emptyRoundTripContributionInr: number;
  probabilityUsed: number | null;
  emptyReturnProbability: number | null;
  expectedReturnRevenueInr: number | null;
  expectedTotalRevenueInr: number | null;
  expectedRoundTripContributionInr: number | null;
  expectedRoundTripMarginPercent: number | null;
  expectedReturnUtilizationPercent: number | null;
  expectedEmptyReturnDistanceKm: number | null;
  breakEvenProbability: number | null;
  breakEvenStatus:
    | 'achievable'
    | 'above_100_percent'
    | 'not_defined'
    | 'unavailable';
  status: 'complete' | 'empty_only' | 'spot_unresolved' | 'insufficient_data';
  statusMessage?: string;
  disclosures: string[];
}

export type ReturnBookingStatus = 'not_selected' | 'unconfirmed' | 'confirmed';

export type DispatchAssignmentStatus =
  | 'draft'
  | 'assigned'
  | 'cancelled'
  | 'completed';

export interface DispatchAssignment {
  assignmentId: string;
  idempotencyKey: string;
  shipmentId: string;
  simulationId: string;
  strategyId: string;
  vehicleId: string;
  driverId: string;
  returnFreightId: string | null;
  returnBookingStatus: ReturnBookingStatus;
  assignmentStatus: DispatchAssignmentStatus;
  dataMode: DataSourceMode;
  plannedDepartureIso: string;
  estimatedOutboundArrivalIso: string;
  estimatedReturnPickupIso: string | null;
  estimatedReturnArrivalIso: string | null;
  approvedAt: string | null;
  financialSnapshot: RoundTripFinancialSummary;
  assumptions: string[];
  warnings: string[];
  isSyntheticDemoRecord: true;
}

export interface DecisionAuditEvent {
  eventId: string;
  eventType:
    | 'return_evaluation'
    | 'assignment_approved'
    | 'assignment_cancelled'
    | 'voice_proposal_logged';
  timestampIso: string;
  source: 'manual' | 'voice_confirmed' | 'system';
  dataMode: DataSourceMode;
  simulationId: string;
  summary: string;
  details: string[];
  financialDeltaInr?: number | null;
}

export interface ReturnJourneyRiskItem {
  id: string;
  title: string;
  level: 'low' | 'medium' | 'high' | 'info';
  explanation: string;
  mitigation: string;
}
