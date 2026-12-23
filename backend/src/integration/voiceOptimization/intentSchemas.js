const { z } = require("zod");
const { revision } = require("../../strategy/schemas");
const { TextTurnRequestSchema, AudioTurnFieldsSchema, ConfirmRequestSchema } = require("../../voice/schemas");

const context = {
  confirmationId: ConfirmRequestSchema.shape.confirmationId.optional(),
  predictionDate: z.iso.date().optional(),
};
const text = TextTurnRequestSchema.omit({tripId:true}).extend(context);
const audio = AudioTurnFieldsSchema.omit({tripId:true}).extend(context).strict();

const fields = ["dieselPriceInrPerLitre","petrolPriceInrPerLitre","freightRevenueInr",
  "confirmedCargoKg","deliveryDeadlineIso","deliveryAllowanceMinutes","vehicleSelectionMode",
  "allowTollRoads","refreshEvidence"];
const changes = z.strictObject(Object.fromEntries(fields.map(k => [k,revision.shape.changes.shape[k]])))
  .refine(c => Object.keys(c).length === 1);
const reads = ["recommendation","expenses","contribution","compare","route","alternatives",
  "uncertainty","forward_demand","return_demand","clarify","unsupported","general_conversation",
  "project_question","simulation_explanation","financial_analysis","traffic_analysis",
  "fleet_utilization","environmental_impact","return_load_forecasting"];
const intent = z.union([
  z.strictObject({intent:z.enum(reads)}),
  z.strictObject({intent:z.enum(["why_selected","why_rejected"]),vehicleId:z.string().trim().min(1).max(128).optional()}),
  z.strictObject({intent:z.literal("check_duration"),minutes:z.number().positive().max(1e6)}),
  z.strictObject({intent:z.literal("propose_strategy_change"),changes,
    reason:z.string().trim().min(1).max(300).optional()}),
]);

module.exports = { intent, fields, reads, text, audio, confirm:ConfirmRequestSchema };
