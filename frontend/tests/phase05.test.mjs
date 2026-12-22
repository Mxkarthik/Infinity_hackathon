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
  const { MOCK_RETURN_FREIGHT_OPPORTUNITIES } = await server.ssrLoadModule(
    '/src/services/mocks/returnLoad.mock.ts',
  );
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
  const { evaluateReturnFreightCompatibility } = await server.ssrLoadModule(
    '/src/features/return-load/utils/compatibility.ts',
  );
  const {
    assessReturnLoadMatchRate,
    calculateBreakEvenProbability,
    calculateExpectedRoundTripContribution,
    calculateReturnLegCost,
    evaluateRoundTripFinancials,
  } = await server.ssrLoadModule(
    '/src/features/round-trip-analysis/utils/roundTripMath.ts',
  );
  const { evaluateSimulationMock } = await server.ssrLoadModule(
    '/src/services/mocks/optimization.mock.ts',
  );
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
  } = await server.ssrLoadModule(
    '/src/features/fleet-allocation/utils/shipmentAdapters.ts',
  );
  const { useDispatchStore, validateAssignmentInputs } = await server.ssrLoadModule(
    '/src/stores/dispatch.store.ts',
  );
  const { useReturnJourneyStore } = await server.ssrLoadModule(
    '/src/stores/returnJourney.store.ts',
  );

  const buildReq = (deliveryAllowanceMinutes = 120) => {
    const fr001 = MOCK_FREIGHT_OPPORTUNITIES.find((f) => f.id === 'FR-001');
    const shipment = freightOpportunityToShipmentInput(fr001);
    const baseConstraints = createDefaultConstraintsForShipment(shipment);
    const constraints = {
      ...baseConstraints,
      hardConstraints: { ...baseConstraints.hardConstraints, deliveryAllowanceMinutes },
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
      dataSourceLabel: 'test',
      shipment,
      forecastLaneDemandKg: 10_000,
      demandDisclaimer: LANE_DEMAND_DISCLAIMER,
      assessments,
      operationalCosts: DEFAULT_OPERATIONAL_COSTS,
      constraints,
    });
  };

  // 1. Return freight dataset reuses FR-003 (no duplicate)
  assert.equal(MOCK_RETURN_FREIGHT_OPPORTUNITIES.length, 5);
  const fr003Return = MOCK_RETURN_FREIGHT_OPPORTUNITIES.find((r) => r.id === 'FR-003');
  assert.equal(fr003Return.reusedFromPhase02, true);
  assert.equal(fr003Return.weightKg, 6_000);
  assert.equal(fr003Return.quotedRevenueInr, 3_200);
  console.log('PASS [1/12]: Return freight dataset reuses Phase 02 FR-003');

  // 2. Match-rate & empty-return probability (30/40 = 75%, 25%)
  const assess = assessReturnLoadMatchRate('Visakhapatnam', 'Anakapalli', 'FR-003');
  assert.equal(assess.status, 'assessed');
  assert.equal(assess.matchRateProbability, 0.75);
  assert.equal(assess.emptyReturnProbability, 0.25);
  assert.equal(assess.sampleSize, 40);
  console.log('PASS [2/12]: Match rate (75%) & empty-return probability (25%)');

  // 3. Missing probability for unsupported lane/return load
  const missingAssess = assessReturnLoadMatchRate('Visakhapatnam', 'Anakapalli', 'RL-002');
  assert.equal(missingAssess.status, 'insufficient_historical_data');
  assert.equal(missingAssess.matchRateProbability, null);
  console.log('PASS [3/12]: Unsupported return scenario returns insufficient_historical_data');

  // 4. Cargo & destination compatibility (full 10 t capacity after unloading!)
  const compatMap = Object.fromEntries(
    MOCK_RETURN_FREIGHT_OPPORTUNITIES.map((f) => [
      f.id,
      evaluateReturnFreightCompatibility({
        freight: f,
        truckCapacityKg: 10_000,
        expectedOutboundOrigin: 'Anakapalli',
        estimatedOutboundArrivalIso: '2026-12-22T11:30:00+05:30',
        driverAvailable: true,
      }),
    ]),
  );
  assert.equal(compatMap['FR-003'].isCompatible, true);
  assert.equal(compatMap['FR-003'].returnCapacityUtilizationPercent, 60);
  assert.equal(compatMap['RL-002'].isCompatible, true);
  assert.equal(compatMap['RL-003'].isCompatible, true);
  assert.equal(compatMap['RL-004'].isCompatible, false);
  assert.equal(compatMap['RL-005'].isCompatible, false);
  console.log('PASS [4/12]: Return compatibility (FR-003/RL-002/RL-003 ok, RL-004/RL-005 rejected)');

  // 5. Return leg cost & Round-trip financial analysis (Strategy A)
  const simA = evaluateSimulationMock(buildReq(120));
  const stratA = simA.recommendedStrategy;
  assert.equal(stratA.strategyId, 'STRAT-A');
  const rtA = evaluateRoundTripFinancials({
    simulationId: simA.simulationId,
    outboundStrategy: stratA,
    dieselPriceInrPerLitre: 95,
    mileageKmPerLitre: 5,
    driverHourlyCostInr: 200,
    returnFreight: fr003Return,
    assessment: assess,
  });
  assert.equal(rtA.loadedReturnCost.fuelInr, 760);
  assert.equal(rtA.loadedReturnCost.driverInr, 300);
  assert.equal(rtA.loadedReturnCost.totalReturnExpenditureInr, 1160);
  assert.equal(rtA.totalRoundTripExpenditureLoadedInr, 2520);
  assert.equal(rtA.loadedRoundTripContributionInr, 5180);
  assert.equal(rtA.emptyRoundTripContributionInr, 1980);
  assert.equal(rtA.expectedReturnRevenueInr, 2400);
  assert.equal(rtA.expectedTotalRevenueInr, 6900);
  assert.equal(rtA.expectedRoundTripContributionInr, 4380);
  assert.equal(rtA.expectedRoundTripMarginPercent, 63.48);
  assert.equal(rtA.expectedEmptyReturnDistanceKm, 10);
  assert.equal(rtA.expectedReturnUtilizationPercent, 45);
  assert.equal(rtA.breakEvenProbability, 0.3625);
  console.log('PASS [5/12]: Initial round-trip financials (₹1,160 / ₹2,520 / ₹5,180 / ₹1,980 / ₹4,380 / 36.25%)');

  // 6. Different loaded vs empty return costs supported
  const diffVal = calculateExpectedRoundTripContribution({
    outboundContributionInr: 3140,
    returnRevenueInr: 3200,
    loadedReturnCostInr: 1400,
    emptyReturnCostInr: 1000,
    probability: 0.5,
  });
  assert.equal(diffVal, 3140 + 0.5 * 1800 + 0.5 * -1000);
  console.log('PASS [6/12]: General expected-value supports distinct loaded vs empty costs');

  // 7. Zero and 100% probability boundaries
  const p0 = calculateExpectedRoundTripContribution({
    outboundContributionInr: 3140,
    returnRevenueInr: 3200,
    loadedReturnCostInr: 1160,
    emptyReturnCostInr: 1160,
    probability: 0,
  });
  const p1 = calculateExpectedRoundTripContribution({
    outboundContributionInr: 3140,
    returnRevenueInr: 3200,
    loadedReturnCostInr: 1160,
    emptyReturnCostInr: 1160,
    probability: 1,
  });
  assert.equal(p0, 1980);
  assert.equal(p1, 5180);
  console.log('PASS [7/12]: 0% and 100% probability boundary checks');

  // 8. Break-even edge cases (zero denominator & >100% threshold)
  const beZero = calculateBreakEvenProbability({
    returnRevenueInr: 0,
    loadedReturnCostInr: 1000,
    emptyReturnCostInr: 1000,
  });
  assert.equal(beZero.status, 'not_defined');
  const beHigh = calculateBreakEvenProbability({
    returnRevenueInr: 1000,
    loadedReturnCostInr: 1500,
    emptyReturnCostInr: 1100,
  });
  assert.equal(beHigh.status, 'above_100_percent');
  console.log('PASS [8/12]: Break-even handles zero denominator & >100% threshold');

  // 9. Spot vehicle return guard (no double counting / no leased mileage reuse)
  const spotSim = evaluateSimulationMock(
    buildReq(120),
  );
  const stratC = spotSim.alternatives.find((s) => s.strategyId === 'STRAT-C');
  const spotRt = evaluateRoundTripFinancials({
    simulationId: spotSim.simulationId,
    outboundStrategy: stratC,
    dieselPriceInrPerLitre: 95,
    mileageKmPerLitre: null,
    driverHourlyCostInr: 200,
    returnFreight: fr003Return,
    assessment: assess,
  });
  assert.equal(spotRt.status, 'spot_unresolved');
  assert.equal(spotRt.expectedRoundTripContributionInr, null);
  console.log('PASS [9/12]: Spot vehicle return leg marked unresolved (no mileage reuse)');

  // 10. Adaptive reoptimization dependency (120 -> 80 min => Strategy B => ₹2,665 cost / ₹4,235 exp. contrib.)
  const simB = evaluateSimulationMock(buildReq(80));
  const stratB = simB.recommendedStrategy;
  assert.equal(stratB.strategyId, 'STRAT-B');
  const rtB = evaluateRoundTripFinancials({
    simulationId: simB.simulationId,
    outboundStrategy: stratB,
    dieselPriceInrPerLitre: 95,
    mileageKmPerLitre: 5,
    driverHourlyCostInr: 200,
    returnFreight: fr003Return,
    assessment: assess,
  });
  assert.equal(rtB.totalRoundTripExpenditureLoadedInr, 2665);
  assert.equal(rtB.expectedRoundTripContributionInr, 4235);
  console.log('PASS [10/12]: Adaptive reoptimization propagates to round trip (₹2,665 / ₹4,235)');

  // 11. Assignment validation: blocks stale simulation, missing approval, duplicate assignment
  const baseAssignInput = {
    shipmentId: 'FR-001',
    simulationId: simA.simulationId,
    strategyId: stratA.strategyId,
    vehicleId: 'LT-001',
    driverId: 'DR-001',
    vehicleAvailable: true,
    driverAvailable: true,
    cargoFitsVehicle: true,
    isSimulationCurrent: true,
    isOutboundFeasible: true,
    ownerApproved: true,
    returnFreightId: 'FR-003',
    returnBookingStatus: 'unconfirmed',
    plannedDepartureIso: '2026-12-22T10:00:00+05:30',
    estimatedOutboundArrivalIso: '2026-12-22T11:30:00+05:30',
    estimatedReturnPickupIso: fr003Return.pickupWindowStartIso,
    estimatedReturnArrivalIso: fr003Return.deliveryDeadlineIso,
    financialSnapshot: rtA,
    assumptions: [],
    warnings: [],
  };
  assert.equal(validateAssignmentInputs({ ...baseAssignInput, isSimulationCurrent: false }, []).canAssign, false);
  assert.equal(validateAssignmentInputs({ ...baseAssignInput, ownerApproved: false }, []).canAssign, false);
  const first = await useDispatchStore.getState().confirmAssignment(baseAssignInput);
  assert.ok(first.assignment !== null);
  assert.equal(first.assignment.returnBookingStatus, 'unconfirmed');
  const dup = await useDispatchStore.getState().confirmAssignment(baseAssignInput);
  assert.equal(dup.assignment, null);
  assert.ok(dup.errors.some((e) => /Duplicate/i.test(e)));
  console.log('PASS [11/12]: Stale/unapproved/duplicate dispatch assignments blocked');

  // 12. Return store re-evaluates cleanly without overwriting history
  await useReturnJourneyStore.getState().loadReturnOpportunities();
  const sA = await useReturnJourneyStore.getState().evaluateForOutbound({
    simulation: simA,
    strategy: stratA,
    dieselPriceInrPerLitre: 95,
    mileageKmPerLitre: 5,
    driverHourlyCostInr: 200,
  });
  const sB = await useReturnJourneyStore.getState().evaluateForOutbound({
    simulation: simB,
    strategy: stratB,
    dieselPriceInrPerLitre: 95,
    mileageKmPerLitre: 5,
    driverHourlyCostInr: 200,
  });
  assert.equal(sA.expectedRoundTripContributionInr, 4380);
  assert.equal(sB.expectedRoundTripContributionInr, 4235);
  assert.equal(
    useReturnJourneyStore.getState().previousRoundTripSummary.expectedRoundTripContributionInr,
    4380,
  );
  // Sanity check return cost helper directly
  assert.equal(
    calculateReturnLegCost({
      distanceKm: 40,
      durationMinutes: 90,
      mileageKmPerLitre: 5,
      dieselPriceInrPerLitre: 95,
      driverHourlyCostInr: 200,
      tollInr: 0,
      baseReturnOperationalInr: 100,
      isSameCostAssumptionForDemo: true,
    }).totalReturnExpenditureInr,
    1160,
  );
  console.log('PASS [12/12]: Store tracks previous vs revised round-trip summary cleanly');

  // 13. Regression: Probability sensitivity table (0%, 25%, 50%, 75%, 100%) & zero revenue guard
  const expectedByProb = [
    [0, 1980],
    [0.25, 2780],
    [0.5, 3580],
    [0.75, 4380],
    [1, 5180],
  ];
  for (const [prob, expected] of expectedByProb) {
    const val = calculateExpectedRoundTripContribution({
      outboundContributionInr: 3140,
      returnRevenueInr: 3200,
      loadedReturnCostInr: 1160,
      emptyReturnCostInr: 1160,
      probability: prob,
    });
    assert.equal(val, expected);
    assert.equal(Number.isFinite(val), true);
  }
  const zeroRevRt = evaluateRoundTripFinancials({
    simulationId: simA.simulationId,
    outboundStrategy: { ...stratA, freightRevenueInr: 0, estimatedContributionInr: -1360 },
    dieselPriceInrPerLitre: 95,
    mileageKmPerLitre: 5,
    driverHourlyCostInr: 200,
    returnFreight: null,
    assessment: assessReturnLoadMatchRate('Visakhapatnam', 'Anakapalli', null),
  });
  assert.equal(zeroRevRt.expectedRoundTripMarginPercent, 0);
  assert.equal(Number.isFinite(zeroRevRt.expectedRoundTripMarginPercent), true);

  // 14. Regression: selectReturnFreight(null) clears stale return route geometry
  useReturnJourneyStore.setState({
    selectedReturnFreightId: 'FR-003',
    returnRouteStatus: 'ready',
    returnRouteGeometry: { status: 'available', geometry: null, distanceKm: 25.4, durationMinutes: 26 },
  });
  useReturnJourneyStore.getState().selectReturnFreight(null);
  assert.equal(useReturnJourneyStore.getState().returnRouteGeometry, null);
  assert.equal(useReturnJourneyStore.getState().returnRouteStatus, 'idle');

  // 15. Regression: stale voice proposal cannot overwrite newer simulation
  const { useSimulationStore } = await server.ssrLoadModule('/src/stores/simulation.store.ts');
  useSimulationStore.getState().clearSimulation();
  const curSim = await useSimulationStore.getState().runSimulation(buildReq(120));
  const staleProp = useSimulationStore.getState().receivePlanningUpdate({
    source: 'voice',
    baseSimulationId: 'SIM-OUTDATED-OLD',
    confirmationRequired: true,
    changes: [],
  });
  const blockedRes = await useSimulationStore.getState().confirmPlanningUpdate(staleProp.updateId, buildReq(80));
  assert.equal(blockedRes, null);
  assert.equal(useSimulationStore.getState().currentResponse.simulationId, curSim.simulationId);

  // 16. Regression: invalid pickup window warning
  const badWindowCompat = evaluateReturnFreightCompatibility({
    freight: { ...fr003Return, pickupWindowEndIso: 'not-a-date' },
    truckCapacityKg: 10_000,
    expectedOutboundOrigin: 'Anakapalli',
    estimatedOutboundArrivalIso: '2026-12-22T11:30:00+05:30',
    driverAvailable: true,
  });
  assert.equal(badWindowCompat.timingStatus, 'pending_review');
  assert.ok(badWindowCompat.warnings.some((w) => /invalid/i.test(w)));

  // 17. Regression: invalid API responses are rejected (never silent mock fallback)
  const { assessReturnLoad } = await server.ssrLoadModule('/src/services/api/returnLoad.api.ts');
  const { assignDispatchApi } = await server.ssrLoadModule('/src/services/api/dispatch.api.ts');
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ bad: true }) });
    await assert.rejects(() =>
      assessReturnLoad({
        origin: 'Visakhapatnam',
        destination: 'Anakapalli',
        returnFreightId: 'FR-003',
        whatIfOverride: null,
        mode: 'api',
      }),
    );
    await assert.rejects(() =>
      assignDispatchApi({
        ...baseAssignInput,
        idempotencyKey: 'k',
        mode: 'api',
      }),
    );
  } finally {
    globalThis.fetch = origFetch;
  }

  console.log('PASS [13-17]: Regression checks (sensitivity sweep, route clear, stale proposal, invalid window, invalid API payload)');
  console.log('\nALL 17 PHASE 05 TEST SUITES PASSED');
} finally {
  await server.close();
}
