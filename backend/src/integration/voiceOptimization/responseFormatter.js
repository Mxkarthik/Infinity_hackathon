const labels = {
  dieselPriceInrPerLitre:["Diesel price","₹"," per litre"],
  petrolPriceInrPerLitre:["Petrol price","₹"," per litre"],
  freightRevenueInr:["Freight revenue","₹",""],
  confirmedCargoKg:["Confirmed cargo",""," kg"],
  deliveryAllowanceMinutes:["Delivery allowance",""," minutes"],
  deliveryDeadlineIso:["Shipment deadline","",""],
  vehicleSelectionMode:["Vehicle selection","",""],
  allowTollRoads:["Allow toll roads","",""],
};

function proposal(request,changes) {
  const [[key,value]] = Object.entries(changes);
  if (key === "refreshEvidence") return "Refresh trusted fleet and route evidence and recalculate?";
  const old = [request.operationalCosts,request.shipment,request.constraints.hardConstraints,request.constraints.preferences]
    .find(group => Object.hasOwn(group,key))[key];
  const [label,prefix,suffix] = labels[key];
  const show = v => v == null ? "unknown" : prefix + String(v).replaceAll("_"," ") + suffix;
  return label + " from " + show(old) + " to " + show(value) + ". Shall I recalculate?";
}

function findings(rows) {
  return rows.slice(0,4).map(c => c.vehicleId + " " + c.status + " because of " +
    c.reasons.map(r => r.replaceAll("_"," ").toLowerCase()).join(", ") + ".").join(" ");
}

function forecastReply(f, returning, today) {
  const source = f.provenance.sources.join(", ") || "no applicable source";
  const period = f.predictionDate < today ? "Historical replay for " : "Forecast for ";
  const type = f.isSynthetic === true ? "Synthetic data" : f.isSynthetic === false ? "Reported observed history" : "No history";
  return [period + f.predictionDate + ", " + f.originHub + " to " + f.destinationHub + ".",
    type + " from " + source + ".",
    f.status === "success" ? "Estimated demand " + f.predictedDemandKg.toFixed(2) + " kg. One day only, uncertain." :
      "Forecast unavailable. " + f.reason.replaceAll("_"," ") + ".",
    returning ? "This does not estimate return booking probability." : "This is not confirmed cargo."].join(" ");
}

function explain(row, action) {
  const r = row.result;
  const c = r.recommendedStrategy;
  const failures = findings(r.rejectedCandidates);
  if (action.intent === "compare") {
    if (!row.comparison) return "There is no earlier revision to compare.";
    return row.comparison.trace.join(" ") + (c ? " Estimated contribution is ₹" + c.estimatedContributionInr + "." : "");
  }
  if (action.intent === "why_rejected" || action.vehicleId && action.vehicleId !== c?.vehicleId) {
    const matches = r.rejectedCandidates.filter(v => !action.vehicleId || v.vehicleId === action.vehicleId);
    if (matches.length) return findings(matches);
    if (action.vehicleId && r.alternatives.some(v => v.vehicleId === action.vehicleId)) {
      return "That truck is an eligible alternative. " + r.decisionExplanation.methodologyNote;
    }
    return "No matching rejection was recorded. Please check the vehicle ID.";
  }
  if (!c) return [r.statusMessage,failures].join(" ");
  const breakdown = c.costBreakdown;
  function expense(name) {
    const line = c.financialEvaluation?.linesPaise[name];
    if (line?.coveredBy) return "covered by the spot quote";
    if (line === "not_applicable") return "not applicable";
    if (typeof line==="number") return "₹"+line/100;
    return breakdown[name+"Inr"] == null ? "unknown" : "₹" + breakdown[name+"Inr"];
  }
  switch (action.intent) {
    case "expenses": return c.tripEstimate ? "Estimated round-trip expense ₹"+c.modeledExpenditureInr+". Fuel "+expense("fuel")+", traffic fuel "+expense("trafficFuel")+", toll "+expense("toll")+", driver "+expense("driver")+", handling "+expense("handling")+", maintenance "+expense("maintenance")+", lease "+expense("lease")+", spot hire "+expense("spotQuotation")+", expected empty return "+expense("emptyReturn")+", expected loaded return "+expense("loadedReturn")+", delay penalties "+expense("delayPenalty")+". Scenario assumptions only; not dispatch-ready." : "Fuel " + expense("fuel") + ". Toll " + expense("toll") + ".";
    case "contribution": return "Estimated transportation contribution is ₹" + c.estimatedContributionInr +
      (c.tripEstimate ? ". This is the most profitable feasible option in this estimate and includes modeled round-trip costs and expected return revenue, not verified net business profit or dispatch authorization. " +
        (r.decisionExplanation?.supportingInsights.find(text=>text.startsWith("Lowest estimated direct emissions:")) ?? "") :
        ". This excludes committed costs and is not net business profit.");
    case "route": return c.distanceKm + " km with an estimated travel time of " + c.travelDurationMinutes + " minutes. " +
      (r.decisionExplanation?.supportingInsights ?? []).join(" ");
    case "check_duration": return "The selected plan takes " + c.completionDurationMinutes +
      " minutes including handling. It " + (c.completionDurationMinutes <= action.minutes ? "meets" : "exceeds") +
      " the requested " + action.minutes + " minutes. Other routes were not recalculated.";
    case "alternatives": return r.alternatives.length ? r.alternatives.slice(0,4)
      .map(v => v.vehicleId + ", " + v.distanceKm + " km, ₹" + v.modeledExpenditureInr +
        (v.tripEstimate ? ", estimated profit ₹" + v.estimatedContributionInr + ", margin " +
          v.contributionMarginPercent + "%, direct CO2 " + v.tripEstimate.estimatedOutboundCo2Kg + " kg." : ".")).join(" ") :
      "No other eligible alternative was established.";
    case "uncertainty": return [failures,...r.warnings.map(w => w.message),...c.routeWarnings]
      .filter(Boolean).join(" ") || "No additional warnings recorded. Travel times remain estimates.";
    default: return [c.vehicleId + " was selected.", r.statusMessage, ...r.decisionExplanation.supportingInsights,
      r.decisionExplanation.methodologyNote].join(" ");
  }
}

module.exports = { proposal, explain, forecastReply };
