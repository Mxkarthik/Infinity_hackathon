const express = require("express");
const { query, forecast } = require("./schemas");
const { authorizeStrategyRequest } = require("../shared/strategyAccess");
const { createRequestBudget } = require("../shared/requestBudget");

function createDemandRouter(
  service,
  demoService = service,
  token = process.env.STRATEGY_DEMO_TOKEN,
  proxyToken = process.env.STRATEGY_PROXY_TOKEN,
) {
  const router = express.Router();
  const guestBudget = createRequestBudget();
  router.use((_req,res,next) => {
    res.set("Cache-Control","no-store");
    next();
  });
  router.use((req, res, next) => {
    const access = authorizeStrategyRequest(req, { demoToken: token, proxyToken });
    if (!access.ok) return res.status(access.status).json({ code: access.code });
    if (access.isGuest) {
      const budget = guestBudget.consume(access.owner, 30, 60_000);
      if (!budget.allowed) {
        res.set("Retry-After", String(budget.retryAfterSeconds));
        return res.status(429).json({ code: "GUEST_REQUEST_BUDGET_EXCEEDED" });
      }
    }
    req.demandService = access.isGuest ? demoService : service;
    next();
  });
  function respond(schema, value, method, res) {
    const parsed = schema.safeParse(value);
    if (!parsed.success) return res.status(400).json({
      status: "error", code: "INVALID_DEMAND_REQUEST",
      issues: parsed.error.issues.map(({path,message}) => ({path,message})),
    });
    return res.json(method(parsed.data));
  }
  router.post("/forecast", (req,res) => respond(forecast,req.body,req.demandService.forecast,res));
  router.get("/model/metrics", (req,res) => respond(query,req.query,req.demandService.metrics,res));
  router.use((_err,_req,res,_next) => res.status(500).json({status:"error",code:"DEMAND_ERROR"}));
  return router;
}

module.exports = { createDemandRouter };
