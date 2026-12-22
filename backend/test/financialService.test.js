const { it } = require("node:test");
const assert = require("node:assert/strict");
const { evaluateVehicle } = require("../src/finance/financialService");
const { sumIncrementalPaise } = require("../src/finance/costCalculator");
const { createOptimizationService } = require("../src/optimization/optimizationService");

// Phase 02A synthetic scenario expressed as a PlanningRequest.
function syntheticRequest() {
  const start = "2030-01-01T08:00:00+05:30";
  const end = "2030-01-01T16:00:00+05:30";
  const origin = { latitude: 10, longitude: 70 };
  return {
    requestId: "synthetic-1",
    schemaVersion: "1.0.0-phase03",
    dataMode: "api",
    shipment: {
      shipmentId: "test-load", sourceMode: "manual", origin: "Test A", destination: "Test B",
      originCoordinates: origin, destinationCoordinates: { latitude: 11, longitude: 71 },
      cargoCategory: "test", confirmedCargoKg: 8000, freightRevenueInr: 4500,
      requiredVehicleCategory: "truck", pickupWindowStartIso: start, deliveryDeadlineIso: end,
      loadingUnloadingMinutes: 30, notes: "", isSynthetic: true,
    },
    demand: {
      confirmedCargoKg: 8000, forecastLaneDemandKg: 8100, unconfirmedForecastRemainderKg: 100,
      scope: "lane_specific", isSynthetic: true, disclaimer: "Synthetic",
    },
    vehicleCandidates: [{
      vehicleId: "test-truck", ownershipType: "leased", vehicleType: "truck",
      payloadCapacityKg: 10000, fuelType: "diesel", effectiveMileageKmPerLitre: 5,
      currentHub: "Test A", coordinates: { ...origin }, eligibilityStatus: "eligible",
      requiresRepositioning: false, isPinned: false, spotQuotation: null,
      driver: {
        driverId: "test-driver", providerType: "owner_provided",
        availabilityStatus: "available", remainingPermittedDutyMinutes: 480,
      },
    }],
    operationalCosts: {
      dieselPriceInrPerLitre: 95, petrolPriceInrPerLitre: null,
      mileageOverrideKmPerLitre: null, driverVariableCostInrPerHour: 200,
      loadingAndHandlingInr: 300, tollCost: { status: "unknown", amountInr: null },
      maintenanceCost: { status: "specified", amountInr: 100 },
      fixedLeaseCost: { status: "tracked_separately", amountInr: null },
      isFuelPriceIllustrative: true,
    },
    constraints: {
      hardConstraints: {
        earliestDepartureIso: start, deliveryAllowanceMinutes: 180, latestDeliveryDeadlineIso: end,
        requiredVehicleCategory: "truck", minPayloadKg: 8000, requireAvailableDriver: true,
        requireAvailableVehicle: true, vehicleSelectionMode: "automatic",
        pinnedVehicleId: null, loadingUnloadingMinutes: 30,
      },
      preferences: { maxBudgetInr: null, allowTollRoads: true },
    },
    objective: "minimize_incremental_cost",
    metadata: {
      createdAtIso: start, source: "manual", dataSourceLabel: "Synthetic",
      isSyntheticData: true, phase: "phase_03_prepared",
      units: {
        weight: "kg", distance: "km", duration: "minutes", fuelPrice: "INR/litre",
        currency: "INR", timestamps: "ISO-8601",
      },
    },
  };
}

function scenario(quoteInr) {
  const request = syntheticRequest();
  const vehicle = request.vehicleCandidates[0];
  const evaluatedAtIso = "2030-01-01T02:00:00Z";
  const input = {
    request, vehicleId: vehicle.vehicleId, evaluatedAtIso, paidDutyMinutes: 150,
    route: {
      routeId: "synthetic", departureTimeIso: request.shipment.pickupWindowStartIso,
      distanceKm: 100, travelDurationMinutes: 120, trafficDelayMinutes: 15,
      tollResult: {
        routeId: "synthetic", status: "verified", currency: "INR", totalTollInr: 250,
        source: "synthetic", retrievedAtIso: evaluatedAtIso,
      },
    },
  };
  if (quoteInr !== undefined) {
    vehicle.ownershipType = "spot";
    vehicle.spotQuotation = {
      quotationId: "Q", validUntilIso: "2030-01-02T00:00:00Z", amountInr: quoteInr,
      includedExpenses: ["Base vehicle hire", "Fuel", "Vendor-provided driver", "Tolls", "Maintenance", "Loading & handling"],
      excludedExpenses: [],
    };
    input.quotationApplicability = {
      quotationId: "Q", vehicleId: vehicle.vehicleId, shipmentId: request.shipment.shipmentId,
      origin: request.shipment.origin, destination: request.shipment.destination, currency: "INR",
    };
  }
  return input;
}

