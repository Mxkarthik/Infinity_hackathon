const { readFileSync } = require("node:fs");
const { z } = require("zod");
const { PlanningRequestSchema } = require("./schemas");
const { PreviewSchema } = require("../routing/schemas");
const { evaluateConstraints } = require("./constraintEvaluator");
const { inrToPaise } = require("../shared/money");

const id = z.string().trim().min(1);
const timestamp = z.iso.datetime({ offset: true });
// A server-owned snapshot supplies the actual vehicle, driver and charge inputs.
// A request identifies candidate vehicles; it cannot grant clearance or set a quote.
const FleetRecord = PreviewSchema.shape.vehicles.element.omit({ vehicleId: true }).extend({
  shipmentId: id, origin: id, destination: id, confirmedCargoKg: z.number().positive(),
  vehicle: PlanningRequestSchema.shape.vehicleCandidates.element,
  source: id, verifiedAtIso: timestamp, validUntilIso: timestamp, isSynthetic: z.boolean(),
  availabilityStatus: z.enum(["available","unconfirmed","maintenance","in_transit","unavailable"]).optional(),
  compatibleCategories: z.array(id).default([]),
  approvedRouteIds: z.array(id).default([]), prohibitedRouteIds: z.array(id).default([]),
  quotationScope: z.strictObject({
    quotationId: id, vehicleId: id, shipmentId: id, origin: id, destination: id, currency: z.literal("INR"),
  }).optional(),
});

function loadFleet(path = process.env.FLEET_EVIDENCE_PATH) {
  if (!path) return null;
  try {
    return z.array(FleetRecord).parse(JSON.parse(readFileSync(path, "utf8")));
  } catch {
    console.warn("Optimization disabled. Invalid fleet evidence path or schema.");
    return null;
  }
}

function buildCandidates(plan, fleet, preview, now) {
  const { shipment, vehicleCandidates } = plan;
  const { shipmentId } = shipment;
  const hard = plan.constraints.hardConstraints;
  const requested = vehicleCandidates.filter(v => !hard.pinnedVehicleId || v.vehicleId === hard.pinnedVehicleId);
  const excluded = vehicleCandidates.filter(v => !requested.includes(v)).map(v =>
    unavailable(v, "not_pinned_vehicle", "infeasible"));
  function unavailable(v, reason, status = "unresolved") {
    return {
      id: JSON.stringify([shipmentId, v.vehicleId, null]), shipmentId, vehicleId: v.vehicleId,
      ownershipType: v.ownershipType, driverId: null, routeId: null, status, reasons: [reason],
      evaluatedAtIso: new Date(now()).toISOString(),
    };
  }
  if (!requested.length) {
    excluded.push(unavailable({ vehicleId: hard.pinnedVehicleId, ownershipType: null }, "missing_vehicle_evidence"));
  }
  async function build(v) {
    const records = fleet.filter(r => r.vehicle.vehicleId === v.vehicleId && r.shipmentId === shipmentId &&
      r.origin === shipment.origin && r.destination === shipment.destination && r.confirmedCargoKg === shipment.confirmedCargoKg);
    if (records.length !== 1) return [unavailable(v, "missing_or_ambiguous_fleet_evidence")];
    const [record] = records;
    const { vehicle, truckProfile, paidDutyMinutes, toll, quotationScope } = record;
    const { vehicleId, ownershipType, driver } = vehicle;
    const base = { ...unavailable(vehicle, "route_unavailable"), driverId: driver.driverId,
      source: record.source, verifiedAtIso: record.verifiedAtIso, validUntilIso: record.validUntilIso,
      synthetic: record.isSynthetic || plan.metadata.isSyntheticData || shipment.isSynthetic ||
        plan.operationalCosts.isFuelPriceIllustrative || plan.dataMode === "mock" };
    const pre = evaluateConstraints(plan, record, now());
    if (pre.status !== "feasible") return [{ ...base, ...pre }];
    const request = { ...plan, vehicleCandidates: [vehicle] };
    let result;
    try {
      result = await preview({ request, vehicles: [{ vehicleId, truckProfile, paidDutyMinutes, toll }] }, quotationScope);
    } catch (err) {
      const code = err.code && /^(TOMTOM_[A-Z_]+|NO_ROUTES|ROUTING_BUSY)$/.test(err.code) ? err.code : "route_unavailable";
      return [{ ...base, reasons: [code] }];
    }
    if (!result.candidates.length) return [base];
    return result.candidates.map(route => at => {
      const f = route.financialEvaluation;
      const assessment = evaluateConstraints(plan, record, Math.max(at, Date.parse(result.evaluatedAtIso)), route);
      return {
        ...base, ...assessment, id: JSON.stringify([shipmentId,vehicleId,route.routeId]),
        vehicleId, ownershipType, vehicleCapacityKg: vehicle.payloadCapacityKg,
        routeId: route.routeId, route, evaluatedAtIso: result.evaluatedAtIso,
        completionMinutes: f?.completionDurationMinutes ?? null,
        costPaise: assessment.status === "feasible" ? inrToPaise(f.totalIncrementalExpenditureInr) : null,
      };
    });
  }
  // Assess routes at a common decision instant after the slowest shipment returns.
  return Promise.all(requested.map(build)).then(results => at => ({
    shipmentId, candidates: excluded.concat(results.flat().map(row => typeof row === "function" ? row(at) : row)),
  }));
}

module.exports = { buildCandidates, loadFleet, FleetRecord };
