const express = require("express");
const { ZodError } = require("zod");
const { StrategyError } = require("./strategyRepository");
const { authorizeStrategyRequest } = require("../shared/strategyAccess");
const { createRequestBudget } = require("../shared/requestBudget");

function isSyntheticEstimate(body) {
  return body?.dataMode === "mock" &&
    body.shipment?.sourceMode === "existing_freight" &&
    body.shipment?.isSynthetic === true &&
    body.demand?.isSynthetic === true &&
    body.metadata?.isSyntheticData === true &&
    body.metadata?.planningMode === "estimated" &&
    Array.isArray(body.vehicleCandidates) &&
    body.vehicleCandidates.length > 0;
}

function createStrategyRouter(
  service,
  token = process.env.STRATEGY_DEMO_TOKEN,
  voiceRouter,
  proxyToken = process.env.STRATEGY_PROXY_TOKEN,
) {
  const router = express.Router();
  const guestBudget = createRequestBudget();
  router.use((req,res,next) => {
    res.set("Cache-Control","no-store");
    const access = authorizeStrategyRequest(req, { demoToken: token, proxyToken });
    if (!access.ok) return res.status(access.status).json({code:access.code});
    res.locals.owner = access.owner;
    res.locals.isGuest = access.isGuest === true;
    if (res.locals.isGuest && req.method === "POST") {
      const path = req.path;
      const scope = path.includes("/voice/") ? "voice" :
        path.endsWith("/reevaluate") ? "reevaluate" : "simulation";
      const limit = scope === "voice" ? 20 : 10;
      const result = guestBudget.consume(`${access.owner}:${scope}`, limit, 60_000);
      if (!result.allowed) {
        res.set("Retry-After", String(result.retryAfterSeconds));
        return res.status(429).json({code:"GUEST_REQUEST_BUDGET_EXCEEDED"});
      }
      if (path === "/" && !isSyntheticEstimate(req.body)) {
        return res.status(403).json({code:"GUEST_SYNTHETIC_PLANNING_ONLY"});
      }
    }
    next();
  });
  if (voiceRouter) router.use("/:id/voice", voiceRouter);
  router.post("/", async (req,res) => res.status(201).json(
    await service.create(res.locals.owner,req.get("Idempotency-Key"),req.body)));
  router.get("/:id", async (req,res) => res.json(await service.latest(res.locals.owner,req.params.id)));
  router.get("/:id/revisions", async (req,res) => res.json({
    revisions: await service.revisions(res.locals.owner,req.params.id),
  }));
  router.post("/:id/reevaluate", async (req,res) => res.json(
    await service.reevaluate(res.locals.owner,req.params.id,req.get("Idempotency-Key"),req.body)));
  router.use((err,req,res,next) => {
    if (err instanceof ZodError) return res.status(400).json({
      code:"INVALID_STRATEGY_REQUEST", issues: err.issues.map(({path,message}) => ({path,message})),
    });
    if (err instanceof StrategyError) return res.status(err.status).json({code:err.code});
    return res.status(500).json({code:"STRATEGY_ERROR"});
  });
  return router;
}

module.exports = { createStrategyRouter, isSyntheticEstimate };
