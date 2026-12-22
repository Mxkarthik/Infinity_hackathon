const { createTollService } = require("../tolls/tollService");
const financialService = require("../finance/financialService");
const { createRoutingService } = require("../routing/routingService");
const { randomUUID } = require("node:crypto");

// Only the preview operation requests routes. Simulations never promote previews to recommendations.
function createOptimizationService(dependencies = {}) {
  const finance = dependencies.financialService ?? financialService;
  const routing = dependencies.routingService ?? createRoutingService();

  const tolls = dependencies.tollService ?? createTollService();

  async function preview(input) {
    const { plan, evaluatedAtIso, groups, locations } = await routing.getRoutes(input);
    const batches = await Promise.all(groups.map(async ({ vehicleId, paidDutyMinutes, truckProfile, toll, routes }) => {
      const vehicle = plan.vehicleCandidates.find(v => v.vehicleId === vehicleId);
      // Resolve authoritative quote scope independently of client-supplied toll evidence.
      let quotationApplicability;
      if (vehicle.ownershipType === "spot") {
        try {
          quotationApplicability = await dependencies.resolveQuotation?.({ vehicle, shipment: plan.shipment, evaluatedAtIso });
        } catch {
          quotationApplicability = undefined;
        }
      }
      return Promise.all(routes.map(async route => {
        const unsupported = route.routeWarnings.some(w => ["NON_TRUCK_SECTION", "PEDESTRIAN_SECTION"].includes(w));
        const skipReason = unsupported ? "UNSUPPORTED_TRUCK_SECTION"
          : route.trafficDataStatus === "stale" ? "STALE_TRAFFIC" : null;
        let result;
        try {
          result = await tolls.evaluate({ route, profile: truckProfile, toll, skipReason });
          if (result.routeId !== route.routeId) throw new Error("Toll route mismatch");
        } catch {
          result = { ...route.tollResult, complete: false, warnings: ["TOLL_EVALUATION_FAILED"],
            vehicleClass: toll?.vehicleClass ?? null, paymentMethod: toll?.paymentMethod ?? null,
            plazas: [], latencyMs: null };
        }
        const candidate = { vehicleId, ...route, tollResult: result };
        return { candidate, paidDutyMinutes, quotationApplicability, financialIssue: skipReason ??
          (vehicle.ownershipType === "spot" && !quotationApplicability ? "UNVERIFIED_QUOTATION" : null) };
      }));
    }));
    const pending = batches.flat();
    // Toll retrieval can finish later than the initial routing snapshot.
    const evaluationTime = new Date(Math.max(Date.parse(evaluatedAtIso),
      ...pending.map(p => Date.parse(p.candidate.tollResult.retrievedAtIso)))).toISOString();
    const candidates = pending.map(({ candidate, paidDutyMinutes, quotationApplicability, financialIssue }) => {
      let financialEvaluation = null;
      if (!financialIssue) {
        const { routeId, source, retrievedAtIso, currency, status, totalTollInr } = candidate.tollResult;
        const tollResult = { routeId, source, retrievedAtIso, currency, status, totalTollInr };
        try {
          financialEvaluation = finance.evaluateVehicle({
            request: plan, vehicleId: candidate.vehicleId, route: { ...candidate, tollResult },
            evaluatedAtIso: evaluationTime, paidDutyMinutes, quotationApplicability,
          });
        } catch {
          financialIssue = "FINANCIAL_EVALUATION_FAILED";
        }
      }
      return { ...candidate, financialEvaluation, financialIssue,
        financialCompleteness: financialEvaluation?.financialCompleteness ?? "unavailable" };
    });
    return { requestId: plan.requestId, evaluatedAtIso: evaluationTime, locations, candidates };
  }

  function evaluate(request) {
    return {
      simulationId: randomUUID(),
      requestId: request.requestId,
      schemaVersion: "1.0.0-phase04",
      dataMode: request.dataMode,
      status: "insufficient_data",
      statusMessage: "The decision engine is not available. No strategies were evaluated.",
      recommendedStrategy: null,
      alternatives: [],
      rejectedCandidates: [],
      financialSummary: null,
      constraintResults: [],
      decisionExplanation: null,
      assumptions: [],
      warnings: [],
      metadata: {
        generatedAtIso: new Date().toISOString(),
        // The frontend has no unevaluated mode. Never imply a live provider was used.
        evaluationMode: "controlled_demo",
        isSyntheticFinancialFixture: false,
        tieBreakingRule: "not_applicable",
        sourceLabel: "Request validation only",
      },
    };
  }

  return {
    evaluate,
    preview,
    reevaluate: evaluate,
    evaluateVehicle: (input) => finance.evaluateVehicle(input),
  };
}

module.exports = { createOptimizationService };
