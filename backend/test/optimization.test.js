const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createApp } = require("../src/server");
const { createOptimizationService } = require("../src/optimization/optimizationService");
const { solveAssignment } = require("../src/optimization/assignmentSolver");
const { syntheticRequest } = require("./fixtures/planning");

// Synthetic fleet, route and toll evidence. Real finance and optimization services.
const instant = "2030-01-01T02:30:00Z";
const end = "2030-01-02T00:00:00Z";
function record(vehicleId = "leased", amountInr) {
  const { shipment, vehicleCandidates: [vehicle] } = syntheticRequest();
  const { shipmentId, origin, destination, confirmedCargoKg } = shipment;
  vehicle.vehicleId = vehicleId;
  vehicle.driver.driverId = "driver-" + vehicleId;
  const r = {
    shipmentId, origin, destination, confirmedCargoKg, vehicle,
    paidDutyMinutes: 150, source: "synthetic", isSynthetic: true, verifiedAtIso: instant,
    validUntilIso: end, availabilityStatus: "available", approvedRouteIds: ["r","s"],
    truckProfile: { heightMetres: 3, widthMetres: 2, lengthMetres: 8, grossVehicleWeightKg: 14000, axleCount: 3 },
  };
  if (amountInr !== undefined) {
    vehicle.ownershipType = "spot";
    vehicle.spotQuotation = { quotationId: "q", amountInr, validUntilIso: end,
      includedExpenses: ["fuel","driver","toll","handling","maintenance"], excludedExpenses: [] };
    r.quotationScope = { quotationId: "q", vehicleId, shipmentId, origin, destination, currency: "INR" };
  }
  return r;
}
function request(records) {
  return { ...syntheticRequest(), vehicleCandidates: records.map(r => structuredClone(r.vehicle)) };
}
function deps(fleetEvidence, price = 250, alternatives = [{}]) {
  return {
    fleetEvidence, now: () => Date.parse(instant),
    routingService: { async getRoutes({request: plan, vehicles}) {
      const routes = alternatives.map(extra => ({
        routeId: "r", provider: "synthetic", distanceKm: 100, travelDurationMinutes: 120,
        routeGeometry: {type:"LineString", coordinates:[[70,10],[71,11]]},
        departureTimeIso: instant, retrievedAtIso: instant, trafficExpiresAtIso: "2030-01-01T02:35:00Z",
        truckProfileCompleteness: "complete", trafficDataStatus: "current_estimate",
        routeWarnings: ["TRUCK_RESTRICTIONS_NOT_FULLY_VERIFIED"], ...extra,
      }));
      return {plan, evaluatedAtIso: instant, groups: vehicles.map(v => ({...v, routes}))};
    }},
    tollService: { evaluate: ({route}) => ({
      routeId: route.routeId, retrievedAtIso: instant, source: "synthetic", currency: "INR",
      status: price === null ? "unavailable" : "estimated", totalTollInr: price, complete: price !== null,
    }) },
  };
}
function evaluate(records, plan = request(records), ...args) {
  return createOptimizationService(deps(records,...args)).evaluate(plan);
}

test("leased wins on complete expenditure and preserves route evidence", async () => {
  const records = [record(), record("spot",3600)];
  const plan = request(records);
  plan.vehicleCandidates[1].spotQuotation.amountInr = 1;
  const result = await evaluate(records,plan);
  assert.equal(result.recommendedStrategy.vehicleId,"leased");
  assert.equal(result.recommendedStrategy.tollResult.status,"estimated");
  assert.equal(result.financialSummary.modeledExpenditureInr,3050);
  assert.equal(result.financialSummary.estimatedContributionInr,1450);
  assert.equal(result.financialComparison[0].additionalCostInr,550);
});

test("cheaper spot wins and quote covers missing toll", async () => {
  const records = [record(), record("spot",2900)];
  assert.equal((await evaluate(records)).recommendedStrategy.vehicleId,"spot");
  const result = await evaluate(records,undefined,null);
  assert.equal(result.financialSummary.modeledExpenditureInr,2900);
  assert.ok(result.rejectedCandidates[0].reasons.includes("unknown_toll"));
  assert.ok(result.warnings.some(w => w.id === "unresolved"));
  assert.equal((await evaluate([record()],undefined,null)).status,"insufficient_data");
});

