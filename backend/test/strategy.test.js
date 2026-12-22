const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createApp } = require("../src/server");
const { createStrategyRepository } = require("../src/strategy/strategyRepository");
const { compare } = require("../src/strategy/strategyComparator");
const {fixture, manual, start, end, update} = require("./fixtures/strategy");

test("fuel, revenue and traffic changes produce signed paise comparisons and immutable history", async () => {
  const f = fixture();
  const first = await f.create();
  assert.equal(first.result.financialSummary.modeledExpenditureInr,3050);
  f.state.minutes = 125;
  const second = await f.revise(first,{dieselPriceInrPerLitre:98,allowTollRoads:false});
  const c = second.comparison;
  assert.equal(c.after.costInr,3110);
  assert.equal(c.after.contributionInr,1390);
  assert.equal(c.costSavingInr,-60);
  assert.equal(c.costSavingPercent,-1.97);
  assert.equal(c.contributionImprovementInr,-60);
  assert.equal(c.completionChangeMinutes,5);
  assert.equal(c.slackChangeMinutes,-5);
  assert.ok(c.changedEvidence.includes("travelDurationMinutes"));
  assert.equal(f.state.allowTollRoads,false);
  const third = await f.revise(second,{freightRevenueInr:3000.01},"revenue");
  assert.equal(third.comparison.contributionImprovementInr,-1499.99);
  assert.equal(third.comparison.after.contributionInr,-109.99);
  assert.equal(third.parentRevision,2);
  first.request.shipment.freightRevenueInr = 0;
  const rows = f.service.revisions("demo",first.strategyId);
  assert.equal(rows[0].request.shipment.freightRevenueInr,4500);
  assert.equal(rows[0].request.operationalCosts.dieselPriceInrPerLitre,95);
  assert.equal(rows[1].request.operationalCosts.dieselPriceInrPerLitre,98);
  assert.equal(f.state.calls,3);
});

test("trusted availability refresh replaces leased vehicle with valid spot quote", async () => {
  const f = fixture({spot:true});
  const first = await f.create();
  f.fleet[0].availabilityStatus = "unavailable";
  const second = await f.revise(first,{refreshEvidence:true});
  assert.equal(second.comparison.costSavingInr,-550);
  assert.equal(second.comparison.after.driverId,"other-driver");
  assert.match(second.comparison.trace.join(" "),/unavailable/);
  f.fleet[1].vehicle.spotQuotation.amountInr = 3500;
  const third = await f.revise(second,{vehicleSelectionMode:"spot_only"},"quote");
  assert.equal(third.comparison.costSavingInr,100);
  assert.ok(third.comparison.changedEvidence.includes("quotation"));
});

test("stricter deadline records failure without carrying the old recommendation forward", async () => {
  const f = fixture();
  const first = await f.create();
  const next = await f.revise(first,{deliveryDeadlineIso:"2030-01-01T04:40:00Z"});
  assert.equal(next.status,"no_feasible_plan");
  assert.equal(next.result.recommendedStrategy,null);
  assert.equal(next.comparison.costSavingInr,null);
  assert.match(next.comparison.trace.join(" "),/missed_deadline/);
  assert.deepEqual(f.service.revisions("demo",first.strategyId)[0],first);
  assert.deepEqual(f.service.latest("demo",first.strategyId),next);
});

test("cargo changes need newly scoped evidence", async () => {
  const f = fixture();
  const first = await f.create();
  const next = await f.revise(first,{confirmedCargoKg:8100});
  assert.equal(next.status,"insufficient_data");
  assert.equal(next.request.demand.unconfirmedForecastRemainderKg,0);
  assert.equal(next.comparison.contributionImprovementInr,null);
});

test("route-specific owner confirmation resolves missing toll without modifying fleet", async () => {
  const f = fixture({toll:false});
  const first = await f.create();
  assert.equal(first.status,"insufficient_data");
  const ownerToll = {...manual,vehicleId:"test-truck"};
  for (const override of [{vehicleClass:"2AxlesTruck"},{routeId:"wrong"},{expiresAtIso:start},{ownerConfirmed:false}]) {
    await assert.rejects(async () => f.revise(first,{ownerToll:{...ownerToll,...override}}));
  }
  const next = await f.revise(first,{ownerToll});
  assert.equal(next.status,"success");
  assert.equal(next.result.recommendedStrategy.tollResult.source,"owner_confirmed");
  assert.equal(next.comparison.costSavingInr,null);
  assert.equal(next.comparison.after.costInr,3050);
  assert.deepEqual(f.fleet[0].toll.manual,[]);
  assert.equal((await f.revise(next,{refreshEvidence:true},"again")).status,"success");
});

