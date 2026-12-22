const { z } = require("zod");

const text = z.string().trim().min(1);
const nonnegative = z.number().nonnegative();
const positive = z.number().positive();
const timestamp = z.iso.datetime({ offset: true });
const coordinates = z.strictObject({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

const shipment = z.strictObject({
  shipmentId: text,
  sourceMode: z.enum(["existing_freight", "manual"]),
  origin: text,
  destination: text,
  originCoordinates: coordinates,
  destinationCoordinates: coordinates,
  cargoCategory: text,
  confirmedCargoKg: positive,
  freightRevenueInr: nonnegative,
  requiredVehicleCategory: text,
  pickupWindowStartIso: timestamp,
  deliveryDeadlineIso: timestamp,
  loadingUnloadingMinutes: nonnegative,
  notes: z.string(),
  isSynthetic: z.boolean(),
}).refine((s) => Date.parse(s.deliveryDeadlineIso) > Date.parse(s.pickupWindowStartIso), {
  path: ["deliveryDeadlineIso"], message: "Delivery must follow pickup.",
});

const demand = z.strictObject({
  confirmedCargoKg: positive,
  forecastLaneDemandKg: nonnegative,
  unconfirmedForecastRemainderKg: nonnegative,
  scope: z.literal("lane_specific"),
  isSynthetic: z.boolean(),
  disclaimer: z.string(),
});

const vehicle = z.strictObject({
  vehicleId: text,
  ownershipType: z.enum(["leased", "spot"]),
  vehicleType: text,
  payloadCapacityKg: positive,
  fuelType: z.enum(["diesel", "petrol", "not_applicable"]),
  effectiveMileageKmPerLitre: positive.nullable(),
  currentHub: text,
  coordinates,
  // Client assessments are descriptive only. They cannot authorize an assignment.
  eligibilityStatus: z.enum(["eligible", "pending_verification", "ineligible"]),
  requiresRepositioning: z.boolean(),
  driver: z.strictObject({
    driverId: text.nullable(),
    providerType: z.enum(["owner_provided", "vendor_provided"]).nullable(),
    availabilityStatus: z.enum(["available", "on_trip", "unconfirmed", "standby", "unavailable"]).nullable(),
    remainingPermittedDutyMinutes: nonnegative.nullable(),
  }),
  spotQuotation: z.strictObject({
    quotationId: text,
    amountInr: nonnegative,
    validUntilIso: timestamp,
    includedExpenses: z.array(text),
    excludedExpenses: z.array(text),
  }).nullable(),
  isPinned: z.boolean(),
});

function expense(...unpricedStates) {
  return z.discriminatedUnion("status", [
    z.strictObject({ status: z.literal("specified"), amountInr: nonnegative }),
    z.strictObject({ status: z.enum(unpricedStates), amountInr: z.null() }),
  ]);
}

const operationalCosts = z.strictObject({
  dieselPriceInrPerLitre: nonnegative.nullable(),
  petrolPriceInrPerLitre: nonnegative.nullable(),
  mileageOverrideKmPerLitre: positive.nullable(),
  driverVariableCostInrPerHour: nonnegative.nullable(),
  loadingAndHandlingInr: nonnegative.nullable(),
  tollCost: expense("pending_route_evaluation", "unknown"),
  maintenanceCost: expense("unknown"),
  fixedLeaseCost: expense("tracked_separately"),
  isFuelPriceIllustrative: z.boolean(),
});

const hardConstraints = z.strictObject({
  earliestDepartureIso: timestamp,
  deliveryAllowanceMinutes: positive,
  latestDeliveryDeadlineIso: timestamp,
  requiredVehicleCategory: text,
  minPayloadKg: nonnegative,
  requireAvailableDriver: z.boolean(),
  requireAvailableVehicle: z.boolean(),
  vehicleSelectionMode: z.enum(["automatic", "leased_only", "spot_only"]),
  pinnedVehicleId: text.nullable(),
  loadingUnloadingMinutes: nonnegative,
}).refine((c) => Date.parse(c.latestDeliveryDeadlineIso) > Date.parse(c.earliestDepartureIso), {
  path: ["latestDeliveryDeadlineIso"], message: "Deadline must follow departure.",
});

const PlanningRequestSchema = z.strictObject({
  requestId: text,
  schemaVersion: text,
  dataMode: z.enum(["mock", "api"]),
  shipment,
  demand,
  vehicleCandidates: z.array(vehicle),
  operationalCosts,
  constraints: z.strictObject({
    hardConstraints,
    preferences: z.strictObject({
      maxBudgetInr: nonnegative.nullable(),
      allowTollRoads: z.boolean(),
    }),
  }),
  objective: z.literal("minimize_incremental_cost"),
  metadata: z.strictObject({
    createdAtIso: timestamp,
    planningMode: z.literal("estimated").optional(),
    source: z.enum(["manual", "voice_confirmed"]),
    dataSourceLabel: text,
    isSyntheticData: z.boolean(),
    phase: z.literal("phase_03_prepared"),
    units: z.strictObject({
      weight: z.literal("kg"),
      distance: z.literal("km"),
      duration: z.literal("minutes"),
      fuelPrice: z.literal("INR/litre"),
      currency: z.literal("INR"),
      timestamps: z.literal("ISO-8601"),
    }),
  }),
}).refine((p) => p.shipment.confirmedCargoKg === p.demand.confirmedCargoKg, {
  path: ["demand", "confirmedCargoKg"], message: "Confirmed demand must match shipment weight.",
});

const { MAX_VEHICLES } = require("./assignmentSolver");
const Single = PlanningRequestSchema.refine(p => p.vehicleCandidates.length <= MAX_VEHICLES &&
  new Set(p.vehicleCandidates.map(v => v.vehicleId)).size === p.vehicleCandidates.length,
  { path: ["vehicleCandidates"], message: "Use at most ten distinct vehicles per shipment." });

module.exports = { PlanningRequestSchema, Single };
