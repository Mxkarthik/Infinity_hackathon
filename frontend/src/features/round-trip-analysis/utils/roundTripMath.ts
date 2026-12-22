import {
  calculateDriverCostInr,
  calculateFuelCostInr,
} from '@/services/mocks/optimization.mock';
import { RETURN_LEG_CONTROLLED_FIXTURE } from '@/services/mocks/returnLoad.mock';
import {
  findReturnHistoryObservation,
  RETURN_PROBABILITY_DISCLAIMER,
} from '@/services/mocks/returnHistory.mock';
import type { SimulatedStrategy } from '@/types/optimization.types';
import type {
  ReturnFreightOpportunity,
  ReturnJourneyRiskItem,
  ReturnLegCostBreakdown,
  ReturnLoadAssessmentResult,
  RoundTripFinancialSummary,
} from '@/types/returnJourney.types';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Assesses illustrative synthetic historical return-load match rate.
 * Returns null probability for unsupported lanes/loads — never invents values.
 */
export function assessReturnLoadMatchRate(
  origin: string,
  destination: string,
  returnFreightId: string | null,
  whatIfProbabilityOverride: number | null = null,
): ReturnLoadAssessmentResult {
  if (
    whatIfProbabilityOverride !== null &&
    Number.isFinite(whatIfProbabilityOverride) &&
    whatIfProbabilityOverride >= 0 &&
    whatIfProbabilityOverride <= 1
  ) {
    const baseObs = findReturnHistoryObservation(origin, destination, returnFreightId);
    return {
      status: 'assessed',
      matchRateProbability: round2(whatIfProbabilityOverride),
      emptyReturnProbability: round2(1 - whatIfProbabilityOverride),
      sampleSize: baseObs?.comparableJourneys ?? null,
      matchedJourneys: baseObs?.matchedJourneys ?? null,
      emptyJourneys: baseObs?.emptyJourneys ?? null,
      probabilitySource: 'what_if_override',
      disclaimer:
        'Owner-entered what-if probability assumption (does not overwrite baseline synthetic historical assessment).',
    };
  }

  const observation = findReturnHistoryObservation(origin, destination, returnFreightId);
  if (!observation || observation.comparableJourneys <= 0) {
    return {
      status: 'insufficient_historical_data',
      matchRateProbability: null,
      emptyReturnProbability: null,
      sampleSize: null,
      matchedJourneys: null,
      emptyJourneys: null,
      probabilitySource: 'unavailable',
      disclaimer:
        'Insufficient historical data for this lane/return load. No probability assumed.',
    };
  }

  const p = round2(observation.matchedJourneys / observation.comparableJourneys);
  return {
    status: 'assessed',
    matchRateProbability: p,
    emptyReturnProbability: round2(1 - p),
    sampleSize: observation.comparableJourneys,
    matchedJourneys: observation.matchedJourneys,
    emptyJourneys: observation.emptyJourneys,
    probabilitySource: 'synthetic_historical',
    disclaimer: RETURN_PROBABILITY_DISCLAIMER,
  };
}

/**
 * General expected round-trip contribution formula supporting DIFFERENT loaded
 * and empty return costs:
 *   outboundContribution + p * (returnRevenue - loadedReturnCost) + (1 - p) * (0 - emptyReturnCost)
 */
export function calculateExpectedRoundTripContribution(params: {
  outboundContributionInr: number;
  returnRevenueInr: number;
  loadedReturnCostInr: number;
  emptyReturnCostInr: number;
  probability: number;
}): number | null {
  const {
    outboundContributionInr,
    returnRevenueInr,
    loadedReturnCostInr,
    emptyReturnCostInr,
    probability,
  } = params;

  if (!Number.isFinite(probability) || probability < 0 || probability > 1) {
    return null;
  }

  const value =
    outboundContributionInr +
    probability * (returnRevenueInr - loadedReturnCostInr) +
    (1 - probability) * (0 - emptyReturnCostInr);
  return round2(value);
}

/**
 * Break-even probability at which attempting the return journey produces
 * nonnegative expected incremental return contribution:
 *   emptyReturnCost / (returnRevenue - loadedReturnCost + emptyReturnCost)
 */
