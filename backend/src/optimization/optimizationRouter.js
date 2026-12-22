const express = require("express");
const { PlanningRequestSchema } = require("./schemas");
const { invalidRequest, internalError } = require("../shared/errors");

function createOptimizationRouter(service) {
  const router = express.Router();

  for (const operation of ["evaluate", "reevaluate"]) {
    router.post("/" + operation, async (req, res) => {
      const result = PlanningRequestSchema.safeParse(req.body);
      if (!result.success) return invalidRequest(res, result.error.issues);
      return res.json(await service[operation](result.data));
    });
  }

  router.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    return internalError(res);
  });

  return router;
}

module.exports = { createOptimizationRouter };