test("unavailable cheapest truck excluded despite client eligibility", async () => {
  const records = [record(), record("spot",3600)];
  records[0].availabilityStatus = "maintenance";
  assert.equal((await evaluate(records)).recommendedStrategy.vehicleId,"spot");
});

for (const [reason, change, unresolved] of [
  ["insufficient_payload", r => r.vehicle.payloadCapacityKg = 7999],
  ["driver_unavailable", r => r.vehicle.driver.availabilityStatus = "on_trip"],
  ["insufficient_driver_duty", r => r.vehicle.driver.remainingPermittedDutyMinutes = 149],
  ["missed_deadline", (_,h) => h.deliveryAllowanceMinutes = 149],
  ["vehicle_category", r => r.vehicle.vehicleType = "van"],
  ["selection_mode", (_,h) => h.vehicleSelectionMode = "leased_only"],
  ["quotation_expired", r => r.vehicle.spotQuotation.validUntilIso = instant],
  ["quotation_scope", r => r.quotationScope.origin = "other"],
  ["unverified_quotation", r => delete r.quotationScope, true],
  ["repositioning_unverified", r => r.vehicle.requiresRepositioning = true, true],
  ["truck_restriction", r => r.prohibitedRouteIds = ["r"]],
  ["route_clearance_unverified", r => r.approvedRouteIds = [], true],
  ["stale_fleet_evidence", r => r.validUntilIso = instant, true],
]) test(reason, async () => {
  const r = record("spot",2000);
  const plan = request([r]);
  change(r,plan.constraints.hardConstraints);
  const result = await evaluate([r],plan);
  assert.equal(result.status,unresolved ? "insufficient_data" : "no_feasible_plan");
  assert.ok(result.rejectedCandidates[0].reasons.includes(reason));
});

test("equal cost uses completion then stable ID, independent of input order", async () => {
  const records = [record("z"),record("a")];
  for (const order of [records, records.slice().reverse()]) {
    const result = await evaluate(order,undefined,250,[{}, {routeId:"s",travelDurationMinutes:115}]);
    assert.equal(result.recommendedStrategy.vehicleId,"a");
    assert.equal(result.recommendedStrategy.routeId,"s");
    assert.equal(result.alternatives.length,3);
  }
});

function group(shipmentId, rows) {
  return { shipmentId, candidates: rows.map(([vehicleId,costPaise,driverId = vehicleId],i) => ({
    shipmentId, vehicleId, driverId, id: shipmentId + i, costPaise, status:"feasible", completionMinutes:10,
  })) };
}
const trap = [group("A",[["shared",800000],["spotA",1200000]]),
  group("B",[["shared",1000000],["spotB",1800000]])];
test("greedy trap solved exactly", () => {
  const r = solveAssignment(trap);
  assert.deepEqual([r.greedyPaise,r.bestFeasiblePaise,r.savingsPaise],[2600000,2200000,400000]);
  assert.deepEqual(r.assignments.map(c => c.vehicleId),["spotA","shared"]);
  assert.ok(r.search.optimalityEstablished && r.search.prunedNodes);
});

test("vehicle and driver conflicts independently prevent reuse", () => {
  for (const row of [["v",1,"other"],["other",1,"d"]]) {
    const groups = [group("A",[["v",2,"d"]]),group("B",[row])];
    assert.equal(solveAssignment(groups).status,"no_feasible_plan");
    groups[1].candidates.push({status:"unresolved"});
    assert.equal(solveAssignment(groups).status,"insufficient_data");
  }
});

test("limits never certify greedy or incomplete searches", () => {
  for (const limits of [{timeoutMs:0},{maxNodes:1}]) {
    const r = solveAssignment(trap,limits);
    assert.equal(r.search.completed,false);
    assert.equal(r.search.optimalityEstablished,false);
  }
  const groups = [group("A",[["a",1],["b",2]]),group("B",[["a",1]])];
  assert.equal(solveAssignment(groups,{timeoutMs:0}).status,"insufficient_data");
  assert.equal(solveAssignment(groups).bestFeasiblePaise,3);
});

