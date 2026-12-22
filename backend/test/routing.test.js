const { it } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createApp } = require("../src/server");
const { createTomTomClient } = require("../src/routing/tomtomClient");
const { createRoutingService, normalizeRoutes } = require("../src/routing/routingService");
const { PreviewSchema } = require("../src/routing/schemas");
const { syntheticRequest } = require("./fixtures/planning");

// Synthetic TomTom-shaped provider fixtures. No external requests.
const instant = "2030-01-01T02:30:00Z";
const now = () => Date.parse(instant);
const profile = { heightMetres: 3, widthMetres: 2, lengthMetres: 9,
  grossVehicleWeightKg: 15000, axleCount: 3, axleWeightKg: 5000 };
function input() {
  return { request: syntheticRequest(), vehicles: [{ vehicleId: "test-truck", truckProfile: profile, paidDutyMinutes: 150 }] };
}
function road(mid = 70.5, lengthInMeters = 100000) {
  return {
    summary: { lengthInMeters, travelTimeInSeconds: 7200, trafficDelayInSeconds: 900,
      departureTime: instant, arrivalTime: "2030-01-01T04:30:00Z" },
    sections: [{ sectionType: "TRAVEL_MODE", travelMode: "truck" }],
    legs: [{ points: [{ latitude: 10, longitude: 70 }, { latitude: 10.5, longitude: mid },
      { latitude: 11, longitude: 71 }] }],
  };
}
function parse(route, at = now()) {
  return normalizeRoutes({ data: { routes: [route] }, retrievedAtIso: instant, latencyMs: 1 }, {}, at)[0];
}
function routing(fetchImpl, options = {}) {
  const client = createTomTomClient({ fetchImpl, apiKey: "fixture-only", now, ...options });
  return createRoutingService({ client, now });
}
async function http(t, routingService, resolveQuotation) {
  const server = createApp({ routingService, resolveQuotation }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  return async (body, path = "routes/preview") => {
    const res = await fetch("http://127.0.0.1:" + server.address().port + "/api/v1/optimization/" + path,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: res.status, headers: res.headers, body: await res.json() };
  };
}

it("HTTP truck preview binds each geometry to its own summary and Phase 02 finances", async t => {
  const calls = [];
  const post = await http(t, routing(async url => {
    calls.push(new URL(url));
    return Response.json({ routes: [road(), road(70.7, 120000), road()] });
  }));
  const request = input();
  request.request.constraints.preferences.allowTollRoads = false;
  const res = await post(request);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].pathname, "/routing/1/calculateRoute/10,70:11,71/json");
  for (const [key, value] of Object.entries({
    travelMode: "truck", vehicleCommercial: true, traffic: true, maxAlternatives: 2, departAt: "now",
    vehicleHeight: 3, vehicleLength: 9, vehicleWidth: 2, vehicleWeight: 15000, vehicleNumberOfAxles: 3,
    vehicleAxleWeight: 5000, avoid: "tollRoads", routeRepresentation: "polyline",
  })) assert.equal(calls[0].searchParams.get(key), String(value));
  assert.equal(res.body.candidates.length, 2);
  const [a, b] = res.body.candidates;
  assert.deepEqual(a.routeGeometry, { type: "LineString", coordinates: [[70,10],[70.5,10.5],[71,11]] });
  assert.equal(b.routeGeometry.coordinates[1][0], 70.7);
  assert.equal(a.distanceKm, 100);
  assert.equal(a.travelDurationMinutes, 120);
  assert.equal(a.trafficDelayMinutes, 15);
  assert.equal(a.trafficDataStatus, "current_estimate");
  assert.equal(a.truckProfileCompleteness, "complete");
  assert.equal(a.tollResult.totalTollInr, null);
  assert.equal(a.routeId, a.financialEvaluation.routeId);
  assert.equal(a.routeId, a.tollResult.routeId);
  assert.notEqual(a.routeId, b.routeId);
  assert.equal(a.financialEvaluation.knownSubtotalInr, 2800);
  assert.equal(b.financialEvaluation.knownSubtotalInr, 3180);
  assert.equal(a.financialEvaluation.completionDurationMinutes, 150);
  assert.equal(a.financialEvaluation.estimatedContributionInr, null);
  assert.equal(a.financialEvaluation.comparable, false);
  assert.equal(a.financialCompleteness, "partial_unknown_costs");
  assert.equal((await post(request)).body.candidates[0].routeId, a.routeId);
  assert.equal(calls.length, 2);
  for (const path of ["evaluate", "reevaluate"]) {
    assert.equal((await post(request.request, path)).body.status, "insufficient_data");
  }
  assert.equal(calls.length, 2);
});

