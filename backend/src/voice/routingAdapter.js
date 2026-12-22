class RoutingEngineError extends Error {
  constructor(code, message, { status = 502, details = null, cause } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = "RoutingEngineError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

/**
 * Injectable RoutingEngine interface contract (Karthik owns all route math):
 *
 *   getCurrentRoute({ tripId, session }) -> Promise<RoutePayload>
 *   simulateScenario({ tripId, params, session }) -> Promise<RoutePayload>
 *   recalculateRoute({ tripId, params, session }) -> Promise<RoutePayload>
 *   revertToRoute({ tripId, targetRouteId, previousRoute, session }) -> Promise<RoutePayload>
 */

function createUnconfiguredRoutingEngine() {
  const fail = async () => {
    throw new RoutingEngineError(
      "ROUTING_ENGINE_NOT_CONNECTED",
      "Karthik's routing engine is not connected yet. Set ROUTING_ENGINE_URL or inject a RoutingEngine adapter.",
      { status: 503 }
    );
  };
  return {
    source: "unconfigured",
    getCurrentRoute: fail,
    simulateScenario: fail,
    recalculateRoute: fail,
    revertToRoute: fail,
  };
}

function createHttpRoutingEngine(options = {}) {
  const fetchImpl = options.fetchImpl || global.fetch;
  const baseUrl = String(options.baseUrl || process.env.ROUTING_ENGINE_URL || "").replace(/\/$/, "");
  const apiKey = options.apiKey !== undefined ? options.apiKey : process.env.ROUTING_ENGINE_API_KEY;
  const timeoutMs = Number(options.timeoutMs || process.env.ROUTING_ENGINE_TIMEOUT_MS || 10000);

  if (!baseUrl) {
    throw new Error("ROUTING_ENGINE_URL is required to create HttpRoutingEngine.");
  }

  async function request(method, path, body, { operationId } = {}) {
    const headers = { "Content-Type": "application/json" };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    if (operationId) headers["Idempotency-Key"] = operationId;

    let response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const isTimeout = err?.name === "TimeoutError" || err?.name === "AbortError";
      throw new RoutingEngineError(
        isTimeout ? "ENGINE_TIMEOUT" : "ENGINE_UNREACHABLE",
        isTimeout ? "Routing engine request timed out." : "Routing engine is unreachable.",
        { status: isTimeout ? 504 : 502, cause: err }
      );
    }

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const code = payload?.code || (response.status === 422 ? "INFEASIBLE_CONSTRAINT" : "ENGINE_ERROR");
      throw new RoutingEngineError(
        code,
        payload?.message || `Routing engine responded with HTTP ${response.status}.`,
        { status: response.status >= 400 && response.status < 500 ? response.status : 502, details: payload }
      );
    }

    return payload;
  }

  return {
    source: "engine",
    getCurrentRoute: ({ tripId }) =>
      request("GET", `/routes/${encodeURIComponent(tripId)}/current`),
    simulateScenario: ({ tripId, params }) =>
      request("POST", `/routes/${encodeURIComponent(tripId)}/simulate`, { params }),
    recalculateRoute: ({ tripId, params, operationId }) =>
      request(
        "POST",
        `/routes/${encodeURIComponent(tripId)}/recalculate`,
        operationId ? { params, operationId } : { params },
        { operationId }
      ),
    revertToRoute: ({ tripId, targetRouteId, operationId }) =>
      request(
        "POST",
        `/routes/${encodeURIComponent(tripId)}/revert`,
        operationId ? { targetRouteId, operationId } : { targetRouteId },
        { operationId }
      ),
  };
}

/**
 * Resolves the active RoutingEngine from explicit injection or environment config.
 * Never fabricates routing data: defaults to an explicit unconfigured adapter when
 * ROUTING_ENGINE_URL is absent.
 */
function resolveRoutingEngine(injectedEngine) {
  if (injectedEngine) return injectedEngine;
  if (process.env.ROUTING_ENGINE_URL && process.env.ROUTING_ENGINE_URL.trim()) {
    return createHttpRoutingEngine({ baseUrl: process.env.ROUTING_ENGINE_URL.trim() });
  }
  return createUnconfiguredRoutingEngine();
}

module.exports = {
  RoutingEngineError,
  createUnconfiguredRoutingEngine,
  createHttpRoutingEngine,
  resolveRoutingEngine,
};
