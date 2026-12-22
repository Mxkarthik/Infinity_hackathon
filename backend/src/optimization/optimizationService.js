const { createTollService } = require("../tolls/tollService");
const financialService = require("../finance/financialService");
const { createRoutingService } = require("../routing/routingService");
const { buildCandidates, loadFleet, FleetRecord } = require("./candidateBuilder");
const { solveAssignment } = require("./assignmentSolver");
const { simulation, allocation } = require("./responseMapper");

// Simulation and allocation reuse the exact same route, toll and financial pipeline as previews.
function createOptimizationService(dependencies = {}) {
  const finance = dependencies.financialService ?? financialService;
  const routing = dependencies.routingService ?? createRoutingService();

  const tolls = dependencies.tollService ?? createTollService();

  const now = dependencies.now ?? Date.now;
  const fleet = dependencies.fleetEvidence?.map(r => FleetRecord.parse(r)) ?? loadFleet();
  async function preview(input, trustedScope) {
    const { plan, evaluatedAtIso, groups, locations } = await routing.getRoutes(input);
    const batches = await Promise.all(groups.map(async ({ vehicleId, paidDutyMinutes, truckProfile, toll, routes }) => {
      const vehicle = plan.vehicleCandidates.find(v => v.vehicleId === vehicleId);
      // Resolve authoritative quote scope independently of client-supplied toll evidence.
      let quotationApplicability;
      if (vehicle.ownershipType === "spot") {
        try {
          quotationApplicability = trustedScope ?? await dependencies.resolveQuotation?.({ vehicle, shipment: plan.shipment, evaluatedAtIso });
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

  function evaluateWithFleet(request, fleet) {
    const timestamp = () => new Date(now()).toISOString();
    if (!fleet?.length) return simulation(request, null, timestamp());
    return buildCandidates(request, fleet, preview, now).then(finalize => {
      const at = now();
      return simulation(request, finalize(at), new Date(at).toISOString());
    });
  }

  const evaluate = request => evaluateWithFleet(request, fleet);

  async function allocate({ requests }) {
    const pending = await Promise.all(requests.map(request => buildCandidates(request, fleet ?? [], preview, now)));
    const at = now();
    const batches = pending.map(finalize => finalize(at));
    // Every possible batch sum must fit the public safe-integer paise contract.
    for (const { candidates } of batches) {
      for (const c of candidates) {
        if (c.costPaise > Math.floor(Number.MAX_SAFE_INTEGER / batches.length)) {
          c.status = "unresolved";
          c.reasons.push("batch_cost_out_of_range");
        }
      }
    }
    return allocation(solveAssignment(batches, dependencies.searchLimits), batches);
  }

  return {
    evaluate, evaluateWithFleet, preview, allocate, reevaluate: evaluate,
    evaluateEstimated: request => require("./estimatedPlanning").evaluateEstimated(request, routing, tolls, now),
    previewLive: input => routing.previewLive(input),
    refreshTraffic: id => routing.refreshTraffic(id),
    evaluateVehicle: (input) => finance.evaluateVehicle(input),
  };
}

module.exports = { createOptimizationService };
