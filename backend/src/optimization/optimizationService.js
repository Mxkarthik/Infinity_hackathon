const financialService = require("../finance/financialService");
const { createRoutingService } = require("../routing/routingService");
const { randomUUID } = require("node:crypto");

// Only the preview operation requests routes. Simulations never promote previews to recommendations.
function createOptimizationService(dependencies = {}) {
  const finance = dependencies.financialService ?? financialService;
  const routing = dependencies.routingService ?? createRoutingService();

  async function preview(input) {
    const { plan, evaluatedAtIso, groups, locations } = await routing.getRoutes(input);
    const candidates = [];
    for (const { vehicleId, paidDutyMinutes, routes } of groups) {
      const vehicle = plan.vehicleCandidates.find(v => v.vehicleId === vehicleId);
      // Scope must come from an authoritative source, never from the preview body.
      const quotationApplicability = vehicle.ownershipType === "spot"
        ? await dependencies.resolveQuotation?.({ vehicle, shipment: plan.shipment, evaluatedAtIso })
        : undefined;
      for (const route of routes) {
        let financialEvaluation = null;
        let financialIssue = null;
        if (route.routeWarnings.some(w => ["NON_TRUCK_SECTION", "PEDESTRIAN_SECTION"].includes(w))) {
          financialIssue = "UNSUPPORTED_TRUCK_SECTION";
        } else if (route.trafficDataStatus === "stale") {
          financialIssue = "STALE_TRAFFIC";
        } else if (vehicle.ownershipType === "spot" && !quotationApplicability) {
          financialIssue = "UNVERIFIED_QUOTATION";
        } else {
          try {
            financialEvaluation = finance.evaluateVehicle({
              request: plan, vehicleId, route, evaluatedAtIso, paidDutyMinutes, quotationApplicability,
            });
          } catch {
            financialIssue = "FINANCIAL_EVALUATION_FAILED";
          }
        }
        candidates.push({
          vehicleId, ...route, financialEvaluation, financialIssue,
          financialCompleteness: financialEvaluation?.financialCompleteness ?? "unavailable",
        });
      }
    }
    return { requestId: plan.requestId, evaluatedAtIso, locations, candidates };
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