export function calculateBreakEvenProbability(params: {
  returnRevenueInr: number;
  loadedReturnCostInr: number;
  emptyReturnCostInr: number;
}): {
  probability: number | null;
  status: RoundTripFinancialSummary['breakEvenStatus'];
} {
  const { returnRevenueInr, loadedReturnCostInr, emptyReturnCostInr } = params;
  const denominator = returnRevenueInr - loadedReturnCostInr + emptyReturnCostInr;

  if (!Number.isFinite(denominator) || denominator <= 0) {
    return { probability: null, status: 'not_defined' };
  }

  const raw = emptyReturnCostInr / denominator;
  if (!Number.isFinite(raw) || raw < 0) {
    return { probability: null, status: 'not_defined' };
  }
  if (raw > 1) {
    return { probability: round2(raw), status: 'above_100_percent' };
  }
  return { probability: round2(raw * 100) / 100, status: 'achievable' };
}

export function calculateReturnLegCost(params: {
  distanceKm: number;
  durationMinutes: number;
  mileageKmPerLitre: number;
  dieselPriceInrPerLitre: number;
  driverHourlyCostInr: number;
  tollInr: number;
  baseReturnOperationalInr: number;
  isSameCostAssumptionForDemo: boolean;
}): ReturnLegCostBreakdown | null {
  const fuelInr = calculateFuelCostInr(
    params.distanceKm,
    params.mileageKmPerLitre,
    params.dieselPriceInrPerLitre,
  );
  const driverInr = calculateDriverCostInr(
    params.durationMinutes,
    params.driverHourlyCostInr,
  );

  if (fuelInr === null || driverInr === null) {
    return null;
  }

  const total = round2(
    fuelInr + driverInr + params.tollInr + params.baseReturnOperationalInr,
  );

  return {
    currency: 'INR',
    distanceKm: params.distanceKm,
    durationMinutes: params.durationMinutes,
    fuelInr,
    driverInr,
    tollInr: params.tollInr,
    baseReturnOperationalInr: params.baseReturnOperationalInr,
    totalReturnExpenditureInr: total,
    isSameCostAssumptionForDemo: params.isSameCostAssumptionForDemo,
  };
}

/**
 * Full round-trip evaluator preserving outbound values strictly from SimulationResponse.
 * Handles spot vehicles separately (never reuses leased mileage calculations).
 */
