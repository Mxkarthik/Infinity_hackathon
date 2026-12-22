const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createApp } = require("../src/server");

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
      cargoCategory: "test", confirmedCargoKg: 500, freightRevenueInr: 1000,
      requiredVehicleCategory: "truck", pickupWindowStartIso: start, deliveryDeadlineIso: end,
      loadingUnloadingMinutes: 20, notes: "", isSynthetic: true,
    },
    demand: {
      confirmedCargoKg: 500, forecastLaneDemandKg: 600, unconfirmedForecastRemainderKg: 100,
      scope: "lane_specific", isSynthetic: true, disclaimer: "Synthetic",
    },
    vehicleCandidates: [{
      vehicleId: "test-truck", ownershipType: "leased", vehicleType: "truck",
      payloadCapacityKg: 800, fuelType: "diesel", effectiveMileageKmPerLitre: 4,
      currentHub: "Test A", coordinates: { ...origin }, eligibilityStatus: "eligible",
      requiresRepositioning: false, isPinned: false, spotQuotation: null,
      driver: {
        driverId: "test-driver", providerType: "owner_provided",
        availabilityStatus: "available", remainingPermittedDutyMinutes: 480,
      },
    }],
    operationalCosts: {
      dieselPriceInrPerLitre: 90, petrolPriceInrPerLitre: null,
      mileageOverrideKmPerLitre: null, driverVariableCostInrPerHour: 100,
      loadingAndHandlingInr: 0, tollCost: { status: "unknown", amountInr: null },
      maintenanceCost: { status: "unknown", amountInr: null },
      fixedLeaseCost: { status: "tracked_separately", amountInr: null },
      isFuelPriceIllustrative: true,
    },
    constraints: {
      hardConstraints: {
        earliestDepartureIso: start, deliveryAllowanceMinutes: 480, latestDeliveryDeadlineIso: end,
        requiredVehicleCategory: "truck", minPayloadKg: 500, requireAvailableDriver: true,
        requireAvailableVehicle: true, vehicleSelectionMode: "automatic",
        pinnedVehicleId: null, loadingUnloadingMinutes: 20,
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

async function serve(deps) {
  const server = createApp(deps).listen(0, "127.0.0.1");
  await once(server, "listening");
  return server;
}

async function post(server, operation, body) {
  const url = "http://127.0.0.1:" + server.address().port + "/api/v1/optimization/" + operation;
  const response = await fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
}

describe("Optimization HTTP contracts", () => {
  let server;
  before(async () => { server = await serve(); });
  after(() => server?.close());

  for (const operation of ["evaluate", "reevaluate"]) {
    it(operation + " returns a direct, unevaluated SimulationResponse", async () => {
      const request = syntheticRequest();
      const { status, data } = await post(server, operation, request);
      assert.equal(status, 200);
      assert.ok(data.simulationId);
      assert.match(data.statusMessage, /No strategies/);
      assert.ok(Number.isFinite(Date.parse(data.metadata.generatedAtIso)));
      assert.deepEqual(data, {
        simulationId: data.simulationId, requestId: request.requestId, schemaVersion: "1.0.0-phase04",
        dataMode: "api", status: "insufficient_data", statusMessage: data.statusMessage,
        recommendedStrategy: null, alternatives: [], rejectedCandidates: [], financialSummary: null,
        constraintResults: [], decisionExplanation: null, assumptions: [], warnings: [],
        metadata: {
          generatedAtIso: data.metadata.generatedAtIso, evaluationMode: "controlled_demo",
          isSyntheticFinancialFixture: false, tieBreakingRule: "not_applicable",
          sourceLabel: "Request validation only",
        },
      });
    });
  }

  for (const [label, edit] of Object.entries({
    "invalid latitude": p => p.shipment.originCoordinates.latitude = 91,
    "invalid longitude": p => p.shipment.destinationCoordinates.longitude = -181,
    "invalid vehicle location": p => p.vehicleCandidates[0].coordinates.longitude = 181,
    "negative expenditure": p => p.operationalCosts.loadingAndHandlingInr = -1,
    "missing shipment": p => delete p.shipment,
    "unsupported objective": p => p.objective = "max_profit",
    "unknown constraint": p => p.constraints.hardConstraints.ignoreCapacity = true,
    "unsupported selection": p => p.constraints.hardConstraints.vehicleSelectionMode = "any",
    "negative demand": p => p.demand.forecastLaneDemandKg = -1,
    "inconsistent weight": p => p.demand.confirmedCargoKg = 600,
    "negative revenue": p => p.shipment.freightRevenueInr = -1,
    "invalid driver state": p => p.vehicleCandidates[0].driver.availabilityStatus = "ready",
    "zero capacity": p => p.vehicleCandidates[0].payloadCapacityKg = 0,
    "zero mileage": p => p.vehicleCandidates[0].effectiveMileageKmPerLitre = 0,
    "zero mileage override": p => p.operationalCosts.mileageOverrideKmPerLitre = 0,
    "invalid date": p => p.shipment.deliveryDeadlineIso = "2030-02-30T12:00:00Z",
    "reversed deadline": p => p.constraints.hardConstraints.latestDeliveryDeadlineIso = "2029-01-01T00:00:00Z",
    "unknown toll with amount": p => p.operationalCosts.tollCost.amountInr = 0,
    "specified toll without amount": p => p.operationalCosts.tollCost.status = "specified",
  })) {
    it("rejects " + label, async () => {
      const request = syntheticRequest();
      edit(request);
      const { status, data } = await post(server, "evaluate", request);
      assert.equal(status, 400);
      assert.equal(data.code, "INVALID_REQUEST");
      assert.ok(data.issues.length);
    });
  }

  it("handles malformed JSON on reevaluation", async () => {
    const { status, data } = await post(server, "reevaluate", "{");
    assert.equal(status, 400);
    assert.equal(data.code, "INVALID_JSON");
  });

  it("does not infer feasibility from client flags or an empty fleet", async () => {
    const request = syntheticRequest();
    request.vehicleCandidates[0].driver.availabilityStatus = "unavailable";
    for (const candidates of [request.vehicleCandidates, []]) {
      request.vehicleCandidates = candidates;
      const { status, data } = await post(server, "evaluate", request);
      assert.equal(status, 200);
      assert.equal(data.status, "insufficient_data");
      assert.equal(data.recommendedStrategy, null);
    }
  });

  it("preserves toll states at the service boundary and hides internal errors", async (t) => {
    const seen = [];
    const injected = await serve({ optimizationService: {
      evaluate(request) {
        seen.push(request.operationalCosts.tollCost);
        return { status: "no_feasible_plan" };
      },
      async reevaluate() { throw new Error("private details"); },
    } });
    t.after(() => injected.close());
    const request = syntheticRequest();
    for (const toll of [
      { status: "unknown", amountInr: null },
      { status: "pending_route_evaluation", amountInr: null },
      { status: "specified", amountInr: 0 },
    ]) {
      request.operationalCosts.tollCost = toll;
      const response = await post(injected, "evaluate", request);
      assert.equal(response.status, 200);
      assert.equal(response.data.status, "no_feasible_plan");
      assert.deepEqual(seen.at(-1), toll);
    }
    const error = await post(injected, "reevaluate", request);
    assert.equal(error.status, 500);
    assert.equal(error.data.code, "INTERNAL_ERROR");
    assert.doesNotMatch(JSON.stringify(error.data), /private details/);
  });
});