test("independent exhaustive Cartesian product matches 100 bounded instances", () => {
  let seed = 123;
  const random = n => (seed = seed * 16807 % 2147483647) % n;
  for (let i=0; i<100; i++) {
    const groups = Array.from({length:1+random(5)}, (_,k) => group("s"+k,
      Array.from({length:1+random(4)}, () => ["v"+random(5),random(500),"d"+random(5)])));
    const combinations = groups.reduce((sets,g) => sets.flatMap(s => g.candidates.map(c => [...s,c])),[[]]);
    const costs = combinations.filter(s => ["vehicleId","driverId"].every(key =>
      new Set(s.map(c => c[key])).size === s.length)).map(s => s.reduce((n,c) => n+c.costPaise,0));
    const result = solveAssignment(groups);
    assert.equal(result.bestFeasiblePaise,costs.length ? Math.min(...costs) : null);
    assert.equal(result.search.optimalityEstablished,!!costs.length);
  }
});

test("direct evaluate, recomputed pinned reevaluation, batch and input limits over HTTP", async t => {
  const records = [record(),record("spot",3600)];
  const second = {...record(),shipmentId:"B"};
  const server = createApp(deps([...records,second])).listen(0,"127.0.0.1");
  t.after(() => server.close());
  await once(server,"listening");
  const post = async (op,body,status = 200) => {
    const res = await fetch("http://127.0.0.1:"+server.address().port+"/api/v1/optimization/"+op,
      {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    assert.equal(res.status,status);
    return res.json();
  };
  const a = request(records), b = request([second]);
  b.shipment.shipmentId = "B";
  assert.equal((await post("evaluate",a)).recommendedStrategy.vehicleId,"leased");
  assert.equal((await post("allocate",{requests:[a,b]})).bestFeasiblePaise,665000);
  a.constraints.hardConstraints.pinnedVehicleId = "spot";
  assert.equal((await post("reevaluate",a)).recommendedStrategy.vehicleId,"spot");
  await post("allocate",{requests:[a,a]},400);
  await post("allocate",{requests:Array(6).fill(a)},400);
});

test("synthetic TomTom response through real normalization, owner toll, finance and allocation", async () => {
  const { createRoutingService } = require("../src/routing/routingService");
  const { geometryId } = require("../src/routing/geometry");
  const { createTollService } = require("../src/tolls/tollService");
  const now = () => Date.parse(instant);
  const r = record();
  const routeId = geometryId([[70,10],[71,11]]);
  r.approvedRouteIds = [routeId];
  const profile = {vehicleClass:"3AxlesTruck",paymentMethod:"FASTag"};
  r.toll = {...profile,manual:[{...profile,routeId,confirmedAtIso:instant,expiresAtIso:end,
    totalTollInr:250,ownerConfirmed:true,evidence:"synthetic only"}]};
  const routingService = createRoutingService({now,client:{calculateRoute: async () => ({
    retrievedAtIso:instant,latencyMs:5,data:{routes:[{
      summary:{lengthInMeters:100000,travelTimeInSeconds:7200,trafficDelayInSeconds:900,
        departureTime:instant,arrivalTime:"2030-01-01T04:30:00Z"},
      sections:[{sectionType:"TRAVEL_MODE",travelMode:"truck"}],
      legs:[{points:[{longitude:70,latitude:10},{longitude:71,latitude:11}]}],
    }]},
  })}});
  const tollService = createTollService({now,nhai:{lookup:()=>null},dataset:{lookup:()=>({warning:"TEST"})}});
  const service = createOptimizationService({now,fleetEvidence:[r],routingService,tollService});
  const result = await service.allocate({requests:[request([r])]});
  assert.equal(result.bestFeasiblePaise,305000);
  assert.equal(result.assignments[0].tollResult.source,"owner_confirmed");
  assert.equal(result.assignments[0].financialEvaluation.completionDurationMinutes,150);
});

test("expired traffic or missing fleet record prevents certification", async () => {
  const r = record();
  const stale = await evaluate([r],undefined,250,[{trafficExpiresAtIso:instant}]);
  assert.equal(stale.status,"insufficient_data");
  const service = createOptimizationService(deps([r]));
  const batch = await service.allocate({requests:[request([r,record("unknown")])]});
  assert.equal(batch.status,"success");
  assert.equal(batch.search.optimalityEstablished,false);
  assert.ok(batch.search.unresolved);
});
