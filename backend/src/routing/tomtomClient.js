const { createRequestBudget } = require("../shared/requestBudget");

class ProviderError extends Error {
  constructor(code, status = 502, retryAfter) {
    super(code);
    this.code = code;
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

function createTomTomClient({
  apiKey = process.env.TOMTOM_API_KEY?.trim(),
  timeoutMs = Number(process.env.TOMTOM_TIMEOUT_MS || 8000),
  concurrency = Number(process.env.TOMTOM_MAX_CONCURRENCY || 3),
  maxRequestsPerMinute = Number(process.env.TOMTOM_MAX_REQUESTS_PER_MINUTE || 48),
  fetchImpl = global.fetch, now = Date.now,
} = {}) {
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 16 ||
      !Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60000 ||
      !Number.isInteger(maxRequestsPerMinute) || maxRequestsPerMinute < 1 || maxRequestsPerMinute > 60) {
    throw new RangeError("Invalid routing timeout or concurrency");
  }
  const providerBudget = createRequestBudget({ now });
  const pending = new Map();
  const queue = [];
  let active = 0;
  const flowCache = new Map();
  let flowCalls = [], flowBackoffUntil = 0;
  async function flowSegment([lon,lat]) {
    const point = lat.toFixed(4)+","+lon.toFixed(4);
    const cached=flowCache.get(point);
    if(cached && cached.expires>now()) return cached.result;
    if(now()<flowBackoffUntil) throw new ProviderError("TOMTOM_RATE_LIMIT",429);
    flowCalls=flowCalls.filter(t=>now()-t<60000);
    if(flowCalls.length>=Math.min(60,Math.max(4,Number(process.env.TOMTOM_FLOW_MAX_PER_MINUTE)||48))) throw new ProviderError("FLOW_SAMPLE_BUDGET",429);
    flowCalls.push(now());
    const query=new URLSearchParams({point,unit:"kmph",thickness:"1"});
    const result=get("/traffic/services/4/flowSegmentData/absolute/18/json?"+query);
    flowCache.set(point,{result,expires:now()+120000});
    if(flowCache.size>150) flowCache.delete(flowCache.keys().next().value);
    try { return await result; }
    catch(error) {
      flowCache.set(point,{result,expires:now()+30000});
      if(error.status===429) flowBackoffUntil=now()+1000*Math.max(60,Number(error.retryAfter)||0);
      throw error;
    }
  }

  async function fetchJson(path) {
    const signal = AbortSignal.timeout(timeoutMs);
    const start = performance.now();
    try {
      const response = await fetchImpl("https://api.tomtom.com" + path + "&key=" + encodeURIComponent(apiKey),
        { signal, redirect: "error" });
      if (!response.ok) {
        await response.body?.cancel();
        if (response.status === 429) {
          const retry = response.headers.get("retry-after");
          throw new ProviderError("TOMTOM_RATE_LIMIT", 429, /^\d{1,6}$/.test(retry) ? retry : undefined);
        }
        if ([401, 403].includes(response.status)) throw new ProviderError("TOMTOM_ACCESS_DENIED", 503);
        throw new ProviderError("TOMTOM_REQUEST_FAILED");
      }
      const data = await response.json();
      return { data, retrievedAtIso: new Date(now()).toISOString(), latencyMs: Math.round(performance.now() - start) };
    } catch (err) {
      if (err instanceof ProviderError) throw err;
      if (signal.aborted || err.name === "TimeoutError") throw new ProviderError("TOMTOM_TIMEOUT", 504);
      throw new ProviderError(err instanceof SyntaxError ? "TOMTOM_INVALID_RESPONSE" : "TOMTOM_NETWORK");
    }
  }

  // Share in-flight work only. Never retain provider responses after settlement.
  function get(path) {
    if (!apiKey) throw new ProviderError("TOMTOM_NOT_CONFIGURED", 503);
    if (pending.has(path)) return pending.get(path);
    if (queue.length >= 40) throw new ProviderError("ROUTING_BUSY", 503);
    const budget = providerBudget.consume("tomtom", maxRequestsPerMinute, 60_000);
    if (!budget.allowed) {
      throw new ProviderError("TOMTOM_RATE_LIMIT", 429, String(budget.retryAfterSeconds));
    }
    const task = new Promise(resolve => {
      const start = () => { active++; resolve(fetchJson(path)); };
      if (active < concurrency) start();
      else queue.push(start);
    }).finally(() => {
      active--;
      pending.delete(path);
      queue.shift()?.();
    });
    pending.set(path, task);
    return task;
  }

  function calculateRoute({ origin, destination, profile, departAt, allowTollRoads }) {
    const locations = [origin, destination].map(p => p.latitude + "," + p.longitude).join(":");
    const query = new URLSearchParams({
      travelMode: "truck", vehicleCommercial: "true", traffic: "true", maxAlternatives: "2",
      routeRepresentation: "polyline", sectionType: "travelMode", departAt,
    });
    query.append("sectionType", "traffic");
    query.append("sectionType", "lowEmissionZone");
    query.append("sectionType", "pedestrian");
    query.append("sectionType", "toll");
    query.append("sectionType", "tollVignette");
    if (!allowTollRoads) query.set("avoid", "tollRoads");
    const attributes = {
      vehicleHeight: profile.heightMetres, vehicleWidth: profile.widthMetres,
      vehicleLength: profile.lengthMetres, vehicleWeight: profile.grossVehicleWeightKg,
      vehicleNumberOfAxles: profile.axleCount, vehicleAxleWeight: profile.axleWeightKg,
    };
    for (const [key, value] of Object.entries(attributes)) {
      if (value !== undefined) query.set(key, String(value));
    }
    return get("/routing/1/calculateRoute/" + locations + "/json?" + query);
  }
  return {
    calculateRoute, flowSegment,
    geocode: name => get("/search/2/geocode/" + encodeURIComponent(name) + ".json?countrySet=IN&limit=2"),
  };
}

module.exports = { createTomTomClient, ProviderError };
