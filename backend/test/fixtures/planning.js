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
module.exports = { syntheticRequest };
