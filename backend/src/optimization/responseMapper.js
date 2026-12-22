const { randomUUID } = require("node:crypto");
const { paiseToInr } = require("../shared/money");
const { compareCandidates } = require("./assignmentSolver");

function evidence(c) {
  return {
    shipmentId: c.shipmentId, vehicleId: c.vehicleId, driverId: c.driverId, routeId: c.routeId,
    ownershipType: c.ownershipType, evaluatedAtIso: c.evaluatedAtIso,
    fleetSource: c.source ?? null, fleetVerifiedAtIso: c.verifiedAtIso ?? null,
    fleetValidUntilIso: c.validUntilIso ?? null,
    routeProvider: c.route?.provider ?? null, routeRetrievedAtIso: c.route?.retrievedAtIso ?? null,
    departureTimeIso: c.route?.departureTimeIso ?? null, trafficExpiresAtIso: c.route?.trafficExpiresAtIso ?? null,
    trafficDataStatus: c.route?.trafficDataStatus ?? null, routeWarnings: c.route?.routeWarnings ?? [],
    tollResult: c.route?.tollResult ?? null, financialEvaluation: c.route?.financialEvaluation ?? null,
    isSyntheticMetrics: c.synthetic ?? false,
  };
}

function rejected(c) {
  return { ...evidence(c), id: c.id, label: c.vehicleId ?? "No vehicle supplied", status: c.status, reasons: c.reasons };
}

function strategy(c, revenue) {
  const r = c.route;
  const f = r.financialEvaluation;
  const lines = f.linesPaise;
  const cost = name => typeof lines[name] === "number" ? paiseToInr(lines[name]) : null;
  const modeledExpenditureInr = paiseToInr(c.costPaise);
  return {
    ...evidence(c), strategyId: c.id, label: c.vehicleId + " · " + r.distanceKm + " km",
    vehicleCapacityKg: c.vehicleCapacityKg, routeGeometry: r.routeGeometry, distanceKm: r.distanceKm,
    travelDurationMinutes: r.travelDurationMinutes, completionDurationMinutes: c.completionMinutes,
    freightRevenueInr: revenue, modeledExpenditureInr,
    costBreakdown: {
      currency: "INR", fuelInr: cost("fuel"), tollInr: cost("toll"), driverInr: cost("driver"),
      handlingInr: cost("handling"), spotQuotationInr: cost("spotQuotation"),
      otherIncludedInr: cost("maintenance") ?? 0, isAllInclusiveSpotQuote: f.isAllInclusiveSpotQuote,
      totalModeledIncrementalInr: modeledExpenditureInr, excludedOrUnknownExpenses:
        c.ownershipType === "leased" ? ["Committed lease tracked separately"] : [],
    },
    estimatedContributionInr: f.estimatedContributionInr, contributionMarginPercent: f.contributionMarginPercent,
    capacityUtilizationPercent: f.capacityUtilizationPercent, costPerTonneInr: f.costPerTonneInr,
    deliveryTimeSlackMinutes: f.deliveryTimeSlackMinutes, feasibilityStatus: "feasible", constraintViolations: [],
    dataProvenance: [r.provider, r.retrievedAtIso, c.source, r.tollResult.source].join(" · "),
  };
}

