import type { PlanningRequest } from '@/features/fleet-allocation/types/planning.types';
import type {
  ConstraintResult,
  ConstraintViolation,
  DecisionExplanation,
  FinancialSummary,
  FleetAllocationAssignment,
  FleetAllocationDemoResult,
  RejectedCandidate,
  SimulatedStrategy,
  SimulationResponse,
  SimulationWarning,
} from '@/types/optimization.types';
import {
  FR001_FIXTURE_LANE,
  FR001_STRATEGY_FIXTURES,
  MULTI_LANE_ALLOCATION_FIXTURE,
  type RouteFixtureCandidate,
} from './routeCandidates.mock';

export const SIMULATION_SCHEMA_VERSION = '1.0.0-phase04';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/* -------------------------------------------------------------------------- */
/* Pure mathematical simulation formulas (never duplicated in React UI)       */
/* -------------------------------------------------------------------------- */

export function calculateFuelCostInr(
  distanceKm: number,
  mileageKmPerLitre: number,
  fuelPriceInrPerLitre: number,
): number | null {
  if (
    !Number.isFinite(distanceKm) ||
    !Number.isFinite(mileageKmPerLitre) ||
    !Number.isFinite(fuelPriceInrPerLitre) ||
    distanceKm < 0 ||
    mileageKmPerLitre <= 0 ||
    fuelPriceInrPerLitre <= 0
  ) {
    return null;
  }
  return round2((distanceKm / mileageKmPerLitre) * fuelPriceInrPerLitre);
}

export function calculateDriverCostInr(
  travelDurationMinutes: number,
  hourlyDriverCostInr: number,
): number | null {
  if (
    !Number.isFinite(travelDurationMinutes) ||
    !Number.isFinite(hourlyDriverCostInr) ||
    travelDurationMinutes < 0 ||
    hourlyDriverCostInr < 0
  ) {
    return null;
  }
  return round2((travelDurationMinutes / 60) * hourlyDriverCostInr);
}

export function calculateContributionInr(
  revenueInr: number,
  totalCostInr: number,
): number {
  return round2(revenueInr - totalCostInr);
}

export function calculateContributionMarginPercent(
  contributionInr: number,
  revenueInr: number,
): number {
  if (!Number.isFinite(revenueInr) || revenueInr <= 0) {
    return 0;
  }
  return round2((contributionInr / revenueInr) * 100);
}

export function calculateUtilizationPercent(
  confirmedCargoKg: number,
  vehicleCapacityKg: number,
): number {
  if (!Number.isFinite(vehicleCapacityKg) || vehicleCapacityKg <= 0) {
    return 0;
  }
  return round2((confirmedCargoKg / vehicleCapacityKg) * 100);
}

export function calculateCostPerTonneInr(
  totalCostInr: number,
  confirmedCargoKg: number,
): number {
  const tonnes = confirmedCargoKg / 1000;
  if (!Number.isFinite(tonnes) || tonnes <= 0) {
    return 0;
  }
  return round2(totalCostInr / tonnes);
}

export function calculateDeliverySlackMinutes(
  deliveryAllowanceMinutes: number,
  estimatedTravelDurationMinutes: number,
): number {
  return round2(deliveryAllowanceMinutes - estimatedTravelDurationMinutes);
}

/* -------------------------------------------------------------------------- */
/* Deterministic candidate evaluation (FR-001 controlled demonstration)       */
/* -------------------------------------------------------------------------- */

function isSupportedDemoLane(request: PlanningRequest): boolean {
  const { shipmentId, origin, destination } = request.shipment;
  if (shipmentId === FR001_FIXTURE_LANE.shipmentId) {
    return true;
  }
  return (
    origin.trim().toLowerCase() === FR001_FIXTURE_LANE.origin.toLowerCase() &&
    destination.trim().toLowerCase() ===
      FR001_FIXTURE_LANE.destination.toLowerCase()
  );
}