it("missing dimensions and duty remain missing; no payload-as-weight substitution", async t => {
  const post = await http(t, routing(async url => {
    assert.equal(new URL(url).searchParams.has("vehicleWeight"), false);
    return Response.json({ routes: [road()] });
  }));
  const req = input();
  req.vehicles = [{ vehicleId: "test-truck" }];
  const [c] = (await post(req)).body.candidates;
  assert.equal(c.truckProfileCompleteness, "incomplete");
  assert.deepEqual(c.financialEvaluation.missingExpenses, ["driver", "toll"]);
});

it("rejects malformed dimensions, ambiguous vehicle IDs and client scope claims", () => {
  for (const truckProfile of [{ axleCount: 1.2 }, { heightMetres: 0 }, { grossVehicleWeightKg: -5 },
    { axleWeightKg: 600, grossVehicleWeightKg: 500 }, { weight: 2 }]) {
    const req = input();
    req.vehicles[0].truckProfile = truckProfile;
    assert.equal(PreviewSchema.safeParse(req).success, false);
  }
  const req = input();
  req.vehicles.push(req.vehicles[0]);
  assert.equal(PreviewSchema.safeParse(req).success, false);
  assert.equal(PreviewSchema.safeParse({ ...input(), quotationApplicability: {} }).success, false);
});

it("distinguishes absent delay, zero, forecast and stale evidence", () => {
  const r = road();
  delete r.summary.trafficDelayInSeconds;
  assert.equal(parse(r).trafficDelayMinutes, null);
  assert.equal(parse(r).trafficDataStatus, "unknown");
  r.summary.trafficDelayInSeconds = 0;
  assert.equal(parse(r).trafficDelayMinutes, 0);
  assert.equal(parse(r, now() + 300000).trafficDataStatus, "stale");
  r.summary.departureTime = "2030-01-02T02:30:00Z";
  r.summary.arrivalTime = "2030-01-02T04:30:00Z";
  assert.equal(parse(r).trafficDataStatus, "predicted");
});

it("non-truck sections warn and suppress financial evaluation", async t => {
  const r = road();
  r.sections[0].travelMode = "other";
  const post = await http(t, routing(async () => Response.json({ routes: [r] })));
  const [c] = (await post(input())).body.candidates;
  assert.ok(c.routeWarnings.includes("NON_TRUCK_SECTION"));
  assert.equal(c.financialEvaluation, null);
});

it("rejects malformed geometry, zero-length lines and inconsistent arrival", () => {
  const r = road();
  r.legs[0].points[0].latitude = 91;
  assert.throws(() => parse(r), /INVALID_RESPONSE/);
  r.legs[0].points = Array(2).fill({ latitude: 10, longitude: 70 });
  assert.throws(() => parse(r), /INVALID_RESPONSE/);
  const bad = road();
  bad.summary.travelTimeInSeconds = 30;
  assert.throws(() => parse(bad), /INVALID_RESPONSE/);
});

