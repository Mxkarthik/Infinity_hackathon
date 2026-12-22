const { it } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createApp } = require("../src/server");
const { createDataset, crossings } = require("../src/tolls/dataset");
const { geometryId } = require("../src/routing/geometry");
const { createTollService } = require("../src/tolls/tollService");
const { createNhaiTariffService } = require("../src/tolls/nhaiTariffService");
const { normalizeRoutes } = require("../src/routing/routingService");
const { syntheticRequest } = require("./fixtures/planning");

// All provider replies, coverage evidence, tariff amounts and dates here are synthetic.
const instant = "2030-01-01T02:30:00Z";
const now = () => Date.parse(instant);
function route(mid = 70.5) {
  return normalizeRoutes({ data: { routes: [{
    summary: { departureTime: instant, arrivalTime: "2030-01-01T04:30:00Z",
      lengthInMeters: 100000, travelTimeInSeconds: 7200, trafficDelayInSeconds: 0 },
    legs: [{ points: [{ latitude: 10, longitude: 70 }, { latitude: 10.5, longitude: mid },
      { latitude: 11, longitude: 71 }] }],
    sections: [{ sectionType: "TRAVEL_MODE", travelMode: "truck" },
      { sectionType: "TOLL", startPointIndex: 0, endPointIndex: 2 }],
  }] }, retrievedAtIso: instant, latencyMs: 1 }, {}, now())[0];
}
const input = {
  route: route(), profile: { axleCount: 3, grossVehicleWeightKg: 20000 },
  toll: { vehicleClass: "3AxlesTruck", paymentMethod: "FASTag" },
};
const plaza = {
  id: "p", code: "123456", name: "Synthetic", lat: 10.5, lon: 70.5, active: true,
  confidence: "complete", source: "nhai", rates: [200,250,400,600],
  from: "2030-01-01T00:00:00Z", until: "2030-04-01T00:00:00Z",
};
const cards = { sourceUrl: "https://nhai.gov.in/", verifiedAtIso: instant, revisionDue: "2030-04-01",
  cards: [{ code: plaza.code, name: plaza.name, from: "2030-01-01", rates: [215,250,425,625] }] };
function service(plazas = [plaza], official = cards, nhai) {
  const dataset = createDataset({ version: "2030-01-01", plazas }, official);
  return createTollService({ dataset, nhai, now });
}

it("projects to a segment interior rather than the nearest vertex", () => {
  const [hit] = crossings([[70,10.5],[71,10.5]], [{ ...plaza, lat:10.5001 }]);
  assert.ok(hit.distance > 11 && hit.distance < 12);
  assert.equal(hit.position, 0.5);
  assert.equal(hit.bearing, 90);
});

it("collapses consecutive vertices and duplicate records", () => {
  assert.equal(crossings([[70,10.5],[70.5,10.5],[70.5001,10.5],[71,10.5]], [plaza,plaza]).length, 1);
});

it("retains genuine out-and-back crossings in travel order", async () => {
  const coordinates = [[70,10.5],[71,10.5],[70,10.5]];
  const repeated = { ...route(), routeId: geometryId(coordinates), routeGeometry: { type:"LineString", coordinates },
    tollSections: [{ type:"TOLL",start:0,end:1 },{ type:"TOLL",start:1,end:2 }] };
  const r = await service().evaluate({ ...input, route: repeated });
  assert.equal(r.totalTollInr, 500);
  assert.deepEqual(r.plazas.map(p => p.bearingDegrees), [90,270]);
});

for (const [axleCount, expected] of [[2,215],[3,250],[4,425],[6,425],[7,625],[8,625]]) {
  it("uses the reviewed single-journey row for "+axleCount+" axles", async () => {
    const r = await service().evaluate({ ...input, profile:{ axleCount },
      toll:{ ...input.toll, vehicleClass: axleCount+"AxlesTruck" } });
    assert.equal(r.status, "estimated");
    assert.equal(r.totalTollInr, expected);
    assert.equal(r.plazas[0].verifiedAtIso, instant);
  });
}

it("unreviewed class labels cannot price 3 axles but explicit 4-6 rates can be used", async () => {
  const s = service([plaza], {cards:[]});
  assert.equal((await s.evaluate(input)).status, "unavailable");
  const r = await s.evaluate({ ...input, profile:{ axleCount:4 },
    toll:{ ...input.toll, vehicleClass:"4AxlesTruck" } });
  assert.equal(r.totalTollInr,400);
});