function buildStrategyFromFixture(
  fixture: RouteFixtureCandidate,
  request: PlanningRequest,
): {
  strategy: SimulatedStrategy | null;
  unresolvedReason?: string;
} {
  const { shipment, operationalCosts, constraints, vehicleCandidates } = request;
  const { hardConstraints, preferences } = constraints;
  const candidate = vehicleCandidates.find((c) => c.vehicleId === fixture.vehicleId);

  const violations: ConstraintViolation[] = [];

  // Hard constraint: selection mode
  if (
    (hardConstraints.vehicleSelectionMode === 'leased_only' &&
      fixture.ownershipType !== 'leased') ||
    (hardConstraints.vehicleSelectionMode === 'spot_only' &&
      fixture.ownershipType !== 'spot')
  ) {
    violations.push({
      constraintId: 'vehicle-selection-mode',
      label: 'Vehicle selection mode',
      expected: hardConstraints.vehicleSelectionMode.replace('_', ' '),
      actual: fixture.ownershipType,
      message: `Excluded by ${hardConstraints.vehicleSelectionMode.replace('_', ' ')} restriction.`,
    });
  }

  // Hard constraint: pinned vehicle
  if (
    hardConstraints.pinnedVehicleId &&
    hardConstraints.pinnedVehicleId !== fixture.vehicleId
  ) {
    violations.push({
      constraintId: 'pinned-vehicle',
      label: 'Pinned vehicle',
      expected: hardConstraints.pinnedVehicleId,
      actual: fixture.vehicleId,
      message: `Excluded because owner pinned ${hardConstraints.pinnedVehicleId}.`,
    });
  }

  // Hard constraint: candidate presence / availability / driver
  if (!candidate) {
    violations.push({
      constraintId: 'candidate-unavailable',
      label: 'Vehicle eligibility',
      expected: 'Eligible candidate in PlanningRequest',
      actual: 'Not present or previously rejected',
      message: `${fixture.vehicleId} is unavailable or excluded by planning constraints.`,
    });
  }

  const capacityKg = candidate?.payloadCapacityKg ?? 10_000;
  const requiredPayloadKg = Math.max(
    shipment.confirmedCargoKg,
    hardConstraints.minPayloadKg,
  );
  if (capacityKg < requiredPayloadKg) {
    violations.push({
      constraintId: 'capacity',
      label: 'Payload capacity',
      expected: `≥ ${requiredPayloadKg} kg`,
      actual: `${capacityKg} kg`,
      message: `Confirmed/required payload (${requiredPayloadKg} kg) exceeds ${fixture.vehicleId} capacity (${capacityKg} kg).`,
    });
  }

  // Hard constraint: spot quotation expiry
  if (fixture.ownershipType === 'spot' && candidate?.spotQuotation) {
    const expiryMs = Date.parse(candidate.spotQuotation.validUntilIso);
    const depMs = Date.parse(hardConstraints.earliestDepartureIso);
    if (!Number.isNaN(expiryMs) && !Number.isNaN(depMs) && expiryMs < depMs) {
      violations.push({
        constraintId: 'spot-quote-expired',
        label: 'Spot quotation validity',
        expected: `Valid at ${hardConstraints.earliestDepartureIso}`,
        actual: `Expired ${candidate.spotQuotation.validUntilIso}`,
        message: `Spot quotation ${candidate.spotQuotation.quotationId} expired before departure.`,
      });
    }
  }

  // Hard constraint: toll-road permission
  if (!preferences.allowTollRoads && fixture.tollInr > 0) {
    violations.push({
      constraintId: 'toll-permission',
      label: 'Toll-road permission',
      expected: 'Toll-free route only',
      actual: `₹${fixture.tollInr} toll`,
      message: `Route requires ₹${fixture.tollInr} toll while toll roads are disallowed.`,
    });
  }

  // Hard constraint: delivery allowance (controlled scenario: travel duration vs allowance)
  const slackMinutes = calculateDeliverySlackMinutes(
    hardConstraints.deliveryAllowanceMinutes,
    fixture.travelDurationMinutes,
  );
  if (fixture.travelDurationMinutes > hardConstraints.deliveryAllowanceMinutes) {
    violations.push({
      constraintId: 'delivery-allowance',
      label: 'Delivery allowance',
      expected: `≤ ${hardConstraints.deliveryAllowanceMinutes} min`,
      actual: `${fixture.travelDurationMinutes} min`,
      message: `Estimated travel duration (${fixture.travelDurationMinutes} min) exceeds delivery allowance (${hardConstraints.deliveryAllowanceMinutes} min).`,
    });
  }

  // Cost computation (NEVER double-count spot all-inclusive expenses)
  const excludedOrUnknownExpenses: string[] = [];
  if (operationalCosts.fixedLeaseCost.status === 'tracked_separately') {
    excludedOrUnknownExpenses.push('Fixed lease expenditure (tracked separately)');
  }
  if (operationalCosts.maintenanceCost.status === 'unknown') {
    excludedOrUnknownExpenses.push('Maintenance expenditure (unknown — not treated as ₹0)');
  }

  let fuelInr: number | null = null;
  let tollInr: number | null = null;
  let driverInr: number | null = null;
  let handlingInr: number | null = null;
  let spotQuotationInr: number | null = null;
  let totalCostInr = 0;

  if (fixture.ownershipType === 'spot') {
    const quoteAmount =
      candidate?.spotQuotation?.amountInr ?? fixture.allInclusiveSpotQuoteInr;
    if (quoteAmount === null || !Number.isFinite(quoteAmount) || quoteAmount < 0) {
      return {
        strategy: null,
        unresolvedReason: `Missing valid spot quotation for ${fixture.vehicleId}.`,
      };
    }
    spotQuotationInr = round2(quoteAmount);
    totalCostInr = spotQuotationInr;
    excludedOrUnknownExpenses.push(
      'All-inclusive spot quote used (fuel, toll, driver, handling NOT added separately).',
    );
  } else {
    const mileage =
      candidate?.effectiveMileageKmPerLitre ??
      operationalCosts.mileageOverrideKmPerLitre ??
      null;
    const fuelPrice =
      candidate?.fuelType === 'petrol'
        ? operationalCosts.petrolPriceInrPerLitre
        : operationalCosts.dieselPriceInrPerLitre;

    if (mileage === null || fuelPrice === null) {
      return {
        strategy: null,
        unresolvedReason: `Missing mileage or fuel price for leased vehicle ${fixture.vehicleId}.`,
      };
    }

    fuelInr = calculateFuelCostInr(fixture.distanceKm, mileage, fuelPrice);
    driverInr = calculateDriverCostInr(
      fixture.travelDurationMinutes,
      operationalCosts.driverVariableCostInrPerHour ?? 0,
    );
    tollInr = fixture.tollInr;
    handlingInr = operationalCosts.loadingAndHandlingInr ?? 0;

    if (fuelInr === null || driverInr === null) {
      return {
        strategy: null,
        unresolvedReason: `Invalid fuel or driver cost input for ${fixture.vehicleId}.`,
      };
    }

    const maintenanceAdd =
      operationalCosts.maintenanceCost.status === 'specified' &&
      operationalCosts.maintenanceCost.amountInr !== null
        ? operationalCosts.maintenanceCost.amountInr
        : 0;

    totalCostInr = round2(fuelInr + tollInr + driverInr + handlingInr + maintenanceAdd);
  }

  // Budget limit check
  if (
    preferences.maxBudgetInr !== null &&
    totalCostInr > preferences.maxBudgetInr
  ) {
    violations.push({
      constraintId: 'max-budget',
      label: 'Maximum transportation budget',
      expected: `≤ ₹${preferences.maxBudgetInr.toLocaleString('en-IN')}`,
      actual: `₹${totalCostInr.toLocaleString('en-IN')}`,
      message: `Modeled expenditure (₹${totalCostInr.toLocaleString('en-IN')}) exceeds budget limit (₹${preferences.maxBudgetInr.toLocaleString('en-IN')}).`,
    });
  }

  const contributionInr = calculateContributionInr(
    shipment.freightRevenueInr,
    totalCostInr,
  );
  const contributionMarginPercent = calculateContributionMarginPercent(
    contributionInr,
    shipment.freightRevenueInr,
  );
  const capacityUtilizationPercent = calculateUtilizationPercent(
    shipment.confirmedCargoKg,
    capacityKg,
  );
  const costPerTonneInr = calculateCostPerTonneInr(
    totalCostInr,
    shipment.confirmedCargoKg,
  );

  return {
    strategy: {
      strategyId: fixture.strategyId,
      label: fixture.label,
      vehicleId: fixture.vehicleId,
      ownershipType: fixture.ownershipType,
      vehicleCapacityKg: capacityKg,
      routeId: fixture.routeId,
      routeGeometry: null,
      distanceKm: fixture.distanceKm,
      travelDurationMinutes: fixture.travelDurationMinutes,
      freightRevenueInr: shipment.freightRevenueInr,
      costBreakdown: {
        currency: 'INR',
        fuelInr,
        tollInr,
        driverInr,
        handlingInr,
        spotQuotationInr,
        otherIncludedInr:
          fixture.ownershipType === 'leased' &&
          operationalCosts.maintenanceCost.status === 'specified' &&
          operationalCosts.maintenanceCost.amountInr !== null
            ? operationalCosts.maintenanceCost.amountInr
            : 0,
        isAllInclusiveSpotQuote: fixture.ownershipType === 'spot',
        totalModeledIncrementalInr: totalCostInr,
        excludedOrUnknownExpenses,
      },
      modeledExpenditureInr: totalCostInr,
      estimatedContributionInr: contributionInr,
      contributionMarginPercent,
      capacityUtilizationPercent,
      costPerTonneInr,
      deliveryTimeSlackMinutes: slackMinutes,
      feasibilityStatus: violations.length === 0 ? 'feasible' : 'infeasible',
      constraintViolations: violations,
      dataProvenance: fixture.provenanceNote,
      isSyntheticMetrics: true,
    },
  };
}

