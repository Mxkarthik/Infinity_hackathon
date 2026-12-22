const { initial } = require("./schemas");
const { StrategyError } = require("./strategyRepository");

function applyChanges(previous, changes, now) {
  const plan = structuredClone(previous.request);
  const hard = plan.constraints.hardConstraints;
  for (const name of ["dieselPriceInrPerLitre","petrolPriceInrPerLitre"]) {
    if (name in changes) plan.operationalCosts[name] = changes[name];
  }
  for (const name of ["vehicleSelectionMode","pinnedVehicleId","deliveryAllowanceMinutes","latestDeliveryDeadlineIso"]) {
    if (name in changes) hard[name] = changes[name];
  }
  if (hard.pinnedVehicleId && !plan.vehicleCandidates.some(v => v.vehicleId === hard.pinnedVehicleId)) {
    throw new StrategyError(400,"UNKNOWN_PIN");
  }
  if ("allowTollRoads" in changes) plan.constraints.preferences.allowTollRoads = changes.allowTollRoads;
  if ("freightRevenueInr" in changes) plan.shipment.freightRevenueInr = changes.freightRevenueInr;
  if (changes.deliveryDeadlineIso) {
    plan.shipment.deliveryDeadlineIso = changes.deliveryDeadlineIso;
  }
  const weight = changes.confirmedCargoKg;
  const changedLoad = weight !== undefined && weight !== plan.shipment.confirmedCargoKg;
  if (changedLoad) {
    plan.shipment.confirmedCargoKg = plan.demand.confirmedCargoKg = weight;
    plan.demand.unconfirmedForecastRemainderKg = Math.max(0, plan.demand.forecastLaneDemandKg - weight);
  }
  const toll = changes.ownerToll;
  if (toll) {
    const result = previous.result;
    const candidates = [result.recommendedStrategy, ...result.alternatives, ...result.rejectedCandidates];
    if (changedLoad || !candidates.some(c => c?.vehicleId === toll.vehicleId && c.routeId === toll.routeId)) {
      throw new StrategyError(400,"UNKNOWN_TOLL_ROUTE");
    }
    if (Date.parse(toll.confirmedAtIso) > now || Date.parse(toll.expiresAtIso) <= now) {
      throw new StrategyError(400,"INVALID_TOLL_TIME");
    }
  }
  const carry = !changedLoad && Date.parse(previous.ownerToll?.expiresAtIso) > now;
  return { request: initial.parse(plan), ownerToll: toll ?? (carry ? previous.ownerToll : null) };
}

// A confirmation is scoped to one vehicle and directed geometry. The toll
// service still checks actual axle count, arrival, evidence priority and expiry.
function attachToll(fleet, request, ownerToll, newlySubmitted) {
  if (!ownerToll) return fleet;
  const { vehicleId, ...manual } = ownerToll;
  const s = request.shipment;
  const matches = fleet.filter(r => r.vehicle.vehicleId === vehicleId && r.shipmentId === s.shipmentId &&
    r.origin === s.origin && r.destination === s.destination && r.confirmedCargoKg === s.confirmedCargoKg);
  if (matches.length !== 1) return fleet;
  const record = matches[0];
  const { vehicleClass, paymentMethod } = manual;
  if (vehicleClass !== record.truckProfile.axleCount + "AxlesTruck" ||
      (record.toll && (record.toll.vehicleClass !== vehicleClass || record.toll.paymentMethod !== paymentMethod))) {
    if (newlySubmitted) throw new StrategyError(400,"TOLL_PROFILE_MISMATCH");
    return fleet;
  }
  const existing = record.toll?.manual?.find(m => m.routeId === manual.routeId);
  if (existing && Date.parse(existing.confirmedAtIso) > Date.parse(manual.confirmedAtIso)) return fleet;
  const others = (record.toll?.manual ?? []).filter(m => m.routeId !== manual.routeId);
  record.toll = { vehicleClass, paymentMethod, manual: [manual, ...others] };
  return fleet;
}

module.exports = { applyChanges, attachToll };
