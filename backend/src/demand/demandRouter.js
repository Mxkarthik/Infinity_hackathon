const express = require("express");
const { query, forecast } = require("./schemas");

function createDemandRouter(service) {
  const router = express.Router();
  router.use((_req,res,next) => {
    res.set("Cache-Control","no-store");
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
  router.post("/forecast", (req,res) => respond(forecast,req.body,service.forecast,res));
  router.get("/model/metrics", (req,res) => respond(query,req.query,service.metrics,res));
  router.use((_err,_req,res,_next) => res.status(500).json({status:"error",code:"DEMAND_ERROR"}));
  return router;
}

module.exports = { createDemandRouter };