function unavailable(input) {
  Object.assign(input.route.tollResult, { status: "unavailable", totalTollInr: null });
}

function check(input, total, contribution) {
  const result = evaluateVehicle(input);
  assert.equal(result.totalIncrementalExpenditureInr, total);
  assert.equal(result.estimatedContributionInr, contribution);
  assert.equal(result.financialCompleteness, total === null ? "partial_unknown_costs" : "complete_modeled");
  return result;
}

it("leased: matches Phase 02A and counts traffic, handling and toll only once", () => {
  const input = scenario();
  input.request.operationalCosts.tollCost = { status: "specified", amountInr: 250 };
  const r = check(input, 3050, 1450);
  assert.deepEqual(r.linesPaise, { fuel: 190000, driver: 50000, toll: 25000, handling: 30000, maintenance: 10000 });
  assert.equal(r.contributionMarginPercent, 32.22);
  assert.equal(r.capacityUtilizationPercent, 80);
  assert.equal(r.costPerTonneInr, 381.25);
  assert.equal(r.completionDurationMinutes, 150);
  assert.equal(r.deliveryCompletionIso, "2030-01-01T05:00:00.000Z");
  assert.equal(r.deliveryTimeSlackMinutes, 30);
  assert.equal(r.comparable, true);
  assert.deepEqual(r.tollResult, input.route.tollResult);
});

it("all-inclusive spot: no duplicate fuel, driver, toll or handling", () => {
  const input = scenario(3600);
  delete input.paidDutyMinutes;
  input.request.vehicleCandidates[0].effectiveMileageKmPerLitre = null;
  const result = check(input, 3600, 900);
  assert.equal(result.isAllInclusiveSpotQuote, true);
  assert.deepEqual(result.linesPaise.driver, { coveredBy: "spotQuotation" });
});

it("partial spot adds only excluded handling", () => {
  const input = scenario(3500);
  const q = input.request.vehicleCandidates[0].spotQuotation;
  q.excludedExpenses.push(q.includedExpenses.pop());
  assert.equal(check(input, 3800, 700).isAllInclusiveSpotQuote, false);
});

it("missing toll preserves subtotal without claiming comparability", () => {
  const input = scenario();
  unavailable(input);
  const r = check(input, null, null);
  assert.equal(r.knownSubtotalInr, 2800);
  assert.deepEqual(r.missingExpenses, ["toll"]);
  assert.equal(r.contributionMarginPercent, null);
  assert.equal(r.costPerTonneInr, null);
  assert.equal(r.comparable, false);
});

it("unknown toll explicitly covered by spot remains complete", () => {
  const input = scenario(3600);
  unavailable(input);
  check(input, 3600, 900);
});

it("expired at evaluation instant", () => {
  const input = scenario(3600);
  input.request.vehicleCandidates[0].spotQuotation.validUntilIso = input.evaluatedAtIso;
  assert.throws(() => evaluateVehicle(input), /Expired/);
});

it("rejects incompatible scope and missing applicability", () => {
  const input = scenario(3600);
  input.quotationApplicability.destination = "other";
  assert.throws(() => evaluateVehicle(input), /scope/);
  delete input.quotationApplicability;
  assert.throws(() => evaluateVehicle(input), /scope/);
});

it("unknown coverage cannot be inferred from known handling price", () => {
  const input = scenario(3500);
  input.request.vehicleCandidates[0].spotQuotation.includedExpenses.pop();
  const result = check(input, null, null);
  assert.deepEqual(result.unknownCoverage, ["handling"]);
  assert.equal(result.knownSubtotalInr, 3500);
});

