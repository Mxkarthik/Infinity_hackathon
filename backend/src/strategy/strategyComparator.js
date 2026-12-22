const { inrToPaise, paiseToInr, roundedRatio } = require("../shared/money");

function snapshot(result) {
  const c = result.recommendedStrategy;
  const violations = result.rejectedCandidates.map(({vehicleId,routeId,status,reasons}) =>
    ({vehicleId,routeId,status,reasons}));
  return {
    status: result.status, vehicleId: c?.vehicleId ?? null, driverId: c?.driverId ?? null,
    routeId: c?.routeId ?? null, costInr: c?.modeledExpenditureInr ?? null,
    contributionInr: c?.estimatedContributionInr ?? null, marginPercent: c?.contributionMarginPercent ?? null,
    distanceKm: c?.distanceKm ?? null, completionMinutes: c?.completionDurationMinutes ?? null,
    slackMinutes: c?.deliveryTimeSlackMinutes ?? null, utilizationPercent: c?.capacityUtilizationPercent ?? null,
    violations, violatedConstraints: result.constraintResults.filter(r => r.status === "violated").map(r => r.constraintId),
  };
}

function compare(previous, result, changes) {
  const before = snapshot(previous);
  const after = snapshot(result);
  const delta = key => before[key] === null || after[key] === null ? null : after[key] - before[key];
  const changePaise = key => delta(key) === null ? null : inrToPaise(after[key]) - inrToPaise(before[key]);
  const costChange = changePaise("costInr");
  const contribution = changePaise("contributionInr");
  const costSavingInr = costChange === null ? null : paiseToInr(-costChange || 0);
  const costSavingPercent = costChange === null || !before.costInr ? null :
    roundedRatio(-costChange || 0, 10000, inrToPaise(before.costInr)) / 100;
  const contributionImprovementInr = contribution === null ? null : paiseToInr(contribution);
  const a = previous.recommendedStrategy;
  const b = result.recommendedStrategy;
  const changedEvidence = [];
  if (a && b) {
    for (const field of ["fleetSource","fleetVerifiedAtIso","routeProvider","routeRetrievedAtIso",
      "trafficDataStatus","travelDurationMinutes","distanceKm","routeId","vehicleId","driverId"]) {
      if (a[field] !== b[field]) changedEvidence.push(field);
    }
    for (const field of ["source","status","totalTollInr","retrievedAtIso"]) {
      if (a.tollResult?.[field] !== b.tollResult?.[field]) changedEvidence.push("toll." + field);
    }
    if (a.financialEvaluation?.quotationId !== b.financialEvaluation?.quotationId ||
        a.costBreakdown?.spotQuotationInr !== b.costBreakdown?.spotQuotationInr) changedEvidence.push("quotation");
  }
  const trace = [];
  if (previous.metadata?.isSyntheticFinancialFixture || result.metadata?.isSyntheticFinancialFixture) {
    trace.push("Includes synthetic or illustrative values.");
  }
  const unavailable = before.vehicleId && after.violations.some(v =>
    v.vehicleId === before.vehicleId && v.reasons.includes("vehicle_unavailable"));
  if (unavailable) trace.push("Previously selected vehicle " + before.vehicleId + " is unavailable.");
  if (!b) {
    trace.push(result.statusMessage, "Earlier revisions remain historical only.");
    const reasons = [...new Set(after.violations.flatMap(v => v.reasons))];
    if (reasons.length) trace.push("Candidate findings include " + reasons.join(", ") + ".");
  } else {
    if (after.slackMinutes !== null) {
      trace.push("Selected " + b.vehicleId + " with " + after.slackMinutes + " minutes of delivery slack.");
    }
  }
  if (costSavingInr === null) trace.push("Two complete recommendations are required to measure savings.");
  else {
    trace.push(costSavingInr === 0 ? "Estimated expenditure is unchanged." :
      "Estimated expenditure " + (costSavingInr > 0 ? "decreased" : "increased") + " by ₹" + Math.abs(costSavingInr) + ".");
    if (contributionImprovementInr !== null) trace.push("Estimated contribution changed by ₹" + contributionImprovementInr + ".");
  }
  trace.push("Differences include refreshed evidence. Individual causes have not been isolated.");
  return {
    before, after, costSavingInr, costSavingPercent, contributionImprovementInr,
    marginChangePoints: delta("marginPercent"), distanceChangeKm: delta("distanceKm"),
    completionChangeMinutes: delta("completionMinutes"), slackChangeMinutes: delta("slackMinutes"),
    utilizationChangePoints: delta("utilizationPercent"),
    changedEvidence, proposedFields: Object.keys(changes).filter(k => k !== "refreshEvidence"), trace,
  };
}

module.exports = { compare };