export function evaluateRoundTripFinancials(params: {
  simulationId: string;
  outboundStrategy: SimulatedStrategy;
  dieselPriceInrPerLitre: number | null;
  mileageKmPerLitre: number | null;
  driverHourlyCostInr: number | null;
  returnFreight: ReturnFreightOpportunity | null;
  assessment: ReturnLoadAssessmentResult;
  overrideLoadedReturnCost?: ReturnLegCostBreakdown | null;
  overrideEmptyReturnCost?: ReturnLegCostBreakdown | null;
}): RoundTripFinancialSummary {
  const {
    simulationId,
    outboundStrategy,
    dieselPriceInrPerLitre,
    mileageKmPerLitre,
    driverHourlyCostInr,
    returnFreight,
    assessment,
    overrideLoadedReturnCost,
    overrideEmptyReturnCost,
  } = params;

  const zeroLeg: ReturnLegCostBreakdown = {
    currency: 'INR',
    distanceKm: 0,
    durationMinutes: 0,
    fuelInr: null,
    driverInr: null,
    tollInr: 0,
    baseReturnOperationalInr: 0,
    totalReturnExpenditureInr: 0,
    isSameCostAssumptionForDemo: false,
  };

  // Spot vehicle guard: outbound spot quote does NOT guarantee return coverage
  if (outboundStrategy.ownershipType === 'spot') {
    return {
      currency: 'INR',
      outboundSimulationId: simulationId,
      outboundStrategyId: outboundStrategy.strategyId,
      outboundVehicleId: outboundStrategy.vehicleId,
      outboundRevenueInr: outboundStrategy.freightRevenueInr,
      outboundExpenditureInr: outboundStrategy.modeledExpenditureInr,
      outboundContributionInr: outboundStrategy.estimatedContributionInr,
      returnFreightId: returnFreight?.id ?? null,
      returnCargoWeightKg: returnFreight?.weightKg ?? 0,
      returnRevenueIfSecuredInr: returnFreight?.quotedRevenueInr ?? 0,
      returnCapacityUtilizationPercent: 0,
      loadedReturnCost: zeroLeg,
      emptyReturnCost: zeroLeg,
      totalRoundTripExpenditureLoadedInr: outboundStrategy.modeledExpenditureInr,
      totalRoundTripExpenditureEmptyInr: outboundStrategy.modeledExpenditureInr,
      totalRoundTripExpenditureExpectedInr: null,
      loadedReturnContributionInr: 0,
      emptyReturnContributionInr: 0,
      loadedRoundTripContributionInr: outboundStrategy.estimatedContributionInr,
      emptyRoundTripContributionInr: outboundStrategy.estimatedContributionInr,
      probabilityUsed: null,
      emptyReturnProbability: null,
      expectedReturnRevenueInr: null,
      expectedTotalRevenueInr: null,
      expectedRoundTripContributionInr: null,
      expectedRoundTripMarginPercent: null,
      expectedReturnUtilizationPercent: null,
      expectedEmptyReturnDistanceKm: null,
      breakEvenProbability: null,
      breakEvenStatus: 'unavailable',
      status: 'spot_unresolved',
      statusMessage:
        `Selected outbound vehicle ${outboundStrategy.vehicleId} uses a spot quotation that does not explicitly cover return transportation. ` +
        'Obtain a separate return spot quotation — leased-truck mileage is not reused.',
      disclosures: [
        'Spot quotation covers outbound trip only; return leg remains unresolved.',
      ],
    };
  }

  const defaultLeg =
    dieselPriceInrPerLitre !== null &&
    mileageKmPerLitre !== null &&
    driverHourlyCostInr !== null
      ? calculateReturnLegCost({
          distanceKm: RETURN_LEG_CONTROLLED_FIXTURE.distanceKm,
          durationMinutes: RETURN_LEG_CONTROLLED_FIXTURE.durationMinutes,
          mileageKmPerLitre,
          dieselPriceInrPerLitre,
          driverHourlyCostInr,
          tollInr: RETURN_LEG_CONTROLLED_FIXTURE.tollInr,
          baseReturnOperationalInr:
            RETURN_LEG_CONTROLLED_FIXTURE.baseReturnOperationalInr,
          isSameCostAssumptionForDemo: true,
        })
      : null;

  const loadedReturnCost = overrideLoadedReturnCost ?? defaultLeg;
  const emptyReturnCost = overrideEmptyReturnCost ?? defaultLeg;

  if (!loadedReturnCost || !emptyReturnCost) {
    return {
      currency: 'INR',
      outboundSimulationId: simulationId,
      outboundStrategyId: outboundStrategy.strategyId,
      outboundVehicleId: outboundStrategy.vehicleId,
      outboundRevenueInr: outboundStrategy.freightRevenueInr,
      outboundExpenditureInr: outboundStrategy.modeledExpenditureInr,
      outboundContributionInr: outboundStrategy.estimatedContributionInr,
      returnFreightId: returnFreight?.id ?? null,
      returnCargoWeightKg: returnFreight?.weightKg ?? 0,
      returnRevenueIfSecuredInr: returnFreight?.quotedRevenueInr ?? 0,
      returnCapacityUtilizationPercent: 0,
      loadedReturnCost: zeroLeg,
      emptyReturnCost: zeroLeg,
      totalRoundTripExpenditureLoadedInr: outboundStrategy.modeledExpenditureInr,
      totalRoundTripExpenditureEmptyInr: outboundStrategy.modeledExpenditureInr,
      totalRoundTripExpenditureExpectedInr: null,
      loadedReturnContributionInr: 0,
      emptyReturnContributionInr: 0,
      loadedRoundTripContributionInr: outboundStrategy.estimatedContributionInr,
      emptyRoundTripContributionInr: outboundStrategy.estimatedContributionInr,
      probabilityUsed: null,
      emptyReturnProbability: null,
      expectedReturnRevenueInr: null,
      expectedTotalRevenueInr: null,
      expectedRoundTripContributionInr: null,
      expectedRoundTripMarginPercent: null,
      expectedReturnUtilizationPercent: null,
      expectedEmptyReturnDistanceKm: null,
      breakEvenProbability: null,
      breakEvenStatus: 'unavailable',
      status: 'insufficient_data',
      statusMessage:
        'Missing fuel price, vehicle mileage, or hourly driver expenditure for return cost calculation.',
      disclosures: ['Essential return-leg cost parameters are missing.'],
    };
  }

  const returnRevenue = returnFreight?.quotedRevenueInr ?? 0;
  const returnCargoKg = returnFreight?.weightKg ?? 0;
  const returnUtilPct =
    outboundStrategy.vehicleCapacityKg > 0 && returnFreight
      ? round2((returnCargoKg / outboundStrategy.vehicleCapacityKg) * 100)
      : 0;

  const totalRoundTripLoaded = round2(
    outboundStrategy.modeledExpenditureInr + loadedReturnCost.totalReturnExpenditureInr,
  );
  const totalRoundTripEmpty = round2(
    outboundStrategy.modeledExpenditureInr + emptyReturnCost.totalReturnExpenditureInr,
  );

  const loadedReturnContribution = round2(
    returnRevenue - loadedReturnCost.totalReturnExpenditureInr,
  );
  const emptyReturnContribution = round2(0 - emptyReturnCost.totalReturnExpenditureInr);

  const loadedRoundTripContribution = round2(
    outboundStrategy.freightRevenueInr + returnRevenue - totalRoundTripLoaded,
  );
  const emptyRoundTripContribution = round2(
    outboundStrategy.freightRevenueInr - totalRoundTripEmpty,
  );

  const disclosures: string[] = [
    'Expected trip contribution is not guaranteed profit. Fixed lease costs and unknown maintenance are excluded.',
  ];
  if (loadedReturnCost.isSameCostAssumptionForDemo) {
    disclosures.push(
      'Controlled demo assumption: loaded and empty return journeys use the same ₹1,160 baseline return expenditure (real trips may differ in mileage, handling, and repositioning).',
    );
  }

  // Empty-only scenario when no return freight is selected
  if (!returnFreight) {
    return {
      currency: 'INR',
      outboundSimulationId: simulationId,
      outboundStrategyId: outboundStrategy.strategyId,
      outboundVehicleId: outboundStrategy.vehicleId,
      outboundRevenueInr: outboundStrategy.freightRevenueInr,
      outboundExpenditureInr: outboundStrategy.modeledExpenditureInr,
      outboundContributionInr: outboundStrategy.estimatedContributionInr,
      returnFreightId: null,
      returnCargoWeightKg: 0,
      returnRevenueIfSecuredInr: 0,
      returnCapacityUtilizationPercent: 0,
      loadedReturnCost,
      emptyReturnCost,
      totalRoundTripExpenditureLoadedInr: totalRoundTripEmpty,
      totalRoundTripExpenditureEmptyInr: totalRoundTripEmpty,
      totalRoundTripExpenditureExpectedInr: totalRoundTripEmpty,
      loadedReturnContributionInr: 0,
      emptyReturnContributionInr: emptyReturnContribution,
      loadedRoundTripContributionInr: emptyRoundTripContribution,
      emptyRoundTripContributionInr: emptyRoundTripContribution,
      probabilityUsed: 0,
      emptyReturnProbability: 1,
      expectedReturnRevenueInr: 0,
      expectedTotalRevenueInr: outboundStrategy.freightRevenueInr,
      expectedRoundTripContributionInr: emptyRoundTripContribution,
      expectedRoundTripMarginPercent:
        outboundStrategy.freightRevenueInr > 0
          ? round2((emptyRoundTripContribution / outboundStrategy.freightRevenueInr) * 100)
          : 0,
      expectedReturnUtilizationPercent: 0,
      expectedEmptyReturnDistanceKm: emptyReturnCost.distanceKm,
      breakEvenProbability: null,
      breakEvenStatus: 'unavailable',
      status: 'empty_only',
      disclosures,
    };
  }

  const breakEven = calculateBreakEvenProbability({
    returnRevenueInr: returnRevenue,
    loadedReturnCostInr: loadedReturnCost.totalReturnExpenditureInr,
    emptyReturnCostInr: emptyReturnCost.totalReturnExpenditureInr,
  });

  const p = assessment.matchRateProbability;
  const expectedAvailable = p !== null && Number.isFinite(p) && p >= 0 && p <= 1;

  const expectedReturnRevenue = expectedAvailable ? round2(p * returnRevenue) : null;
  const expectedTotalRevenue =
    expectedAvailable && expectedReturnRevenue !== null
      ? round2(outboundStrategy.freightRevenueInr + expectedReturnRevenue)
      : null;

  const expectedRoundTripCost = expectedAvailable
    ? round2(
        outboundStrategy.modeledExpenditureInr +
          p * loadedReturnCost.totalReturnExpenditureInr +
          (1 - p) * emptyReturnCost.totalReturnExpenditureInr,
      )
    : null;

  const expectedContribution = expectedAvailable
    ? calculateExpectedRoundTripContribution({
        outboundContributionInr: outboundStrategy.estimatedContributionInr,
        returnRevenueInr: returnRevenue,
        loadedReturnCostInr: loadedReturnCost.totalReturnExpenditureInr,
        emptyReturnCostInr: emptyReturnCost.totalReturnExpenditureInr,
        probability: p,
      })
    : null;

  const expectedMargin =
    expectedContribution !== null &&
    expectedTotalRevenue !== null &&
    expectedTotalRevenue > 0
      ? round2((expectedContribution / expectedTotalRevenue) * 100)
      : null;

  const expectedUtil = expectedAvailable ? round2(p * returnUtilPct) : null;
  const expectedEmptyKm = expectedAvailable
    ? round2((1 - p) * emptyReturnCost.distanceKm)
    : null;

  return {
    currency: 'INR',
    outboundSimulationId: simulationId,
    outboundStrategyId: outboundStrategy.strategyId,
    outboundVehicleId: outboundStrategy.vehicleId,
    outboundRevenueInr: outboundStrategy.freightRevenueInr,
    outboundExpenditureInr: outboundStrategy.modeledExpenditureInr,
    outboundContributionInr: outboundStrategy.estimatedContributionInr,
    returnFreightId: returnFreight.id,
    returnCargoWeightKg: returnCargoKg,
    returnRevenueIfSecuredInr: returnRevenue,
    returnCapacityUtilizationPercent: returnUtilPct,
    loadedReturnCost,
    emptyReturnCost,
    totalRoundTripExpenditureLoadedInr: totalRoundTripLoaded,
    totalRoundTripExpenditureEmptyInr: totalRoundTripEmpty,
    totalRoundTripExpenditureExpectedInr: expectedRoundTripCost,
    loadedReturnContributionInr: loadedReturnContribution,
    emptyReturnContributionInr: emptyReturnContribution,
    loadedRoundTripContributionInr: loadedRoundTripContribution,
    emptyRoundTripContributionInr: emptyRoundTripContribution,
    probabilityUsed: expectedAvailable ? p : null,
    emptyReturnProbability: expectedAvailable ? round2(1 - p) : null,
    expectedReturnRevenueInr: expectedReturnRevenue,
    expectedTotalRevenueInr: expectedTotalRevenue,
    expectedRoundTripContributionInr: expectedContribution,
    expectedRoundTripMarginPercent: expectedMargin,
    expectedReturnUtilizationPercent: expectedUtil,
    expectedEmptyReturnDistanceKm: expectedEmptyKm,
    breakEvenProbability: breakEven.probability,
    breakEvenStatus: breakEven.status,
    status: 'complete',
    disclosures,
  };
}