it("rejects missing, ambiguous, outdated or incompatible evidence", async () => {
  const s = service();
  for (const override of [
    { profile: { axleCount:2 } }, { route:route(70.7) },
    { route: { ...input.route, routeId:"other" } },
    { route: { ...input.route, tollSections:[] } },
    { route: { ...input.route, tollSections:[{ type:"TOLL",start:0,end:0 }] } },
    { route: { ...input.route, tollSections:[{ type:"TOLL_VIGNETTE",start:0,end:2 }] } },
    { toll: { ...input.toll, paymentMethod:"cash" } },
  ]) assert.equal((await s.evaluate({ ...input,...override })).totalTollInr, null);
  for (const svc of [
    service([]), service([{ ...plaza,active:false }]), service([{ ...plaza,confidence:"partial" }]),
    service([plaza,{ ...plaza,id:"q" }]), service([{ ...plaza,lon:70.5007 }]),
    service([plaza],{ ...cards,revisionDue:"2029-12-31" }),
  ]) assert.equal((await svc.evaluate(input)).status, "unavailable");
});

it("missing local snapshot preserves manual fallback", async () => {
  const s = createTollService({ dataset:createDataset(null), now });
  const manual = { ...input.toll,routeId:input.route.routeId,totalTollInr:0,confirmedAtIso:instant,
    expiresAtIso:plaza.until,ownerConfirmed:true,evidence:"Synthetic receipt" };
  assert.equal((await s.evaluate(input)).totalTollInr,null);
  const r = await s.evaluate({ ...input,toll:{ ...input.toll,manual:[manual] } });
  assert.equal(r.totalTollInr,0);
  assert.equal(r.source,"owner_confirmed");
});

const valid = {
  ...input.toll, validFromIso: instant, validUntilIso: "2030-02-01T00:00:00Z",
  verifiedAtIso: instant, direction: "east", sourceUrl: "https://nhai.gov.in/synthetic-test-only",
};
const tariff = { ...valid, plazaId: "P", plazaName: "Synthetic", amountInr: 250 };
const coverage = { ...valid, routeId: input.route.routeId, complete: true, plazaIds: ["P"], grossVehicleWeightKg: 20000 };
function fallback(record = tariff, inventory = coverage) {
  return service([], cards, createNhaiTariffService({ tariffs: [record], coverage: [inventory] }));
}

it("uses exact direction, category, effective tariff and complete evidence", async () => {
  const r = await fallback().evaluate(input);
  assert.equal(r.status, "verified");
  assert.equal(r.totalTollInr, 250);
  assert.equal(r.plazas[0].verifiedAtIso, instant);
  assert.equal((await fallback().evaluate({ ...input, route: route(70.7) })).status, "unavailable");
  assert.throws(() => fallback({ ...tariff, sourceUrl: "https://nhai.gov.in.example.com" }));
});

it("rejects expired tariffs, direction mismatch and incomplete coverage", async () => {
  for (const s of [
    fallback({ ...tariff, validUntilIso: instant }),
    fallback({ ...tariff, direction: "west" }),
    fallback(tariff, { ...coverage, plazaIds: ["P","Q"] }),
    fallback(tariff, { ...coverage, vehicleClass: "2AxlesTruck" }),
    fallback(tariff, { ...coverage, grossVehicleWeightKg: 22000 }),
  ]) assert.equal((await s.evaluate(input)).totalTollInr, null);
});

it("manual estimate is confirmed, time limited and applies to one route only", async () => {
  const s = service([]);
  const manual = { ...input.toll, routeId: input.route.routeId, confirmedAtIso: instant,
    ownerConfirmed: true, expiresAtIso: valid.validUntilIso, evidence: "Synthetic receipt", totalTollInr: 120 };
  const toll = { ...input.toll, manual: [manual] };
  const r = await s.evaluate({ ...input, toll });
  assert.equal(r.source, "owner_confirmed");
  assert.equal(r.status, "estimated");
  assert.equal((await s.evaluate({ ...input, toll, route: route(70.9) })).totalTollInr, null);
  manual.expiresAtIso = instant;
  assert.equal((await s.evaluate({ ...input, toll })).totalTollInr, null);
});

