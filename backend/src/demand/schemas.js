const { z } = require("zod");

const name = z.string().trim().min(1).max(150);
const kg = z.number().min(0).max(1e9);
const date = z.iso.date().refine(s => s >= "1900-01-01");
const lane = { originHub: name, destinationHub: name, cargoCategory: name };
const observation = z.strictObject({
  ...lane, date, actualDemandKg: kg, source: name, isSynthetic: z.boolean(),
});
const query = z.strictObject({ ...lane, predictionDate: date });
const forecast = query.extend({
  confirmedCargoKg: kg.optional(),
  availableLeasedCapacityKg: kg.optional(),
  securedSpotCapacityKg: kg.optional(),
});
const laneKey = r => JSON.stringify([r.originHub, r.destinationHub, r.cargoCategory]);

module.exports = { observation, query, forecast, laneKey };
