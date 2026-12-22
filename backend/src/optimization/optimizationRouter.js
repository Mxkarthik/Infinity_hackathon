const express = require("express");
const { PlanningRequestSchema } = require("./schemas");
const { PreviewSchema } = require("../routing/schemas");
const { ProviderError } = require("../routing/tomtomClient");
const { invalidRequest, internalError } = require("../shared/errors");

function createOptimizationRouter(service) {
  const router = express.Router();

  router.post("/routes/preview", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const result = PreviewSchema.safeParse(req.body);
    if (!result.success) return invalidRequest(res, result.error.issues);
    return res.json(await service.preview(result.data));
  });

  for (const operation of ["evaluate", "reevaluate"]) {
    router.post("/" + operation, async (req, res) => {
      const result = PlanningRequestSchema.safeParse(req.body);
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
