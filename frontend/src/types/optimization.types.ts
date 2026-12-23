import type { LineString, MultiLineString } from 'geojson';
import type {
  PlanningRequest,
  ProposablePlanningField,
} from '@/features/fleet-allocation/types/planning.types';
import type { DataSourceMode, VehicleOwnershipType } from '@/types';

export type SimulationStatus =
  | 'success'
  | 'no_feasible_plan'
  | 'insufficient_data';

export type StrategyFeasibilityStatus =
  | 'feasible'
  | 'infeasible'
  | 'unresolved';

export type EvaluationMode = 'controlled_demo' | 'routing_provider' | 'estimated_planning';

export interface StrategyCostBreakdown {
  currency: 'INR';
  fuelInr: number | null;
  tollInr: number | null;
  driverInr: number | null;
  handlingInr: number | null;
  spotQuotationInr: number | null;
  otherIncludedInr: number;
  /** Strictly true when spot quote wraps fuel/driver/etc. so items are not double counted */
  isAllInclusiveSpotQuote: boolean;
  totalModeledIncrementalInr: number;
  excludedOrUnknownExpenses: string[];
}

export interface ConstraintViolation {
  constraintId: string;
  label: string;
  expected: string;
  actual: string;
  message: string;
}

export interface FinancialEvidence {
  vehicleId: string;
  routeId: string;
  currency: 'INR';
  comparable: boolean;
  financialCompleteness: FinancialSummary['financialCompleteness'];
  linesPaise: Record<string, number | null | 'not_applicable' | { coveredBy: string }>;
  missingExpenses: string[];
}

export interface RouteTrafficSegment {
  start: number;
  end: number;
  speedRatio: number | null;
}

export interface SimulatedStrategy {
  tripEstimate?: {
    outboundRevenueInr: number; returnMatchProbability: number | null; expectedReturnRevenueInr: number;
    outboundFuelLitres: number; trafficFuelLitres: number | null; emptyReturnIfUnmatchedInr: number;
    estimatedOutboundCo2Kg: number; estimatedTrafficCo2Kg: number | null;
    loadedReturnIfMatchedInr: number; estimatedProfitPerKmInr: number; estimatedRoundTripKm: number; repositionKm?: number; repositionMinutes?: number;
    dispatchReady: false; assumptions: Record<string, number | string>;
  };
  estimatedCo2Kg?: number | null;
  dispatchReady?: false;
  financialEvaluation?: FinancialEvidence;
  completionDurationMinutes?: number;
  routeProvider?: string;
  routeRetrievedAtIso?: string;
  flowStatus?: string;
  trafficSegments?: RouteTrafficSegment[];
  trafficExpiresAtIso?: string | null;
  trafficDelayMinutes?: number | null;
  estimatedArrivalTimeIso?: string | null;
  tollResult?: { routeId: string; source: string; status: string };
  strategyId: string;
  label: string;
  vehicleId: string;
  ownershipType: VehicleOwnershipType;
  vehicleCapacityKg: number;
  routeId: string;
  /** Optional verified road geometry (null when unavailable — never straight-line fabricated) */
  routeGeometry: LineString | MultiLineString | null;
  distanceKm: number;
  travelDurationMinutes: number;
  freightRevenueInr: number;
  costBreakdown: StrategyCostBreakdown;
  modeledExpenditureInr: number;
  estimatedContributionInr: number;
  contributionMarginPercent: number;
  capacityUtilizationPercent: number;
  costPerTonneInr: number;
  deliveryTimeSlackMinutes: number;
  feasibilityStatus: StrategyFeasibilityStatus;
  constraintViolations: ConstraintViolation[];
  dataProvenance: string;
  isSyntheticMetrics: boolean;
}

export interface RejectedCandidate {
  status?: 'unresolved' | 'infeasible';
  financialEvaluation?: FinancialEvidence | null;
  id: string;
  label: string;
  vehicleId: string;
  ownershipType: VehicleOwnershipType;
  reasons: string[];
  modeledExpenditureInr?: number;
  travelDurationMinutes?: number;
}

export interface FinancialSummary {
  currency: 'INR';
  freightRevenueInr: number;
  modeledExpenditureInr: number;
  estimatedContributionInr: number;
  contributionMarginPercent: number;
  capacityUtilizationPercent: number;
  costPerTonneInr: number;
  deliveryTimeSlackMinutes: number;
  financialCompleteness: 'complete_modeled' | 'partial_unknown_costs';
  disclosures: string[];
}

export interface ConstraintResult {
  constraintId: string;
  label: string;
  category: 'hard' | 'preference';
  status: 'satisfied' | 'violated' | 'not_applicable';
  detail: string;
}

