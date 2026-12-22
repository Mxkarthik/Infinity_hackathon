import { useDispatchStore } from '@/stores/dispatch.store';
import { useFreightStore } from '@/stores/freight.store';
import { usePlanningStore } from '@/stores/planning.store';
import { useReturnJourneyStore } from '@/stores/returnJourney.store';
import { useSimulationStore } from '@/stores/simulation.store';
import type { PlanningRequest } from '@/features/fleet-allocation/types/planning.types';
import type { DataSourceMode, FreightOpportunity } from '@/types';
import type { SimulationResponse } from '@/types/optimization.types';
import type {
  DispatchAssignment,
  ReturnFreightOpportunity,
  ReturnLoadAssessmentResult,
  RoundTripFinancialSummary,
} from '@/types/returnJourney.types';
import type { VoicePlanningContextSnapshot } from '../types/voice.types';

export interface PlanningContextSourceInput {
  dataMode: DataSourceMode;
  selectedFreight: FreightOpportunity | null;
  planningShipment: PlanningRequest['shipment'] | null;
  forecastLaneDemandKg: number | null;
  planningDeliveryAllowanceMinutes: number | null;
  planningDieselPriceInrPerLitre: number | null;
  simulationRequest: PlanningRequest | null;
  simulationResponse: SimulationResponse | null;
  planningRevision?: number;
  latestRevisionId?: string | null;
  isSimulationOutdated: boolean;
  returnOpportunities: readonly ReturnFreightOpportunity[];
  selectedReturnFreightId: string | null;
  returnAssessment: ReturnLoadAssessmentResult | null;
  roundTripSummary: RoundTripFinancialSummary | null;
  assignments: readonly DispatchAssignment[];
}

/**
 * Pure builder turning existing store values into a read-only snapshot for the
 * AI Advisor. Contains zero hardcoded shipment or financial figures.
 */
