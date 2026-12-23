const fs = require("node:fs");
const path = require("node:path");
const express = require("express");
const cors = require("cors");
const { createSarvamClient } = require("./voice/sarvamClient");
const { createNluService } = require("./voice/nluService");
const { createSessionStore } = require("./voice/sessionStore");
const { createIdempotencyStore } = require("./voice/idempotencyStore");
const { resolveRoutingEngine } = require("./voice/routingAdapter");
const { createVoiceOrchestrator } = require("./voice/orchestrator");
const { createVoiceRouter } = require("./voice/voiceRouter");
const { createPricingRouter } = require("./pricing/pricingRouter");
const { createOptimizationRouter } = require("./optimization/optimizationRouter");
const { createOptimizationService } = require("./optimization/optimizationService");

const { createDemandService } = require("./demand/demandService");
const { createDemandRouter } = require("./demand/demandRouter");

const { createStrategyService } = require("./strategy/strategyService");
const { createStrategyRouter } = require("./strategy/strategyRouter");

const { createVoiceOptimizationRouter } = require("./integration/voiceOptimization/voiceOptimizationRouter");

function parseAllowedOrigins() {
  const raw = process.env.ALLOWED_ORIGINS;
  if (!raw || !raw.trim()) return process.env.NODE_ENV === "production" ? [] : true;
  return raw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function createApp(deps = {}) {
  const app = express();

  app.use(cors({ origin: parseAllowedOrigins() }));
  app.use(express.json({ limit: "1mb" }));

  const optimizationService = deps.optimizationService || createOptimizationService({
    routingService: deps.routingService,
    resolveQuotation: deps.resolveQuotation,
    tollService: deps.tollService,
    financialService: deps.financialService,
    fleetEvidence: deps.fleetEvidence,
    searchLimits: deps.searchLimits,
    now: deps.now,
  });
  app.use("/api/v1/optimization", createOptimizationRouter(
    optimizationService, deps.strategyDemoToken, deps.strategyProxyToken,
  ));

  const strategies = createStrategyService({
    optimization: optimizationService,
    repository: deps.strategyRepository,
    resolveFleetEvidence: deps.resolveFleetEvidence ?? (deps.fleetEvidence ? () => deps.fleetEvidence : undefined),
    now: deps.now,
  });

  const demand = deps.demandService || createDemandService({ records: deps.demandRecords, now: deps.now });
  const syntheticDemandRecords = deps.syntheticDemandRecords || JSON.parse(
    fs.readFileSync(path.join(__dirname, "../data/demand/synthetic-v1.json"), "utf8"),
  );
  const demoDemand = deps.demoDemandService || createDemandService({ records: syntheticDemandRecords, now: deps.now });
  app.use("/api/v1/demand", createDemandRouter(
    demand, demoDemand, deps.strategyDemoToken, deps.strategyProxyToken,
  ));

  const sessionStore = deps.sessionStore || createSessionStore();
  const idempotencyStore = deps.idempotencyStore || createIdempotencyStore();
  const sarvamClient = deps.sarvamClient || createSarvamClient();
  const nluService = deps.nluService || createNluService();
  const routingEngine = resolveRoutingEngine(deps.routingEngine);
  const orchestrator =
    deps.orchestrator ||
    createVoiceOrchestrator({
      sessionStore,
      sarvamClient,
      nluService,
      routingEngine,
      logger: deps.logger || console,
    });

  const strategyVoice = createVoiceOptimizationRouter({
    strategies, demand, sarvamClient, finalizeResponse: orchestrator.finalizeResponse,
    interpreter: deps.strategyInterpreter, now: deps.now, pendingTtlMs: deps.strategyPendingTtlMs,
  });
  app.use("/api/v1/strategies", createStrategyRouter(
    strategies, deps.strategyDemoToken, strategyVoice, deps.strategyProxyToken,
  ));

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use(
    "/api/voice",
    createVoiceRouter({
      orchestrator,
      sessionStore,
      nluService,
      routingEngine,
      idempotencyStore,
      sarvamClient,
    })
  );

  app.use(
    "/api/pricing",
    createPricingRouter({
      fetchOsrmRoadRoute: deps.fetchOsrmRoadRoute,
    })
  );

  // Strictly gated temporary Voice Lab UI (ENABLE_VOICE_MOCK must equal exact string "true").
  // Removing the voice-mock folder never breaks backend startup.
  const voiceMockEnabled = process.env.ENABLE_VOICE_MOCK === "true";
  const voiceMockDir = path.resolve(__dirname, "../../voice-mock");
  if (voiceMockEnabled && fs.existsSync(voiceMockDir)) {
    app.get("/voice-mock", (req, res, next) => {
      if (req.originalUrl === "/voice-mock") {
        return res.redirect(302, "/voice-mock/");
      }
      return next();
    });
    app.use(
      "/voice-mock",
      express.static(voiceMockDir, {
        dotfiles: "ignore",
        index: "index.html",
      })
    );
    app.use("/voice-mock", (_req, res) => {
      res.status(404).json({
        status: "error",
        code: "NOT_FOUND",
        message: "Voice Lab asset not found.",
      });
    });
  } else {
    app.use("/voice-mock", (_req, res) => {
      res.status(404).json({
        status: "error",
        code: "VOICE_MOCK_DISABLED",
        message: "Voice Lab mock frontend is disabled.",
      });
    });
  }

  // Return structured JSON instead of Express HTML stack traces on malformed JSON bodies
  app.use((err, _req, res, _next) => {
    if (err && err.type === "entity.parse.failed") {
      return res.status(400).json({
        status: "error",
        code: "INVALID_JSON",
        message: "Request body contains malformed JSON.",
      });
    }
    if (err && err.type === "entity.too.large") {
      return res.status(413).json({
        status: "error",
        code: "PAYLOAD_TOO_LARGE",
        message: "JSON request body exceeds the 1 MB limit.",
      });
    }
    return res.status(err?.status || 500).json({
      status: "error",
      code: err?.code || "INTERNAL_ERROR",
      message: err?.message || "Unexpected server error.",
    });
  });

  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 4000);
  const host = process.env.HOST || "0.0.0.0";
  const app = createApp();
  app.listen(port, host, () => {
    console.log(`[voice-agent] Server listening on http://${host === "0.0.0.0" ? "localhost" : host}:${port}`);
  });
}

module.exports = {
  createApp,
};
