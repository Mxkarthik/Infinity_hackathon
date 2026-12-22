const { z } = require("zod");

const id = z.string().trim().min(1).max(200);
const timestamp = z.iso.datetime({ offset: true });
const amount = z.number().nonnegative().max(1e10);
const classification = z.string().regex(/^[2-9]AxlesTruck$/);
const payment = z.enum(["FASTag", "cash"]);
const binding = { routeId: id, vehicleClass: classification, paymentMethod: payment };
const manual = z.strictObject({
  ...binding, totalTollInr: amount, confirmedAtIso: timestamp, expiresAtIso: timestamp,
  ownerConfirmed: z.literal(true), evidence: id,
});
const TollOptions = z.strictObject({
  vehicleClass: classification, paymentMethod: payment,
  manual: z.array(manual).max(3).default([]),
}).refine(t => new Set(t.manual.map(m => m.routeId)).size === t.manual.length,
  "Provide at most one confirmation per route");

const officialUrl = z.url({ protocol: /^https$/, hostname: /^(?:[a-z0-9-]+\.)*nhai\.gov\.in$/i });
const validity = { validFromIso: timestamp, validUntilIso: timestamp, verifiedAtIso: timestamp, sourceUrl: officialUrl };
const Tariff = z.strictObject({
  ...validity, plazaId: id, plazaName: id, vehicleClass: classification, paymentMethod: payment,
  amountInr: amount, direction: id,
});
const Coverage = z.strictObject({
  ...binding, ...validity, direction: id, complete: z.literal(true),
  plazaIds: z.array(id).min(1), grossVehicleWeightKg: z.int().positive(),
});

module.exports = { ManualToll: manual, TollOptions, Tariff, Coverage };