export function createPlanningContextFromState(
  input: PlanningContextSourceInput,
): VoicePlanningContextSnapshot {
  const sim = input.simulationResponse;
  const req = input.simulationRequest;
  const rec = sim?.recommendedStrategy ?? null;

  const shipmentId =
    req?.shipment.shipmentId ??
    input.planningShipment?.shipmentId ??
    input.selectedFreight?.id ??
    null;

  const origin =
    req?.shipment.origin ??
    input.planningShipment?.origin ??
    input.selectedFreight?.origin ??
    null;

  const destination =
    req?.shipment.destination ??
    input.planningShipment?.destination ??
    input.selectedFreight?.destination ??
    null;

  const cargoCategory =
    req?.shipment.cargoCategory ??
    input.planningShipment?.cargoCategory ??
    input.selectedFreight?.cargoCategory ??
    null;

  const confirmedCargoKg =
    req?.shipment.confirmedCargoKg ??
    input.planningShipment?.confirmedCargoKg ??
    input.selectedFreight?.weightKg ??
    null;

  const forecastLaneDemandKg =
    req?.demand.forecastLaneDemandKg ?? input.forecastLaneDemandKg ?? null;

  const freightRevenueInr =
    req?.shipment.freightRevenueInr ??
    input.planningShipment?.freightRevenueInr ??
    input.selectedFreight?.quotedRevenueInr ??
    null;

  const deliveryAllowanceMinutes =
    req?.constraints.hardConstraints.deliveryAllowanceMinutes ??
    input.planningDeliveryAllowanceMinutes ??
    null;

  const dieselPriceInrPerLitre =
    req?.operationalCosts.dieselPriceInrPerLitre ??
    input.planningDieselPriceInrPerLitre ??
    null;

  const mileageOverrideKmPerLitre =
    req?.operationalCosts.mileageOverrideKmPerLitre ?? null;

  const driverVariableCostInrPerHour =
    req?.operationalCosts.driverVariableCostInrPerHour ?? null;

  const loadingAndHandlingInr =
    req?.operationalCosts.loadingAndHandlingInr ?? null;

  const maxBudgetInr =
    req?.constraints.preferences.maxBudgetInr ?? null;

  const recCandidate =
    req && rec
      ? req.vehicleCandidates.find((c) => c.vehicleId === rec.vehicleId) ?? null
      : null;

  const selectedReturn = input.selectedReturnFreightId
    ? input.returnOpportunities.find((o) => o.id === input.selectedReturnFreightId) ?? null
    : null;

  const maxCapacityKg = rec?.vehicleCapacityKg ?? null;
  const compatibleReturnCount = input.returnOpportunities.filter((o) => {
    if (o.availabilityStatus === 'unavailable') return false;
    if (maxCapacityKg !== null && o.weightKg > maxCapacityKg) return false;
    return true;
  }).length;

  const activeAssignments = input.assignments.filter(
    (a) => a.assignmentStatus === 'assigned',
  );
  const latestActive = activeAssignments[0] ?? null;
  const hasActiveDispatchForShipment =
    shipmentId !== null &&
    activeAssignments.some((a) => a.shipmentId === shipmentId);

  const matchProb =
    input.roundTripSummary?.probabilityUsed ??
    input.returnAssessment?.matchRateProbability ??
    null;
  const emptyProb =
    input.roundTripSummary?.emptyReturnProbability ??
    input.returnAssessment?.emptyReturnProbability ??
    null;

  return {
    dataMode: input.dataMode,
    hasSimulation: sim !== null,
    simulationId: sim?.simulationId ?? null,
    planningRevision: input.planningRevision ?? 0,
    latestRevisionId: input.latestRevisionId ?? null,
    simulationStatus: sim?.status ?? null,
    isSimulationOutdated: input.isSimulationOutdated,
    shipmentId,
    origin,
    destination,
    cargoCategory,
    confirmedCargoKg,
    forecastLaneDemandKg,
    freightRevenueInr,
    deliveryAllowanceMinutes,
    dieselPriceInrPerLitre,
    mileageOverrideKmPerLitre,
    driverVariableCostInrPerHour,
    loadingAndHandlingInr,
    maxBudgetInr,
    selectedVehicleId: rec?.vehicleId ?? null,
    selectedVehicleOwnership: rec?.ownershipType ?? null,
    selectedVehicleCapacityKg: rec?.vehicleCapacityKg ?? null,
    selectedVehicleMileageKmPerLitre:
      recCandidate?.effectiveMileageKmPerLitre ?? mileageOverrideKmPerLitre ?? null,
    recommendedStrategyId: rec?.strategyId ?? null,
    recommendedStrategyLabel: rec?.label ?? null,
    recommendedFeasibility: rec?.feasibilityStatus ?? null,
    distanceKm: rec?.distanceKm ?? null,
    travelDurationMinutes: rec?.travelDurationMinutes ?? null,
    deliveryTimeSlackMinutes: rec?.deliveryTimeSlackMinutes ?? null,
    fuelInr: rec?.costBreakdown.fuelInr ?? null,
    tollInr: rec?.costBreakdown.tollInr ?? null,
    driverInr: rec?.costBreakdown.driverInr ?? null,
    handlingInr: rec?.costBreakdown.handlingInr ?? null,
    spotQuotationInr: rec?.costBreakdown.spotQuotationInr ?? null,
    isAllInclusiveSpotQuote: rec?.costBreakdown.isAllInclusiveSpotQuote ?? false,
    modeledExpenditureInr: rec?.modeledExpenditureInr ?? null,
    estimatedContributionInr: rec?.estimatedContributionInr ?? null,
    contributionMarginPercent: rec?.contributionMarginPercent ?? null,
    capacityUtilizationPercent: rec?.capacityUtilizationPercent ?? null,
    alternatives: (sim?.alternatives ?? []).map((alt) => ({
      strategyId: alt.strategyId,
      label: alt.label,
      vehicleId: alt.vehicleId,
      ownershipType: alt.ownershipType,
      modeledExpenditureInr: alt.modeledExpenditureInr,
      travelDurationMinutes: alt.travelDurationMinutes,
      feasibilityStatus: alt.feasibilityStatus,
      violationSummary: alt.constraintViolations[0]?.message ?? null,
    })),
    rejectedCandidates: (sim?.rejectedCandidates ?? []).map((rej) => ({
      vehicleId: rej.vehicleId,
      ownershipType: rej.ownershipType,
      reasons: rej.reasons,
    })),
    decisionSummary: sim?.decisionExplanation?.summary ?? null,
    returnOpportunitiesCount: input.returnOpportunities.length,
    compatibleReturnCount,
    selectedReturnFreightId: selectedReturn?.id ?? null,
    selectedReturnCargo: selectedReturn?.cargoCategory ?? null,
    selectedReturnWeightKg: selectedReturn?.weightKg ?? null,
    selectedReturnRevenueInr: selectedReturn?.quotedRevenueInr ?? null,
    returnMatchProbabilityPercent:
      matchProb !== null ? Math.round(matchProb * 10000) / 100 : null,
    emptyReturnProbabilityPercent:
      emptyProb !== null ? Math.round(emptyProb * 10000) / 100 : null,
    returnProbabilitySource: input.returnAssessment?.probabilitySource ?? null,
    expectedRoundTripContributionInr:
      input.roundTripSummary?.expectedRoundTripContributionInr ?? null,
    loadedRoundTripContributionInr:
      input.roundTripSummary?.loadedRoundTripContributionInr ?? null,
    emptyRoundTripContributionInr:
      input.roundTripSummary?.emptyRoundTripContributionInr ?? null,
    activeAssignmentCount: activeAssignments.length,
    hasActiveDispatchForShipment,
    latestAssignmentSummary: latestActive
      ? `${latestActive.assignmentId}: ${latestActive.vehicleId} / ${latestActive.driverId} (${latestActive.strategyId})`
      : null,
  };
}

/**
 * Reads the latest live frontend state across existing Zustand stores on demand.
 */
export function buildPlanningContextSnapshot(): VoicePlanningContextSnapshot {
  const freightState = useFreightStore.getState();
  const planningState = usePlanningStore.getState();
  const simState = useSimulationStore.getState();
  const returnState = useReturnJourneyStore.getState();
  const dispatchState = useDispatchStore.getState();

  const selectedFreight = freightState.selectedFreightId
    ? freightState.opportunities.find((f) => f.id === freightState.selectedFreightId) ??
      freightState.selectedShipmentForPlanning
    : freightState.selectedShipmentForPlanning;

  return createPlanningContextFromState({
    dataMode: simState.dataMode,
    selectedFreight: selectedFreight ?? null,
    planningShipment: planningState.shipment ?? null,
    forecastLaneDemandKg: planningState.forecastLaneDemandKg ?? null,
    planningDeliveryAllowanceMinutes:
      planningState.constraints.hardConstraints.deliveryAllowanceMinutes ?? null,
    planningDieselPriceInrPerLitre:
      planningState.operationalCosts.dieselPriceInrPerLitre ?? null,
    simulationRequest: simState.currentRequest,
    simulationResponse: simState.currentResponse,
    planningRevision: simState.revisions.length,
    latestRevisionId: simState.revisions[0]?.revisionId ?? null,
    isSimulationOutdated: simState.isOutdated,
    returnOpportunities: returnState.opportunities,
    selectedReturnFreightId: returnState.selectedReturnFreightId,
    returnAssessment: returnState.assessment,
    roundTripSummary: returnState.roundTripSummary,
    assignments: dispatchState.assignments,
  });
}