it("geocodes only omitted coordinates and refuses multiple results", async t => {
  const req = input();
  delete req.request.shipment.originCoordinates;
  let ambiguous = true;
  const calls = [];
  const post = await http(t, routing(async url => {
    calls.push(new URL(url).pathname);
    if (url.includes("/geocode/")) return Response.json({
      results: Array(ambiguous ? 2 : 1).fill({ position: { lat: 10, lon: 70 } }),
    });
    return Response.json({ routes: [road()] });
  }));
  assert.equal((await post(req)).body.code, "AMBIGUOUS_LOCATION");
  assert.equal(calls.length, 1);
  ambiguous = false;
  assert.equal((await post(req)).body.candidates[0].financialEvaluation.knownSubtotalInr, 2800);
  assert.equal(calls.length, 3);
});

it("bounds concurrency, deduplicates identical in-flight requests and profiles", async () => {
  let active = 0, peak = 0, count = 0;
  const service = routing(async () => {
    peak = Math.max(peak, ++active);
    count++;
    await new Promise(resolve => setTimeout(resolve, 10));
    active--;
    return Response.json({ routes: [road()] });
  }, { concurrency: 2 });
  const req = input();
  req.vehicles = [2, 2, 3, 4].map(axleCount => ({ truckProfile: { axleCount } }));
  await Promise.all([service.getRoutes(req), service.getRoutes(req)]);
  assert.equal(peak, 2);
  assert.equal(count, 3);
});

for (const [code, status, fetchImpl, options] of [
  ["TOMTOM_NOT_CONFIGURED", 503, () => assert.fail(), { apiKey: "" }],
  ["TOMTOM_ACCESS_DENIED", 503, async () => new Response("fixture-only", { status: 401 })],
  ["TOMTOM_RATE_LIMIT", 429, async () => new Response(null, { status: 429, headers: { "Retry-After": "7" } })],
  ["TOMTOM_NETWORK", 502, async () => { throw new Error("fixture-only"); }],
  ["TOMTOM_INVALID_RESPONSE", 502, async () => Response.json({ routes: [{}] })],
  ["TOMTOM_TIMEOUT", 504, (_, { signal }) => new Promise((_, reject) =>
    signal.addEventListener("abort", () => reject(signal.reason))), { timeoutMs: 5 }],
]) {
  it("sanitizes " + code, async t => {
    const post = await http(t, routing(fetchImpl, options));
    const result = await post(input());
    assert.equal(result.status, status);
    assert.equal(result.body.code, code);
    assert.doesNotMatch(JSON.stringify(result.body), /fixture-only/);
    if (status === 429) assert.equal(result.headers.get("retry-after"), "7");
  });
}

it("shares one truck route across leased and spot candidates without sharing financial results", async t => {
  const req = input();
  const spot = structuredClone(req.request.vehicleCandidates[0]);
  spot.vehicleId = "vendor";
  spot.ownershipType = "spot";
  spot.spotQuotation = {
    quotationId: "Q", amountInr: 3600, validUntilIso: "2030-01-02T00:00:00Z",
    includedExpenses: ["fuel","driver","tolls","handling","maintenance"], excludedExpenses: [],
  };
  req.request.vehicleCandidates.push(spot);
  req.vehicles.push({ vehicleId: "vendor", truckProfile: profile });
  let calls = 0;
  const service = routing(async () => {
    calls++;
    return Response.json({ routes: [road()] });
  });
  const unverified = await http(t, service);
  assert.equal((await unverified(req)).body.candidates[1].financialIssue, "UNVERIFIED_QUOTATION");
  const verified = await http(t, service, ({ shipment }) => ({
    vehicleId: "vendor", quotationId: "Q", shipmentId: shipment.shipmentId,
    origin: shipment.origin, destination: shipment.destination, currency: "INR",
  }));
  const [a,b] = (await verified(req)).body.candidates;
  assert.equal(calls, 2);
  assert.equal(a.routeId, b.routeId);
  assert.equal(a.financialCompleteness, "partial_unknown_costs");
  assert.equal(b.financialCompleteness, "complete_modeled");
  assert.equal(b.financialEvaluation.estimatedContributionInr, 900);
  assert.equal(b.tollResult.totalTollInr, null);
});

