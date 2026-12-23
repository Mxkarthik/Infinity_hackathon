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
    travelDurationMinutes: r.travelDurationMinutes, trafficDelayMinutes: r.trafficDelayMinutes ?? null, flowStatus:r.flowStatus, trafficSegments: r.trafficSegments ?? [],
    estimatedArrivalTimeIso: r.estimatedArrivalTimeIso ?? null, completionDurationMinutes: c.completionMinutes,
    freightRevenueInr: f.expectedRevenueInr ?? revenue, modeledExpenditureInr,
    ...(f.tripEstimate ? {tripEstimate:f.tripEstimate,dispatchReady:false} : {}),
    costBreakdown: {
      currency: "INR", fuelInr: cost("fuel"), tollInr: cost("toll"), driverInr: cost("driver"),
      handlingInr: cost("handling"), spotQuotationInr: cost("spotQuotation"),
      otherIncludedInr: cost("maintenance") ?? 0, isAllInclusiveSpotQuote: f.isAllInclusiveSpotQuote,
      totalModeledIncrementalInr: modeledExpenditureInr, excludedOrUnknownExpenses:
        !f.tripEstimate && c.ownershipType === "leased" ? ["Committed lease tracked separately"] : [],
    },
    estimatedContributionInr: f.estimatedContributionInr, contributionMarginPercent: f.contributionMarginPercent,
    estimatedCo2Kg: f.tripEstimate?.estimatedOutboundCo2Kg ?? null,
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
  const estimated = batch.estimatedPlanning === true;
  const net = c => ({...c,costPaise:c.costPaise-Math.round((c.route.financialEvaluation.expectedReturnRevenueInr??0)*100)});
  const eligible = batch.candidates.filter(c => c.status === "feasible").sort(estimated
    ? (a,b)=>compareCandidates(net(a),net(b)) : compareCandidates);
  const unresolved = batch.candidates.some(c => c.status === "unresolved");
  const warn = (id, message) => response.warnings.push({ id, severity: "warning", message });
  if (batch.candidates.some(c => !c.ownershipType)) warn("missing_vehicle", "Requested vehicle evidence missing.");
  response.rejectedCandidates = batch.candidates.filter(c => c.ownershipType && c.status !== "feasible").map(rejected);
  response.metadata = {
    generatedAtIso, evaluationMode: "routing_provider", sourceLabel: "Fleet records and route evaluations",
    isSyntheticFinancialFixture: batch.candidates.some(c => c.synthetic),
    tieBreakingRule: "incremental_paise_asc_then_completion_minutes_asc_then_id_asc",
  };
  if (estimated) {
    response.metadata = {...response.metadata,evaluationMode:"estimated_planning",sourceLabel:"Estimated planning · synthetic fleet + TomTom routes",isSyntheticFinancialFixture:true,
      dispatchReady:false,tieBreakingRule:"expected_contribution_desc_then_completion_minutes_asc_then_id_asc"};
    response.assumptions=batch.disclosures.map((text,i)=>({id:"estimate-"+i,text}));
    warn("planning_only","Estimated planning only. Actual dispatch requires independent operational verification.");
  }
  if (response.metadata.isSyntheticFinancialFixture) warn("synthetic", "Includes synthetic or illustrative inputs.");
  if (unresolved) warn("unresolved", "Unresolved candidates could change the result.");
  if (!eligible.length) {
    response.status = unresolved ? "insufficient_data" : "no_feasible_plan";
    response.statusMessage = unresolved ? "No confirmed feasible strategy. Review missing evidence."
      : "Every supplied candidate violates a hard constraint.";
    if (estimated) response.statusMessage = "Estimated planning: no feasible priced candidate. Review capacity, repositioning, deadlines and provider availability.";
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
  response.statusMessage = estimated ? "Highest estimated round-trip contribution among planning-feasible candidates; not dispatch-ready." : "Lowest incremental expenditure among evaluated eligible candidates.";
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
    disclosures: estimated ? batch.disclosures : ["Incremental costs only. Contribution excludes committed lease expenditure."] };
  response.constraintResults = [
    ["vehicle", "Vehicle available at origin", best.vehicleId],
    ["capacity", "Category and payload", best.vehicleCapacityKg + " kg capacity"],
    ["driver", "Driver availability and duty", best.driverId],
    ["route", "Truck route clearance", best.routeId],
    ["deadline", "Delivery deadline", deliveryTimeSlackMinutes + " minutes slack"],
    ["finance", "Complete incremental expenditure", modeledExpenditureInr + " INR"],
  ].map(([constraintId,label,detail]) => ({ constraintId,label,detail,category:"hard",status:"satisfied" }));
  if (estimated) for (const c of response.constraintResults) {
    if (["vehicle","driver","route"].includes(c.constraintId)) {
      c.status="not_applicable"; c.detail="Scenario only — operational verification pending";
    }
    if(c.constraintId==="capacity") c.label="Synthetic catalog payload capacity";
    if(c.constraintId==="finance") c.label="Estimated round-trip expenditure";
  }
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
  if (estimated) {
    const lowestEmission = eligible
      .filter(c => Number.isFinite(c.route.financialEvaluation.tripEstimate?.estimatedOutboundCo2Kg))
      .reduce((best, c) => !best || c.route.financialEvaluation.tripEstimate.estimatedOutboundCo2Kg <
        best.route.financialEvaluation.tripEstimate.estimatedOutboundCo2Kg ? c : best, null);
    const estimateInsights = [];
    response.decisionExplanation.supportingInsights=[
      best.vehicleId+" · estimated contribution ₹"+winner.estimatedContributionInr+" at "+winner.contributionMarginPercent+"% margin.",
      "Expected return revenue ₹"+best.route.financialEvaluation.expectedReturnRevenueInr+"; delivery slack "+Math.round(best.route.financialEvaluation.deliveryTimeSlackMinutes)+" min.",
      "Synthetic vehicle payload "+plan.shipment.confirmedCargoKg+" / "+best.vehicleCapacityKg+" kg ("+
        winner.capacityUtilizationPercent+"% utilized); increasing cargo recalculates capacity feasibility.",
      others.length ? "Next option has ₹"+moneyDifference(best,others[0])+" lower expected contribution." : "No other planning-feasible option established.",
      "Synthetic fleet and estimated expenses; not authorized for dispatch."
    ];
    if (lowestEmission) estimateInsights.push("Lowest estimated direct emissions: "+
      lowestEmission.route.financialEvaluation.tripEstimate.estimatedOutboundCo2Kg+" kg CO₂ on "+
      lowestEmission.vehicleId+" / "+lowestEmission.routeId+"; the most profitable option remains "+
      best.vehicleId+" / "+best.routeId+".");
    const trafficFuel = best.route.financialEvaluation.tripEstimate.trafficFuelLitres;
    const trafficCostPaise = best.route.financialEvaluation.linesPaise.trafficFuel;
    if (trafficFuel !== null && Number.isFinite(trafficFuel)) {
      estimateInsights.push("TomTom reported "+(best.route.trafficDelayMinutes ?? 0)+
        " min traffic delay; the modeled idle allowance adds "+trafficFuel+" L and ₹"+
        (typeof trafficCostPaise === "number" ? paiseToInr(trafficCostPaise) : 0)+" fuel cost.");
    } else {
      estimateInsights.push("Traffic-related incremental fuel is unavailable because the provider did not return a route delay.");
    }
    response.decisionExplanation.supportingInsights.push(...estimateInsights);
    response.decisionExplanation.methodologyNote="Maximize expected round-trip contribution subject to modeled payload and deadlines; unresolved clearance is not operational approval.";
  }
  return response;
}
function moneyDifference(a,b) {return paiseToInr(Math.round((a.route.financialEvaluation.estimatedContributionInr-b.route.financialEvaluation.estimatedContributionInr)*100));}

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
