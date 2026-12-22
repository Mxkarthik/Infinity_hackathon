import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, '..');
const viteEntry = pathToFileURL(
  path.join(frontendDir, 'node_modules/vite/dist/node/index.js'),
).href;

const { createServer } = await import(viteEntry);
const server = await createServer({
  root: frontendDir,
  logLevel: 'error',
  server: { middlewareMode: true },
  appType: 'custom',
});

try {
  const {
    evaluateSingleShipmentModeComparison,
    evaluateTwoLaneHybridAllocation,
  } = await server.ssrLoadModule('/src/services/mocks/optimization.mock.ts');
  const { MOCK_FREIGHT_OPPORTUNITIES } = await server.ssrLoadModule('/src/services/mocks/freight.mock.ts');
  const { MOCK_FLEET_VEHICLES } = await server.ssrLoadModule('/src/services/mocks/fleet.mock.ts');
  const { MOCK_DRIVER_RECORDS } = await server.ssrLoadModule('/src/services/mocks/drivers.mock.ts');
  const { assessAllVehicles } = await server.ssrLoadModule(
    '/src/features/fleet-allocation/utils/eligibility.ts',
  );
  const { buildPlanningRequest } = await server.ssrLoadModule(
    '/src/features/fleet-allocation/schemas/planningValidation.ts',
  );
  const {
    createDefaultConstraintsForShipment,
    DEFAULT_OPERATIONAL_COSTS,
    freightOpportunityToShipmentInput,
  } = await server.ssrLoadModule('/src/features/fleet-allocation/utils/shipmentAdapters.ts');
  const { generateGroundedAdvisorReply } = await server.ssrLoadModule(
    '/src/features/voice-agent/utils/advisorResponses.ts',
  );

  console.log('Running hybrid allocation & contribution optimization tests...');

  // 1. Default two-lane deterministic fixture (Section 15)
  const initial = evaluateTwoLaneHybridAllocation();
  assert.equal(initial.scope, 'two_lane_controlled_fixture');
  assert.equal(initial.recommendedStrategy.strategyId, 'TWO-LANE-HYBRID-SL');
  assert.equal(initial.recommendedStrategy.totalRevenueInr, 45_000);
  assert.equal(initial.recommendedStrategy.totalExpenditureInr, 22_000);
  assert.equal(initial.recommendedStrategy.totalContributionInr, 23_000);
  assert.equal(initial.recommendedStrategy.leasedTrucksAllocated, 1);
  assert.equal(initial.recommendedStrategy.spotTrucksAllocated, 1);
  assert.equal(initial.recommendedStrategy.cargoServedKg, 20_000);
  assert.equal(initial.recommendedStrategy.unassignedCargoKg, 0);
  assert.equal(initial.recommendedStrategy.fleetUtilizationPercent, 100);

  const laneA = initial.recommendedStrategy.laneAssignments.find((l) => l.shipmentId === 'LANE-A');
  const laneB = initial.recommendedStrategy.laneAssignments.find((l) => l.shipmentId === 'LANE-B');
  assert.equal(laneA.vehicleClassification, 'spot');
  assert.equal(laneB.vehicleClassification, 'leased');

  // Alternative strategy (Leased->A, Spot->B) at default quote
  const altInitial = initial.strategies.find((s) => s.strategyId === 'TWO-LANE-HYBRID-LS');
  assert.equal(altInitial.totalExpenditureInr, 26_000);
  assert.equal(altInitial.totalContributionInr, 19_000);

  // Leased-only must be infeasible with null expenditure/contribution (never ₹0)
  const leasedOnly = initial.strategies.find((s) => s.strategyId === 'TWO-LANE-LEASED-ONLY');
  assert.equal(leasedOnly.feasible, false);
  assert.equal(leasedOnly.totalExpenditureInr, null);
  assert.equal(leasedOnly.totalContributionInr, null);
  assert.equal(leasedOnly.unassignedCargoKg, 10_000);
  console.log('  PASS  1. Default 2-lane fixture selects Spot->A, Leased->B (₹22k cost / ₹23k contrib) and marks Leased-only infeasible');

  // 2. Revised Lane B spot quote = ₹13,000 flips optimal to Leased->A, Spot->B (+₹1,000 contrib)
  const revised = evaluateTwoLaneHybridAllocation({ spotQuoteRouteBInr: 13_000 });
  assert.equal(revised.recommendedStrategy.strategyId, 'TWO-LANE-HYBRID-LS');
  assert.equal(revised.recommendedStrategy.totalExpenditureInr, 21_000);
  assert.equal(revised.recommendedStrategy.totalContributionInr, 24_000);
  assert.equal(
    revised.recommendedStrategy.totalContributionInr - initial.recommendedStrategy.totalContributionInr,
    1_000,
  );
  console.log('  PASS  2. Revised Lane B spot quote ₹13,000 switches to Leased->A, Spot->B (₹21k cost / ₹24k contrib, +₹1,000)');

  // 3. Single-shipment strategy comparison never assumes hybrid beats leased/spot & handles infeasible modes
  const fr001 = MOCK_FREIGHT_OPPORTUNITIES.find((f) => f.id === 'FR-001');
  const shipment = freightOpportunityToShipmentInput(fr001);
  const constraints = createDefaultConstraintsForShipment(shipment);
  const assessments = assessAllVehicles(MOCK_FLEET_VEHICLES, MOCK_DRIVER_RECORDS, shipment, 10_000, constraints);
  const req = buildPlanningRequest({
    dataMode: 'mock',
    dataSourceLabel: 'test',
    shipment,
    forecastLaneDemandKg: 10_000,
    demandDisclaimer: 'test',
    assessments,
    operationalCosts: DEFAULT_OPERATIONAL_COSTS,
    constraints,
    source: 'manual',
  });
  const cmp = evaluateSingleShipmentModeComparison(req);
  assert.equal(cmp.supported, true);
  const cmpLeased = cmp.rows.find((r) => r.mode === 'leased_only');
  const cmpSpot = cmp.rows.find((r) => r.mode === 'spot_only');
  const cmpAuto = cmp.rows.find((r) => r.mode === 'automatic');
  assert.equal(cmpLeased.estimatedContributionInr, 3_140);
  assert.equal(cmpAuto.estimatedContributionInr, 3_140);
  assert.equal(cmpLeased.isRecommended, true); // Tied with hybrid auto — never pretends hybrid strictly wins
  assert.equal(cmpAuto.isRecommended, true);
  assert.equal(cmpSpot.estimatedContributionInr, 2_750);
  assert.equal(cmpSpot.isRecommended, false);
  console.log('  PASS  3. Single-shipment comparison ties Leased-only & Hybrid truthfully at ₹3,140 contribution');

  // 4. Tight 80-minute deadline excludes spot ST-001 (95 min) with null expenditure (never ₹0)
  const tightReq = {
    ...req,
    constraints: {
      ...req.constraints,
      hardConstraints: { ...req.constraints.hardConstraints, deliveryAllowanceMinutes: 80 },
    },
  };
  const tightCmp = evaluateSingleShipmentModeComparison(tightReq);
  const tightSpot = tightCmp.rows.find((r) => r.mode === 'spot_only');
  assert.equal(tightSpot.status, 'infeasible');
  assert.equal(tightSpot.modeledExpenditureInr, null);
  assert.equal(tightSpot.estimatedContributionInr, null);
  console.log('  PASS  4. Tight 80-min deadline marks Spot-only infeasible with null cost (never ₹0)');

  // 5. Unsupported lane returns supported=false cleanly without fabricated figures
  const fr002 = MOCK_FREIGHT_OPPORTUNITIES.find((f) => f.id === 'FR-002');
  const s2 = freightOpportunityToShipmentInput(fr002);
  const c2 = createDefaultConstraintsForShipment(s2);
  const a2 = assessAllVehicles(MOCK_FLEET_VEHICLES, MOCK_DRIVER_RECORDS, s2, 12_000, c2);
  const req2 = buildPlanningRequest({
    dataMode: 'mock',
    dataSourceLabel: 'test',
    shipment: s2,
    forecastLaneDemandKg: 12_000,
    demandDisclaimer: 'test',
    assessments: a2,
    operationalCosts: DEFAULT_OPERATIONAL_COSTS,
    constraints: c2,
    source: 'manual',
  });
  const unsup = evaluateSingleShipmentModeComparison(req2);
  assert.equal(unsup.supported, false);
  assert.ok(unsup.rows.every((r) => r.modeledExpenditureInr === null));
  console.log('  PASS  5. Unsupported arbitrary lane returns no fabricated costs');

  // 6. AI Advisor answers highest-contribution strategy question grounded in context
  const reply = generateGroundedAdvisorReply('Which strategy produces the highest contribution?', {
    dataMode: 'mock',
    hasSimulation: true,
    simulationId: 'SIM-TEST',
    planningRevision: 1,
    latestRevisionId: null,
    simulationStatus: 'success',
    isSimulationOutdated: false,
    shipmentId: 'FR-001',
    origin: 'Anakapalli',
    destination: 'Visakhapatnam',
    cargoCategory: 'Industrial goods',
    confirmedCargoKg: 8000,
    forecastLaneDemandKg: 10000,
    freightRevenueInr: 4500,
    deliveryAllowanceMinutes: 120,
    dieselPriceInrPerLitre: 95,
    mileageOverrideKmPerLitre: null,
    driverVariableCostInrPerHour: 200,
    loadingAndHandlingInr: 300,
    maxBudgetInr: null,
    selectedVehicleId: 'LT-001',
    selectedVehicleOwnership: 'leased',
    selectedVehicleCapacityKg: 10000,
    selectedVehicleMileageKmPerLitre: 5,
    recommendedStrategyId: 'STRAT-A',
    recommendedStrategyLabel: 'Strategy A',
    recommendedFeasibility: 'feasible',
    distanceKm: 40,
    travelDurationMinutes: 90,
    deliveryTimeSlackMinutes: 30,
    fuelInr: 760,
    tollInr: 0,
    driverInr: 300,
    handlingInr: 300,
    spotQuotationInr: null,
    isAllInclusiveSpotQuote: false,
    modeledExpenditureInr: 1360,
    estimatedContributionInr: 3140,
    contributionMarginPercent: 69.78,
    capacityUtilizationPercent: 80,
    alternatives: [],
    rejectedCandidates: [],
    decisionSummary: null,
    returnOpportunitiesCount: 0,
    compatibleReturnCount: 0,
    selectedReturnFreightId: null,
    selectedReturnCargo: null,
    selectedReturnWeightKg: null,
    selectedReturnRevenueInr: null,
    returnMatchProbabilityPercent: null,
    emptyReturnProbabilityPercent: null,
    returnProbabilitySource: null,
    expectedRoundTripContributionInr: null,
    loadedRoundTripContributionInr: null,
    emptyRoundTripContributionInr: null,
    activeAssignmentCount: 0,
    hasActiveDispatchForShipment: false,
    latestAssignmentSummary: null,
  });
  assert.equal(reply.intent, 'contribution');
  assert.match(reply.text, /3,140/);
  assert.match(reply.text, /STRAT-A/);
  console.log('  PASS  6. AI Advisor responds to highest-contribution query strictly from context');

  console.log('\nHybrid allocation tests complete: 6/6 passed.');
} finally {
  await server.close();
}