test("concurrent replay coalesces and conflicting keys cannot fork history", async () => {
  const f = fixture();
  const [a,b] = await Promise.all([f.create(),f.create()]);
  assert.deepEqual(a,b);
  assert.equal(f.state.calls,1);
  const changes = {dieselPriceInrPerLitre:99};
  const writes = await Promise.allSettled([f.revise(a,changes),f.revise(b,changes),f.revise(a,changes,"rival")]);
  assert.equal(writes.filter(w => w.status === "fulfilled").length,2);
  assert.equal(writes[2].reason.code,"REVISION_CONFLICT");
  assert.equal(f.state.calls,3);
  assert.deepEqual(await f.revise(a,changes),writes[0].value);
  await assert.rejects(f.revise(a,{refreshEvidence:true}),{code:"IDEMPOTENCY_KEY_REUSED"});
  await assert.rejects(f.revise(a,changes,"stale"),{code:"REVISION_CONFLICT"});
  assert.equal(f.service.revisions("demo",a.strategyId).length,2);
  assert.throws(() => f.service.latest("other",a.strategyId),{code:"STRATEGY_NOT_FOUND"});
});

test("capacity guards retain existing revisions", async () => {
  const f = fixture({repository:createStrategyRepository({maxStrategies:1,maxRevisions:1})});
  const first = await f.create();
  await assert.rejects(f.revise(first,{refreshEvidence:true}),{code:"STRATEGY_CAPACITY"});
  await assert.rejects(f.service.create("demo","different",f.request),{code:"STRATEGY_CAPACITY"});
  assert.deepEqual(await f.create(),first);
});

test("zero denominator and missing comparisons", () => {
  const row = cost => ({status:"success",recommendedStrategy:{modeledExpenditureInr:cost},
    constraintResults:[],rejectedCandidates:[]});
  const result = compare(row(0),row(0.01),{});
  assert.equal(result.costSavingInr,-0.01);
  assert.equal(result.costSavingPercent,null);
  assert.equal(result.distanceChangeKm,null);
});

test("controlled demo HTTP endpoints validate keys, forbid arbitrary updates and report conflicts", async t => {
  const token = "synthetic-local-test-token-123456789";
  const f = fixture();
  const server = createApp({...f.deps,strategyDemoToken:token}).listen(0,"127.0.0.1");
  t.after(() => server.close());
  await once(server,"listening");
  const base = "http://127.0.0.1:"+server.address().port+"/api/v1/strategies";
  async function call(path,body,key,status,secret=token) {
    const headers = {"Content-Type":"application/json",Authorization:"Bearer "+secret};
    if (key) headers["Idempotency-Key"] = key;
    const res = await fetch(base+path,{headers,method:body?"POST":"GET",body:body ? JSON.stringify(body) : undefined});
    assert.equal(res.status,status);
    return res.json();
  }
  await call("",f.request,"key",401,"wrong");
  await call("",f.request,null,400);
  const first = await call("",f.request,"key",201);
  const path = "/"+first.strategyId;
  assert.deepEqual(await call(path,null,null,200),first);
  const edit = path+"/reevaluate";
  for (const changes of [{},{availabilityStatus:"available"},{eligibilityStatus:"eligible"},{spotQuotation:{}},
    {dieselPriceInrPerLitre:-1},{deliveryDeadlineIso:"2029-01-01T00:00:00Z"},{pinnedVehicleId:"unknown"}]) {
    await call(edit,update(changes),"bad",400);
  }
  const revised = await call(edit,update({refreshEvidence:true}),"next",200);
  assert.equal(revised.revision,2);
  await call(edit,update({refreshEvidence:true}),"late",409);
  assert.deepEqual((await call(path+"/revisions",null,null,200)).revisions,[first,revised]);
  await call("/missing",null,null,404);
});

test("cargo and deadline edits preserve distinct hard limits", async () => {
  const f = fixture();
  const first = await f.create();
  const next = await f.revise(first,{confirmedCargoKg:7000,deliveryDeadlineIso:end});
  const hard = next.request.constraints.hardConstraints;
  assert.equal(hard.minPayloadKg,8000);
  assert.equal(hard.latestDeliveryDeadlineIso,first.request.constraints.hardConstraints.latestDeliveryDeadlineIso);
});

test("expired before arrival is not sufficient toll evidence", async () => {
  const f = fixture({toll:false});
  const first = await f.create();
  const ownerToll = {...manual,vehicleId:"test-truck",expiresAtIso:"2030-01-01T03:00:00Z"};
  const second = await f.revise(first,{ownerToll});
  assert.equal(second.status,"insufficient_data");
  assert.equal(second.result.rejectedCandidates[0].tollResult.totalTollInr,null);
});

test("failed work releases replay key, byte capacity rejects appends", async () => {
  const repo = createStrategyRepository({ maxBytes:256 });
  const operation = {owner:"demo",key:"initial",payload:{}};
  await assert.rejects(repo.write(operation,() => { throw new Error("retry"); }),/retry/);
  await assert.rejects(repo.write(operation,() => ({body:"x".repeat(300)})),{code:"STRATEGY_CAPACITY"});
  const row = await repo.write(operation,() => ({body:"small"}));
  assert.equal(row.revision,1);
});