function simulation(plan, batch, generatedAtIso) {
  const response = {
    simulationId: randomUUID(), requestId: plan.requestId, schemaVersion: "1.0.0-phase04",
    dataMode: plan.dataMode, status: "insufficient_data",
    statusMessage: "No strategies evaluated. Verified fleet and route evidence is required.",
    recommendedStrategy: null, alternatives: [], rejectedCandidates: [], financialSummary: null,
    constraintResults: [], decisionExplanation: null, assumptions: [], warnings: [],
    metadata: { generatedAtIso, evaluationMode: "controlled_demo", isSyntheticFinancialFixture: false,
      tieBreakingRule: "not_applicable", sourceLabel: "Request validation only" },
  };
  if (!batch) return response;
  const eligible = batch.candidates.filter(c => c.status === "feasible").sort(compareCandidates);
  const unresolved = batch.candidates.some(c => c.status === "unresolved");
  const warn = (id, message) => response.warnings.push({ id, severity: "warning", message });
  if (batch.candidates.some(c => !c.ownershipType)) warn("missing_vehicle", "Requested vehicle evidence missing.");
  response.rejectedCandidates = batch.candidates.filter(c => c.ownershipType && c.status !== "feasible").map(rejected);
  response.metadata = {
    generatedAtIso, evaluationMode: "routing_provider", sourceLabel: "Fleet records and route evaluations",
    isSyntheticFinancialFixture: batch.candidates.some(c => c.synthetic),
    tieBreakingRule: "incremental_paise_asc_then_completion_minutes_asc_then_id_asc",
  };
  if (response.metadata.isSyntheticFinancialFixture) warn("synthetic", "Includes synthetic or illustrative inputs.");
  if (unresolved) warn("unresolved", "Unresolved candidates could change the result.");
  if (!eligible.length) {
    response.status = unresolved ? "insufficient_data" : "no_feasible_plan";
    response.statusMessage = unresolved ? "No confirmed feasible strategy. Review missing evidence."
      : "Every supplied candidate violates a hard constraint.";
    return response;
  }
  if (eligible[0].route.financialEvaluation.contributionMarginPercent === null) {
    response.statusMessage = "Zero revenue has no defined margin. The simulation contract requires a numeric margin.";
    return response;
  }
  const [best, ...others] = eligible;
  const revenue = plan.shipment.freightRevenueInr;
  const winner = strategy(best, revenue);
  response.status = "success";
  response.statusMessage = "Lowest incremental expenditure among evaluated eligible candidates.";
  response.recommendedStrategy = winner;
  response.alternatives = others.map(c => strategy(c, revenue));
  response.financialComparison = others.map(c => ({
    strategyId: c.id, additionalCostInr: paiseToInr(c.costPaise - best.costPaise),
  }));
  const { freightRevenueInr, modeledExpenditureInr, estimatedContributionInr, contributionMarginPercent,
    capacityUtilizationPercent, costPerTonneInr, deliveryTimeSlackMinutes } = winner;
  response.financialSummary = { currency: "INR", freightRevenueInr, modeledExpenditureInr,
    estimatedContributionInr, contributionMarginPercent, capacityUtilizationPercent, costPerTonneInr,
    deliveryTimeSlackMinutes, financialCompleteness: "complete_modeled",
    disclosures: ["Incremental costs only. Contribution excludes committed lease expenditure."] };
  response.constraintResults = [
    ["vehicle", "Vehicle available at origin", best.vehicleId],
    ["capacity", "Category and payload", best.vehicleCapacityKg + " kg capacity"],
    ["driver", "Driver availability and duty", best.driverId],
    ["route", "Truck route clearance", best.routeId],
    ["deadline", "Delivery deadline", deliveryTimeSlackMinutes + " minutes slack"],
    ["finance", "Complete incremental expenditure", modeledExpenditureInr + " INR"],
  ].map(([constraintId,label,detail]) => ({ constraintId,label,detail,category:"hard",status:"satisfied" }));
  const budget = plan.constraints.preferences.maxBudgetInr;
  if (budget !== null) response.constraintResults.push({ constraintId:"budget",label:"Budget",category:"preference",
    status: modeledExpenditureInr > budget ? "violated" : "satisfied", detail: budget + " INR" });
  if (best.route.tollResult.status === "estimated") warn("estimated_toll", "Toll source: " + best.route.tollResult.source);
  response.decisionExplanation = {
    summary: response.statusMessage,
    supportingInsights: [
      best.vehicleId + " costs ₹" + modeledExpenditureInr + " and completes in " + best.completionMinutes + " minutes.",
      others.length ? "Next candidate costs ₹" + response.financialComparison[0].additionalCostInr + " more."
        : "No other eligible alternative was established.",
    ],
    methodologyNote: "Compare integer paise, then total completion minutes, then stable candidate ID.",
  };
  return response;
}

function allocation(result, batches) {
  const { assignments, ...metrics } = result;
  const candidates = batches.flatMap(b => b.candidates);
  return {
    ...metrics,
    assignments: assignments.map(c => ({ ...evidence(c), candidateId: c.id, costPaise: c.costPaise })),
    rejectedCandidates: candidates.filter(c => c.status !== "feasible").map(rejected),
    scope: "Supplied confirmed shipments and evaluated eligible routes only. No vehicle or driver reuse.",
    warnings: [
      ...(!result.search.completed ? ["Search limit reached. Optimality was not established."] : []),
      ...(result.search.unresolved ? ["Unresolved candidates excluded. No global optimum claimed."] : []),
      ...(candidates.some(c => c.synthetic) ? ["Includes synthetic or illustrative inputs."] : []),
    ],
  };
}

module.exports = { simulation, allocation };
