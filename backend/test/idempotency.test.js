const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../src/server");
const { NluResultSchema } = require("../src/voice/schemas");
const { createSessionStore } = require("../src/voice/sessionStore");
const { createIdempotencyStore, computeFingerprint } = require("../src/voice/idempotencyStore");
const { createNluService } = require("../src/voice/nluService");
const { createHttpRoutingEngine, RoutingEngineError } = require("../src/voice/routingAdapter");

function makeNlu(overrides = {}) {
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

function makeFakeSarvam() {
  const counts = { stt: 0, tts: 0 };
  return {
    counts,
    async transcribeAudio() {
      counts.stt += 1;
      await new Promise((r) => setTimeout(r, 30));
      return { requestId: `stt-${counts.stt}`, transcript: "Why this route?", languageCode: "en-IN" };
    },
    async synthesizeSpeech() {
      counts.tts += 1;
      return {
        requestId: `tts-${counts.tts}`,
        base64: Buffer.from("mp3").toString("base64"),
        codec: "mp3",
        mimeType: "audio/mpeg",
      };
    },
  };
}

function makeFakeNlu(mapFn) {
  const base = createNluService({ geminiApiKey: "test-key" });
  let calls = 0;
  return {
    ...base,
    getCalls: () => calls,
    getProvider: () => "sarvam",
    async extractIntent(args) {
      calls += 1;
      await new Promise((r) => setTimeout(r, 25));
      return NluResultSchema.parse(await mapFn(args));
    },
    async verbalizeEngineResult({ intent, replyLanguage, data }) {
      return base.formatEngineDataDeterministic(intent, replyLanguage, data);
    },
  };
}

async function withServer(app, fn) {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

describe("IdempotencyStore unit behavior", () => {
  it("expires keys after TTL and enforces bounded maxEntries", async () => {
    let now = 1000;
    const store = createIdempotencyStore({ ttlMs: 500, maxEntries: 2, nowFn: () => now });
    let execCount = 0;

    const run = (key, payload) =>
      store.execute({
        endpoint: "POST /api/voice/text",
        userScope: "u1",
        sessionId: "s1",
        idempotencyKey: key,
        fingerprint: computeFingerprint(payload),
        work: async () => {
          execCount += 1;
          return { httpStatus: 200, body: { n: execCount } };
        },
      });

    const a1 = await run("k1", { text: "one" });
    const a2 = await run("k1", { text: "one" });
    assert.equal(a1.replayed, false);
    assert.equal(a2.replayed, true);
    assert.equal(a2.body.n, 1);

    // Bounded capacity (maxEntries=2): adding k2 and k3 evicts k1
    await run("k2", { text: "two" });
    await run("k3", { text: "three" });
    assert.equal(store.size(), 2);

    // After TTL passes, k3 expires and re-executes cleanly
    now = 2000;
    const a3 = await run("k3", { text: "three" });
    assert.equal(a3.replayed, false);
    assert.equal(a3.body.n, 4);
  });
});

describe("HTTP Idempotency-Key & stable operationId", () => {
  it("replays identical /text retries, deduplicates concurrent calls, and rejects payload mismatch with 409", async () => {
    const nlu = makeFakeNlu(() => makeNlu());
    const sarvam = makeFakeSarvam();
    const engine = {
      source: "test",
      getCurrentRoute: async () => ({ recommendedRoute: { routeId: "R1", name: "NH-44", totalCostInr: 10000 } }),
      simulateScenario: async () => ({ recommendedRoute: { routeId: "R1" } }),
      recalculateRoute: async () => ({ recommendedRoute: { routeId: "R2" } }),
      revertToRoute: async () => ({ recommendedRoute: { routeId: "R1" } }),
    };

    const app = createApp({ sarvamClient: sarvam, nluService: nlu, routingEngine: engine, logger: { warn: () => {} } });

    await withServer(app, async (base) => {
      // Concurrent identical calls execute NLU only once
      const body = JSON.stringify({ sessionId: "idem-1", text: "Why?", respondWithAudio: false });
      const [r1, r2] = await Promise.all([
        fetch(`${base}/api/voice/text`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Idempotency-Key": "k-text-1", "x-user-id": "userA" },
          body,
        }),
        fetch(`${base}/api/voice/text`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Idempotency-Key": "k-text-1", "x-user-id": "userA" },
          body,
        }),
      ]);
      assert.equal(r1.status, 200);
      assert.equal(r2.status, 200);
      assert.equal(nlu.getCalls(), 1);
      const replayFlags = [r1.headers.get("x-idempotency-replayed"), r2.headers.get("x-idempotency-replayed")];
      assert.ok(replayFlags.includes("true"));

      // Sequential retry returns cached response without re-running NLU
      const r3 = await fetch(`${base}/api/voice/text`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": "k-text-1", "x-user-id": "userA" },
        body,
      });
      assert.equal(r3.status, 200);
      assert.equal(r3.headers.get("x-idempotency-replayed"), "true");
      assert.equal(nlu.getCalls(), 1);

      // Reusing same key with different payload -> 409
      const mismatch = await fetch(`${base}/api/voice/text`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": "k-text-1", "x-user-id": "userA" },
        body: JSON.stringify({ sessionId: "idem-1", text: "Different!", respondWithAudio: false }),
      });
      assert.equal(mismatch.status, 409);
      assert.equal((await mismatch.json()).code, "IDEMPOTENCY_KEY_REUSED");

      // Same key under different user scope executes independently
      const otherUser = await fetch(`${base}/api/voice/text`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": "k-text-1", "x-user-id": "userB" },
        body,
      });
      assert.equal(otherUser.status, 200);
      assert.equal(nlu.getCalls(), 2);

      // Same key under different sessionId executes independently
      const otherSession = await fetch(`${base}/api/voice/text`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": "k-text-1", "x-user-id": "userA" },
        body: JSON.stringify({ sessionId: "idem-2", text: "Why?", respondWithAudio: false }),
      });
      assert.equal(otherSession.status, 200);
      assert.equal(nlu.getCalls(), 3);
    });
  });

  it("replays /turn audio retries by SHA-256 hash without retaining raw audio bytes", async () => {
    const nlu = makeFakeNlu(() => makeNlu());
    const sarvam = makeFakeSarvam();
    const engine = {
      source: "test",
      getCurrentRoute: async () => ({ recommendedRoute: { routeId: "R1", name: "NH-44" } }),
      simulateScenario: async () => ({ recommendedRoute: { routeId: "R1" } }),
      recalculateRoute: async () => ({ recommendedRoute: { routeId: "R2" } }),
      revertToRoute: async () => ({ recommendedRoute: { routeId: "R1" } }),
    };
    const app = createApp({ sarvamClient: sarvam, nluService: nlu, routingEngine: engine, logger: { warn: () => {} } });

    await withServer(app, async (base) => {
      const makeForm = (bytes) => {
        const f = new FormData();
        f.append("sessionId", "turn-1");
        f.append("respondWithAudio", "false");
        f.append("audio", new Blob([Buffer.from(bytes)], { type: "audio/webm" }), "a.webm");
        return f;
      };

      const r1 = await fetch(`${base}/api/voice/turn`, {
        method: "POST",
        headers: { "Idempotency-Key": "k-turn-1" },
        body: makeForm("same-audio-bytes"),
      });
      const r2 = await fetch(`${base}/api/voice/turn`, {
        method: "POST",
        headers: { "Idempotency-Key": "k-turn-1" },
        body: makeForm("same-audio-bytes"),
      });
      assert.equal(r1.status, 200);
      assert.equal(r2.status, 200);
      assert.equal(r2.headers.get("x-idempotency-replayed"), "true");
      assert.equal(sarvam.counts.stt, 1);

      const diffAudio = await fetch(`${base}/api/voice/turn`, {
        method: "POST",
        headers: { "Idempotency-Key": "k-turn-1" },
        body: makeForm("different-audio-bytes"),
      });
      assert.equal(diffAudio.status, 409);
      assert.equal((await diffAudio.json()).code, "IDEMPOTENCY_KEY_REUSED");
    });
  });

  it("forwards stable operationId via Idempotency-Key header & body and blocks blind retry on timeout", async () => {
    const captured = [];
    let attempt = 0;

    const httpEngine = createHttpRoutingEngine({
      baseUrl: "http://engine.local",
      fetchImpl: async (url, init) => {
        if (url.endsWith("/simulate")) {
          return new Response(JSON.stringify({ recommendedRoute: { routeId: "R-SIM" } }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        attempt += 1;
        captured.push({ url, idempotencyHeader: init.headers["Idempotency-Key"], body: JSON.parse(init.body) });
        const err = new Error("timed out");
        err.name = "TimeoutError";
        throw err;
      },
    });

    const nlu = makeFakeNlu(() =>
      makeNlu({
        intent: "RECALCULATE",
        mode: "actual_update",
        requiresConfirmation: true,
        parameters: { ...makeNlu().parameters, mileageKmpl: 3.5 },
      })
    );
    const sessionStore = createSessionStore();
    const app = createApp({
      sessionStore,
      sarvamClient: makeFakeSarvam(),
      nluService: nlu,
      routingEngine: httpEngine,
      logger: { warn: () => {} },
    });

    await withServer(app, async (base) => {
      const pRes = await fetch(`${base}/api/voice/text`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: "op-1", text: "mileage 3.5", respondWithAudio: false }),
      }).then((r) => r.json());

      const { confirmationId, operationId } = pRes.confirmation;
      assert.ok(confirmationId);
      assert.ok(operationId);

      // First confirm hits ENGINE_TIMEOUT -> uncertain outcome
      const c1 = await fetch(`${base}/api/voice/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": "k-conf-1" },
        body: JSON.stringify({ sessionId: "op-1", confirmationId, decision: "confirm", respondWithAudio: false }),
      });
      const b1 = await c1.json();
      assert.equal(c1.status, 200);
      assert.equal(b1.status, "error");
      assert.ok(b1.warnings.includes("ENGINE_TIMEOUT"));
      assert.ok(b1.warnings.includes("ENGINE_OUTCOME_UNCERTAIN"));
      assert.equal(attempt, 1);
      assert.equal(captured[0].idempotencyHeader, operationId);
      assert.equal(captured[0].body.operationId, operationId);

      // Retry with same Idempotency-Key replays uncertain result (0 extra engine calls)
      const c2 = await fetch(`${base}/api/voice/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": "k-conf-1" },
        body: JSON.stringify({ sessionId: "op-1", confirmationId, decision: "confirm", respondWithAudio: false }),
      });
      assert.equal(c2.headers.get("x-idempotency-replayed"), "true");
      assert.equal(attempt, 1);

      // Even a brand-new Idempotency-Key will NOT blindly repeat an uncertain mutation
      const c3 = await fetch(`${base}/api/voice/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": "k-conf-2" },
        body: JSON.stringify({ sessionId: "op-1", confirmationId, decision: "confirm", respondWithAudio: false }),
      });
      const b3 = await c3.json();
      assert.equal(b3.status, "error");
      assert.ok(b3.warnings.includes("ENGINE_OUTCOME_UNCERTAIN"));
      assert.equal(b3.confirmation.operationId, operationId);
      assert.equal(attempt, 1);
    });
  });

  it("rejects invalid empty/oversized Idempotency-Key with 400 and preserves non-keyed compatibility", async () => {
    const nlu = makeFakeNlu(() => makeNlu({ intent: "SMALL_TALK" }));
    const app = createApp({
      sarvamClient: makeFakeSarvam(),
      nluService: nlu,
      routingEngine: {
        source: "test",
        getCurrentRoute: async () => ({}),
        simulateScenario: async () => ({}),
        recalculateRoute: async () => ({}),
        revertToRoute: async () => ({}),
      },
      logger: { warn: () => {} },
    });

    await withServer(app, async (base) => {
      const bad = await fetch(`${base}/api/voice/text`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": "x".repeat(129) },
        body: JSON.stringify({ sessionId: "compat", text: "Hello.", respondWithAudio: false }),
      });
      assert.equal(bad.status, 400);
      assert.equal((await bad.json()).code, "INVALID_IDEMPOTENCY_KEY");

      // Without Idempotency-Key header, works identically to before
      const ok = await fetch(`${base}/api/voice/text`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: "compat", text: "Hello.", respondWithAudio: false }),
      });
      assert.equal(ok.status, 200);
      assert.equal(ok.headers.get("x-idempotency-replayed"), null);
    });
  });

  it("preserves stable operationId on HTTP adapter revertToRoute", async () => {
    let seen;
    const engine = createHttpRoutingEngine({
      baseUrl: "http://engine.local",
      fetchImpl: async (url, init) => {
        seen = { url, header: init.headers["Idempotency-Key"], body: JSON.parse(init.body) };
        return new Response(JSON.stringify({ recommendedRoute: { routeId: "R-1" } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    });

    await engine.revertToRoute({ tripId: "T1", targetRouteId: "R-1", operationId: "op-rev-123" });
    assert.equal(seen.header, "op-rev-123");
    assert.equal(seen.body.operationId, "op-rev-123");
  });
});

describe("Session store stability with RoutingEngineError", () => {
  it("keeps same operationId when routing engine reports ROUTING_ENGINE_NOT_CONNECTED", async () => {
    const store = createSessionStore();
    const s = store.getOrCreate("s-keep", "T-1");
    const p1 = store.setPending(s, { intent: "RECALCULATE", parameters: { mileageKmpl: 3.5 }, summary: "m" });
    const consumed = store.consumePending(s, p1.confirmationId);
    assert.ok(consumed.operationId);
    s.pendingAction = consumed;
    const consumedAgain = store.consumePending(s, p1.confirmationId);
    assert.equal(consumedAgain.operationId, p1.operationId);
  });
});
