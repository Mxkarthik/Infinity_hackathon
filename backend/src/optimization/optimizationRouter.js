const express = require("express");
const { z } = require("zod");
const { MAX_SHIPMENTS, MAX_VEHICLES } = require("./assignmentSolver");
const { PlanningRequestSchema } = require("./schemas");
const { PreviewSchema } = require("../routing/schemas");
const { ProviderError } = require("../routing/tomtomClient");
const { invalidRequest, internalError } = require("../shared/errors");

const Single = PlanningRequestSchema.refine(p => p.vehicleCandidates.length <= MAX_VEHICLES &&
  new Set(p.vehicleCandidates.map(v => v.vehicleId)).size === p.vehicleCandidates.length,
  { path: ["vehicleCandidates"], message: "Use at most ten distinct vehicles per shipment." });
const Batch = z.strictObject({ requests: z.array(Single).min(1).max(MAX_SHIPMENTS) })
  .refine(({ requests }) => new Set(requests.map(r => r.shipment.shipmentId)).size === requests.length,
    "Duplicate shipment ID");

function createOptimizationRouter(service) {
  const router = express.Router();

  router.post("/routes/preview", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const result = PreviewSchema.safeParse(req.body);
    if (!result.success) return invalidRequest(res, result.error.issues);
    return res.json(await service.preview(result.data));
  });

  for (const operation of ["evaluate", "reevaluate", "allocate"]) {
    router.post("/" + operation, async (req, res) => {
      res.set("Cache-Control", "no-store");
      const result = (operation === "allocate" ? Batch : Single).safeParse(req.body);
      if (!result.success) return invalidRequest(res, result.error.issues);
      return res.json(await service[operation](result.data));
    });
  }

  router.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof ProviderError) {
      if (err.retryAfter) res.set("Retry-After", err.retryAfter);
      return res.status(err.status).json({ status: "error", code: err.code, message: "Route preview unavailable." });
    }
    return internalError(res);
  });

  return router;
}

module.exports = { createOptimizationRouter };