it("HTTP preview isolates alternatives, completes leased costs and never duplicates spot tolls", async t => {
  const plan = syntheticRequest();
  const spot = structuredClone(plan.vehicleCandidates[0]);
  spot.vehicleId = "vendor";
  spot.ownershipType = "spot";
  spot.spotQuotation = { quotationId: "Q", amountInr: 3600, validUntilIso: valid.validUntilIso,
    includedExpenses: ["fuel","driver","tolls","handling","maintenance"], excludedExpenses: [] };
  plan.vehicleCandidates.push(spot);
  const good = route(), bad = route(70.7);
  const tollService = service();
  const server = createApp({
    routingService: { getRoutes: async ({ vehicles }) => ({ plan, evaluatedAtIso: instant,
      groups: vehicles.map(v => ({ ...v, routes: [good,bad] })) }) },
    tollService,
    resolveQuotation: () => ({ vehicleId: "vendor", quotationId: "Q", currency: "INR",
      shipmentId: plan.shipment.shipmentId, origin: plan.shipment.origin, destination: plan.shipment.destination }),
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const res = await fetch("http://127.0.0.1:" + server.address().port + "/api/v1/optimization/routes/preview", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ request: plan, vehicles: plan.vehicleCandidates.map(v => ({
      vehicleId: v.vehicleId, paidDutyMinutes: 150, truckProfile: input.profile, toll: input.toll,
    })) }),
  });
  assert.equal(res.status, 200);
  const { candidates } = await res.json();
  assert.equal(candidates.length, 4);
  const [leased, incomplete, vendor, covered] = candidates;
  assert.equal(leased.financialEvaluation.totalIncrementalExpenditureInr, 3050);
  assert.equal(leased.financialEvaluation.estimatedContributionInr, 1450);
  assert.equal(incomplete.financialEvaluation.knownSubtotalInr, 2800);
  assert.equal(incomplete.financialEvaluation.estimatedContributionInr, null);
  assert.equal(incomplete.routeId, bad.routeId);
  assert.equal(vendor.financialEvaluation.totalIncrementalExpenditureInr, 3600);
  assert.equal(covered.financialEvaluation.totalIncrementalExpenditureInr, 3600);
});

it("unreadable NHAI data preserves preview availability and cannot verify a tariff", async () => {
  const { loadNhaiTariffs } = require("../src/tolls/nhaiTariffService");
  const s = service([], cards, loadNhaiTariffs(__dirname + "/nonexistent-synthetic-file.json"));
  const r = await s.evaluate(input);
  assert.equal(r.complete, false);
  assert.ok(r.warnings.includes("NHAI_LOOKUP_FAILED"));
});

it("requires explicit owner confirmation and rejects unbound shipment values", () => {
  const { TollOptions } = require("../src/tolls/schemas");
  const claim = { ...input.toll, totalTollInr: 0, confirmedAtIso: instant,
    expiresAtIso: valid.validUntilIso, evidence: "Synthetic confirmation", routeId: input.route.routeId };
  assert.equal(TollOptions.safeParse({ ...input.toll, manual: [claim] }).success, false);
  assert.equal(TollOptions.safeParse({ ...input.toll, manual: [{ ...claim, ownerConfirmed: true }] }).success, true);
  assert.equal(TollOptions.safeParse({ ...input.toll, totalTollInr: 0 }).success, false);
});

it("reports candidates without pricing a non-truck section", async () => {
  const r = await service().evaluate({ ...input, skipReason:"UNSUPPORTED_TRUCK_SECTION" });
  assert.equal(r.potentialPlazas[0].plazaId, "p");
  assert.equal(r.totalTollInr, null);
});

it("rejects old snapshots and mixed tariff windows", async () => {
  const truck = { ...input, profile:{ axleCount:4 }, toll:{ ...input.toll, vehicleClass:"4AxlesTruck" } };
  const dataset = createDataset({ version:"2028-01-01", plazas:[plaza] }, {cards:[]});
  assert.equal(dataset.lookup({ ...truck, paymentMethod:"FASTag" },now()).warning,"TARIFF_UNAVAILABLE");
  const mixed = service([{ ...plaza, until:"2030-01-01T03:00:00Z" }],{cards:[]});
  assert.equal((await mixed.evaluate(truck)).totalTollInr,null);
});

it("duplicate geometry vertices preserve TomTom section indices", () => {
  const { routeGeometry } = require("../src/routing/geometry");
  const p = { latitude:10, longitude:70 };
  const { tollSections } = routeGeometry([{ points:[p,p,{ ...p,longitude:71 }] }],
    [{ sectionType:"TOLL", startPointIndex:1,endPointIndex:2 }]);
  assert.deepEqual(tollSections,[{type:"TOLL",start:0,end:1}]);
});
