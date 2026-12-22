const { createOptimizationService } = require("../optimization/optimizationService");
const { FleetRecord } = require("../optimization/candidateBuilder");

// Adapted from test/fixtures/strategy.js. This private replay namespace has no
// TomTom geometry, official tariff, operational clearance or dispatch authority.
const label = "Synthetic FR-001 replay v1";
const routeId = "synthetic:fr001:v1";
const start = "2030-01-01T02:30:00Z";
const now = () => Date.parse(start);
const evidence = FleetRecord.parse({
  shipmentId: "FR-001", origin: "Anakapalli", destination: "Visakhapatnam", confirmedCargoKg: 8000,
  source: label, isSynthetic: true, verifiedAtIso: start, validUntilIso: "2030-01-02T00:00:00Z",
  availabilityStatus: "available", compatibleCategories: ["10t HCV (min 8,000 kg capacity)"],
  approvedRouteIds: [routeId], paidDutyMinutes: 150,
  truckProfile: { heightMetres: 3, widthMetres: 2, lengthMetres: 8, grossVehicleWeightKg: 14000, axleCount: 3 },
  vehicle: {
    vehicleId: "LT-001", ownershipType: "leased", vehicleType: "10t HCV (Enclosed)",
    payloadCapacityKg: 10000, fuelType: "diesel", effectiveMileageKmPerLitre: 5,
    currentHub: "Anakapalli", coordinates: { latitude: 17.6889, longitude: 83.0068 },
    eligibilityStatus: "eligible", requiresRepositioning: false, isPinned: false, spotQuotation: null,
    driver: { driverId: "DR-001", providerType: "owner_provided", availabilityStatus: "available",
      remainingPermittedDutyMinutes: 480 },
  },
});

const replay = createOptimizationService({
  now,
  routingService: { getRoutes({request, vehicles}) {
    const routes = [{
      routeId, routeGeometry: null, provider: "synthetic_replay", routeWarnings: ["SYNTHETIC_NO_DISPATCH"],
      truckProfileCompleteness: "complete", distanceKm: 100, travelDurationMinutes: 120,
      departureTimeIso: start, retrievedAtIso: start, trafficDataStatus: "predicted",
      trafficExpiresAtIso: "2030-01-01T02:35:00Z",
    }];
    return {plan: request, evaluatedAtIso: start, groups: vehicles.map(v => ({...v, routes}))};
  }},
  tollService: { evaluate() {
    return {routeId, source: "synthetic_replay", currency: "INR", retrievedAtIso: start,
      status: "estimated", totalTollInr: 250, complete: true, warnings: ["SYNTHETIC_TEST_AMOUNT"]};
  }},
});

async function evaluateReplay(request, enabled) {
  const s = request.shipment;
  const matches = enabled && request.dataMode === "mock" && request.metadata.isSyntheticData && s.isSynthetic &&
    s.shipmentId === evidence.shipmentId && s.origin === evidence.origin && s.destination === evidence.destination &&
    s.originCoordinates.latitude === 17.6952 && s.originCoordinates.longitude === 83.0012 &&
    s.destinationCoordinates.latitude === 17.6894 && s.destinationCoordinates.longitude === 83.2155 &&
    s.confirmedCargoKg === evidence.confirmedCargoKg && s.cargoCategory === "Industrial goods" &&
    Date.parse(s.pickupWindowStartIso) === now() && Date.parse(request.constraints.hardConstraints.earliestDepartureIso) === now();
  const result = await replay.evaluateWithFleet(request, matches ? [evidence] : []);
  result.metadata = {...result.metadata, evaluationMode:"controlled_demo", sourceLabel:label, isSyntheticFinancialFixture:true};
  result.warnings.push({id:"replay", severity:"warning", message:"Synthetic test data only. No live routing or dispatch."});
  if (!matches) result.statusMessage = "Replay disabled or outside the synthetic FR-001 scenario.";
  return {result, available:matches};
}

module.exports = { label, evaluateReplay };