function buildExplanation(
  recommended: SimulatedStrategy,
  alternatives: readonly SimulatedStrategy[],
  rejected: readonly RejectedCandidate[],
  request: PlanningRequest,
): DecisionExplanation {
  const shortName = recommended.label.split(' — ')[0] ?? recommended.strategyId;
  const tonnes = request.shipment.confirmedCargoKg / 1000;
  const capacityTonnes = recommended.vehicleCapacityKg / 1000;
  const allowance = request.constraints.hardConstraints.deliveryAllowanceMinutes;

  const summary =
    `${shortName} is recommended because it has the lowest modeled incremental expenditure ` +
    `among the feasible candidates. It transports the confirmed ${tonnes}-tonne shipment ` +
    `using a ${capacityTonnes}-tonne ${recommended.ownershipType} vehicle (${recommended.vehicleId}) ` +
    `and satisfies the ${allowance}-minute delivery allowance.`;

  const insights: string[] = [];
  for (const alt of alternatives) {
    const altShort = alt.label.split(' — ')[0] ?? alt.strategyId;
    const diff = round2(alt.modeledExpenditureInr - recommended.modeledExpenditureInr);
    if (diff > 0) {
      insights.push(
        `₹${diff.toLocaleString('en-IN')} lower modeled expenditure than ${altShort}.`,
      );
    } else if (diff < 0) {
      insights.push(
        `${altShort} is ₹${Math.abs(diff).toLocaleString('en-IN')} cheaper but infeasible due to constraint violation.`,
      );
    }
  }
  if (rejected.length > 0) {
    insights.push(
      `${rejected.length} candidate option(s) excluded by active hard constraints.`,
    );
  }
  insights.push(
    `${recommended.capacityUtilizationPercent}% confirmed capacity utilization (${recommended.deliveryTimeSlackMinutes} min delivery-time slack).`,
  );

  return {
    summary,
    supportingInsights: insights,
    methodologyNote:
      'Generated deterministically from modeled formulas and active hard constraints (no LLM-invented math).',
  };
}

/**
 * Deterministic mock evaluator for Phase 04 controlled demonstrations.
 * Evaluates hard constraints first, then selects the lowest modeled incremental
 * expenditure using deterministic tie-breaking (cost ASC, duration ASC, strategyId ASC).
 */