it("sends the later pickup or departure instant for a future preview", async t => {
  const req = input();
  req.request.constraints.hardConstraints.earliestDepartureIso = "2030-01-01T09:30:00+05:30";
  const post = await http(t, routing(async url => {
    const r = road();
    r.summary.departureTime = new URL(url).searchParams.get("departAt");
    r.summary.arrivalTime = "2030-01-01T06:00:00Z";
    return Response.json({ routes: [r] });
  }));
  const [c] = (await post(req)).body.candidates;
  assert.equal(c.departureTimeIso, "2030-01-01T04:00:00.000Z");
  assert.equal(c.trafficDataStatus, "predicted");
});

it("independent live preview normalizes the current FR-001 corridor twice without fleet evidence", async () => {
  const origin = {latitude:17.6952,longitude:83.0012};
  const destination = {latitude:17.6939271,longitude:83.3006938};
  let calls = 0;
  const service = routing(async url => {
    const parsed = new URL(url);
    if(parsed.pathname.includes("flowSegmentData"))return Response.json({});
    calls++;
    assert.equal(parsed.pathname, `/routing/1/calculateRoute/${origin.latitude},${origin.longitude}:${destination.latitude},${destination.longitude}/json`);
    assert.equal(parsed.searchParams.get('traffic'), 'true');
    assert.equal(parsed.searchParams.get('departAt'), 'now');
    assert.equal(parsed.searchParams.has('vehicleWeight'), false);
    const fixture = road();
    fixture.legs = [{points:[origin, {latitude:17.71,longitude:83.15}, destination]}];
    return Response.json({routes:[fixture]});
  });
  for (let trial=0; trial<2; trial++) {
    const [route] = await service.previewLive({origin,destination});
    assert.equal(route.provider,'tomtom');
    assert.equal(route.truckProfileCompleteness,'incomplete');
    assert.deepEqual(route.routeGeometry.coordinates, [[83.0012,17.6952],[83.15,17.71],[83.3006938,17.6939271]]);
    assert.equal(route.trafficDelayMinutes,15);
    assert.equal(route.estimatedArrivalTimeIso,'2030-01-01T04:30:00Z');
  }
  assert.equal(calls,2);
});

it("traffic section speeds and delays map only to corresponding deduplicated route points", async () => {
  const service = routing(async url => {
    if(new URL(url).pathname.includes("flowSegmentData"))return Response.json({});
    const query = new URL(url).searchParams;
    assert.ok(query.getAll('sectionType').includes('traffic'));
    assert.equal(query.get('maxAlternatives'),'2');
    const fixture=road();
    const a={latitude:17.69,longitude:83}, b={latitude:17.69,longitude:83.01}, c={latitude:17.69,longitude:83.02}, d={latitude:17.69,longitude:83.03};
    fixture.legs=[{points:[a,b]},{points:[b,c,d]}];
    fixture.sections.push(
      {sectionType:'TRAFFIC',startPointIndex:0,endPointIndex:1,effectiveSpeedInKmh:36,delayInSeconds:0},
      {sectionType:'TRAFFIC',startPointIndex:2,endPointIndex:3,effectiveSpeedInKmh:36,delayInSeconds:60},
      {sectionType:'TRAFFIC',startPointIndex:3,endPointIndex:4,effectiveSpeedInKmh:36},
      {sectionType:'TRAFFIC',startPointIndex:0,endPointIndex:999,effectiveSpeedInKmh:36,delayInSeconds:10}
    );
    return Response.json({routes:[fixture]});
  });
  const [r]=await service.previewLive({origin:{latitude:17.69,longitude:83},destination:{latitude:17.69,longitude:83.03}});
  assert.equal(r.routeGeometry.coordinates.length,4);
  assert.deepEqual(r.trafficSegments.map(s=>[s.start,s.end]),[[0,1],[1,2],[2,3]]);
  assert.equal(r.trafficSegments[0].speedRatio,1);
  assert.ok(r.trafficSegments[1].speedRatio<0.5);
  assert.equal(r.trafficSegments[2].speedRatio,null);
});
