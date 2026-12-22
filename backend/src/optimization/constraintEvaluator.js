// Unknown evidence is distinct from a known conflict. A proven violation wins.
function evaluateConstraints(plan, record, at, route) {
  const { shipment, constraints: { hardConstraints: hard } } = plan;
  const { vehicle, availabilityStatus, truckProfile, quotationScope } = record;
  const { driver, spotQuotation: quote } = vehicle;
  const violations = [], missing = [];
  const departure = Math.max(at, Date.parse(shipment.pickupWindowStartIso),
    Date.parse(hard.earliestDepartureIso), route ? Date.parse(route.departureTimeIso) : 0);
  if (hard.pinnedVehicleId && hard.pinnedVehicleId !== vehicle.vehicleId) violations.push("not_pinned_vehicle");
  if (hard.vehicleSelectionMode !== "automatic" && hard.vehicleSelectionMode !== vehicle.ownershipType + "_only") {
    violations.push("selection_mode");
  }
  if (Date.parse(record.verifiedAtIso) > at || Date.parse(record.validUntilIso) <= departure) {
    return { status: violations.length ? "infeasible" : "unresolved", reasons: [...violations, "stale_fleet_evidence"] };
  }
  if (!availabilityStatus || availabilityStatus === "unconfirmed") missing.push("vehicle_availability_unknown");
  else if (availabilityStatus !== "available") violations.push("vehicle_unavailable");
  if (vehicle.payloadCapacityKg < Math.max(shipment.confirmedCargoKg, hard.minPayloadKg)) violations.push("insufficient_payload");
  const categories = [vehicle.vehicleType, ...record.compatibleCategories];
  if (![shipment.requiredVehicleCategory, hard.requiredVehicleCategory].every(c => categories.includes(c))) {
    violations.push("vehicle_category");
  }
  if (!driver.driverId) missing.push("driver_unverified");
  if (!driver.availabilityStatus || ["unconfirmed","standby"].includes(driver.availabilityStatus)) {
    missing.push("driver_unverified");
  } else if (driver.availabilityStatus !== "available") violations.push("driver_unavailable");
  if (driver.remainingPermittedDutyMinutes === null) missing.push("duty_unknown");
  if (shipment.loadingUnloadingMinutes !== hard.loadingUnloadingMinutes) missing.push("inconsistent_handling_time");
  if (vehicle.requiresRepositioning || vehicle.currentHub !== shipment.origin) missing.push("repositioning_unverified");
  if (departure >= Math.min(Date.parse(shipment.deliveryDeadlineIso), Date.parse(hard.latestDeliveryDeadlineIso))) {
    violations.push("deadline_elapsed");
  }
  if (vehicle.ownershipType === "spot") {
    if (!quote) missing.push("missing_quotation");
    else if (Date.parse(quote.validUntilIso) <= departure) violations.push("quotation_expired");
    if (!quotationScope) missing.push("unverified_quotation");
    else if (quotationScope.quotationId !== quote?.quotationId || quotationScope.vehicleId !== vehicle.vehicleId ||
        quotationScope.shipmentId !== shipment.shipmentId || quotationScope.origin !== shipment.origin ||
        quotationScope.destination !== shipment.destination) violations.push("quotation_scope");
  }
  if (!truckProfile?.heightMetres || !truckProfile.widthMetres || !truckProfile.lengthMetres ||
      !truckProfile.grossVehicleWeightKg || !truckProfile.axleCount) missing.push("incomplete_truck_profile");
  else if (truckProfile.grossVehicleWeightKg <= shipment.confirmedCargoKg) missing.push("inconsistent_gross_weight");

  if (route) {
    const f = route.financialEvaluation;
    if (record.prohibitedRouteIds.includes(route.routeId)) violations.push("truck_restriction");
    if (route.truckProfileCompleteness !== "complete" ||
        route.routeWarnings.some(w => ["NON_TRUCK_SECTION","PEDESTRIAN_SECTION","TRAVEL_MODE_UNCONFIRMED"].includes(w)) ||
        !record.approvedRouteIds.includes(route.routeId)) missing.push("route_clearance_unverified");
    if (!["current_estimate","predicted"].includes(route.trafficDataStatus) || !(Date.parse(route.trafficExpiresAtIso) > at)) {
      missing.push("traffic_unverified");
    }
    if (!f) missing.push(route.financialIssue || "financial_evaluation_missing");
    else {
      violations.push(...f.violations);
      if (driver.remainingPermittedDutyMinutes !== null &&
          driver.remainingPermittedDutyMinutes < Math.max(f.completionDurationMinutes, record.paidDutyMinutes ?? 0)) {
        violations.push("insufficient_driver_duty");
      }
      if (typeof f.linesPaise.toll === "number" && route.tollResult.complete !== true) missing.push("incomplete_toll_evidence");
      if (f.financialCompleteness !== "complete_modeled" || f.totalIncrementalExpenditureInr === null) {
        missing.push("incomplete_costs", ...f.missingExpenses.map(name => "unknown_" + name));
      }
    }
  }
  return { status: violations.length ? "infeasible" : missing.length ? "unresolved" : "feasible",
    reasons: [...new Set([...violations, ...missing])] };
}

module.exports = { evaluateConstraints };
