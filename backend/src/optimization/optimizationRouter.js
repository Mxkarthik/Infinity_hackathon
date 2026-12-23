const express = require("express");
const { z } = require("zod");
const { MAX_SHIPMENTS } = require("./assignmentSolver");
const { Single } = require("./schemas");
const { PreviewSchema } = require("../routing/schemas");
const { ProviderError } = require("../routing/tomtomClient");
const { invalidRequest, internalError } = require("../shared/errors");
const { authorizeStrategyRequest } = require("../shared/strategyAccess");
const { createRequestBudget } = require("../shared/requestBudget");

const Batch = z.strictObject({ requests: z.array(Single).min(1).max(MAX_SHIPMENTS) })
  .refine(({ requests }) => new Set(requests.map(r => r.shipment.shipmentId)).size === requests.length,
    "Duplicate shipment ID");

function createOptimizationRouter(
  service,
  token = process.env.STRATEGY_DEMO_TOKEN,
  proxyToken = process.env.STRATEGY_PROXY_TOKEN,
) {
  const router = express.Router();
  const guestBudget = createRequestBudget();

  function enforceGuestBudget(access, scope, limit, res) {
    if (!access.isGuest) return true;
    const result = guestBudget.consume(`${access.owner}:${scope}`, limit, 60_000);
    if (result.allowed) return true;
    res.set("Retry-After", String(result.retryAfterSeconds));
    res.status(429).json({ code: "GUEST_PROVIDER_BUDGET_EXCEEDED" });
    return false;
  }

  const point = z.strictObject({latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180)});
  router.post("/routes/live", async (req,res) => {
    res.set("Cache-Control", "no-store");
    const parsed = z.strictObject({origin:point,destination:point}).refine(({origin,destination}) =>
      origin.latitude !== destination.latitude || origin.longitude !== destination.longitude).safeParse(req.body);
    if (!parsed.success) return invalidRequest(res,parsed.error.issues);
    const access = authorizeStrategyRequest(req, { demoToken: token, proxyToken });
    if (!access.ok) return res.status(access.status).json({code:access.code});
    if (!enforceGuestBudget(access, "tomtom-route", 8, res)) return;
    return res.json({routes:await service.previewLive(parsed.data)});
  });

  router.post("/routes/traffic", async (req,res)=>{
    res.set("Cache-Control","no-store");
    const parsed=z.strictObject({routeId:z.string().regex(/^tt-[a-f0-9]{64}$/)}).safeParse(req.body);
    if(!parsed.success)return invalidRequest(res,parsed.error.issues);
    const access = authorizeStrategyRequest(req, { demoToken: token, proxyToken });
    if (!access.ok) return res.status(access.status).json({code:access.code});
    if (!enforceGuestBudget(access, "tomtom-traffic", 24, res)) return;
    return res.json(await service.refreshTraffic(parsed.data.routeId));
  });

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
