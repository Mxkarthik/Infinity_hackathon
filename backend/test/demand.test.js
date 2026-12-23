const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createApp } = require("../src/server");
const { createDemandService } = require("../src/demand/demandService");
const { loadHistory } = require("../src/demand/dataLoader");
const { shift, features } = require("../src/demand/featureEngineering");
const { empiricalRange, score } = require("../src/demand/evaluationMetrics");
const { fitRidge } = require("../src/demand/ridgeRegression");
const { PlanningRequestSchema } = require("../src/optimization/schemas");
const { syntheticRequest } = require("./fixtures/planning");
const demo = require("../data/demand/synthetic-v1.json");

const now = () => Date.parse("2025-07-30T12:00:00Z");
const lane = { originHub:"Anakapalli", destinationHub:"Hyderabad", cargoCategory:"general" };
const query = {...lane, predictionDate:"2025-07-30"};
const series = fn => Array.from({length:210}, (_,i) => ({
  ...lane, date:shift("2025-01-01",i), actualDemandKg:fn(i), source:"synthetic-test", isSynthetic:true,
}));
const run = (records, input = query) => createDemandService({records,now}).forecast(input);

test("demo spans three directional series and labels all records", () => {
  assert.equal(demo.length,630);
  assert.ok(demo.every(r => r.isSynthetic));
  for (const dates of loadHistory(demo).values()) {
    assert.equal(dates.size,210);
    assert.ok([...dates.values()].some(r => r.actualDemandKg === 0));
  }
  const forward = run(demo);
  const reverse = run(demo,{...query,originHub:"Hyderabad",destinationHub:"Anakapalli"});
  assert.notEqual(forward.predictedDemandKg,reverse.predictedDemandKg);
  assert.equal(forward.provenance.count,210);
  assert.equal(forward.isSynthetic,true);
  assert.deepEqual(forward,run(demo.slice().reverse()));
});

test("constant demand favors a simple baseline on ties", () => {
  const r = run(series(() => 123));
  assert.equal(r.selectedModel,"seasonalNaive");
  assert.equal(r.predictedDemandKg,123);
  assert.equal(r.performance.ridge.test.maeKg,0);
  assert.equal(r.forecastRange.lowerKg,123);
});

test("weekly seasonality including explicit zeros is exact at lag seven", () => {
  const r = run(series(i => 500 * (i % 7)));
  assert.equal(r.predictedDemandKg,0);
  assert.equal(r.performance.seasonalNaive.validation.maeKg,0);
  assert.ok(r.performance.movingAverage7.validation.maeKg > 0);
});

test("calendar features exclude the target day", () => {
  const records = series(i => i + 1);
  const history = new Map(records.map(r => [r.date,r]));
  assert.deepEqual(features(history,"2025-01-29"),[28,22,15,25,14.5,0,0,1,0,0,0]);
  history.delete("2025-01-20");
  assert.equal(features(history,"2025-01-29"),null);
});

test("spikes count as error, WAPE is null over all zero actuals", () => {
  const r = run(series(i => i === 209 ? 28000 : 0));
  assert.equal(r.performance.seasonalNaive.test.maeKg,1000);
  assert.equal(r.performance.seasonalNaive.test.wapePercent,100);
  assert.equal(r.performance.ridge.validation.wapePercent,null);
  assert.equal(score([{x:[],y:0}],() => 3).metrics.rmseKg,3);
  assert.equal(empiricalRange(20,[1,2]),null);
});

test("gaps invalidate affected windows without zero filling", () => {
  const records = series(() => 50);
  records.splice(50,1);
  const r = run(records);
  assert.equal(r.partitions.train.count,126 - 29);
  assert.equal(r.predictedDemandKg,50);
  assert.equal(run(records.slice(0,-1)).reason,"incomplete_recent_history");
});

test("short, unknown, invalid and duplicate history fail closed", () => {
  const records = series(() => 50);
  assert.equal(run(records.slice(-60)).status,"insufficient_data");
  assert.equal(run(records,{...query,cargoCategory:"missing"}).reason,"unknown_lane_or_category");
  assert.throws(() => loadHistory([...records,records[0]]));
  assert.throws(() => loadHistory([{...records[0],actualDemandKg:-1}]));
  assert.equal(run([]).reason,"history_unavailable");
  assert.equal(run(records,{...query,predictionDate:"2025-07-31"}).reason,"requires_completed_prior_day");
});

test("future and target observations cannot change a historical forecast or provenance", () => {
  const q = {...query,predictionDate:"2025-07-01"};
  const before = demo.filter(r => r.date < q.predictionDate);
  const altered = demo.map(r => r.date < q.predictionDate ? r :
    {...r,actualDemandKg:999999,source:"future"});
  assert.deepEqual(run(before,q),run(altered,q));
  assert.equal(run(before,q).status,"success");
});