/**
 * Generates qualitative risk items without arbitrary numerical risk scores.
 */
export function buildReturnJourneyRisks(params: {
  returnFreight: ReturnFreightOpportunity | null;
  financials: RoundTripFinancialSummary;
  driverAvailable: boolean;
  vehicleAvailable: boolean;
}): ReturnJourneyRiskItem[] {
  const { returnFreight, financials, driverAvailable, vehicleAvailable } = params;
  const risks: ReturnJourneyRiskItem[] = [];

  if (returnFreight && returnFreight.availabilityStatus !== 'confirmed') {
    risks.push({
      id: 'booking-uncertainty',
      title: 'Return-load booking uncertainty',
      level: 'high',
      explanation: `Return freight ${returnFreight.id} is ${returnFreight.availabilityStatus}. Returning without cargo reduces modeled round-trip contribution from ₹${financials.loadedRoundTripContributionInr.toLocaleString('en-IN')} to ₹${financials.emptyRoundTripContributionInr.toLocaleString('en-IN')}.`,
      mitigation: 'Confirm booking directly before treating return revenue as committed.',
    });
  }

  risks.push({
    id: 'empty-return-exposure',
    title: 'Empty-return exposure',
    level: returnFreight ? 'medium' : 'high',
    explanation: `An unbooked return leg incurs ₹${financials.emptyReturnCost.totalReturnExpenditureInr.toLocaleString('en-IN')} modeled empty-return expenditure.`,
    mitigation: 'Compare break-even probability against confirmed alternatives before dispatch.',
  });

  if (returnFreight && returnFreight.estimatedRepositioningKm > 0) {
    risks.push({
      id: 'repositioning',
      title: 'Pickup repositioning uncertainty',
      level: 'info',
      explanation: `Synthetic pickup location is ~${returnFreight.estimatedRepositioningKm} km from the outbound unloading hub.`,
      mitigation: 'Verify exact warehouse dock coordinates and empty-mile cost before approval.',
    });
  }

  if (!driverAvailable || !vehicleAvailable) {
    risks.push({
      id: 'resource-availability',
      title: 'Vehicle or driver availability',
      level: 'high',
      explanation: 'Selected truck or driver is not currently marked available.',
      mitigation: 'Select an eligible available vehicle/driver before approving assignment.',
    });
  }

  risks.push({
    id: 'unknown-expenses',
    title: 'Unmodeled toll & maintenance costs',
    level: 'info',
    explanation:
      'Fixed lease expenditure and unknown maintenance costs are excluded and not treated as ₹0.',
    mitigation: 'Review financial completeness prior to final accounting approval.',
  });

  return risks;
}
