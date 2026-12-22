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

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`  PASS  ${name}`);
}

try {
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
  const { MOCK_RETURN_FREIGHT_OPPORTUNITIES } = await server.ssrLoadModule(
    '/src/services/mocks/returnLoad.mock.ts',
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
  const { extractVoiceIntent } = await server.ssrLoadModule(
    '/src/features/voice-agent/utils/voiceIntentExtractor.ts',
  );
  const { adaptVoiceTripParamsToProposal } = await server.ssrLoadModule(
    '/src/features/voice-agent/utils/voiceProposalAdapter.ts',
  );
  const {
    buildPlanningContextSnapshot,
    createPlanningContextFromState,
  } = await server.ssrLoadModule(
    '/src/features/voice-agent/utils/planningContext.ts',
  );
  const {
    executeConfirmedVoiceProposal,
    runHypotheticalWhatIfPreview,
    validateProposalAgainstContext,
  } = await server.ssrLoadModule(
    '/src/features/voice-agent/utils/voiceReoptimization.ts',
  );
  const { useSimulationStore } = await server.ssrLoadModule('/src/stores/simulation.store.ts');
  const { useReturnJourneyStore } = await server.ssrLoadModule('/src/stores/returnJourney.store.ts');
  const { useDispatchStore } = await server.ssrLoadModule('/src/stores/dispatch.store.ts');
  const { useVoiceStore } = await server.ssrLoadModule('/src/stores/voice.store.ts');
  const { canTransitionVoiceState } = await server.ssrLoadModule(
    '/src/features/voice-agent/types/voice.types.ts',
  );

  function buildFr001Request() {
    const fr001 = MOCK_FREIGHT_OPPORTUNITIES.find((f) => f.id === 'FR-001');
    const shipment = freightOpportunityToShipmentInput(fr001);
    const constraints = createDefaultConstraintsForShipment(shipment);
    const assessments = assessAllVehicles(
      MOCK_FLEET_VEHICLES,
      MOCK_DRIVER_RECORDS,
      shipment,
      10_000,
      constraints,
    );
    return buildPlanningRequest({
      dataMode: 'mock',
      dataSourceLabel: 'Phase 06C test fixture',
      shipment,
      forecastLaneDemandKg: 10_000,
      demandDisclaimer: LANE_DEMAND_DISCLAIMER,
      assessments,
      operationalCosts: {
        ...DEFAULT_OPERATIONAL_COSTS,
        tollCost: { ...DEFAULT_OPERATIONAL_COSTS.tollCost },
        maintenanceCost: { ...DEFAULT_OPERATIONAL_COSTS.maintenanceCost },
        fixedLeaseCost: { ...DEFAULT_OPERATIONAL_COSTS.fixedLeaseCost },
      },
      constraints,
      source: 'manual',
    });
  }

  async function resetAndSeedFr001WithReturn() {
    useSimulationStore.setState({
      currentRequest: null,
      previousRequest: null,
      currentResponse: null,
      previousResponse: null,
      revisions: [],
      pendingUpdates: [],
      isOutdated: false,
      status: 'idle',
      error: null,
    });
    useDispatchStore.setState({
      assignments: [],
      latestAssignment: null,
      auditEvents: [],
      status: 'idle',
      error: null,
    });
    useReturnJourneyStore.setState({
      opportunities: MOCK_RETURN_FREIGHT_OPPORTUNITIES,
      selectedReturnFreightId: 'FR-003',
      whatIfProbabilityOverride: null,
      assessment: null,
      roundTripSummary: null,
      previousRoundTripSummary: null,
      isOutdated: false,
      status: 'success',
    });

    const req = buildFr001Request();
    const res = await useSimulationStore.getState().runSimulation(req, {
      changeSource: 'initial',
      isReevaluation: false,
    });
    await useReturnJourneyStore.getState().evaluateForOutbound({
      simulation: res,
      strategy: res.recommendedStrategy,
      dieselPriceInrPerLitre: req.operationalCosts.dieselPriceInrPerLitre,
      mileageKmPerLitre: 5,
      driverHourlyCostInr: req.operationalCosts.driverVariableCostInrPerHour,
    });
    return { req, res };
  }

  console.log('Running Phase 06C Voice-Driven Adaptive Reoptimization tests (zero chargeable API calls)...');

  await test('1. Delivery allowance extraction handles target value vs "instead of" tail', async () => {
    await resetAndSeedFr001WithReturn();
    const ctx = buildPlanningContextSnapshot();
    const intent = extractVoiceIntent(
      'The customer needs delivery within 80 minutes instead of 120 minutes.',
      ctx,
    );
    assert.equal(intent.kind, 'operational_change');
    assert.equal(intent.interpretationSource, 'deterministic');
    assert.equal(intent.changes.length, 1);
    assert.equal(intent.changes[0].frontendField, 'deliveryAllowanceMinutes');
    assert.equal(intent.changes[0].previousValue, 120);
    assert.equal(intent.changes[0].proposedValue, 80);
    assert.equal(intent.changes[0].unit, 'minutes');
  });

  await test('2. Diesel price extraction normalizes INR/litre', () => {
    const ctx = buildPlanningContextSnapshot();
    const intent = extractVoiceIntent('Update the diesel price to 100 rupees per litre.', ctx);
    assert.equal(intent.kind, 'operational_change');
    assert.equal(intent.changes[0].frontendField, 'dieselPriceInrPerLitre');
    assert.equal(intent.changes[0].previousValue, 95);
    assert.equal(intent.changes[0].proposedValue, 100);
  });

  await test('3. Mileage extraction normalizes km/litre', () => {
    const ctx = buildPlanningContextSnapshot();
    const intent = extractVoiceIntent('Set vehicle mileage to 4.5 km/l', ctx);
    assert.equal(intent.kind, 'operational_change');
    assert.equal(intent.changes[0].frontendField, 'mileageOverrideKmPerLitre');
    assert.equal(intent.changes[0].proposedValue, 4.5);
    assert.equal(intent.changes[0].unit, 'km/litre');
  });

  await test('4. Hours-to-minutes conversion covers 1.5 hours, 1h20m, and backend maxDurationHours', () => {
    const ctx = buildPlanningContextSnapshot();
    const r1 = extractVoiceIntent('Change delivery allowance to 1.5 hours', ctx);
    assert.equal(r1.changes[0].proposedValue, 90);
    const r2 = extractVoiceIntent('Set deadline to 1 hour 20 minutes', ctx);
    assert.equal(r2.changes[0].proposedValue, 80);
    const r3 = adaptVoiceTripParamsToProposal({ maxDurationHours: 4 / 3 }, ctx);
    assert.equal(r3.changes[0].proposedValue, 80);
    const r4 = extractVoiceIntent('Update delivery allowance to 80 nimishallo', ctx);
    assert.equal(r4.changes[0].proposedValue, 80);
  });

  await test('5. Intent classification separates informational, hypothetical, operational, and confirmation control', () => {
    const ctx = buildPlanningContextSnapshot();
    assert.equal(extractVoiceIntent('Why did you select this route?', ctx).kind, 'informational');
    assert.equal(extractVoiceIntent('What happens if diesel costs 100 rupees?', ctx).kind, 'hypothetical_what_if');
    assert.equal(extractVoiceIntent('What if delivery allowance becomes 80 minutes?', ctx).kind, 'hypothetical_what_if');
    assert.equal(extractVoiceIntent('Update the diesel price to 100 rupees per litre.', ctx).kind, 'operational_change');
    assert.equal(extractVoiceIntent('yes', ctx).kind, 'confirmation_attempt');
    assert.equal(extractVoiceIntent('avunu', ctx).kind, 'confirmation_attempt');
    assert.equal(extractVoiceIntent('cancel', ctx).kind, 'rejection_attempt');
    assert.equal(extractVoiceIntent('Make it faster', ctx).kind, 'ambiguous');
  });

  await test('6. Unsupported fields (origin, destination, derived costs, bookings) are rejected', () => {
    const ctx = buildPlanningContextSnapshot();
    assert.equal(extractVoiceIntent('Change destination to Chennai', ctx).kind, 'unsupported');
    assert.equal(extractVoiceIntent('Set fuel cost to 500 rupees', ctx).kind, 'unsupported');
    assert.equal(extractVoiceIntent('Switch recommended strategy to B', ctx).kind, 'unsupported');
    assert.equal(extractVoiceIntent('Book the truck and dispatch driver', ctx).kind, 'unsupported');

    const adapter = adaptVoiceTripParamsToProposal(
      { origin: 'Delhi', destination: 'Mumbai', objective: 'min_time', fuelCost: 900, profit: 5000 },
      ctx,
    );
    assert.equal(adapter.changes.length, 0);
    assert.equal(adapter.rejectedFields.length, 5);
  });

  await test('7. Invalid numeric values and unsupported units are rejected', () => {
    const ctx = buildPlanningContextSnapshot();
    const rNegDiesel = extractVoiceIntent('Update diesel price to -50 rupees', ctx);
    assert.equal(rNegDiesel.kind, 'ambiguous');
    assert.equal(rNegDiesel.changes.length, 0);

    const rZeroMileage = extractVoiceIntent('Set mileage to 0 km/l', ctx);
    assert.equal(rZeroMileage.kind, 'ambiguous');
    assert.equal(rZeroMileage.changes.length, 0);

    const rSeconds = extractVoiceIntent('Set delivery allowance to 80 seconds', ctx);
    assert.equal(rSeconds.kind, 'ambiguous');
    assert.equal(rSeconds.changes.length, 0);

    const rBadCargoUnit = extractVoiceIntent('Update cargo weight to 12', ctx);
    assert.equal(rBadCargoUnit.kind, 'ambiguous');
    assert.equal(rBadCargoUnit.changes.length, 0);
  });

  await test('8. Missing simulation blocks executable proposal validation', () => {
    const emptyCtx = createPlanningContextFromState({
      dataMode: 'mock',
      selectedFreight: null,
      planningShipment: null,
      forecastLaneDemandKg: null,
      planningDeliveryAllowanceMinutes: 120,
      planningDieselPriceInrPerLitre: 95,
      simulationRequest: null,
      simulationResponse: null,
      planningRevision: 0,
      isSimulationOutdated: false,
      returnOpportunities: [],
      selectedReturnFreightId: null,
      returnAssessment: null,
      roundTripSummary: null,
      assignments: [],
    });
    const proposal = adaptVoiceTripParamsToProposal({ maxDurationHours: 4 / 3 }, emptyCtx);
    const check = validateProposalAgainstContext(proposal, emptyCtx);
    assert.equal(check.valid, false);
    assert.ok(check.errors.some((e) => e.includes('No active simulation')));
  });

  await test('9. Pending proposal and rejected proposal never mutate active planning state', async () => {
    const { res } = await resetAndSeedFr001WithReturn();
    const ctx = buildPlanningContextSnapshot();
    const intent = extractVoiceIntent('Delivery within 80 minutes instead of 120 minutes', ctx);
    const proposal = {
      proposalId: 'VP-PEND-1',
      sessionId: 'VS-1',
      source: 'voice',
      transcript: intent.transcript,
      baseSimulationId: ctx.simulationId,
      basePlanningRevision: ctx.planningRevision,
      shipmentId: ctx.shipmentId,
      changes: intent.changes,
      rejectedFields: [],
      warnings: [],
      interpretationSource: 'deterministic',
      status: 'pending',
      confirmationRequired: true,
      createdAt: new Date().toISOString(),
    };

    useVoiceStore.getState().setPendingProposalPreview(proposal);
    assert.equal(useSimulationStore.getState().currentResponse.simulationId, res.simulationId);
    assert.equal(useSimulationStore.getState().currentResponse.recommendedStrategy.strategyId, 'STRAT-A');
    assert.equal(useSimulationStore.getState().revisions.length, 1);

    useVoiceStore.getState().updateProposalStatus(proposal.proposalId, 'rejected');
    assert.equal(useVoiceStore.getState().pendingProposalPreview.status, 'rejected');
    assert.equal(useSimulationStore.getState().currentResponse.recommendedStrategy.strategyId, 'STRAT-A');
    assert.equal(useSimulationStore.getState().revisions.length, 1);
  });

  await test('10. Confirmed FR-001 120->80 min switches A->B (+₹145, -15 min), updates return journey, and logs Decision History', async () => {
    await resetAndSeedFr001WithReturn();
    const initRt = useReturnJourneyStore.getState().roundTripSummary;
    assert.equal(initRt.expectedRoundTripContributionInr, 4380);
    assert.equal(initRt.totalRoundTripExpenditureExpectedInr, 2520);

    const ctx = buildPlanningContextSnapshot();
    const intent = extractVoiceIntent(
      'The customer needs delivery within 80 minutes instead of 120 minutes.',
      ctx,
    );
    const proposal = {
      proposalId: 'VP-FR001-80',
      sessionId: 'VS-DEMO',
      source: 'voice',
      transcript: intent.transcript,
      baseSimulationId: ctx.simulationId,
      basePlanningRevision: ctx.planningRevision,
      shipmentId: ctx.shipmentId,
      changes: intent.changes,
      rejectedFields: [],
      warnings: [],
      interpretationSource: 'deterministic',
      status: 'pending',
      confirmationRequired: true,
      createdAt: new Date().toISOString(),
    };

    const result = await executeConfirmedVoiceProposal(proposal, ctx);
    assert.equal(result.ok, true);
    assert.equal(result.status, 'applied');
    assert.equal(result.revisedResponse.recommendedStrategy.strategyId, 'STRAT-B');
    assert.equal(result.revisedResponse.recommendedStrategy.modeledExpenditureInr, 1505);
    assert.equal(result.revisedResponse.recommendedStrategy.travelDurationMinutes, 75);
    assert.equal(result.revisedResponse.recommendedStrategy.estimatedContributionInr, 2995);

    assert.equal(result.comparison.previousStrategyId, 'STRAT-A');
    assert.equal(result.comparison.revisedStrategyId, 'STRAT-B');
    assert.equal(result.comparison.durationDeltaMinutes, -15);
    assert.equal(result.comparison.expenditureDeltaInr, 145);
    assert.equal(result.comparison.contributionDeltaInr, -145);
    assert.equal(result.comparison.previousSlackMinutes, 30);
    assert.equal(result.comparison.revisedSlackMinutes, 5);

    // Return-journey propagation
    assert.equal(result.comparison.returnRoundTripPreviousInr, 4380);
    assert.equal(result.comparison.returnRoundTripRevisedInr, 4235);
    assert.equal(result.comparison.returnExpenditurePreviousInr, 2520);
    assert.equal(result.comparison.returnExpenditureRevisedInr, 2665);
    assert.equal(useReturnJourneyStore.getState().roundTripSummary.expectedRoundTripContributionInr, 4235);

    // Decision History revision & audit event
    const rev = useSimulationStore.getState().revisions[0];
    assert.equal(rev.changeSource, 'voice_confirmed');
    assert.equal(rev.ownerInstruction, intent.transcript);
    assert.equal(rev.inputModality, 'voice');
    assert.equal(rev.interpretationSource, 'deterministic');

    const audit = useDispatchStore.getState().auditEvents[0];
    assert.equal(audit.eventType, 'voice_proposal_logged');
    assert.match(audit.summary, /80 minutes/);

    assert.match(result.explanation, /Strategy B/);
    assert.match(result.explanation, /15 minutes/);
    assert.match(result.explanation, /145/);
  });

  await test('11. Duplicate confirmation and stale proposals are rejected', async () => {
    await resetAndSeedFr001WithReturn();
    const ctx = buildPlanningContextSnapshot();
    const proposal = {
      proposalId: 'VP-STALE-DUP',
      sessionId: 'VS-1',
      source: 'text',
      transcript: 'Update diesel price to 100 rupees per litre',
      baseSimulationId: ctx.simulationId,
      basePlanningRevision: ctx.planningRevision,
      shipmentId: ctx.shipmentId,
      changes: extractVoiceIntent('Update diesel price to 100 rupees per litre', ctx).changes,
      rejectedFields: [],
      warnings: [],
      interpretationSource: 'deterministic',
      status: 'pending',
      confirmationRequired: true,
      createdAt: new Date().toISOString(),
    };

    // Concurrent double click produces at most one revision
    const [a, b] = await Promise.all([
      executeConfirmedVoiceProposal(proposal, ctx),
      executeConfirmedVoiceProposal(proposal, ctx),
    ]);
    assert.equal([a.ok, b.ok].filter(Boolean).length, 1);
    assert.equal(useSimulationStore.getState().revisions.length, 2);

    // Re-running with old context is rejected as stale
    const staleAttempt = await executeConfirmedVoiceProposal(
      { ...proposal, proposalId: 'VP-STALE-2' },
      buildPlanningContextSnapshot(),
    );
    assert.equal(staleAttempt.ok, false);
    assert.equal(staleAttempt.status, 'stale');
  });

  await test('12. No-feasible-strategy result handled safely and return state invalidated', async () => {
    await resetAndSeedFr001WithReturn();
    const ctx = buildPlanningContextSnapshot();
    const proposal = {
      proposalId: 'VP-INFEAS',
      sessionId: 'VS-1',
      source: 'text',
      transcript: 'Set delivery allowance to 30 minutes',
      baseSimulationId: ctx.simulationId,
      basePlanningRevision: ctx.planningRevision,
      shipmentId: ctx.shipmentId,
      changes: extractVoiceIntent('Set delivery allowance to 30 minutes', ctx).changes,
      rejectedFields: [],
      warnings: [],
      interpretationSource: 'deterministic',
      status: 'pending',
      confirmationRequired: true,
      createdAt: new Date().toISOString(),
    };

    const res = await executeConfirmedVoiceProposal(proposal, ctx);
    assert.equal(res.ok, true);
    assert.equal(res.revisedResponse.status, 'no_feasible_plan');
    assert.equal(res.revisedResponse.recommendedStrategy, null);
    assert.equal(useReturnJourneyStore.getState().isOutdated, true);
    assert.match(res.explanation, /No feasible strategy/i);
  });

  await test('13. Approved dispatch assignment blocks silent voice modification', async () => {
    const { res } = await resetAndSeedFr001WithReturn();
    const rtSummary = useReturnJourneyStore.getState().roundTripSummary;
    await useDispatchStore.getState().confirmAssignment({
      shipmentId: 'FR-001',
      simulationId: res.simulationId,
      strategyId: 'STRAT-A',
      vehicleId: 'LT-001',
      driverId: 'DRV-001',
      vehicleAvailable: true,
      driverAvailable: true,
      cargoFitsVehicle: true,
      isSimulationCurrent: true,
      isOutboundFeasible: true,
      ownerApproved: true,
      returnFreightId: 'FR-003',
      returnBookingStatus: 'unconfirmed',
      plannedDepartureIso: '2026-12-22T09:00:00Z',
      estimatedOutboundArrivalIso: '2026-12-22T10:30:00Z',
      estimatedReturnPickupIso: null,
      estimatedReturnArrivalIso: null,
      financialSnapshot: rtSummary,
      assumptions: [],
      warnings: [],
    });

    const ctx = buildPlanningContextSnapshot();
    assert.equal(ctx.hasActiveDispatchForShipment, true);

    const proposal = {
      proposalId: 'VP-LOCKED',
      sessionId: 'VS-1',
      source: 'voice',
      transcript: 'Set delivery allowance to 80 minutes',
      baseSimulationId: ctx.simulationId,
      basePlanningRevision: ctx.planningRevision,
      shipmentId: 'FR-001',
      changes: extractVoiceIntent('Set delivery allowance to 80 minutes', ctx).changes,
      rejectedFields: [],
      warnings: [],
      interpretationSource: 'deterministic',
      status: 'pending',
      confirmationRequired: true,
      createdAt: new Date().toISOString(),
    };

    const blocked = await executeConfirmedVoiceProposal(proposal, ctx);
    assert.equal(blocked.ok, false);
    assert.match(blocked.error, /approved dispatch assignment/i);
    assert.equal(useSimulationStore.getState().currentResponse.recommendedStrategy.strategyId, 'STRAT-A');
    assert.equal(useDispatchStore.getState().assignments[0].vehicleId, 'LT-001');
  });

  await test('14. Hypothetical what-if preview computes accurately without mutating active state', async () => {
    await resetAndSeedFr001WithReturn();
    const simState = useSimulationStore.getState();
    const ctx = buildPlanningContextSnapshot();
    const intent = extractVoiceIntent('What happens if diesel costs 100 rupees?', ctx);
    assert.equal(intent.kind, 'hypothetical_what_if');

    const preview = runHypotheticalWhatIfPreview(
      simState.currentRequest,
      simState.currentResponse,
      intent.changes,
    );
    assert.equal(preview.comparison.isHypothetical, true);
    // 40 km / 5 km/l * ₹100 = ₹800 fuel (+₹40 over ₹760) => ₹1,400 total
    assert.equal(preview.previewResponse.recommendedStrategy.modeledExpenditureInr, 1400);
    assert.equal(preview.comparison.expenditureDeltaInr, 40);

    // Active state MUST remain unchanged!
    assert.equal(useSimulationStore.getState().currentResponse.recommendedStrategy.modeledExpenditureInr, 1360);
    assert.equal(useSimulationStore.getState().revisions.length, 1);
  });

  await test('15. Voice state machine allows recalculating phase and ending session keeps committed revision', async () => {
    assert.equal(canTransitionVoiceState('awaiting_confirmation', 'recalculating'), true);
    assert.equal(canTransitionVoiceState('recalculating', 'speaking'), true);
    assert.equal(canTransitionVoiceState('recalculating', 'ready'), true);
    assert.equal(canTransitionVoiceState('listening', 'recalculating'), false);

    await resetAndSeedFr001WithReturn();
    const ctx = buildPlanningContextSnapshot();
    const proposal = {
      proposalId: 'VP-COMMIT-END',
      sessionId: 'VS-END',
      source: 'voice',
      transcript: 'Update delivery allowance to 80 minutes',
      baseSimulationId: ctx.simulationId,
      basePlanningRevision: ctx.planningRevision,
      shipmentId: ctx.shipmentId,
      changes: extractVoiceIntent('Update delivery allowance to 80 minutes', ctx).changes,
      rejectedFields: [],
      warnings: [],
      interpretationSource: 'deterministic',
      status: 'pending',
      confirmationRequired: true,
      createdAt: new Date().toISOString(),
    };

    const applied = await executeConfirmedVoiceProposal(proposal, ctx);
    assert.equal(applied.ok, true);
    useVoiceStore.getState().endSession();
    assert.equal(useVoiceStore.getState().status, 'ended');
    assert.equal(useVoiceStore.getState().pendingProposalPreview, null);
    // Committed revision stays intact after ending conversation
    assert.equal(useSimulationStore.getState().currentResponse.recommendedStrategy.strategyId, 'STRAT-B');
  });

  await test('16. Additional validated fields (cargo tonnes->kg, revenue, driver, handling, budget) extract cleanly', () => {
    const ctx = buildPlanningContextSnapshot();
    const cCargo = extractVoiceIntent('Update cargo weight to 9 tonnes', ctx);
    assert.equal(cCargo.changes[0].frontendField, 'confirmedCargoKg');
    assert.equal(cCargo.changes[0].proposedValue, 9000);

    const cRev = extractVoiceIntent('Set freight revenue to 5000 rupees', ctx);
    assert.equal(cRev.changes[0].frontendField, 'freightRevenueInr');
    assert.equal(cRev.changes[0].proposedValue, 5000);

    const cBudget = extractVoiceIntent('Set max budget to 1600 rupees', ctx);
    assert.equal(cBudget.changes[0].frontendField, 'maxBudgetInr');
    assert.equal(cBudget.changes[0].proposedValue, 1600);

    const cDriver = extractVoiceIntent('Update driver cost to 250 rupees', ctx);
    assert.equal(cDriver.changes[0].frontendField, 'driverVariableCostInrPerHour');
    assert.equal(cDriver.changes[0].proposedValue, 250);

    const cHandling = extractVoiceIntent('Change handling cost to 400 rupees', ctx);
    assert.equal(cHandling.changes[0].frontendField, 'loadingAndHandlingInr');
    assert.equal(cHandling.changes[0].proposedValue, 400);
  });

  console.log(`\nPhase 06C adaptive reoptimization tests complete: ${passed}/16 passed.`);
} finally {
  await server.close();
}
