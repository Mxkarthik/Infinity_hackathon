const { test } = require("node:test");
const assert = require("node:assert/strict");
const { syntheticRequest } = require("./fixtures/planning");
const { createStrategyService } = require("../src/strategy/strategyService");
const { createOptimizationService } = require("../src/optimization/optimizationService");
const { label } = require("../src/strategy/fr001Replay");

test("FR-001 replay requires explicit opt-in, synthetic scope and exact lane", async () => {
  const request = syntheticRequest();
  request.dataMode = "mock";
  request.metadata.dataSourceLabel = label;
  Object.assign(request.shipment, {
    shipmentId:"FR-001",origin:"Anakapalli",destination:"Visakhapatnam", cargoCategory:"Industrial goods",
    originCoordinates:{latitude:17.6952,longitude:83.0012},
    destinationCoordinates:{latitude:17.6894,longitude:83.2155},
    requiredVehicleCategory:"10t HCV (min 8,000 kg capacity)",
  });
  request.constraints.hardConstraints.requiredVehicleCategory = request.shipment.requiredVehicleCategory;
  request.vehicleCandidates[0].vehicleId = "LT-001";
  const create = (enableReplay, body) => createStrategyService({
    enableReplay, optimization:createOptimizationService({fleetEvidence:[]}),resolveFleetEvidence:()=>[],
  }).create("local","test",body);
  const row = await create(true,request);
  assert.equal(row.status,"success");
  assert.equal(row.result.financialSummary.modeledExpenditureInr,3050);
  assert.equal(row.result.recommendedStrategy.routeGeometry,null);
  assert.equal(row.provenance.isSyntheticFinancialFixture,true);
  assert.equal((await create(false,request)).status,"insufficient_data");
  assert.equal((await create(true,{...request,dataMode:"api"})).status,"insufficient_data");
  assert.equal((await create(true,{...request,shipment:{...request.shipment,destination:"Hyderabad"}})).status,"insufficient_data");
  request.constraints.hardConstraints.deliveryAllowanceMinutes=60;
  assert.equal((await create(true,request)).status,"no_feasible_plan");
});