export function evaluateSimulationMock(
  request: PlanningRequest,
): SimulationResponse {
  const simulationId = `SIM-${request.shipment.shipmentId}-${Date.now().toString(36).toUpperCase()}`;
  const generatedAtIso = new Date().toISOString();

  const baseWarnings: SimulationWarning[] = [
    {
      id: 'synthetic-fixture-note',
      severity: 'info',
      message:
        'Controlled demonstration mode: distances, durations, and tolls are synthetic fixtures, not live road or tariff data.',
    },
  ];
  if (request.operationalCosts.maintenanceCost.status === 'unknown') {
    baseWarnings.push({
      id: 'maintenance-unknown',
      severity: 'warning',
      message:
        'Maintenance expenditure is unknown and excluded (not treated as ₹0).',
    });
  }
  if (request.demand.unconfirmedForecastRemainderKg > 0) {
    const remT = request.demand.unconfirmedForecastRemainderKg / 1000;
    baseWarnings.push({
      id: 'unconfirmed-forecast',
      severity: 'info',
      message: `Unconfirmed forecast remainder (${remT} t) is not counted as guaranteed revenue.`,
    });
  }

  const assumptions = [
    {
      id: 'loading-excluded',
      text: 'In the controlled FR-001 scenario, loading and unloading are outside the modeled travel allowance.',
    },
    {
      id: 'fixed-lease-separate',
      text: 'Fixed lease expenditure is tracked separately from incremental trip expenditure.',
    },
    {
      id: 'spot-all-inclusive',
      text: 'Spot quotation ST-001 is treated as all-inclusive for modeled trip expenditure (no double counting).',
    },
    {
      id: 'estimated-contribution',
      text: 'Estimated trip contribution reflects confirmed freight revenue minus modeled incremental expenditure, not final accounting profit.',
    },
  ];

  // Unsupported lane guard — never fabricate fake metrics for unrelated lanes
  if (!isSupportedDemoLane(request)) {
    return {
      simulationId,
      requestId: request.requestId,
      schemaVersion: SIMULATION_SCHEMA_VERSION,
      dataMode: request.dataMode,
      status: 'insufficient_data',
      statusMessage:
        `Mock evaluator fixtures are only defined for the controlled FR-001 lane (Anakapalli → Visakhapatnam). ` +
        `Connect the backend solver (${request.shipment.origin} → ${request.shipment.destination}) to evaluate arbitrary lanes.`,
      recommendedStrategy: null,
      alternatives: [],
      rejectedCandidates: [],
      financialSummary: null,
      constraintResults: [],
      decisionExplanation: null,
      assumptions,
      warnings: baseWarnings,
      metadata: {
        generatedAtIso,
        evaluationMode: 'controlled_demo',
        isSyntheticFinancialFixture: true,
        tieBreakingRule: 'cost_asc_then_duration_asc_then_id_asc',
        sourceLabel: 'Deterministic mock evaluator (Phase 04)',
      },
    };
  }

  const evaluated: SimulatedStrategy[] = [];
  const unresolved: RejectedCandidate[] = [];

  for (const fixture of FR001_STRATEGY_FIXTURES) {
    const result = buildStrategyFromFixture(fixture, request);
    if (result.strategy) {
      evaluated.push(result.strategy);
    } else {
      unresolved.push({
        id: fixture.strategyId,
        label: fixture.label,
        vehicleId: fixture.vehicleId,
        ownershipType: fixture.ownershipType,
        reasons: [result.unresolvedReason ?? 'Insufficient input data to evaluate.'],
      });
    }
  }

  const feasible = evaluated
    .filter((s) => s.feasibilityStatus === 'feasible')
    .sort((a, b) => {
      if (a.modeledExpenditureInr !== b.modeledExpenditureInr) {
        return a.modeledExpenditureInr - b.modeledExpenditureInr;
      }
      if (a.travelDurationMinutes !== b.travelDurationMinutes) {
        return a.travelDurationMinutes - b.travelDurationMinutes;
      }
      return a.strategyId.localeCompare(b.strategyId);
    });

  const infeasible = evaluated.filter((s) => s.feasibilityStatus === 'infeasible');

  const rejectedCandidates: RejectedCandidate[] = [
    ...infeasible.map((s) => ({
      id: s.strategyId,
      label: s.label,
      vehicleId: s.vehicleId,
      ownershipType: s.ownershipType,
      reasons: s.constraintViolations.map((v) => v.message),
      modeledExpenditureInr: s.modeledExpenditureInr,
      travelDurationMinutes: s.travelDurationMinutes,
    })),
    ...unresolved,
  ];

  // If no feasible candidate exists, return structured no_feasible_plan (or insufficient_data if unresolved blocked everything)
  if (feasible.length === 0) {
    const isInsufficient = unresolved.length > 0 && infeasible.length === 0;
    return {
      simulationId,
      requestId: request.requestId,
      schemaVersion: SIMULATION_SCHEMA_VERSION,
      dataMode: request.dataMode,
      status: isInsufficient ? 'insufficient_data' : 'no_feasible_plan',
      statusMessage: isInsufficient
        ? 'Insufficient data to evaluate candidate strategies (missing mileage, fuel price, or spot quotation).'
        : 'No feasible strategy satisfies all active hard constraints. Adjust delivery allowance, budget, toll permission, or selection mode.',
      recommendedStrategy: null,
      alternatives: infeasible,
      rejectedCandidates,
      financialSummary: null,
      constraintResults: [
        {
          constraintId: 'delivery-allowance',
          label: 'Delivery allowance',
          category: 'hard',
          status: 'violated',
          detail: `No evaluated candidate fits within ${request.constraints.hardConstraints.deliveryAllowanceMinutes} min and active filters.`,
        },
      ],
      decisionExplanation: null,
      assumptions,
      warnings: baseWarnings,
      metadata: {
        generatedAtIso,
        evaluationMode: 'controlled_demo',
        isSyntheticFinancialFixture: true,
        tieBreakingRule: 'cost_asc_then_duration_asc_then_id_asc',
        sourceLabel: 'Deterministic mock evaluator (Phase 04)',
      },
    };
  }

  const recommended = feasible[0] as SimulatedStrategy;
  const alternatives = [...feasible.slice(1), ...infeasible];

  const financialSummary: FinancialSummary = {
    currency: 'INR',
    freightRevenueInr: recommended.freightRevenueInr,
    modeledExpenditureInr: recommended.modeledExpenditureInr,
    estimatedContributionInr: recommended.estimatedContributionInr,
    contributionMarginPercent: recommended.contributionMarginPercent,
    capacityUtilizationPercent: recommended.capacityUtilizationPercent,
    costPerTonneInr: recommended.costPerTonneInr,
    deliveryTimeSlackMinutes: recommended.deliveryTimeSlackMinutes,
    financialCompleteness:
      request.operationalCosts.maintenanceCost.status === 'unknown'
        ? 'partial_unknown_costs'
        : 'complete_modeled',
    disclosures: recommended.costBreakdown.excludedOrUnknownExpenses,
  };

  const constraintResults: ConstraintResult[] = [
    {
      constraintId: 'delivery-allowance',
      label: 'Delivery allowance',
      category: 'hard',
      status: 'satisfied',
      detail: `${recommended.travelDurationMinutes} min ≤ ${request.constraints.hardConstraints.deliveryAllowanceMinutes} min (${recommended.deliveryTimeSlackMinutes} min slack).`,
    },
    {
      constraintId: 'payload-capacity',
      label: 'Payload capacity',
      category: 'hard',
      status: 'satisfied',
      detail: `${request.shipment.confirmedCargoKg / 1000} t ≤ ${recommended.vehicleCapacityKg / 1000} t (${recommended.capacityUtilizationPercent}% utilization).`,
    },
    {
      constraintId: 'selection-mode',
      label: 'Vehicle selection mode',
      category: 'hard',
      status: 'satisfied',
      detail: `Mode: ${request.constraints.hardConstraints.vehicleSelectionMode.replace('_', ' ')} (${recommended.vehicleId}).`,
    },
    {
      constraintId: 'toll-permission',
      label: 'Toll-road permission',
      category: 'preference',
      status: request.constraints.preferences.allowTollRoads
        ? 'satisfied'
        : (recommended.costBreakdown.tollInr ?? 0) === 0
          ? 'satisfied'
          : 'violated',
      detail: request.constraints.preferences.allowTollRoads
        ? `Toll roads allowed (strategy toll: ₹${recommended.costBreakdown.tollInr ?? 0}).`
        : 'Toll-free route enforced.',
    },
    {
      constraintId: 'budget',
      label: 'Transportation budget',
      category: 'preference',
      status:
        request.constraints.preferences.maxBudgetInr === null
          ? 'not_applicable'
          : recommended.modeledExpenditureInr <=
              request.constraints.preferences.maxBudgetInr
            ? 'satisfied'
            : 'violated',
      detail:
        request.constraints.preferences.maxBudgetInr === null
          ? 'No maximum budget limit set.'
          : `₹${recommended.modeledExpenditureInr.toLocaleString('en-IN')} vs ₹${request.constraints.preferences.maxBudgetInr.toLocaleString('en-IN')} cap.`,
    },
  ];

  const decisionExplanation = buildExplanation(
    recommended,
    alternatives,
    rejectedCandidates,
    request,
  );

  return {
    simulationId,
    requestId: request.requestId,
    schemaVersion: SIMULATION_SCHEMA_VERSION,
    dataMode: request.dataMode,
    status: 'success',
    recommendedStrategy: recommended,
    alternatives,
    rejectedCandidates,
    financialSummary,
    constraintResults,
    decisionExplanation,
    assumptions,
    warnings: baseWarnings,
    metadata: {
      generatedAtIso,
      evaluationMode: 'controlled_demo',
      isSyntheticFinancialFixture: true,
      tieBreakingRule: 'cost_asc_then_duration_asc_then_id_asc',
      sourceLabel: 'Deterministic mock evaluator (Phase 04)',
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Secondary demo: Multi-lane Fleet Allocation Intelligence (Section 22)      */
/* -------------------------------------------------------------------------- */

export function evaluateFleetAllocationDemo(): FleetAllocationDemoResult {
  const f = MULTI_LANE_ALLOCATION_FIXTURE;

  const rawAssignments: Omit<FleetAllocationAssignment, 'isOptimal'>[] = [
    {
      assignmentId: 'ALLOC-BASELINE',
      label: 'Baseline: Leased → A, Spot → B',
      routeAAssignment: 'leased',
      routeBAssignment: 'spot',
      routeACostInr: f.leasedCostRouteAInr,
      routeBCostInr: f.spotQuoteRouteBInr,
      totalModeledExpenditureInr: f.leasedCostRouteAInr + f.spotQuoteRouteBInr,
      isBaseline: true,
    },
    {
      assignmentId: 'ALLOC-OPTIMIZED',
      label: 'Optimized: Spot → A, Leased → B',
      routeAAssignment: 'spot',
      routeBAssignment: 'leased',
      routeACostInr: f.spotQuoteRouteAInr,
      routeBCostInr: f.leasedCostRouteBInr,
      totalModeledExpenditureInr: f.spotQuoteRouteAInr + f.leasedCostRouteBInr,
      isBaseline: false,
    },
    {
      assignmentId: 'ALLOC-ALL-SPOT',
      label: 'All spot: Spot → A, Spot → B',
      routeAAssignment: 'spot',
      routeBAssignment: 'spot',
      routeACostInr: f.spotQuoteRouteAInr,
      routeBCostInr: f.spotQuoteRouteBInr,
      totalModeledExpenditureInr: f.spotQuoteRouteAInr + f.spotQuoteRouteBInr,
      isBaseline: false,
    },
  ];

  const minCost = Math.min(...rawAssignments.map((a) => a.totalModeledExpenditureInr));
  const assignments: FleetAllocationAssignment[] = rawAssignments.map((a) => ({
    ...a,
    isOptimal: a.totalModeledExpenditureInr === minCost,
  }));

  const baseline = assignments.find((a) => a.isBaseline) as FleetAllocationAssignment;
  const optimal = assignments.find((a) => a.isOptimal) as FleetAllocationAssignment;
  const savingsInr = baseline.totalModeledExpenditureInr - optimal.totalModeledExpenditureInr;
  const savingsPercent = round2((savingsInr / baseline.totalModeledExpenditureInr) * 100);

  return {
    assignments,
    baseline,
    optimal,
    savingsInr,
    savingsPercent,
    disclaimer: f.disclaimer,
  };
}

/* -------------------------------------------------------------------------- */
/* Hybrid Contribution Evaluator — Two-Lane Controlled Synthetic Fixture      */
/* -------------------------------------------------------------------------- */

export interface TwoLaneAllocationInputs {
  leasedCostRouteAInr?: number;
  leasedCostRouteBInr?: number;
  spotQuoteRouteAInr?: number;
  spotQuoteRouteBInr?: number;
  routeARevenueInr?: number;
  routeBRevenueInr?: number;
}

export interface TwoLaneShipmentAssignment {
  shipmentId: string;
  laneLabel: string;
  cargoKg: number;
  assignedVehicleLabel: string;
  vehicleClassification: 'leased' | 'spot';
  freightRevenueInr: number;
  modeledExpenditureInr: number;
  modeledContributionInr: number;
  constraintStatus: 'satisfied' | 'violated';
  reasoning: string;
}

export interface TwoLaneStrategyEvaluation {
  strategyId: string;
  label: string;
  category: 'leased_only' | 'spot_only' | 'hybrid';
  feasible: boolean;
  infeasibilityReason: string | null;
  leasedTrucksAllocated: number;
  spotTrucksAllocated: number;
  cargoServedKg: number;
  unassignedCargoKg: number;
  fleetUtilizationPercent: number | null;
  totalRevenueInr: number;
  totalExpenditureInr: number | null;
  totalContributionInr: number | null;
  contributionMarginPercent: number | null;
  isRecommended: boolean;
  laneAssignments: TwoLaneShipmentAssignment[];
}

export interface TwoLaneHybridAllocationResult {
  scope: 'two_lane_controlled_fixture';
  inputs: {
    routeARevenueInr: number;
    routeBRevenueInr: number;
    leasedCostRouteAInr: number;
    leasedCostRouteBInr: number;
    spotQuoteRouteAInr: number;
    spotQuoteRouteBInr: number;
    totalDemandKg: number;
  };
  strategies: TwoLaneStrategyEvaluation[];
  recommendedStrategy: TwoLaneStrategyEvaluation;
  baselineStrategy: TwoLaneStrategyEvaluation;
  contributionGainVsAlternativeInr: number;
  disclaimer: string;
}

/**
 * Pure deterministic contribution-maximizing evaluator for the controlled
 * two-lane fixture (1 leased truck, eligible spot capacity on either lane,
 * both shipments mandatory). Never hardcodes final allocations.
 *
 * Arbitrary multi-shipment global optimization across user-created lanes
 * remains a Phase 07 backend solver requirement.
 */
export function evaluateTwoLaneHybridAllocation(
  overrides: TwoLaneAllocationInputs = {},
): TwoLaneHybridAllocationResult {
  const f = MULTI_LANE_ALLOCATION_FIXTURE;
  const leasedCostA = overrides.leasedCostRouteAInr ?? f.leasedCostRouteAInr;
  const leasedCostB = overrides.leasedCostRouteBInr ?? f.leasedCostRouteBInr;
  const spotQuoteA = overrides.spotQuoteRouteAInr ?? f.spotQuoteRouteAInr;
  const spotQuoteB = overrides.spotQuoteRouteBInr ?? f.spotQuoteRouteBInr;
  const revA = overrides.routeARevenueInr ?? f.routeARevenueInr;
  const revB = overrides.routeBRevenueInr ?? f.routeBRevenueInr;
  const totalRev = round2(revA + revB);
  const totalDemandKg = f.routeARequiredKg + f.routeBRequiredKg;
  const leasedCapKg = f.leasedTruckCapacityKg;
  const spotCapKg = f.spotTruckCapacityKg;

  const makeLane = (
    shipmentId: string,
    laneLabel: string,
    cargoKg: number,
    classification: 'leased' | 'spot',
    revenueInr: number,
    expenditureInr: number,
    reasoning: string,
  ): TwoLaneShipmentAssignment => ({
    shipmentId,
    laneLabel,
    cargoKg,
    assignedVehicleLabel:
      classification === 'leased' ? 'Leased Truck (1 avail.)' : `Spot (${shipmentId})`,
    vehicleClassification: classification,
    freightRevenueInr: round2(revenueInr),
    modeledExpenditureInr: round2(expenditureInr),
    modeledContributionInr: calculateContributionInr(revenueInr, expenditureInr),
    constraintStatus: 'satisfied',
    reasoning,
  });

  const makeFeasible = (
    strategyId: string,
    label: string,
    category: TwoLaneStrategyEvaluation['category'],
    laneA: 'leased' | 'spot',
    laneB: 'leased' | 'spot',
  ): TwoLaneStrategyEvaluation => {
    const costA = laneA === 'leased' ? leasedCostA : spotQuoteA;
    const costB = laneB === 'leased' ? leasedCostB : spotQuoteB;
    const totalExp = round2(costA + costB);
    const totalContrib = calculateContributionInr(totalRev, totalExp);
    const leasedCount = (laneA === 'leased' ? 1 : 0) + (laneB === 'leased' ? 1 : 0);
    const spotCount = (laneA === 'spot' ? 1 : 0) + (laneB === 'spot' ? 1 : 0);
    const capacityKg = leasedCount * leasedCapKg + spotCount * spotCapKg;
    const util = calculateUtilizationPercent(totalDemandKg, capacityKg);

    const savingsVsOpposite =
      category === 'hybrid'
        ? laneA === 'spot'
          ? `Saves ₹${round2(spotQuoteB - leasedCostB).toLocaleString('en-IN')} by placing leased truck on Lane B instead of Lane A.`
          : `Saves ₹${round2(spotQuoteA - leasedCostA).toLocaleString('en-IN')} by placing leased truck on Lane A instead of Lane B.`
        : 'All-spot quote avoids consuming the single leased truck.';

    return {
      strategyId,
      label,
      category,
      feasible: true,
      infeasibilityReason: null,
      leasedTrucksAllocated: leasedCount,
      spotTrucksAllocated: spotCount,
      cargoServedKg: totalDemandKg,
      unassignedCargoKg: 0,
      fleetUtilizationPercent: util,
      totalRevenueInr: totalRev,
      totalExpenditureInr: totalExp,
      totalContributionInr: totalContrib,
      contributionMarginPercent: calculateContributionMarginPercent(
        totalContrib,
        totalRev,
      ),
      isRecommended: false,
      laneAssignments: [
        makeLane(
          'LANE-A',
          'Lane A (10 t fixture)',
          f.routeARequiredKg,
          laneA,
          revA,
          costA,
          laneA === 'leased'
            ? `Uses the 1 leased truck (₹${costA.toLocaleString('en-IN')} modeled cost vs ₹${spotQuoteA.toLocaleString('en-IN')} spot).`
            : `Assigned to spot quote (₹${costA.toLocaleString('en-IN')}). ${savingsVsOpposite}`,
        ),
        makeLane(
          'LANE-B',
          'Lane B (10 t fixture)',
          f.routeBRequiredKg,
          laneB,
          revB,
          costB,
          laneB === 'leased'
            ? `Uses the 1 leased truck (₹${costB.toLocaleString('en-IN')} modeled cost vs ₹${spotQuoteB.toLocaleString('en-IN')} spot).`
            : `Assigned to spot quote (₹${costB.toLocaleString('en-IN')}). ${savingsVsOpposite}`,
        ),
      ],
    };
  };

  // Leased-only is strictly infeasible because only 1 leased truck exists for 2 mandatory lanes
  const leasedOnly: TwoLaneStrategyEvaluation = {
    strategyId: 'TWO-LANE-LEASED-ONLY',
    label: 'Leased-only fleet',
    category: 'leased_only',
    feasible: false,
    infeasibilityReason:
      'Only 1 leased truck (10 t) is available, so both mandatory 10 t shipments cannot be served simultaneously.',
    leasedTrucksAllocated: 1,
    spotTrucksAllocated: 0,
    cargoServedKg: f.routeARequiredKg,
    unassignedCargoKg: f.routeBRequiredKg,
    fleetUtilizationPercent: null,
    totalRevenueInr: totalRev,
    totalExpenditureInr: null,
    totalContributionInr: null,
    contributionMarginPercent: null,
    isRecommended: false,
    laneAssignments: [],
  };

  const spotOnly = makeFeasible(
    'TWO-LANE-SPOT-ONLY',
    'Spot-only fleet (Spot → A, Spot → B)',
    'spot_only',
    'spot',
    'spot',
  );
  const hybridSpotALeasedB = makeFeasible(
    'TWO-LANE-HYBRID-SL',
    'Hybrid: Spot → A, Leased → B',
    'hybrid',
    'spot',
    'leased',
  );
  const hybridLeasedASpotB = makeFeasible(
    'TWO-LANE-HYBRID-LS',
    'Hybrid: Leased → A, Spot → B',
    'hybrid',
    'leased',
    'spot',
  );

  const rawStrategies = [
    leasedOnly,
    spotOnly,
    hybridSpotALeasedB,
    hybridLeasedASpotB,
  ];

  // Maximize modeled contribution (tie-break: lowest expenditure, then strategyId)
  const feasibleSorted = rawStrategies
    .filter((s) => s.feasible && s.totalContributionInr !== null)
    .sort((a, b) => {
      const ca = a.totalContributionInr ?? -Infinity;
      const cb = b.totalContributionInr ?? -Infinity;
      if (cb !== ca) return cb - ca;
      const ea = a.totalExpenditureInr ?? Infinity;
      const eb = b.totalExpenditureInr ?? Infinity;
      if (ea !== eb) return ea - eb;
      return a.strategyId.localeCompare(b.strategyId);
    });

  const bestId = feasibleSorted[0]?.strategyId;
  const strategies = rawStrategies.map((s) => ({
    ...s,
    isRecommended: s.strategyId === bestId,
  }));

  const recommended = strategies.find((s) => s.isRecommended) as TwoLaneStrategyEvaluation;
  const baseline = strategies.find(
    (s) => s.strategyId === 'TWO-LANE-HYBRID-LS',
  ) as TwoLaneStrategyEvaluation;
  const altBestHybrid = strategies
    .filter((s) => s.category === 'hybrid' && s.strategyId !== recommended.strategyId)
    .sort(
      (a, b) => (b.totalContributionInr ?? -Infinity) - (a.totalContributionInr ?? -Infinity),
    )[0];

  const contributionGainVsAlternativeInr =
    recommended.totalContributionInr !== null &&
    altBestHybrid?.totalContributionInr !== null &&
    altBestHybrid !== undefined
      ? round2(recommended.totalContributionInr - altBestHybrid.totalContributionInr)
      : 0;

  return {
    scope: 'two_lane_controlled_fixture',
    inputs: {
      routeARevenueInr: revA,
      routeBRevenueInr: revB,
      leasedCostRouteAInr: leasedCostA,
      leasedCostRouteBInr: leasedCostB,
      spotQuoteRouteAInr: spotQuoteA,
      spotQuoteRouteBInr: spotQuoteB,
      totalDemandKg,
    },
    strategies,
    recommendedStrategy: recommended,
    baselineStrategy: baseline,
    contributionGainVsAlternativeInr,
    disclaimer: f.disclaimer,
  };
}

/* -------------------------------------------------------------------------- */
/* Single-shipment Leased-Only vs Spot-Only vs Hybrid Comparison              */
/* -------------------------------------------------------------------------- */

export interface SingleShipmentModeComparisonRow {
  mode: 'leased_only' | 'spot_only' | 'automatic';
  label: string;
  status: 'feasible' | 'infeasible' | 'insufficient_data';
  reason: string | null;
  strategyLabel: string | null;
  vehicleId: string | null;
  ownershipType: 'leased' | 'spot' | null;
  freightRevenueInr: number;
  modeledExpenditureInr: number | null;
  estimatedContributionInr: number | null;
  contributionMarginPercent: number | null;
  cargoServedKg: number | null;
  utilizationPercent: number | null;
  isRecommended: boolean;
}

/**
 * Evaluates the current single-shipment PlanningRequest under all three
 * existing API selection modes (`leased_only`, `spot_only`, `automatic`)
 * using the actual deterministic evaluator. Never returns ₹0 for infeasible
 * or unevaluated strategies, and never assumes hybrid beats leased/spot.
 */
export function evaluateSingleShipmentModeComparison(
  request: PlanningRequest,
): {
  supported: boolean;
  message: string | null;
  rows: SingleShipmentModeComparisonRow[];
} {
  const modes: ReadonlyArray<{ mode: 'leased_only' | 'spot_only' | 'automatic'; label: string }> = [
    { mode: 'leased_only', label: 'Leased-only strategy' },
    { mode: 'spot_only', label: 'Spot-only strategy' },
    { mode: 'automatic', label: 'Intelligent Hybrid (auto)' },
  ];

  const rawRows: SingleShipmentModeComparisonRow[] = modes.map(({ mode, label }) => {
    const modeRequest: PlanningRequest = {
      ...request,
      constraints: {
        ...request.constraints,
        hardConstraints: {
          ...request.constraints.hardConstraints,
          vehicleSelectionMode: mode,
          pinnedVehicleId: null,
        },
      },
    };
    const res = evaluateSimulationMock(modeRequest);
    if (res.status === 'insufficient_data') {
      return {
        mode,
        label,
        status: 'insufficient_data',
        reason: res.statusMessage ?? 'Mock fixture not defined for this lane.',
        strategyLabel: null,
        vehicleId: null,
        ownershipType: null,
        freightRevenueInr: request.shipment.freightRevenueInr,
        modeledExpenditureInr: null,
        estimatedContributionInr: null,
        contributionMarginPercent: null,
        cargoServedKg: null,
        utilizationPercent: null,
        isRecommended: false,
      };
    }

    if (res.status !== 'success' || !res.recommendedStrategy) {
      return {
        mode,
        label,
        status: 'infeasible',
        reason:
          res.rejectedCandidates[0]?.reasons[0] ??
          res.statusMessage ??
          'No feasible strategy under active constraints.',
        strategyLabel: null,
        vehicleId: null,
        ownershipType: null,
        freightRevenueInr: request.shipment.freightRevenueInr,
        modeledExpenditureInr: null,
        estimatedContributionInr: null,
        contributionMarginPercent: null,
        cargoServedKg: null,
        utilizationPercent: null,
        isRecommended: false,
      };
    }

    const s = res.recommendedStrategy;
    return {
      mode,
      label,
      status: 'feasible',
      reason: null,
      strategyLabel: s.label.split(' — ')[0] ?? s.strategyId,
      vehicleId: s.vehicleId,
      ownershipType: s.ownershipType,
      freightRevenueInr: s.freightRevenueInr,
      modeledExpenditureInr: s.modeledExpenditureInr,
      estimatedContributionInr: s.estimatedContributionInr,
      contributionMarginPercent: s.contributionMarginPercent,
      cargoServedKg: request.shipment.confirmedCargoKg,
      utilizationPercent: s.capacityUtilizationPercent,
      isRecommended: false,
    };
  });

  const supported = rawRows.some((r) => r.status !== 'insufficient_data');
  if (!supported) {
    return {
      supported: false,
      message: rawRows[0]?.reason ?? 'Controlled evaluator only covers FR-001 (Anakapalli → Visakhapatnam).',
      rows: rawRows,
    };
  }

  const maxContrib = Math.max(
    ...rawRows
      .filter((r) => r.status === 'feasible' && r.estimatedContributionInr !== null)
      .map((r) => r.estimatedContributionInr as number),
    -Infinity,
  );

  // Recommend every feasible mode tied at the highest contribution (so leased/spot ties remain truthful)
  const rows = rawRows.map((r) => ({
    ...r,
    isRecommended:
      r.status === 'feasible' &&
      r.estimatedContributionInr !== null &&
      r.estimatedContributionInr === maxContrib,
  }));

  return { supported: true, message: null, rows };
}
