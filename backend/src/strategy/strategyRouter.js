const express = require("express");
const { createHash, timingSafeEqual } = require("node:crypto");
const { ZodError } = require("zod");
const { StrategyError } = require("./strategyRepository");

const digest = value => createHash("sha256").update(value).digest();

function createStrategyRouter(service, token = process.env.STRATEGY_DEMO_TOKEN, voiceRouter) {
  const router = express.Router();
  // One controlled local owner. Never trust forwarded addresses or a body owner ID.
  router.use((req,res,next) => {
    res.set("Cache-Control","no-store");
    if (!token || token.length < 32 || !["127.0.0.1","::1","::ffff:127.0.0.1"].includes(req.socket.remoteAddress)) {
      return res.status(403).json({code:"LOCAL_DEMO_ONLY"});
    }
    if (!timingSafeEqual(digest(req.get("Authorization") || ""), digest("Bearer " + token))) {
      return res.status(401).json({code:"DEMO_ACCESS_REQUIRED"});
    }
    res.locals.owner = digest(token).toString("hex");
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

module.exports = { createStrategyRouter };
