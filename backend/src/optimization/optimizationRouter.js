const express = require("express");
const { createHash, timingSafeEqual } = require("node:crypto");
const { z } = require("zod");
const { MAX_SHIPMENTS } = require("./assignmentSolver");
const { Single } = require("./schemas");
const { PreviewSchema } = require("../routing/schemas");
const { ProviderError } = require("../routing/tomtomClient");
const { invalidRequest, internalError } = require("../shared/errors");

const Batch = z.strictObject({ requests: z.array(Single).min(1).max(MAX_SHIPMENTS) })
  .refine(({ requests }) => new Set(requests.map(r => r.shipment.shipmentId)).size === requests.length,
    "Duplicate shipment ID");

function createOptimizationRouter(service, token = process.env.STRATEGY_DEMO_TOKEN) {
  const router = express.Router();

  const point = z.strictObject({latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180)});
  router.post("/routes/live", async (req,res) => {
    res.set("Cache-Control", "no-store");
    const parsed = z.strictObject({origin:point,destination:point}).refine(({origin,destination}) =>
      origin.latitude !== destination.latitude || origin.longitude !== destination.longitude).safeParse(req.body);
    if (!parsed.success) return invalidRequest(res,parsed.error.issues);
    // Local map preview only, with credentials retained on the server.
    if (!["127.0.0.1","::1","::ffff:127.0.0.1"].includes(req.socket.remoteAddress)) return res.status(403).json({code:"LOCAL_ONLY"});
    const digest = value => createHash("sha256").update(value).digest();
    if (!token || token.length < 32 || !timingSafeEqual(digest(req.get("Authorization") || ""),digest("Bearer " + token))) return res.status(401).json({code:"DEMO_ACCESS_REQUIRED"});
    return res.json({routes:await service.previewLive(parsed.data)});
  });

  router.post("/routes/traffic", async (req,res)=>{
    res.set("Cache-Control","no-store");
    if (!["127.0.0.1","::1","::ffff:127.0.0.1"].includes(req.socket.remoteAddress)) return res.status(403).json({code:"LOCAL_ONLY"});
    const digest=value=>createHash("sha256").update(value).digest();
    if(!token||token.length<32||!timingSafeEqual(digest(req.get("Authorization")||""),digest("Bearer "+token)))return res.status(401).json({code:"DEMO_ACCESS_REQUIRED"});
    const parsed=z.strictObject({routeId:z.string().regex(/^tt-[a-f0-9]{64}$/)}).safeParse(req.body);
    if(!parsed.success)return invalidRequest(res,parsed.error.issues);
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