export interface DecisionExplanation {
  summary: string;
  supportingInsights: string[];
  methodologyNote: string;
}

export interface SimulationAssumption {
  id: string;
  text: string;
}

export interface SimulationWarning {
  id: string;
  severity: 'warning' | 'info';
  message: string;
}

export interface SimulationMetadata {
  generatedAtIso: string;
  evaluationMode: EvaluationMode;
  isSyntheticFinancialFixture: boolean;
  tieBreakingRule: string;
  sourceLabel: string;
  dispatchReady?: false;
}

export interface SimulationResponse {
  simulationId: string;
  requestId: string;
  schemaVersion: string;
  dataMode: DataSourceMode;
  status: SimulationStatus;
  statusMessage?: string;
  recommendedStrategy: SimulatedStrategy | null;
  alternatives: SimulatedStrategy[];
  rejectedCandidates: RejectedCandidate[];
  financialComparison?: { strategyId: string; additionalCostInr: number }[];
  financialSummary: FinancialSummary | null;
  constraintResults: ConstraintResult[];
  decisionExplanation: DecisionExplanation | null;
  assumptions: SimulationAssumption[];
  warnings: SimulationWarning[];
  metadata: SimulationMetadata;
}

/* -------------------------------------------------------------------------- */
/* Revision history & future voice-agent PlanningUpdate contract              */
/* -------------------------------------------------------------------------- */

export interface PlanningFieldChange {
  field: ProposablePlanningField | string;
  label: string;
  previousValue: string | number | boolean | null;
  proposedValue: string | number | boolean | null;
}

export interface PlanningUpdate {
  updateId: string;
  source: 'manual' | 'voice';
  baseSimulationId: string;
  changes: PlanningFieldChange[];
  confirmationRequired: boolean;
  confirmationStatus: 'pending' | 'confirmed' | 'rejected';
  rationale?: string;
  createdAtIso: string;
}

export interface SimulationRevision {
  revisionId: string;
  previousSimulationId: string | null;
  updatedSimulationId: string;
  previousRequest: PlanningRequest | null;
  revisedRequest: PlanningRequest;
  previousResponse: SimulationResponse | null;
  revisedResponse: SimulationResponse;
  changedFields: PlanningFieldChange[];
  changeSource: 'initial' | 'manual' | 'voice_confirmed';
  timestampIso: string;
  previousRecommendationId: string | null;
  revisedRecommendationId: string | null;
  financialDeltaInr: number | null;
  contributionDeltaInr: number | null;
  durationDeltaMinutes: number | null;
  slackDeltaMinutes: number | null;
  ownerInstruction?: string;
  inputModality?: 'voice' | 'text' | 'manual';
  interpretationSource?: 'deterministic' | 'sarvam_nlu';
}

/* -------------------------------------------------------------------------- */
/* External Routing Provider contract (OSRM-compatible)                       */
/* -------------------------------------------------------------------------- */

export interface RoutingProviderRoute {
  routeId: string;
  geometry: LineString | MultiLineString;
  distanceKm: number;
  durationMinutes: number;
  flowStatus?: string;
  trafficSegments?: RouteTrafficSegment[];
  trafficExpiresAtIso?: string | null;
  estimatedCostInr?: number | null;
  isRecommended?: boolean;
  trafficDelayMinutes?: number | null;
  estimatedArrivalTimeIso?: string;
  estimatedFuelLitres?: number | null;
  estimatedCo2Kg?: number | null;
  estimatedTrafficFuelLitres?: number | null;
  estimatedTrafficCo2Kg?: number | null;
  source: string;
  profile: string;
  isTruckVerified: false;
  label: string;
}

export interface RoutingFetchResult {
  status: 'available' | 'unavailable' | 'error';
  routes: RoutingProviderRoute[];
  sourceUrl: string;
  message?: string;
  fromCache: boolean;
}

/* -------------------------------------------------------------------------- */
/* Multi-lane Fleet Allocation Intelligence demo contract                     */
/* -------------------------------------------------------------------------- */

export interface FleetAllocationAssignment {
  assignmentId: string;
  label: string;
  routeAAssignment: 'leased' | 'spot';
  routeBAssignment: 'leased' | 'spot';
  routeACostInr: number;
  routeBCostInr: number;
  totalModeledExpenditureInr: number;
  isBaseline: boolean;
  isOptimal: boolean;
}

export interface FleetAllocationDemoResult {
  assignments: FleetAllocationAssignment[];
  baseline: FleetAllocationAssignment;
  optimal: FleetAllocationAssignment;
  savingsInr: number;
  savingsPercent: number;
  disclaimer: string;
}