it("conditional exclusions remain unresolved and conflicting coverage fails", () => {
  const input = scenario(3500);
  const q = input.request.vehicleCandidates[0].spotQuotation;
  q.excludedExpenses.push("Detention");
  assert.deepEqual(check(input, null, null).unknownTerms, ["Detention"]);
  q.excludedExpenses.push("toll");
  assert.throws(() => evaluateVehicle(input), /Conflicting/);
});

it("rejects circular, dangling and inapplicable coverage references", () => {
  const fuel = { coveredBy: "driver" };
  for (const driver of [{ coveredBy: "fuel" }, "not_applicable"]) {
    assert.throws(() => sumIncrementalPaise({ fuel, driver }), TypeError);
  }
  assert.throws(() => sumIncrementalPaise({ fuel: { coveredBy: "absent" } }), TypeError);
});

it("selects petrol then applies mileage override", () => {
  const input = scenario();
  input.request.vehicleCandidates[0].fuelType = "petrol";
  input.request.operationalCosts.petrolPriceInrPerLitre = 105;
  check(input, 3250, 1250);
  input.request.operationalCosts.mileageOverrideKmPerLitre = 10;
  check(input, 2200, 2300);
});

it("committed lease remains separate", () => {
  const input = scenario();
  input.request.operationalCosts.fixedLeaseCost = { status: "specified", amountInr: 12345 };
  assert.equal(check(input, 3050, 1450).fixedLeaseCost.amountInr, 12345);
});

it("preserves losses and null margin for zero revenue", () => {
  const input = scenario();
  input.request.shipment.freightRevenueInr = 0;
  assert.equal(check(input, 3050, -3050).contributionMarginPercent, null);
});

it("flags overload regardless of eligibility", () => {
  const input = scenario();
  input.request.vehicleCandidates[0].payloadCapacityKg = 7000;
  const r = evaluateVehicle(input);
  assert.deepEqual(r.violations, ["overload"]);
  assert.equal(r.comparable, false);
});

it("uses earliest shipment or constraint deadline even with longer allowance", () => {
  const input = scenario();
  input.request.shipment.deliveryDeadlineIso = "2030-01-01T04:45:00Z";
  assert.equal(evaluateVehicle(input).deliveryTimeSlackMinutes, -15);
  input.request.constraints.hardConstraints.latestDeliveryDeadlineIso = "2030-01-01T04:30:00Z";
  const result = evaluateVehicle(input);
  assert.equal(result.deliveryTimeSlackMinutes, -30);
  assert.deepEqual(result.violations, ["missed_deadline"]);
});

it("does not assume paid duty from traffic duration", () => {
  const input = scenario();
  delete input.paidDutyMinutes;
  assert.deepEqual(check(input, null, null).missingExpenses, ["driver"]);
});

it("rejects mismatched route evidence", () => {
  const input = scenario();
  input.route.tollResult.routeId = "other";
  assert.throws(() => evaluateVehicle(input), /toll evidence/);
});

it("repeated evaluations preserve inputs and results", () => {
  const input = scenario(3600);
  const original = structuredClone(input);
  const expected = evaluateVehicle(input);
  for (let i = 0; i < 50; i++) assert.deepEqual(evaluateVehicle(input), expected);
  assert.deepEqual(input, original);
});

it("injects financial evaluation only at explicit candidate boundary", () => {
  const input = scenario();
  const service = createOptimizationService({ financialService: { evaluateVehicle: () => "injected" } });
  assert.equal(service.evaluateVehicle(input), "injected");
  assert.equal(service.evaluate(input.request).status, "insufficient_data");
  assert.equal(service.reevaluate(input.request).status, "insufficient_data");
  assert.deepEqual(createOptimizationService().evaluateVehicle(input), evaluateVehicle(input));
});

it("distinguishes an excluded unknown toll from a route with no applicable toll", () => {
  const input = scenario(3500);
  const quote = input.request.vehicleCandidates[0].spotQuotation;
  quote.includedExpenses = quote.includedExpenses.filter((name) => name !== "Tolls");
  quote.excludedExpenses.push("Tolls");
  unavailable(input);
  assert.deepEqual(check(input, null, null).missingExpenses, ["toll"]);
  input.route.tollResult.status = "not_applicable";
  assert.equal(check(input, 3500, 1000).linesPaise.toll, "not_applicable");
  input.route.tollResult.status = "verified";
  input.route.tollResult.totalTollInr = 0;
  assert.equal(check(input, 3500, 1000).linesPaise.toll, 0);
});
