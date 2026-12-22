const { z } = require("zod");
const { Single } = require("../optimization/schemas");
const { ManualToll } = require("../tolls/schemas");

const hard = Single.shape.constraints.shape.hardConstraints.shape;
const amount = z.number().nonnegative().max(1e10);
const changes = z.strictObject({
  dieselPriceInrPerLitre: amount.optional(),
  petrolPriceInrPerLitre: amount.optional(),
  freightRevenueInr: amount.optional(),
  latestDeliveryDeadlineIso: hard.latestDeliveryDeadlineIso.optional(),
  deliveryDeadlineIso: hard.latestDeliveryDeadlineIso.optional(),
  deliveryAllowanceMinutes: hard.deliveryAllowanceMinutes.optional(),
  confirmedCargoKg: z.number().positive().max(1e9).optional(),
  vehicleSelectionMode: hard.vehicleSelectionMode.optional(),
  pinnedVehicleId: hard.pinnedVehicleId.optional(),
  allowTollRoads: z.boolean().optional(),
  ownerToll: ManualToll.extend({ vehicleId: z.string().trim().min(1) }).optional(),
  refreshEvidence: z.literal(true).optional(),
}).refine(value => Object.keys(value).length > 0, "Supply a change or request an evidence refresh");

const revision = z.strictObject({
  expectedRevision: z.int().positive(),
  changes,
  reason: z.string().trim().min(1).max(500),
});
const key = z.string().regex(/^[A-Za-z0-9._:-]{1,128}$/);
module.exports = { initial: Single, revision, key };
