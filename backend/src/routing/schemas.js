const { z } = require("zod");
const { PlanningRequestSchema } = require("../optimization/schemas");
const { TollOptions } = require("../tolls/schemas");

const point = z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) });
const time = z.iso.datetime({ offset: true });
const dimension = z.number().min(0.01).max(100);
const truckProfile = z.strictObject({
  heightMetres: dimension.optional(),
  widthMetres: dimension.optional(),
  lengthMetres: dimension.optional(),
  grossVehicleWeightKg: z.int().positive().optional(),
  axleCount: z.int().positive().optional(),
  axleWeightKg: z.int().positive().optional(),
}).refine(p => !p.axleWeightKg || !p.grossVehicleWeightKg || p.axleWeightKg <= p.grossVehicleWeightKg,
  "Axle weight exceeds gross weight");

// Only previews may omit coordinates. Resolve before entering finance.
const shipment = PlanningRequestSchema.shape.shipment;
const previewPlan = PlanningRequestSchema.safeExtend({
  shipment: shipment.safeExtend({
    originCoordinates: shipment.shape.originCoordinates.optional(),
    destinationCoordinates: shipment.shape.destinationCoordinates.optional(),
  }),
});
const PreviewSchema = z.strictObject({
  request: previewPlan,
  vehicles: z.array(z.strictObject({
    vehicleId: z.string().trim().min(1),
    truckProfile: truckProfile.default({}),
    toll: TollOptions.optional(),
    paidDutyMinutes: z.number().nonnegative().nullable().default(null),
  })).min(1).max(20),
}).superRefine(({ request, vehicles }, ctx) => {
  const selected = new Set();
  for (const [i, v] of vehicles.entries()) {
    const matches = request.vehicleCandidates.filter(c => c.vehicleId === v.vehicleId);
    if (matches.length !== 1 || selected.has(v.vehicleId)) {
      ctx.addIssue({ code: "custom", path: ["vehicles", i], message: "Select each unique planning vehicle once" });
    }
    selected.add(v.vehicleId);
  }
});

const ProviderSchema = z.object({
  routes: z.array(z.object({
    summary: z.object({
      lengthInMeters: z.int().positive(),
      travelTimeInSeconds: z.int().positive(),
      trafficDelayInSeconds: z.int().nonnegative().nullish(),
      departureTime: time, arrivalTime: time,
    }),
    legs: z.array(z.object({ points: z.array(point).min(2) })).min(1),
    sections: z.array(z.object({
      sectionType: z.string(), travelMode: z.string().optional(),
      effectiveSpeedInKmh: z.number().nonnegative().nullish().catch(undefined),
      delayInSeconds: z.number().nonnegative().nullish().catch(undefined),
      startPointIndex: z.int().nonnegative().optional(), endPointIndex: z.int().nonnegative().optional(),
    })).default([]),
  })).max(3),
});
const GeocodeSchema = z.object({
  results: z.array(z.object({ position: z.object({ lat: point.shape.latitude, lon: point.shape.longitude }) })),
});

module.exports = { PreviewSchema, ProviderSchema, GeocodeSchema };
