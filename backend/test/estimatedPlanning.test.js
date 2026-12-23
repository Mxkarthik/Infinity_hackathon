const {test}=require("node:test");
const assert=require("node:assert/strict");
const {syntheticRequest}=require("./fixtures/planning");
const {evaluateEstimated}=require("../src/optimization/estimatedPlanning");
const {createOptimizationService}=require("../src/optimization/optimizationService");
const {createStrategyService}=require("../src/strategy/strategyService");
const {matchFlow}=require("../src/routing/geometry");
const {createTomTomClient}=require("../src/routing/tomtomClient");
const moment="2030-01-01T02:30:00Z";
function plan(){
  const p=syntheticRequest();
  p.dataMode="mock";p.metadata.planningMode="estimated";
  Object.assign(p.shipment,{sourceMode:"existing_freight",shipmentId:"FR-001",origin:"Anakapalli",destination:"Visakhapatnam"});
  p.vehicleCandidates[0].currentHub="Anakapalli";
  return p;
}
function route(id,km,min,delay){
  return {routeId:id,routeGeometry:{type:"LineString",coordinates:[[70,10],[70.001,10],[70.002,10]]},distanceKm:km,
    travelDurationMinutes:min,trafficDelayMinutes:delay,trafficSegments:[],tollSections:[],routeWarnings:[],provider:"tomtom",
    retrievedAtIso:moment,departureTimeIso:moment,estimatedArrivalTimeIso:new Date(Date.parse(moment)+min*60000).toISOString()};
}
const deps={
  routing:{getRoutes:async({vehicles})=>({groups:vehicles.map(v=>({...v,routes:[route("short",40,60,12),route("long",50,70,0)]}))})},
  tolls:{evaluate:async({route:r})=>({routeId:r.routeId,status:"verified",totalTollInr:100,source:"test_tariff",currency:"INR",retrievedAtIso:moment})},
  now:()=>Date.parse(moment)
};
test("estimated scenario calculates complete paise costs, prioritizes contribution and never verifies synthetic fleet",async()=>{
  const p=plan(), result=await evaluateEstimated(p,deps.routing,deps.tolls,deps.now);
  assert.equal(result.status,"success");
  assert.equal(result.metadata.evaluationMode,"estimated_planning");
  assert.equal(result.metadata.dispatchReady,false);
  const winner=result.recommendedStrategy;
  assert.equal(winner.routeId,"short");
  assert.equal(winner.dispatchReady,false);
  assert.equal(winner.tripEstimate.expectedReturnRevenueInr,2400);
  assert.equal(winner.tripEstimate.returnMatchProbability,.75);
  assert.equal(winner.tripEstimate.trafficFuelLitres,.3);
  assert.equal(winner.tripEstimate.estimatedOutboundCo2Kg,
    winner.tripEstimate.outboundFuelLitres * winner.tripEstimate.assumptions.co2KgPerLitre);
  const lines=Object.values(winner.financialEvaluation.linesPaise).filter(Number.isFinite);
  assert.equal(lines.reduce((a,b)=>a+b,0),Math.round(winner.modeledExpenditureInr*100));
  assert.equal(Math.round((winner.freightRevenueInr-winner.modeledExpenditureInr)*100),Math.round(winner.estimatedContributionInr*100));
  assert.equal(result.alternatives.length,1);
  assert.equal(result.constraintResults.find(c=>c.constraintId==="route").status,"not_applicable");
  assert.equal((await createOptimizationService({fleetEvidence:[]}).evaluate(p)).status,"insufficient_data");
});
test("expired synthetic FR-001 windows rebase only the estimate to a fresh configured allowance",async()=>{
  const p=plan();
  p.shipment.pickupWindowStartIso="2026-12-22T10:00:00+05:30";
  p.shipment.deliveryDeadlineIso="2026-12-22T13:30:00+05:30";
  p.constraints.hardConstraints.earliestDepartureIso=p.shipment.pickupWindowStartIso;
  p.constraints.hardConstraints.latestDeliveryDeadlineIso=p.shipment.deliveryDeadlineIso;
  p.constraints.hardConstraints.deliveryAllowanceMinutes=120;
  let routedRequest;
  const routing={...deps.routing,getRoutes:async(input)=>{
    routedRequest=input.request;
    return deps.routing.getRoutes(input);
  }};
  const result=await evaluateEstimated(p,routing,deps.tolls,deps.now);
  assert.equal(result.status,"success");
  assert.equal(p.shipment.deliveryDeadlineIso,"2026-12-22T13:30:00+05:30");
  assert.equal(routedRequest.constraints.hardConstraints.earliestDepartureIso,"2030-01-01T02:30:00.000Z");
  assert.equal(routedRequest.constraints.hardConstraints.latestDeliveryDeadlineIso,"2030-01-01T04:30:00.000Z");
  assert.ok(result.assumptions.some(({text})=>text.includes("synthetic shipment schedule had expired")));
  assert.ok(result.recommendedStrategy.deliveryTimeSlackMinutes>=0);
  assert.equal(result.recommendedStrategy.dispatchReady,false);
});
test("strategy service dispatches the FR-001 planning request to estimates without verified fleet records",async()=>{
  const p=plan();
  p.shipment.pickupWindowStartIso="2026-12-22T10:00:00+05:30";
  p.shipment.deliveryDeadlineIso="2026-12-22T13:30:00+05:30";
  p.constraints.hardConstraints.earliestDepartureIso=p.shipment.pickupWindowStartIso;
  p.constraints.hardConstraints.latestDeliveryDeadlineIso=p.shipment.deliveryDeadlineIso;
  const routing={...deps.routing,getRoutes:async(input)=>deps.routing.getRoutes(input)};
  const optimization=createOptimizationService({routingService:routing,tollService:deps.tolls,now:deps.now});
  const strategies=createStrategyService({optimization,resolveFleetEvidence:()=>[],now:deps.now});
  const revision=await strategies.create("local-owner","demo-estimate-1",p);
  assert.equal(revision.result.status,"success");
  assert.equal(revision.provenance.evaluationMode,"estimated_planning");
  assert.equal(revision.provenance.fleetSnapshotAvailable,false);
  assert.equal(revision.result.recommendedStrategy.dispatchReady,false);
});
test("delivery allowance and capacity changes reject previously feasible plans",async()=>{
  const p=plan();p.constraints.hardConstraints.deliveryAllowanceMinutes=40;
  assert.equal((await evaluateEstimated(p,deps.routing,deps.tolls,deps.now)).status,"no_feasible_plan");
  p.constraints.hardConstraints.deliveryAllowanceMinutes=180;p.shipment.confirmedCargoKg=11000;p.demand.confirmedCargoKg=11000;
  assert.equal((await evaluateEstimated(p,deps.routing,deps.tolls,deps.now)).status,"no_feasible_plan");
});
test("flow colors only matched directional geometry, timestamp is ETA not predicted speed",()=>{
  const r=route("short",1,5,0);
  const response={retrievedAtIso:moment,data:{flowSegmentData:{currentSpeed:25,freeFlowSpeed:60,confidence:0.9,coordinates:{coordinate:[{longitude:70,latitude:10},{longitude:70.001,latitude:10}]}}}};
  const match=matchFlow(r,response);
  assert.equal(match.length,1);assert.equal(match[0].speedRatio,25/60);assert.equal(match[0].kind,"observed");
  assert.equal(match[0].estimatedReachTimeIso,"2030-01-01T02:30:00.000Z");
  response.data.flowSegmentData.coordinates.coordinate.reverse();
  assert.equal(matchFlow(r,response).length,0);
  response.data.flowSegmentData.confidence=0.1;
  assert.equal(matchFlow(r,response).length,0);
});
test("TomTom flow endpoint uses documented lowercase unit, caches identical sample",async()=>{
  let calls=0;
  const client=createTomTomClient({apiKey:"fixture",now:deps.now,fetchImpl:async url=>{
    calls++;
    const u=new URL(url);
    assert.equal(u.pathname,"/traffic/services/4/flowSegmentData/absolute/18/json");
    assert.equal(u.searchParams.get("unit"),"kmph");
    return Response.json({flowSegmentData:{currentSpeed:40,freeFlowSpeed:50}});
  }});
  await client.flowSegment([70,10]);await client.flowSegment([70,10]);
  assert.equal(calls,1);
});
