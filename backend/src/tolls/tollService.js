const { createDataset } = require("./dataset");
const { loadNhaiTariffs } = require("./nhaiTariffService");
const { geometryId } = require("../routing/geometry");
const { inrToPaise, paiseToInr } = require("../shared/money");

function createTollService({
  dataset = createDataset(), nhai = loadNhaiTariffs(), now = Date.now,
} = {}) {
  async function evaluate({ route, profile, toll, skipReason }) {
    const warnings = [];
    const base = {
      routeId: route.routeId, currency: "INR", vehicleClass: toll?.vehicleClass ?? null,
      paymentMethod: toll?.paymentMethod ?? null, plazas: [], warnings, latencyMs: null,
    };
    const finish = value => ({
      ...base, retrievedAtIso: new Date(now()).toISOString(), complete: true, ...value,
    });
    const unavailable = reason => {
      warnings.push(reason);
      return finish({ source: "not_evaluated", status: "unavailable", totalTollInr: null, complete: false });
    };

    if (!toll) return unavailable("TOLL_PROFILE_MISSING");
    const { vehicleClass, paymentMethod } = toll;
    const { axleCount, grossVehicleWeightKg: weight } = profile;
    if (route.routeId !== geometryId(route.routeGeometry.coordinates)) return unavailable("ROUTE_ID_MISMATCH");
    if (vehicleClass !== axleCount + "AxlesTruck") return unavailable("TOLL_PROFILE_INCOMPLETE");
    const input = { route, profile, vehicleClass, paymentMethod };
    if (skipReason) {
      const evidence = dataset.lookup(input, now());
      base.potentialPlazas = evidence.potentialPlazas;
      base.snapshotDate = evidence.snapshotDate;
      return unavailable(skipReason);
    }
    try {
      const verified = weight && nhai.lookup(input, now());
      if (verified) return finish(verified);
    } catch {
      warnings.push("NHAI_LOOKUP_FAILED");
    }
    const estimate = dataset.lookup(input, now());
    if (!estimate.warning) {
      warnings.push("DIRECTIONAL_TARIFF_NOT_VERIFIED");
      return finish(estimate);
    }
    base.potentialPlazas = estimate.potentialPlazas;
    base.snapshotDate = estimate.snapshotDate;
    warnings.push(estimate.warning);
    const manual = toll.manual?.find(m => m.routeId === route.routeId);
    if (manual && manual.ownerConfirmed === true && manual.vehicleClass === vehicleClass &&
        manual.paymentMethod === paymentMethod && Date.parse(manual.confirmedAtIso) <= now() &&
        Date.parse(manual.expiresAtIso) > Math.max(now(), Date.parse(route.estimatedArrivalTimeIso))) {
      return finish({ source: "owner_confirmed", status: "estimated",
        totalTollInr: paiseToInr(inrToPaise(manual.totalTollInr)),
        confirmedAtIso: manual.confirmedAtIso, expiresAtIso: manual.expiresAtIso, evidence: manual.evidence });
    }
    return unavailable(manual ? "MANUAL_EVIDENCE_INVALID" : "NO_APPLICABLE_TOLL");
  }
  return { evaluate };
}

module.exports = { createTollService };