test("validation selects ridge despite better seasonal test MAE, independent of test labels", () => {
  const first = run(demo);
  assert.equal(first.selectedModel,"ridge");
  assert.ok(first.performance.seasonalNaive.test.maeKg < first.performance.ridge.test.maeKg);
  const second = run(demo.map(r => r.date < "2025-07-02" ? r : {...r,actualDemandKg:0}));
  assert.equal(second.selectedModel,first.selectedModel);
  for (const name of Object.keys(first.performance)) {
    assert.deepEqual(first.performance[name].validation,second.performance[name].validation);
  }
});

test("ridge extrapolation is nonnegative", () => {
  const fit = fitRidge([{x:[1],y:100},{x:[2],y:0}]);
  assert.equal(fit([5]),0);
});

test("planning scenario preserves confirmed weight and accounts for secured spot capacity", () => {
  const rows = series(() => 12000);
  const r = run(rows,{...query,confirmedCargoKg:8000,availableLeasedCapacityKg:9000,securedSpotCapacityKg:500});
  assert.equal(r.scenario.potentialCapacityShortageKg,3000);
  assert.equal(r.scenario.additionalSpotCapacityRequiredKg,2500);
  const plan = PlanningRequestSchema.parse({...syntheticRequest(),demand:r.scenario.demand});
  assert.equal(plan.shipment.confirmedCargoKg,8000);
  assert.equal(plan.demand.unconfirmedForecastRemainderKg,4000);
  const lower = run(rows,{...query,confirmedCargoKg:15000});
  assert.equal(lower.predictedDemandKg,12000);
  assert.equal(lower.scenario.demand.forecastLaneDemandKg,15000);
  assert.equal(lower.scenario.demand.unconfirmedForecastRemainderKg,0);
  assert.equal(lower.scenario.additionalSpotCapacityRequiredKg,null);
  assert.equal(run(rows).scenario,null);
});

test("forecast and metrics HTTP contracts, validation and unknown lane", async t => {
  const proxyToken = "hosted-proxy-token-that-is-long-enough-for-demand-tests";
  const privateRows = demo.map(row => ({...row, source:"private-test", isSynthetic:false}));
  const server = createApp({
    demandRecords:privateRows, syntheticDemandRecords:demo, strategyProxyToken:proxyToken, now,
  }).listen(0,"127.0.0.1");
  t.after(() => server.close());
  await once(server,"listening");
  const base = "http://127.0.0.1:"+server.address().port+"/api/v1/demand";
  const headers = {
    Authorization:"Bearer "+proxyToken,
    "X-VQ-Demo-Session":"a".repeat(32),
    "Content-Type":"application/json",
  };
  const post = body => fetch(base+"/forecast",{method:"POST",headers,
    body:JSON.stringify(body)});
  const unauthorized = await fetch(base+"/forecast",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify(query)});
  assert.equal(unauthorized.status,401);
  const response = await post(query);
  const r = await response.json();
  assert.equal(r.status,"success");
  assert.deepEqual(r.provenance.sources,["synthetic-demo-v1"]);
  const internal = await (await fetch(base+"/forecast",{
    method:"POST",
    headers:{"Authorization":"Bearer "+proxyToken,"Content-Type":"application/json"},
    body:JSON.stringify(query),
  })).json();
  assert.deepEqual(internal.provenance.sources,["private-test"]);
  const metrics = await (await fetch(base+"/model/metrics?"+new URLSearchParams(query),{
    headers:{"Authorization":"Bearer "+proxyToken,"X-VQ-Demo-Session":"a".repeat(32)},
  })).json();
  assert.deepEqual(metrics.performance,r.performance);
  assert.equal(metrics.predictedDemandKg,undefined);
  assert.equal((await fetch(base+"/model/metrics")).status,401);
  for (const invalid of [{predictionDate:"2025-02-29"},{confirmedCargoKg:-1},{actualDemandKg:50}]) {
    assert.equal((await post({...query,...invalid})).status,400);
  }
  const unknown = await (await post({...query,originHub:"unknown"})).json();
  assert.equal(unknown.status,"insufficient_data");
  assert.equal(unknown.predictedDemandKg,null);
});

test("moving average adapts faster to a sustained level change than frozen constant training", () => {
  const result = run(series(i => i < 154 ? 100 : 200));
  assert.equal(result.selectedModel,"movingAverage7");
  assert.equal(result.predictedDemandKg,200);
});

test("mixed provenance stays labelled and incomplete validation omits a residual range", () => {
  const rows = series(() => 50);
  for (const row of rows) row.isSynthetic = false;
  rows[0].isSynthetic = true;
  rows.splice(140,1);
  const result = run(rows);
  assert.equal(result.isSynthetic,true);
  assert.equal(result.partitions.validation.count,13);
  assert.equal(result.status,"insufficient_data");
  const lessSparse = series(() => 50);
  lessSparse.splice(137,1);
  const r = run(lessSparse);
  assert.equal(r.status,"success");
  assert.equal(r.partitions.validation.count,16);
  assert.equal(r.forecastRange,null);
});
