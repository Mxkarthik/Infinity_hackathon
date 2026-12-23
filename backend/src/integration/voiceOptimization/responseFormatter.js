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

function projectKnowledge() {
  return [
    "VahaniQ is a freight-planning application for route and fleet comparison, trip cost and contribution estimates, demand forecasting, and voice interaction.",
    "The backend integrates TomTom routing/traffic, Groq intent interpretation, and Sarvam speech services. Planning can use verified operational records or clearly labeled synthetic estimated-planning inputs.",
    "Estimated planning is not verified financial advice, an operational commitment, or dispatch authorization. Actual dispatch requires operational verification.",
    "The assistant must not claim unverified business outcomes, provider availability, or live evidence.",
  ].join(" ");
}

function answerQuestionFallback(text) {
  const greeting = /^(hi|hello|hey|good morning|good afternoon|good evening)\b/i.test(text.trim());
  if (greeting) return "Hello! I’m the VahaniQ Fleet Assistant. I can explain the current plan, route, costs, fleet fit, emissions, or project features.";
  if (/\b(?:vahaniq|project|feature|architecture|data source|assumption|limitation|what can you do|what do you do)\b/i.test(text)) {
    return projectKnowledge();
  }
  return "I can help with general logistics questions or explain the current VahaniQ plan. I don’t have enough verified context to answer that confidently.";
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
  if (action.intent === "project_question" || action.intent === "general_conversation") {
    return answerQuestionFallback(action.text ?? "");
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
    case "financial_analysis": return "Estimated freight revenue is ₹" + c.freightRevenueInr +
      ", modeled expenditure is ₹" + c.modeledExpenditureInr + ", and estimated contribution is ₹" +
      c.estimatedContributionInr + " (" + c.contributionMarginPercent + "% margin). Cost components: fuel " +
      expense("fuel") + ", toll " + expense("toll") + ", driver " + expense("driver") +
      ", handling " + expense("handling") + ", maintenance " + expense("maintenance") +
      ", lease " + expense("lease") + ", spot hire " + expense("spotQuotation") +
      ", traffic fuel " + expense("trafficFuel") + ". These components are included in, not added to, modeled expenditure. " +
      (c.tripEstimate ? "This demo estimate includes modeled trip costs; it is not verified net profit or dispatch authorization." :
        "This uses available incremental costs and may exclude committed expenses.");
    case "route": return c.distanceKm + " km with an estimated travel time of " + c.travelDurationMinutes + " minutes. " +
      (r.decisionExplanation?.supportingInsights ?? []).join(" ");
    case "simulation_explanation": case "recommendation":
      return [c.vehicleId + " is the recommended feasible option.",r.statusMessage,
        ...(r.decisionExplanation?.supportingInsights ?? []),r.decisionExplanation?.methodologyNote].filter(Boolean).join(" ");
    case "traffic_analysis": {
      const delay = c.trafficDelayMinutes;
      const fuel = c.tripEstimate?.trafficFuelLitres;
      if (delay == null) return "Traffic delay was not returned for the selected route, so its incremental traffic cost cannot be estimated.";
      return "The selected route has " + delay + " minutes of reported traffic delay." +
        (fuel == null ? " No defensible incremental traffic-fuel estimate is available." :
          " The planning model estimates " + fuel + " L of traffic-related fuel, costing " + expense("trafficFuel") + ".") +
        " This does not imply live traffic beyond the route provider's returned data.";
    }
    case "fleet_utilization": {
      const cargo = row.request.shipment.confirmedCargoKg;
      if (/\bcompare\b/i.test(action.text ?? "") && /\bleased\b/i.test(action.text ?? "") &&
          /\bspot\b/i.test(action.text ?? "")) {
        const options = [c,...r.alternatives].filter(v=>v.ownershipType === "leased" || v.ownershipType === "spot");
        const leased = options.filter(v=>v.ownershipType === "leased");
        const spot = options.filter(v=>v.ownershipType === "spot");
        const describe = (label,rows) => rows.length
          ? label + ": " + rows.map(v=>v.vehicleId+" ("+v.capacityUtilizationPercent+"% payload utilization, estimated cost ₹"+
            v.modeledExpenditureInr+(v.tripEstimate?", estimated contribution ₹"+v.estimatedContributionInr:"")+")").join("; ")
          : label + ": no feasible candidate in this simulation";
        return describe("Leased",leased)+". "+describe("Spot",spot)+
          ". These are planning options, not operational assignments.";
      }
      return "Selected vehicle " + c.vehicleId + " has " + c.vehicleCapacityKg + " kg payload capacity for " +
        cargo + " kg of cargo (" + c.capacityUtilizationPercent + "% utilization), using the " +
        String(c.ownershipType ?? "unspecified").replaceAll("_"," ") + " strategy. " +
        (c.isSyntheticMetrics ? "This vehicle record is synthetic; it is not an operational assignment." :
          "This selection is not an operational assignment.");
    }
    case "environmental_impact": {
      const candidates = [c,...r.alternatives].filter(v=>Number.isFinite(v.estimatedCo2Kg));
      if (!Number.isFinite(c.estimatedCo2Kg)) return "A direct CO₂ estimate is unavailable for the selected route.";
      const lowest = candidates.reduce((best,v)=>!best || v.estimatedCo2Kg<best.estimatedCo2Kg?v:best,null);
      const comparison = candidates.length > 1
        ? " The lowest-emission available option is " + lowest.vehicleId + " (" + lowest.routeId + ") at " + lowest.estimatedCo2Kg +
          " kg CO₂, compared with " + c.vehicleId + " at " + c.estimatedCo2Kg + " kg."
        : " No other route with an emissions estimate is available for comparison.";
      return "Estimated direct outbound emissions for " + c.vehicleId + " are " + c.estimatedCo2Kg +
        " kg CO₂." + comparison + " These are planning estimates, not measured emissions.";
    }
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

module.exports = { proposal, explain, forecastReply, projectKnowledge, answerQuestionFallback };
