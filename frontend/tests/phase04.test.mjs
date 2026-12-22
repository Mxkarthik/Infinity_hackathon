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
    calculateContributionInr,
    calculateContributionMarginPercent,
    calculateCostPerTonneInr,
    calculateDeliverySlackMinutes,
    calculateDriverCostInr,
    calculateFuelCostInr,
    calculateUtilizationPercent,
    evaluateFleetAllocationDemo,
    evaluateSimulationMock,
  } = await server.ssrLoadModule('/src/services/mocks/optimization.mock.ts');
  const { MOCK_FREIGHT_OPPORTUNITIES } = await server.ssrLoadModule(
    '/src/services/mocks/freight.mock.ts',
  );
  const { MOCK_FLEET_VEHICLES } = await server.ssrLoadModule(
    '/src/services/mocks/fleet.mock.ts',
  );
  const { MOCK_DRIVER_RECORDS } = await server.ssrLoadModule(
    '/src/services/mocks/drivers.mock.ts',
  );
  const { LANE_DEMAND_DISCLAIMER } = await server.ssrLoadModule(
    '/src/services/mocks/demand.mock.ts',
  );
  const { assessAllVehicles } = await server.ssrLoadModule(
    '/src/features/fleet-allocation/utils/eligibility.ts',
  );
  const { buildPlanningRequest } = await server.ssrLoadModule(
    '/src/features/fleet-allocation/schemas/planningValidation.ts',
  );
  const {
    freightOpportunityToShipmentInput,
    createDefaultConstraintsForShipment,
    DEFAULT_OPERATIONAL_COSTS,
  } = await server.ssrLoadModule(
    '/src/features/fleet-allocation/utils/shipmentAdapters.ts',
  );
  const { useSimulationStore } = await server.ssrLoadModule(
    '/src/stores/simulation.store.ts',
  );

  const buildFR001Request = (overrides = {}) => {
    const fr001 = MOCK_FREIGHT_OPPORTUNITIES.find((f) => f.id === 'FR-001');
    const shipment = {
      ...freightOpportunityToShipmentInput(fr001),
      ...(overrides.shipment ?? {}),
    };
    const constraints = {
      hardConstraints: {
        ...createDefaultConstraintsForShipment(shipment).hardConstraints,
        ...(overrides.hardConstraints ?? {}),
      },
      preferences: {
        ...createDefaultConstraintsForShipment(shipment).preferences,
        ...(overrides.preferences ?? {}),
      },
    };
    const operationalCosts = {
      ...DEFAULT_OPERATIONAL_COSTS,
      ...(overrides.operationalCosts ?? {}),
    };
    const assessments = assessAllVehicles(
      MOCK_FLEET_VEHICLES,
      MOCK_DRIVER_RECORDS,
      shipment,
      10_000,
      constraints,
    );
    return buildPlanningRequest({
      dataMode: 'mock',
      dataSourceLabel: 'unit-test',
      shipment,
      forecastLaneDemandKg: 10_000,
      demandDisclaimer: LANE_DEMAND_DISCLAIMER,
      assessments,
      operationalCosts,
      constraints,
    });
  };

  // 1. Financial calculations & zero-denominator guards
  assert.equal(calculateFuelCostInr(40, 5, 95), 760);
  assert.equal(calculateFuelCostInr(45, 5, 95), 855);
  assert.equal(calculateFuelCostInr(40, 0, 95), null);
  assert.equal(calculateDriverCostInr(90, 200), 300);
  assert.equal(calculateDriverCostInr(75, 200), 250);
  assert.equal(calculateContributionInr(4500, 1360), 3140);
  assert.equal(calculateContributionMarginPercent(3140, 4500), 69.78);
  assert.equal(calculateContributionMarginPercent(100, 0), 0);
  assert.equal(calculateUtilizationPercent(8000, 10000), 80);
  assert.equal(calculateUtilizationPercent(8000, 0), 0);
  assert.equal(calculateCostPerTonneInr(1360, 8000), 170);
  assert.equal(calculateCostPerTonneInr(1360, 0), 0);
  assert.equal(calculateDeliverySlackMinutes(120, 90), 30);
  console.log('PASS [1/7]: Financial calculation formulas & zero-denominator guards');

  // 2. Candidate eligibility (FR-001)
  const fr001Req = buildFR001Request();
  const lt001 = fr001Req.vehicleCandidates.find((c) => c.vehicleId === 'LT-001');
  const st001 = fr001Req.vehicleCandidates.find((c) => c.vehicleId === 'ST-001');
  assert.equal(lt001.eligibilityStatus, 'eligible');
  assert.equal(st001.eligibilityStatus, 'eligible');
  assert.equal(
    fr001Req.vehicleCandidates.some((c) => c.vehicleId === 'LT-002'),
    false,
  );
  console.log('PASS [2/7]: Candidate eligibility matrix preserved');

  // 3. Initial 120-min scenario -> Strategy A; Revised 80-min scenario -> Strategy B
  const initialRes = evaluateSimulationMock(fr001Req);
  assert.equal(initialRes.status, 'success');
  assert.equal(initialRes.recommendedStrategy.strategyId, 'STRAT-A');
  assert.equal(initialRes.recommendedStrategy.modeledExpenditureInr, 1360);
  assert.equal(initialRes.recommendedStrategy.estimatedContributionInr, 3140);
  assert.equal(initialRes.recommendedStrategy.contributionMarginPercent, 69.78);
  assert.equal(initialRes.recommendedStrategy.capacityUtilizationPercent, 80);
  assert.equal(initialRes.recommendedStrategy.costPerTonneInr, 170);
  assert.equal(initialRes.recommendedStrategy.deliveryTimeSlackMinutes, 30);
  assert.equal(initialRes.alternatives.length, 2);

  // Spot quotation check (no double counting)
  const stratC = initialRes.alternatives.find((s) => s.strategyId === 'STRAT-C');
  assert.equal(stratC.modeledExpenditureInr, 1750);
  assert.equal(stratC.costBreakdown.isAllInclusiveSpotQuote, true);
  assert.equal(stratC.costBreakdown.fuelInr, null);
  assert.equal(stratC.costBreakdown.driverInr, null);
  assert.equal(stratC.costBreakdown.tollInr, null);
  assert.equal(stratC.costBreakdown.handlingInr, null);
  assert.equal(stratC.estimatedContributionInr, 2750);

  // Diesel price change recalculates leased routes only
  const highDieselRes = evaluateSimulationMock(
    buildFR001Request({ operationalCosts: { dieselPriceInrPerLitre: 100 } }),
  );
  assert.equal(highDieselRes.recommendedStrategy.costBreakdown.fuelInr, 800);
  assert.equal(highDieselRes.recommendedStrategy.modeledExpenditureInr, 1400);
  assert.equal(
    highDieselRes.alternatives.find((s) => s.strategyId === 'STRAT-C').modeledExpenditureInr,
    1750,
  );

  // Revenue change recalculates contribution
  const higherRevRes = evaluateSimulationMock(
    buildFR001Request({ shipment: { freightRevenueInr: 5000 } }),
  );
  assert.equal(higherRevRes.recommendedStrategy.estimatedContributionInr, 3640);
  console.log('PASS [3/7]: Initial Strategy A, fuel/revenue recalculation & spot no-double-count');

  // 4. Constraint-aware reoptimization: 120 min -> 80 min recommends Strategy B
  const tightReq = buildFR001Request({
    hardConstraints: { deliveryAllowanceMinutes: 80 },
  });
  const tightRes = evaluateSimulationMock(tightReq);
  assert.equal(tightRes.status, 'success');
  assert.equal(tightRes.recommendedStrategy.strategyId, 'STRAT-B');
  assert.equal(tightRes.recommendedStrategy.modeledExpenditureInr, 1505);
  assert.equal(tightRes.recommendedStrategy.estimatedContributionInr, 2995);
  assert.equal(tightRes.recommendedStrategy.travelDurationMinutes, 75);
  assert.equal(tightRes.recommendedStrategy.deliveryTimeSlackMinutes, 5);
  assert.equal(
    tightRes.alternatives.find((s) => s.strategyId === 'STRAT-A').feasibilityStatus,
    'infeasible',
  );
  assert.equal(
    tightRes.alternatives.find((s) => s.strategyId === 'STRAT-C').feasibilityStatus,
    'infeasible',
  );
  console.log('PASS [4/7]: Adaptive reoptimization (120 min -> 80 min switches A -> B, +₹145)');

  // 5. No-feasible-plan & unsupported mock lane scenarios
  const impossibleRes = evaluateSimulationMock(
    buildFR001Request({ hardConstraints: { deliveryAllowanceMinutes: 60 } }),
  );
  assert.equal(impossibleRes.status, 'no_feasible_plan');
  assert.equal(impossibleRes.recommendedStrategy, null);

  const tollBlockedRes = evaluateSimulationMock(
    buildFR001Request({
      hardConstraints: { deliveryAllowanceMinutes: 80 },
      preferences: { allowTollRoads: false },
    }),
  );
  assert.equal(tollBlockedRes.status, 'no_feasible_plan');

  const fr002 = MOCK_FREIGHT_OPPORTUNITIES.find((f) => f.id === 'FR-002');
  const fr002Req = buildPlanningRequest({
    dataMode: 'mock',
    dataSourceLabel: 'unit-test',
    shipment: freightOpportunityToShipmentInput(fr002),
    forecastLaneDemandKg: 15_000,
    demandDisclaimer: LANE_DEMAND_DISCLAIMER,
    assessments: assessAllVehicles(
      MOCK_FLEET_VEHICLES,
      MOCK_DRIVER_RECORDS,
      freightOpportunityToShipmentInput(fr002),
      15_000,
      createDefaultConstraintsForShipment(freightOpportunityToShipmentInput(fr002)),
    ),
    operationalCosts: DEFAULT_OPERATIONAL_COSTS,
    constraints: createDefaultConstraintsForShipment(freightOpportunityToShipmentInput(fr002)),
  });
  const unsupportedRes = evaluateSimulationMock(fr002Req);
  assert.equal(unsupportedRes.status, 'insufficient_data');
  console.log('PASS [5/7]: No-feasible-plan, toll-blocked, and unsupported mock lane handled');

  // 6. Decision revision history & voice PlanningUpdate confirmation pipeline
  const simStore = useSimulationStore.getState();
  simStore.clearSimulation();
  const s1 = await useSimulationStore.getState().runSimulation(fr001Req, {
    changeSource: 'initial',
    isReevaluation: false,
  });
  assert.equal(s1.recommendedStrategy.strategyId, 'STRAT-A');
  const pending = useSimulationStore.getState().receivePlanningUpdate({
    source: 'voice',
    baseSimulationId: s1.simulationId,
    confirmationRequired: true,
    changes: [
      {
        field: 'deliveryAllowanceMinutes',
        label: 'Delivery allowance (min)',
        previousValue: 120,
        proposedValue: 80,
      },
    ],
  });
  // Unconfirmed update must not alter current simulation
  assert.equal(
    useSimulationStore.getState().currentResponse.recommendedStrategy.strategyId,
    'STRAT-A',
  );
  const s2 = await useSimulationStore.getState().confirmPlanningUpdate(pending.updateId, tightReq);
  assert.equal(s2.recommendedStrategy.strategyId, 'STRAT-B');
  const latestRev = useSimulationStore.getState().revisions[0];
  assert.equal(latestRev.changeSource, 'voice_confirmed');
  assert.equal(latestRev.financialDeltaInr, 145);
  assert.equal(latestRev.contributionDeltaInr, -145);
  assert.equal(latestRev.durationDeltaMinutes, -15);
  assert.equal(latestRev.slackDeltaMinutes, -25);
  console.log('PASS [6/7]: Decision revision history & voice-proposal confirmation pipeline');

  // 7. Multi-lane Fleet Allocation Intelligence demo
  const alloc = evaluateFleetAllocationDemo();
  assert.equal(alloc.baseline.totalModeledExpenditureInr, 26_000);
  assert.equal(alloc.optimal.totalModeledExpenditureInr, 22_000);
  assert.equal(alloc.optimal.routeAAssignment, 'spot');
  assert.equal(alloc.optimal.routeBAssignment, 'leased');
  assert.equal(alloc.savingsInr, 4_000);
  assert.equal(alloc.savingsPercent, 15.38);
  console.log('PASS [7/7]: Multi-lane Fleet Allocation Intelligence (₹26,000 -> ₹22,000, -15.38%)');

  console.log('\nALL 7 PHASE 04 TEST SUITES PASSED');
} finally {
  await server.close();
}
