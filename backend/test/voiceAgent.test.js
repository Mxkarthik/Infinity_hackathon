const { describe, it, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../src/server");
const { NluResultSchema, TextTurnRequestSchema } = require("../src/voice/schemas");
const { createSessionStore } = require("../src/voice/sessionStore");
const { createSarvamClient, SarvamError } = require("../src/voice/sarvamClient");
const { createNluService } = require("../src/voice/nluService");
const {
  RoutingEngineError,
  createUnconfiguredRoutingEngine,
  createHttpRoutingEngine,
} = require("../src/voice/routingAdapter");
const { createVoiceOrchestrator } = require("../src/voice/orchestrator");

/**
 * Helper to build schema-valid NLU responses for isolated pipeline tests.
 * Tests validate orchestration, state, confirmation gates, grounding, and fallbacks
 * without calling paid APIs or fabricating production routing behavior.
 */
function makeNluPayload(overrides = {}) {
  return {
    intent: "EXPLAIN_ROUTE",
    mode: "read_only",
    detectedLanguage: "en-IN",
    replyLanguage: "en-IN",
    parameters: {
      mileageKmpl: null,
      previousMileageKmpl: null,
      dieselPriceInr: null,
      dieselPriceDeltaInr: null,
      maxDurationHours: null,
      origin: null,
      destination: null,
      objective: null,
    },
    missingFields: [],
    ambiguityReason: null,
    requiresConfirmation: false,
    clarificationQuestion: null,
    confidence: 0.95,
    ...overrides,
  };
}

/**
 * Test-double routing engine that records calls and returns fixture payloads.
 * Strictly used inside unit/integration tests to verify contract wiring.
 */
function createTestRoutingEngineDouble() {
  const calls = [];
  let currentRoute = {
    routeId: "R-100",
    name: "NH-44 Baseline",
    distanceKm: 560,
    durationHours: 11.5,
    fuelCostInr: 12600,
    tollCostInr: 1450,
    totalCostInr: 14050,
    expectedProfitInr: 8200,
    reasons: ["Lowest combined fuel and toll cost on current parameters"],
  };

  return {
    source: "test-double",
    calls,
    async getCurrentRoute({ tripId }) {
      calls.push({ method: "getCurrentRoute", tripId });
      return { recommendedRoute: currentRoute, reasons: currentRoute.reasons };
    },
    async simulateScenario({ tripId, params }) {
      calls.push({ method: "simulateScenario", tripId, params });
      return {
        recommendedRoute: {
          routeId: "R-SIM",
          name: params.objective === "min_cost" ? "NH-65 Economy" : "NH-44 Simulated",
          distanceKm: 580,
          durationHours: params.maxDurationHours || 12,
          fuelCostInr: 13200,
          tollCostInr: 900,
          totalCostInr: 14100,
          expectedProfitInr: 8150,
        },
        delta: { costDifferenceInr: 700, fuelDifferenceInr: 700, durationDifferenceHours: 0.5 },
        reasons: ["Computed by test double"],
      };
    },
    async recalculateRoute({ tripId, params }) {
      calls.push({ method: "recalculateRoute", tripId, params });
      currentRoute = {
        routeId: "R-200",
        name: "NH-44 Updated",
        distanceKm: 560,
        durationHours: params.maxDurationHours || 11.5,
        fuelCostInr: 14400,
        tollCostInr: 1450,
        totalCostInr: 15850,
        expectedProfitInr: 6400,
      };
      return { recommendedRoute: currentRoute, reasons: ["Updated parameters applied"] };
    },
    async revertToRoute({ tripId, targetRouteId, previousRoute }) {
      calls.push({ method: "revertToRoute", tripId, targetRouteId });
      currentRoute = previousRoute || currentRoute;
      return { recommendedRoute: currentRoute };
    },
  };
}

function createFakeSarvamClient({ failStt = false, failTts = false, transcript = "hello", lang = "en-IN" } = {}) {
  const calls = [];
  return {
    calls,
    async transcribeAudio(args) {
      calls.push({ method: "transcribeAudio", args });
      if (failStt) throw new SarvamError("STT_TIMEOUT", "STT timeout", { status: 504 });
      return { requestId: "req-stt-1", transcript, languageCode: lang };
    },
    async synthesizeSpeech(args) {
      calls.push({ method: "synthesizeSpeech", args });
      if (failTts) throw new SarvamError("TTS_HTTP_ERROR", "TTS 500", { status: 502 });
      return {
        requestId: "req-tts-1",
        base64: Buffer.from("fake-mp3-bytes").toString("base64"),
        codec: "mp3",
        mimeType: "audio/mpeg",
      };
    },
  };
}

function createFakeNluService(mapFn) {
  const base = createNluService({ geminiApiKey: "test-key" });
  return {
    ...base,
    getProvider: () => "gemini",
    async extractIntent(args) {
      const payload = await mapFn(args);
      return NluResultSchema.parse(payload);
    },
    async verbalizeEngineResult({ intent, replyLanguage, data }) {
      return base.formatEngineDataDeterministic(intent, replyLanguage, data);
    },
  };
}

describe("Zod schemas and guardrails", () => {
  it("rejects fabricated route-math fields inside NLU structured output", () => {
    const withHallucinatedCost = makeNluPayload({
      parameters: {
        ...makeNluPayload().parameters,
        totalCostInr: 99999,
      },
    });
    assert.throws(() => NluResultSchema.parse(withHallucinatedCost));
  });

  it("rejects invalid text turn requests", () => {
    assert.equal(TextTurnRequestSchema.safeParse({ sessionId: "", text: "hi" }).success, false);
    assert.equal(TextTurnRequestSchema.safeParse({ sessionId: "s1", text: "" }).success, false);
  });
});

describe("Sarvam REST client contract (mocked fetch)", () => {
  it("sends api-subscription-key header and saaras:v4 multipart form for STT", async () => {
    let capturedUrl;
    let capturedInit;
    const client = createSarvamClient({
      apiKey: "unit-test-key",
      fetchImpl: async (url, init) => {
        capturedUrl = url;
        capturedInit = init;
        return new Response(
          JSON.stringify({
            request_id: "r1",
            transcript: "Diesel rate five rupees perigite entha difference untundi?",
            language_code: "te-IN",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    const out = await client.transcribeAudio({
      buffer: Buffer.from("audio-bytes"),
      mimeType: "audio/webm",
      languageCode: "unknown",
    });

    assert.equal(capturedUrl, "https://api.sarvam.ai/speech-to-text");
    assert.equal(capturedInit.headers["api-subscription-key"], "unit-test-key");
    assert.equal(capturedInit.body.get("model"), "saaras:v4");
    assert.equal(capturedInit.body.get("mode"), "codemix");
    assert.equal(out.languageCode, "te-IN");
  });

  it("sends bulbul:v4-flash JSON body without incompatible legacy speaker names", async () => {
    let capturedBody;
    const client = createSarvamClient({
      apiKey: "unit-test-key",
      fetchImpl: async (url, init) => {
        assert.equal(url, "https://api.sarvam.ai/text-to-speech");
        capturedBody = JSON.parse(init.body);
        return new Response(
          JSON.stringify({ request_id: "r2", audios: ["QUJD"] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    const out = await client.synthesizeSpeech({ text: "Hello driver", languageCode: "te-IN" });
    assert.equal(capturedBody.model, "bulbul:v4-flash");
    assert.equal(capturedBody.target_language_code, "te-IN");
    assert.equal("speaker" in capturedBody, false);
    assert.equal(out.mimeType, "audio/mpeg");
    assert.equal(out.base64, "QUJD");
  });

  it("throws MISSING_API_KEY when SARVAM_API_KEY is absent", async () => {
    const client = createSarvamClient({ apiKey: "" });
    await assert.rejects(
      () => client.synthesizeSpeech({ text: "hi" }),
      (err) => err.code === "MISSING_API_KEY"
    );
  });
});

describe("HttpRoutingEngine adapter contract (mocked fetch)", () => {
  it("maps HTTP 422 from Karthik's engine to INFEASIBLE_CONSTRAINT", async () => {
    const engine = createHttpRoutingEngine({
      baseUrl: "http://engine.local",
      fetchImpl: async () =>
        new Response(
          JSON.stringify({ message: "Hyderabad cannot be reached within 2 hours." }),
          { status: 422, headers: { "Content-Type": "application/json" } }
        ),
    });

    await assert.rejects(
      () => engine.simulateScenario({ tripId: "T1", params: { maxDurationHours: 2 } }),
      (err) => err instanceof RoutingEngineError && err.code === "INFEASIBLE_CONSTRAINT"
    );
  });
});

describe("Orchestrator workflows (all 7 prompt commands + edge cases)", () => {
  let sessionStore;
  let routingEngine;
  let sarvamClient;

  beforeEach(() => {
    sessionStore = createSessionStore();
    routingEngine = createTestRoutingEngineDouble();
    sarvamClient = createFakeSarvamClient();
  });

  it("1. mileage change requests confirmation, then updates & saves history on confirm", async () => {
    const nluService = createFakeNluService(({ text }) => {
      if (text.includes("mileage")) {
        return makeNluPayload({
          intent: "RECALCULATE",
          mode: "actual_update",
          requiresConfirmation: true,
          parameters: {
            ...makeNluPayload().parameters,
            mileageKmpl: 3.5,
            previousMileageKmpl: 4,
          },
        });
      }
      return makeNluPayload({ intent: "EXPLAIN_ROUTE", mode: "read_only" });
    });

    const orchestrator = createVoiceOrchestrator({
      sessionStore,
      sarvamClient,
      nluService,
      routingEngine,
    });

    // Seed baseline active route first ("4. Why did you recommend this route?")
    const explain = await orchestrator.handleTextTurn({
      sessionId: "s1",
      tripId: "T1",
      text: "Why did you recommend this route?",
    });
    assert.equal(explain.status, "ok");
    assert.match(explain.reply.text, /14050/);
    assert.equal(explain.reply.audio.available, true);

    // Consequential update does NOT call recalculateRoute yet
    const update = await orchestrator.handleTextTurn({
      sessionId: "s1",
      tripId: "T1",
      text: "My truck mileage is now 3.5 instead of 4. Recalculate the trip.",
    });
    assert.equal(update.status, "needs_confirmation");
    assert.equal(update.confirmation.required, true);
    assert.ok(update.confirmation.confirmationId);
    assert.equal(
      routingEngine.calls.some((c) => c.method === "recalculateRoute"),
      false
    );

    // Confirm applies update and preserves previous route in history
    const confirmed = await orchestrator.handleConfirm({
      sessionId: "s1",
      confirmationId: update.confirmation.confirmationId,
      decision: "confirm",
    });
    assert.equal(confirmed.status, "ok");
    assert.match(confirmed.reply.text, /15850/);
    assert.equal(
      routingEngine.calls.some((c) => c.method === "recalculateRoute"),
      true
    );
  });

  it("2. deadline constraint change ('Hyderabad within 12 hours') triggers confirmation gate", async () => {
    const nluService = createFakeNluService(() =>
      makeNluPayload({
        intent: "CHANGE_CONSTRAINT",
        mode: "actual_update",
        requiresConfirmation: true,
        parameters: {
          ...makeNluPayload().parameters,
          destination: "Hyderabad",
          maxDurationHours: 12,
        },
      })
    );
    const orchestrator = createVoiceOrchestrator({ sessionStore, sarvamClient, nluService, routingEngine });

    const res = await orchestrator.handleTextTurn({
      sessionId: "s2",
      text: "I need to reach Hyderabad within 12 hours.",
    });
    assert.equal(res.status, "needs_confirmation");
    assert.equal(res.understanding.parameters.destination, "Hyderabad");
    assert.equal(res.understanding.parameters.maxDurationHours, 12);
  });

  it("3. Telugu code-mix diesel what-if runs simulateScenario without mutating route or confirming", async () => {
    const nluService = createFakeNluService(() =>
      makeNluPayload({
        intent: "WHAT_IF",
        mode: "hypothetical",
        detectedLanguage: "mixed",
        replyLanguage: "te-IN",
        requiresConfirmation: false,
        parameters: {
          ...makeNluPayload().parameters,
          dieselPriceDeltaInr: 5,
        },
      })
    );
    const orchestrator = createVoiceOrchestrator({ sessionStore, sarvamClient, nluService, routingEngine });

    const res = await orchestrator.handleTextTurn({
      sessionId: "s3",
      text: "Diesel rate five rupees perigite entha difference untundi?",
    });
    assert.equal(res.status, "ok");
    assert.equal(res.confirmation.required, false);
    assert.equal(res.reply.language, "te-IN");
    assert.match(res.reply.text, /700/);
    assert.equal(routingEngine.calls.some((c) => c.method === "recalculateRoute"), false);
    assert.equal(routingEngine.calls.some((c) => c.method === "simulateScenario"), true);
  });

  it("5. Hindi economy query ('Sabse kam kharche wala route batao') maps to min_cost simulation", async () => {
    const nluService = createFakeNluService(() =>
      makeNluPayload({
        intent: "COMPARE_OBJECTIVE",
        mode: "read_only",
        detectedLanguage: "hi-IN",
        replyLanguage: "hi-IN",
        parameters: {
          ...makeNluPayload().parameters,
          objective: "min_cost",
        },
      })
    );
    const orchestrator = createVoiceOrchestrator({ sessionStore, sarvamClient, nluService, routingEngine });

    const res = await orchestrator.handleTextTurn({
      sessionId: "s5",
      text: "Sabse kam kharche wala route batao.",
    });
    assert.equal(res.status, "ok");
    assert.equal(res.reply.language, "hi-IN");
    assert.match(res.reply.text, /NH-65 Economy/);
  });

  it("6 & 7. Telugu revert restores previous route, and cancel clears pending change", async () => {
    const nluService = createFakeNluService(({ text }) => {
      if (text.includes("explain")) return makeNluPayload({ intent: "EXPLAIN_ROUTE", mode: "read_only" });
      if (text.includes("mileage")) {
        return makeNluPayload({
          intent: "RECALCULATE",
          mode: "actual_update",
          requiresConfirmation: true,
          parameters: { ...makeNluPayload().parameters, mileageKmpl: 3.2 },
        });
      }
      if (text.includes("Cancel")) {
        return makeNluPayload({ intent: "CANCEL_PENDING", mode: "control" });
      }
      return makeNluPayload({
        intent: "REVERT_ROUTE",
        mode: "actual_update",
        detectedLanguage: "mixed",
        replyLanguage: "te-IN",
      });
    });

    const orchestrator = createVoiceOrchestrator({ sessionStore, sarvamClient, nluService, routingEngine });

    await orchestrator.handleTextTurn({ sessionId: "s6", text: "explain" });
    const pending1 = await orchestrator.handleTextTurn({ sessionId: "s6", text: "mileage 3.2" });
    assert.equal(pending1.status, "needs_confirmation");

    // Cancel pending change
    const cancelled = await orchestrator.handleTextTurn({ sessionId: "s6", text: "Cancel that change." });
    assert.equal(cancelled.status, "ok");
    assert.match(cancelled.reply.text, /cancelled/i);

    // Apply a confirmed change, then revert
    const pending2 = await orchestrator.handleTextTurn({ sessionId: "s6", text: "mileage 3.2" });
    await orchestrator.handleConfirm({
      sessionId: "s6",
      confirmationId: pending2.confirmation.confirmationId,
      decision: "confirm",
    });

    const reverted = await orchestrator.handleTextTurn({
      sessionId: "s6",
      text: "Previous route ki return avvu.",
    });
    assert.equal(reverted.status, "ok");
    assert.equal(reverted.reply.language, "te-IN");
    assert.match(reverted.reply.text, /NH-44 Baseline/);
  });

  it("requests clarification for incomplete commands without calling routing engine", async () => {
    const nluService = createFakeNluService(() =>
      makeNluPayload({
        intent: "RECALCULATE",
        mode: "actual_update",
        parameters: makeNluPayload().parameters, // no numeric value!
      })
    );
    const orchestrator = createVoiceOrchestrator({ sessionStore, sarvamClient, nluService, routingEngine });

    const res = await orchestrator.handleTextTurn({ sessionId: "s7", text: "Change my mileage." });
    assert.equal(res.status, "needs_clarification");
    assert.equal(routingEngine.calls.length, 0);
  });

  it("returns stt_fallback on Sarvam STT failure and preserves text on TTS failure", async () => {
    const nluService = createFakeNluService(() => makeNluPayload({ intent: "EXPLAIN_ROUTE", mode: "read_only" }));
    const failingStt = createFakeSarvamClient({ failStt: true });
    const orchSttFail = createVoiceOrchestrator({
      sessionStore,
      sarvamClient: failingStt,
      nluService,
      routingEngine,
      logger: { warn: () => {} },
    });

    const sttRes = await orchSttFail.handleAudioTurn({
      sessionId: "s8",
      audioBuffer: Buffer.from("audio"),
      mimeType: "audio/webm",
    });
    assert.equal(sttRes.status, "stt_fallback");
    assert.ok(sttRes.warnings.includes("STT_TIMEOUT"));

    const failingTts = createFakeSarvamClient({ failTts: true });
    const orchTtsFail = createVoiceOrchestrator({
      sessionStore,
      sarvamClient: failingTts,
      nluService,
      routingEngine,
      logger: { warn: () => {} },
    });

    const ttsRes = await orchTtsFail.handleTextTurn({ sessionId: "s8b", text: "Why this route?" });
    assert.equal(ttsRes.status, "ok");
    assert.equal(ttsRes.reply.audio.available, false);
    assert.ok(ttsRes.warnings.includes("TTS_UNAVAILABLE"));
    assert.match(ttsRes.reply.text, /14050/);
  });

  it("never fabricates route numbers when Karthik's routing engine is unconfigured", async () => {
    const nluService = createFakeNluService(() => makeNluPayload({ intent: "EXPLAIN_ROUTE", mode: "read_only" }));
    const orchestrator = createVoiceOrchestrator({
      sessionStore,
      sarvamClient,
      nluService,
      routingEngine: createUnconfiguredRoutingEngine(),
    });

    const res = await orchestrator.handleTextTurn({ sessionId: "s9", text: "Why this route?" });
    assert.equal(res.status, "error");
    assert.equal(res.routingResult, null);
    assert.ok(res.warnings.includes("ROUTING_ENGINE_NOT_CONNECTED"));
  });
});

describe("Express HTTP API integration", () => {
  it("serves /api/voice/health, /text, /confirm (incl. 404 expired), and /turn multipart audio", async () => {
    const app = createApp({
      sarvamClient: createFakeSarvamClient({ transcript: "Why this route?", lang: "en-IN" }),
      nluService: createFakeNluService(() => makeNluPayload({ intent: "EXPLAIN_ROUTE", mode: "read_only" })),
      routingEngine: createTestRoutingEngineDouble(),
      logger: { warn: () => {} },
    });

    const server = await new Promise((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    try {
      const health = await fetch(`${baseUrl}/api/voice/health`).then((r) => r.json());
      assert.equal(health.status, "ok");
      assert.equal(health.module, "voice-agent");

      const textRes = await fetch(`${baseUrl}/api/voice/text`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: "http-1", text: "Why this route?", respondWithAudio: false }),
      }).then((r) => r.json());
      assert.equal(textRes.status, "ok");
      assert.equal(textRes.reply.audio.available, false);

      const badConfirm = await fetch(`${baseUrl}/api/voice/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: "http-1", confirmationId: "missing-id", decision: "confirm" }),
      });
      assert.equal(badConfirm.status, 404);

      const form = new FormData();
      form.append("sessionId", "http-2");
      form.append("audio", new Blob([Buffer.from("fake-audio")], { type: "audio/webm" }), "cmd.webm");
      const audioRes = await fetch(`${baseUrl}/api/voice/turn`, { method: "POST", body: form }).then((r) =>
        r.json()
      );
      assert.equal(audioRes.status, "ok");
      assert.equal(audioRes.input.modality, "audio");
      assert.equal(audioRes.reply.audio.available, true);

      const badJson = await fetch(`${baseUrl}/api/voice/text`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{malformed",
      });
      assert.equal(badJson.status, 400);
      const badJsonBody = await badJson.json();
      assert.equal(badJsonBody.code, "INVALID_JSON");
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it("handles all 8 prompt commands with voice confirm/cancel and Telugu/Hindi economy queries", async () => {
    const mapByText = (text) => {
      if (/3\.5/.test(text)) {
        return makeNluPayload({
          intent: "RECALCULATE",
          mode: "actual_update",
          requiresConfirmation: true,
          parameters: { ...makeNluPayload().parameters, mileageKmpl: 3.5 },
        });
      }
      if (/Hyderabad/i.test(text)) {
        return makeNluPayload({
          intent: "CHANGE_CONSTRAINT",
          mode: "actual_update",
          requiresConfirmation: true,
          parameters: { ...makeNluPayload().parameters, destination: "Hyderabad", maxDurationHours: 12 },
        });
      }
      if (/perigite/i.test(text)) {
        return makeNluPayload({
          intent: "WHAT_IF",
          mode: "hypothetical",
          detectedLanguage: "mixed",
          replyLanguage: "te-IN",
          parameters: { ...makeNluPayload().parameters, dieselPriceDeltaInr: 5 },
        });
      }
      if (/takkuva kharchu/i.test(text)) {
        return makeNluPayload({
          intent: "COMPARE_OBJECTIVE",
          mode: "read_only",
          detectedLanguage: "te-IN",
          replyLanguage: "te-IN",
          parameters: { ...makeNluPayload().parameters, objective: "min_cost" },
        });
      }
      if (/Sabse sasta/i.test(text)) {
        return makeNluPayload({
          intent: "COMPARE_OBJECTIVE",
          mode: "read_only",
          detectedLanguage: "hi-IN",
          replyLanguage: "hi-IN",
          parameters: { ...makeNluPayload().parameters, objective: "min_cost" },
        });
      }
      if (/Yes, confirm/i.test(text)) {
        return makeNluPayload({ intent: "CONFIRM_PENDING", mode: "control" });
      }
      if (/No, cancel/i.test(text)) {
        return makeNluPayload({ intent: "CANCEL_PENDING", mode: "control" });
      }
      return makeNluPayload({ intent: "EXPLAIN_ROUTE", mode: "read_only" });
    };

    const sessionStore = createSessionStore();
    const engine = createTestRoutingEngineDouble();
    const orchestrator = createVoiceOrchestrator({
      sessionStore,
      sarvamClient: createFakeSarvamClient(),
      nluService: createFakeNluService(({ text }) => mapByText(text)),
      routingEngine: engine,
    });

    const r1 = await orchestrator.handleTextTurn({
      sessionId: "e2e-8",
      tripId: "TRIP-9",
      text: "My truck mileage is 3.5 kilometres per litre.",
    });
    assert.equal(r1.status, "needs_confirmation");

    const r2 = await orchestrator.handleTextTurn({ sessionId: "e2e-8", text: "Yes, confirm." });
    assert.equal(r2.status, "ok");
    assert.equal(engine.calls.filter((c) => c.method === "recalculateRoute").length, 1);

    const r3 = await orchestrator.handleTextTurn({
      sessionId: "e2e-8",
      text: "I need to reach Hyderabad within 12 hours.",
    });
    assert.equal(r3.status, "needs_confirmation");

    const r4 = await orchestrator.handleTextTurn({ sessionId: "e2e-8", text: "No, cancel that change." });
    assert.equal(r4.status, "ok");
    assert.equal(engine.calls.filter((c) => c.method === "recalculateRoute").length, 1);

    const r5 = await orchestrator.handleTextTurn({
      sessionId: "e2e-8",
      text: "Diesel rate 5 rupees perigite em avuthundi?",
    });
    assert.equal(r5.status, "ok");
    assert.equal(r5.reply.language, "te-IN");

    const r6 = await orchestrator.handleTextTurn({
      sessionId: "e2e-8",
      text: "Naku takkuva kharchu ayye route kavali.",
    });
    assert.equal(r6.status, "ok");
    assert.equal(r6.reply.language, "te-IN");
    assert.match(r6.reply.text, /NH-65 Economy/);

    const r7 = await orchestrator.handleTextTurn({ sessionId: "e2e-8", text: "Sabse sasta route batao." });
    assert.equal(r7.status, "ok");
    assert.equal(r7.reply.language, "hi-IN");

    const r8 = await orchestrator.handleTextTurn({ sessionId: "e2e-8", text: "Why did you recommend this route?" });
    assert.equal(r8.status, "ok");
    assert.match(r8.reply.text, /NH-44 Updated/);
  });

  it("preserves pendingAction when routing engine is temporarily unconnected on confirm", async () => {
    const sessionStore = createSessionStore();
    const orchestrator = createVoiceOrchestrator({
      sessionStore,
      sarvamClient: createFakeSarvamClient(),
      nluService: createFakeNluService(({ text }) =>
        text.includes("confirm")
          ? makeNluPayload({ intent: "CONFIRM_PENDING", mode: "control" })
          : makeNluPayload({
              intent: "RECALCULATE",
              mode: "actual_update",
              requiresConfirmation: true,
              parameters: { ...makeNluPayload().parameters, mileageKmpl: 3.5 },
            })
      ),
      routingEngine: createUnconfiguredRoutingEngine(),
    });

    const p = await orchestrator.handleTextTurn({ sessionId: "keep-p", text: "mileage 3.5" });
    assert.equal(p.status, "needs_confirmation");

    const failed = await orchestrator.handleTextTurn({ sessionId: "keep-p", text: "Yes, confirm." });
    assert.equal(failed.status, "error");
    assert.ok(failed.warnings.includes("ROUTING_ENGINE_NOT_CONNECTED"));

    const session = sessionStore.getOrCreate("keep-p");
    assert.ok(sessionStore.getActivePending(session));
  });
});
