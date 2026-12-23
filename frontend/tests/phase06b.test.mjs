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

const originalFetch = globalThis.fetch;

try {
  const {
    fetchVoiceHealth,
    transcribeVoiceAudio,
    synthesizeVoiceSpeech,
    VoiceApiClientError,
  } = await server.ssrLoadModule('/src/services/api/voice.api.ts');
  const { canTransitionVoiceState } = await server.ssrLoadModule(
    '/src/features/voice-agent/types/voice.types.ts',
  );
  const { createPlanningContextFromState } = await server.ssrLoadModule(
    '/src/features/voice-agent/utils/planningContext.ts',
  );
  const { generateGroundedAdvisorReply } = await server.ssrLoadModule(
    '/src/features/voice-agent/utils/advisorResponses.ts',
  );
  const { adaptVoiceTripParamsToProposal } = await server.ssrLoadModule(
    '/src/features/voice-agent/utils/voiceProposalAdapter.ts',
  );
  const { detectSupportedAudioMimeType } = await server.ssrLoadModule(
    '/src/features/voice-agent/hooks/useVoiceRecorder.ts',
  );
  const { useVoiceStore } = await server.ssrLoadModule('/src/stores/voice.store.ts');

  console.log('Running Phase 06B Voice Advisor automated tests (mocked fetch — zero chargeable API calls)...');

  await test('1. fetchVoiceHealth parses valid payload and rejects malformed response', async () => {
    globalThis.fetch = async (url, init) => {
      assert.equal(url, 'http://localhost:4000/api/voice/health');
      assert.equal(init.method, 'GET');
      return new Response(
        JSON.stringify({
          status: 'ok',
          module: 'voice-agent',
          providers: {
            sttConfigured: true,
            ttsConfigured: true,
            nluProvider: 'sarvam',
            nluConfigured: true,
            routingEngineSource: 'unconfigured',
          },
          activeSessions: 0,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const health = await fetchVoiceHealth({ baseUrl: 'http://localhost:4000/' });
    assert.equal(health.providers.sttConfigured, true);
    assert.equal(health.providers.nluProvider, 'sarvam');
    assert.equal(health.providers.routingEngineSource, 'unconfigured');

    globalThis.fetch = async () =>
      new Response(JSON.stringify({ status: 'ok', module: 'voice-agent' }), { status: 200 });
    await assert.rejects(
      () => fetchVoiceHealth({ baseUrl: 'http://localhost:4000' }),
      (err) => err instanceof VoiceApiClientError && err.code === 'INVALID_RESPONSE',
    );
  });

  await test('2. transcribeVoiceAudio builds multipart FormData with audio field and no manual Content-Type', async () => {
    let capturedHeaders;
    let capturedBody;
    let capturedUrl;

    globalThis.fetch = async (url, init) => {
      capturedUrl = url;
      capturedHeaders = init.headers;
      capturedBody = init.body;
      return new Response(
        JSON.stringify({
          status: 'ok',
          transcript: 'What is the modeled cost?',
          languageCode: 'en-IN',
          requestId: 'req-stt-1',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const blob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'audio/webm;codecs=opus' });
    const res = await transcribeVoiceAudio({
      audioBlob: blob,
      languageCode: 'te-IN',
      baseUrl: 'http://localhost:4000',
    });

    assert.equal(capturedUrl, 'http://localhost:4000/api/voice/stt');
    assert.equal(capturedHeaders, undefined);
    assert.ok(capturedBody instanceof FormData);
    assert.ok(capturedBody.has('audio'));
    assert.equal(capturedBody.get('languageCode'), 'te-IN');
    assert.equal(capturedBody.get('languageHint'), 'te-IN');
    assert.equal(capturedBody.get('mode'), 'codemix');
    assert.equal(res.transcript, 'What is the modeled cost?');
    assert.equal(res.languageCode, 'en-IN');
    assert.equal(res.requestId, 'req-stt-1');
  });

  await test('3. transcribeVoiceAudio maps empty blobs, empty transcripts, 429, 503, 504, and abort', async () => {
    const emptyBlob = new Blob([], { type: 'audio/webm' });
    await assert.rejects(
      () => transcribeVoiceAudio({ audioBlob: emptyBlob }),
      (err) => err instanceof VoiceApiClientError && err.code === 'BAD_REQUEST',
    );

    const sampleBlob = new Blob([new Uint8Array([9, 8, 7])], { type: 'audio/webm' });

    const errorCases = [
      { status: 429, body: { status: 'error', code: 'STT_RATE_LIMITED', message: 'Slow down' }, expected: 'RATE_LIMITED' },
      { status: 503, body: { status: 'error', code: 'MISSING_API_KEY', message: 'No key' }, expected: 'PROVIDER_UNAVAILABLE' },
      { status: 504, body: { status: 'error', code: 'STT_TIMEOUT', message: 'Timed out' }, expected: 'TIMEOUT' },
      { status: 413, body: { status: 'error', code: 'LIMIT_FILE_SIZE', message: 'Too big' }, expected: 'PAYLOAD_TOO_LARGE' },
      { status: 422, body: { status: 'error', code: 'EMPTY_TRANSCRIPT', message: 'Blank' }, expected: 'EMPTY_TRANSCRIPT' },
      { status: 200, body: { status: 'ok', transcript: '   ', languageCode: 'en-IN', requestId: 'x' }, expected: 'EMPTY_TRANSCRIPT' },
    ];

    for (const tc of errorCases) {
      globalThis.fetch = async () =>
        new Response(JSON.stringify(tc.body), { status: tc.status });
      await assert.rejects(
        () => transcribeVoiceAudio({ audioBlob: sampleBlob, baseUrl: 'http://localhost:4000' }),
        (err) => err instanceof VoiceApiClientError && err.code === tc.expected,
      );
    }

    const abortedController = new AbortController();
    abortedController.abort();
    await assert.rejects(
      () =>
        transcribeVoiceAudio({
          audioBlob: sampleBlob,
          signal: abortedController.signal,
        }),
      (err) => err instanceof VoiceApiClientError && err.code === 'ABORTED',
    );
  });

  await test('4. synthesizeVoiceSpeech validates request JSON, dataUrl, base64 fallback, and empty payload rejection', async () => {
    globalThis.fetch = async (url, init) => {
      assert.equal(url, 'http://localhost:4000/api/voice/tts');
      const parsed = JSON.parse(init.body);
      assert.equal(parsed.text, 'Modeled expenditure is Rs 1900.');
      assert.equal(parsed.languageCode, 'en-IN');
      return new Response(
        JSON.stringify({
          status: 'ok',
          text: parsed.text,
          languageCode: 'en-IN',
          requestId: 'req-tts-1',
          audio: {
            mimeType: 'audio/mpeg',
            codec: 'mp3',
            base64: 'SUQz',
            dataUrl: '',
          },
        }),
        { status: 200 },
      );
    };

    const res = await synthesizeVoiceSpeech({
      text: 'Modeled expenditure is Rs 1900.',
      languageCode: 'en-IN',
      baseUrl: 'http://localhost:4000',
    });
    assert.equal(res.audio.dataUrl, 'data:audio/mpeg;base64,SUQz');

    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          status: 'ok',
          text: 'Hi',
          languageCode: 'en-IN',
          requestId: 'req-tts-2',
          audio: { mimeType: 'audio/mpeg', codec: 'mp3', base64: '', dataUrl: '' },
        }),
        { status: 200 },
      );
    await assert.rejects(
      () => synthesizeVoiceSpeech({ text: 'Hi', baseUrl: 'http://localhost:4000' }),
      (err) => err instanceof VoiceApiClientError && err.code === 'INVALID_RESPONSE',
    );
  });

  await test('5. Voice state machine enforces valid transitions and blocks simultaneous states', () => {
    assert.equal(canTransitionVoiceState('idle', 'connecting'), true);
    assert.equal(canTransitionVoiceState('ready', 'requesting_permission'), true);
    assert.equal(canTransitionVoiceState('requesting_permission', 'listening'), true);
    assert.equal(canTransitionVoiceState('listening', 'processing'), true);
    assert.equal(canTransitionVoiceState('listening', 'transcribing'), true);
    assert.equal(canTransitionVoiceState('transcribing', 'processing'), true);
    assert.equal(canTransitionVoiceState('transcribing', 'speaking'), false);
    assert.equal(canTransitionVoiceState('error', 'transcribing'), true);
    assert.equal(canTransitionVoiceState('processing', 'speaking'), true);
    assert.equal(canTransitionVoiceState('speaking', 'ready'), true);

    assert.equal(canTransitionVoiceState('listening', 'speaking'), false);
    assert.equal(canTransitionVoiceState('speaking', 'listening'), false);
    assert.equal(canTransitionVoiceState('ended', 'listening'), false);
    assert.equal(canTransitionVoiceState('idle', 'listening'), false);
  });

  await test('6. voice.store startSession is idempotent and endSession increments generation + clears preview', () => {
    const store = useVoiceStore.getState();
    store.endSession();
    const genBefore = useVoiceStore.getState().sessionGeneration;
    const sid1 = useVoiceStore.getState().startSession();
    const sid2 = useVoiceStore.getState().startSession();
    assert.equal(sid1, sid2);

    // Expanding/minimizing/restoring drawer MUST preserve active session & transcript
    useVoiceStore.getState().appendMessage({
      role: 'owner',
      text: 'Status check',
      languageCode: 'en-IN',
      source: 'text',
      audio: null,
      ttsStatus: 'none',
    });
    useVoiceStore.getState().toggleExpanded();
    assert.equal(useVoiceStore.getState().isExpanded, true);
    assert.equal(useVoiceStore.getState().sessionId, sid1);
    assert.equal(useVoiceStore.getState().messages.length, 1);
    useVoiceStore.getState().minimizeDrawer();
    useVoiceStore.getState().restoreDrawer();
    assert.equal(useVoiceStore.getState().sessionId, sid1);
    assert.equal(useVoiceStore.getState().messages.length, 1);

    useVoiceStore.getState().setPendingProposalPreview({
      proposalId: 'VP-1',
      sessionId: sid1,
      source: 'text',
      transcript: 'Update delivery allowance to 80 minutes',
      baseSimulationId: 'SIM-1',
      basePlanningRevision: 1,
      shipmentId: 'FR-001',
      status: 'pending',
      interpretationSource: 'deterministic',
      confirmationRequired: true,
      changes: [],
      rejectedFields: [],
      warnings: [],
      createdAt: new Date().toISOString(),
    });

    useVoiceStore.getState().endSession();
    const after = useVoiceStore.getState();
    assert.equal(after.status, 'ended');
    assert.equal(after.sessionId, null);
    assert.equal(after.pendingProposalPreview, null);
    assert.ok(after.sessionGeneration > genBefore + 1);
  });

  await test('7. planningContext & advisorResponses stay grounded in non-FR-001 custom data (no hardcoding)', () => {
    const customCtx = createPlanningContextFromState({
      dataMode: 'mock',
      selectedFreight: null,
      planningShipment: {
        shipmentId: 'MAN-999',
        sourceMode: 'manual',
        origin: 'Hyderabad',
        destination: 'Visakhapatnam',
        originCoordinates: [78.4867, 17.385],
        destinationCoordinates: [83.2185, 17.6868],
        cargoCategory: 'Textiles',
        confirmedCargoKg: 9000,
        freightRevenueInr: 12000,
        requiredVehicleCategory: 'HCV',
        pickupWindowStartIso: '2026-12-22T08:00:00Z',
        deliveryDeadlineIso: '2026-12-22T18:00:00Z',
        loadingUnloadingMinutes: 45,
        notes: '',
        isSynthetic: true,
      },
      forecastLaneDemandKg: 11000,
      planningDeliveryAllowanceMinutes: 180,
      planningDieselPriceInrPerLitre: 100,
      simulationRequest: {
        requestId: 'REQ-999',
        schemaVersion: '1.0',
        dataMode: 'mock',
        shipment: {
          shipmentId: 'MAN-999',
          sourceMode: 'manual',
          origin: 'Hyderabad',
          destination: 'Visakhapatnam',
          originCoordinates: [78.4867, 17.385],
          destinationCoordinates: [83.2185, 17.6868],
          cargoCategory: 'Textiles',
          confirmedCargoKg: 9000,
          freightRevenueInr: 12000,
          requiredVehicleCategory: 'HCV',
          pickupWindowStartIso: '2026-12-22T08:00:00Z',
          deliveryDeadlineIso: '2026-12-22T18:00:00Z',
          loadingUnloadingMinutes: 45,
          notes: '',
          isSynthetic: true,
        },
        demand: {
          confirmedCargoKg: 9000,
          forecastLaneDemandKg: 11000,
          unconfirmedForecastRemainderKg: 2000,
          scope: 'lane_specific',
          isSynthetic: true,
          disclaimer: 'Synthetic',
        },
        vehicleCandidates: [],
        operationalCosts: {
          dieselPriceInrPerLitre: 100,
          petrolPriceInrPerLitre: null,
          mileageOverrideKmPerLitre: null,
          driverVariableCostInrPerHour: 250,
          loadingAndHandlingInr: 400,
          tollCost: { status: 'specified', amountInr: 200 },
          maintenanceCost: { status: 'unknown', amountInr: null },
          fixedLeaseCost: { status: 'tracked_separately', amountInr: null },
          isFuelPriceIllustrative: true,
        },
        constraints: {
          hardConstraints: {
            earliestDepartureIso: '2026-12-22T08:00:00Z',
            deliveryAllowanceMinutes: 180,
            latestDeliveryDeadlineIso: '2026-12-22T18:00:00Z',
            requiredVehicleCategory: 'HCV',
            minPayloadKg: 9000,
            requireAvailableDriver: true,
            requireAvailableVehicle: true,
            vehicleSelectionMode: 'automatic',
            pinnedVehicleId: null,
            loadingUnloadingMinutes: 45,
          },
          preferences: { maxBudgetInr: null, allowTollRoads: true },
        },
        objective: 'minimize_incremental_cost',
        metadata: {
          createdAtIso: '2026-12-22T08:00:00Z',
          source: 'manual',
          dataSourceLabel: 'Synthetic',
          isSyntheticData: true,
          phase: 'phase_03_prepared',
          units: {
            weight: 'kg',
            distance: 'km',
            duration: 'minutes',
            fuelPrice: 'INR/litre',
            currency: 'INR',
            timestamps: 'ISO-8601',
          },
        },
      },
      simulationResponse: {
        simulationId: 'SIM-999',
        requestId: 'REQ-999',
        schemaVersion: '1.0',
        dataMode: 'mock',
        status: 'success',
        recommendedStrategy: {
          strategyId: 'STR-X',
          label: 'Custom Economical',
          vehicleId: 'LT-999',
          ownershipType: 'leased',
          vehicleCapacityKg: 12000,
          routeId: 'RT-X',
          routeGeometry: null,
          distanceKm: 100,
          travelDurationMinutes: 150,
          freightRevenueInr: 12000,
          costBreakdown: {
            currency: 'INR',
            fuelInr: 2000,
            tollInr: 200,
            driverInr: 625,
            handlingInr: 400,
            spotQuotationInr: null,
            otherIncludedInr: 0,
            isAllInclusiveSpotQuote: false,
            totalModeledIncrementalInr: 3225,
            excludedOrUnknownExpenses: [],
          },
          modeledExpenditureInr: 3225,
          estimatedContributionInr: 8775,
          contributionMarginPercent: 73.13,
          capacityUtilizationPercent: 75,
          costPerTonneInr: 358.33,
          deliveryTimeSlackMinutes: 30,
          feasibilityStatus: 'feasible',
          constraintViolations: [],
          dataProvenance: 'test',
          isSyntheticMetrics: true,
        },
        alternatives: [
          {
            strategyId: 'STR-Y',
            label: 'Fast Express',
            vehicleId: 'LT-999',
            ownershipType: 'leased',
            vehicleCapacityKg: 12000,
            routeId: 'RT-Y',
            routeGeometry: null,
            distanceKm: 95,
            travelDurationMinutes: 120,
            freightRevenueInr: 12000,
            costBreakdown: {
              currency: 'INR',
              fuelInr: 1900,
              tollInr: 500,
              driverInr: 500,
              handlingInr: 400,
              spotQuotationInr: null,
              otherIncludedInr: 0,
              isAllInclusiveSpotQuote: false,
              totalModeledIncrementalInr: 3300,
              excludedOrUnknownExpenses: [],
            },
            modeledExpenditureInr: 3300,
            estimatedContributionInr: 8700,
            contributionMarginPercent: 72.5,
            capacityUtilizationPercent: 75,
            costPerTonneInr: 366.67,
            deliveryTimeSlackMinutes: 60,
            feasibilityStatus: 'feasible',
            constraintViolations: [],
            dataProvenance: 'test',
            isSyntheticMetrics: true,
          },
          {
            strategyId: 'STR-SPOT',
            label: 'Spot Option',
            vehicleId: 'ST-999',
            ownershipType: 'spot',
            vehicleCapacityKg: 12000,
            routeId: 'RT-S',
            routeGeometry: null,
            distanceKm: 100,
            travelDurationMinutes: 160,
            freightRevenueInr: 12000,
            costBreakdown: {
              currency: 'INR',
              fuelInr: null,
              tollInr: null,
              driverInr: null,
              handlingInr: null,
              spotQuotationInr: 4500,
              otherIncludedInr: 0,
              isAllInclusiveSpotQuote: true,
              totalModeledIncrementalInr: 4500,
              excludedOrUnknownExpenses: [],
            },
            modeledExpenditureInr: 4500,
            estimatedContributionInr: 7500,
            contributionMarginPercent: 62.5,
            capacityUtilizationPercent: 75,
            costPerTonneInr: 500,
            deliveryTimeSlackMinutes: 20,
            feasibilityStatus: 'feasible',
            constraintViolations: [],
            dataProvenance: 'test',
            isSyntheticMetrics: true,
          },
        ],
        rejectedCandidates: [],
        financialSummary: null,
        constraintResults: [],
        decisionExplanation: {
          summary: 'STR-X is lowest cost among feasible routes.',
          supportingInsights: [],
          methodologyNote: '',
        },
        assumptions: [],
        warnings: [],
        metadata: {
          generatedAtIso: '2026-12-22T08:00:00Z',
          evaluationMode: 'controlled_demo',
          isSyntheticFinancialFixture: true,
          tieBreakingRule: '',
          sourceLabel: 'test',
        },
      },
      isSimulationOutdated: true,
      returnOpportunities: [
        {
          id: 'RET-99',
          origin: 'Visakhapatnam',
          originCoordinates: [83.2185, 17.6868],
          destination: 'Hyderabad',
          destinationCoordinates: [78.4867, 17.385],
          cargoCategory: 'Spices',
          weightKg: 6000,
          quotedRevenueInr: 9000,
          currency: 'INR',
          pickupWindowStartIso: '2026-12-22T12:00:00Z',
          pickupWindowEndIso: '2026-12-22T15:00:00Z',
          deliveryDeadlineIso: '2026-12-23T06:00:00Z',
          requiredVehicleCategory: 'HCV',
          availabilityStatus: 'unconfirmed',
          verificationStatus: 'demo',
          estimatedRepositioningKm: 2,
          reusedFromPhase02: false,
          dataSource: 'test',
          isSynthetic: true,
        },
      ],
      selectedReturnFreightId: 'RET-99',
      returnAssessment: {
        status: 'assessed',
        matchRateProbability: 0.6,
        emptyReturnProbability: 0.4,
        sampleSize: 20,
        matchedJourneys: 12,
        emptyJourneys: 8,
        probabilitySource: 'synthetic_historical',
        disclaimer: 'Synthetic',
      },
      roundTripSummary: {
        currency: 'INR',
        outboundSimulationId: 'SIM-999',
        outboundStrategyId: 'STR-X',
        outboundVehicleId: 'LT-999',
        outboundRevenueInr: 12000,
        outboundExpenditureInr: 3225,
        outboundContributionInr: 8775,
        returnFreightId: 'RET-99',
        returnCargoWeightKg: 6000,
        returnRevenueIfSecuredInr: 9000,
        returnCapacityUtilizationPercent: 50,
        loadedReturnCost: { currency: 'INR', distanceKm: 100, durationMinutes: 150, fuelInr: 2000, driverInr: 625, tollInr: 200, baseReturnOperationalInr: 100, totalReturnExpenditureInr: 2925, isSameCostAssumptionForDemo: true },
        emptyReturnCost: { currency: 'INR', distanceKm: 100, durationMinutes: 150, fuelInr: 2000, driverInr: 625, tollInr: 200, baseReturnOperationalInr: 100, totalReturnExpenditureInr: 2925, isSameCostAssumptionForDemo: true },
        totalRoundTripExpenditureLoadedInr: 6150,
        totalRoundTripExpenditureEmptyInr: 6150,
        totalRoundTripExpenditureExpectedInr: 6150,
        loadedReturnContributionInr: 6075,
        emptyReturnContributionInr: -2925,
        loadedRoundTripContributionInr: 14850,
        emptyRoundTripContributionInr: 5850,
        probabilityUsed: 0.6,
        emptyReturnProbability: 0.4,
        expectedReturnRevenueInr: 5400,
        expectedTotalRevenueInr: 17400,
        expectedRoundTripContributionInr: 11250,
        expectedRoundTripMarginPercent: 64.66,
        expectedReturnUtilizationPercent: 30,
        expectedEmptyReturnDistanceKm: 40,
        breakEvenProbability: 0.325,
        breakEvenStatus: 'achievable',
        status: 'complete',
        disclosures: [],
      },
      assignments: [],
    });

    assert.equal(customCtx.shipmentId, 'MAN-999');
    assert.equal(customCtx.recommendedStrategyId, 'STR-X');
    assert.equal(customCtx.modeledExpenditureInr, 3225);

    const rWhy = generateGroundedAdvisorReply('Why was this route recommended?', customCtx);
    assert.equal(rWhy.intent, 'route_rationale');
    assert.match(rWhy.text, /STR-X/);
    assert.match(rWhy.text, /recalculate/i); // stale warning preserved

    const rCost = generateGroundedAdvisorReply('What is the modeled expenditure?', customCtx);
    assert.equal(rCost.intent, 'expenditure');
    assert.match(rCost.text, /3,225/);
    assert.doesNotMatch(rCost.text, /1,360/); // no hardcoded FR-001 figure

    const rContrib = generateGroundedAdvisorReply('What is my contribution margin?', customCtx);
    assert.equal(rContrib.intent, 'contribution');
    assert.match(rContrib.text, /8,775/);
    assert.match(rContrib.text, /73\.13%/);

    const rDur = generateGroundedAdvisorReply('How long is the duration?', customCtx);
    assert.equal(rDur.intent, 'duration');
    assert.match(rDur.text, /150 minutes/);

    const rVeh = generateGroundedAdvisorReply('Which vehicle is recommended?', customCtx);
    assert.equal(rVeh.intent, 'vehicle');
    assert.match(rVeh.text, /LT-999/);

    const rRet = generateGroundedAdvisorReply('Is a return load available?', customCtx);
    assert.equal(rRet.intent, 'return_load');
    assert.match(rRet.text, /RET-99/);
    assert.match(rRet.text, /60%/);

    const rRT = generateGroundedAdvisorReply('What is the expected round-trip contribution?', customCtx);
    assert.equal(rRT.intent, 'round_trip');
    assert.match(rRT.text, /11,250/);

    const rSpot = generateGroundedAdvisorReply('Why was the spot vehicle rejected?', customCtx);
    assert.equal(rSpot.intent, 'spot_rejection');
    assert.match(rSpot.text, /ST-999/);
    assert.match(rSpot.text, /1,275/);

    const rWhatIf = generateGroundedAdvisorReply('What if I change delivery allowance to 120 minutes?', customCtx);
    assert.equal(rWhatIf.intent, 'delivery_allowance_what_if');
    assert.match(rWhatIf.text, /STR-Y/);

    const rUnk = generateGroundedAdvisorReply('Play some music please', customCtx);
    assert.equal(rUnk.intent, 'clarification');
  });

  await test('8. generateGroundedAdvisorReply handles missing simulation context honestly', () => {
    const emptyCtx = createPlanningContextFromState({
      dataMode: 'mock',
      selectedFreight: null,
      planningShipment: null,
      forecastLaneDemandKg: null,
      planningDeliveryAllowanceMinutes: 120,
      planningDieselPriceInrPerLitre: 95,
      simulationRequest: null,
      simulationResponse: null,
      isSimulationOutdated: false,
      returnOpportunities: [],
      selectedReturnFreightId: null,
      returnAssessment: null,
      roundTripSummary: null,
      assignments: [],
    });

    const reply = generateGroundedAdvisorReply('What is the modeled cost?', emptyCtx);
    assert.equal(reply.intent, 'missing_context');
    assert.match(reply.text, /Simulate Transportation Plan/);
  });

  await test('9. adaptVoiceTripParamsToProposal converts units and rejects derived/invalid fields', () => {
    const ctx = createPlanningContextFromState({
      dataMode: 'mock',
      selectedFreight: null,
      planningShipment: null,
      forecastLaneDemandKg: null,
      planningDeliveryAllowanceMinutes: 120,
      planningDieselPriceInrPerLitre: 95,
      simulationRequest: null,
      simulationResponse: null,
      isSimulationOutdated: false,
      returnOpportunities: [],
      selectedReturnFreightId: null,
      returnAssessment: null,
      roundTripSummary: null,
      assignments: [],
    });

    const preview = adaptVoiceTripParamsToProposal(
      {
        maxDurationHours: 4 / 3, // 80 minutes
        dieselPriceInr: 102,
        mileageKmpl: 5.5,
        fuelCost: 900, // derived — must reject
        profit: 5000, // derived — must reject
        distanceKm: 40, // derived — must reject
        unknownHack: true, // unsupported — must reject
        dieselPriceDeltaInr: -5, // not in Phase 06C preview allowlist
      },
      ctx,
    );

    assert.equal(preview.status, 'pending');
    assert.equal(preview.confirmationRequired, true);
    assert.equal(preview.changes.length, 3);
    const allowance = preview.changes.find((c) => c.frontendField === 'deliveryAllowanceMinutes');
    assert.equal(allowance.previousValue, 120);
    assert.equal(allowance.proposedValue, 80);
    assert.equal(allowance.unit, 'minutes');

    const rejectedNames = preview.rejectedFields.map((r) => r.field);
    assert.ok(rejectedNames.includes('fuelCost'));
    assert.ok(rejectedNames.includes('profit'));
    assert.ok(rejectedNames.includes('distanceKm'));
    assert.ok(rejectedNames.includes('unknownHack'));
    assert.ok(rejectedNames.includes('dieselPriceDeltaInr'));
    assert.ok(preview.warnings.length >= 1);

    const outOfRange = adaptVoiceTripParamsToProposal(
      { maxDurationHours: -2, dieselPriceInr: 9999, mileageKmpl: 0 },
      ctx,
    );
    assert.equal(outOfRange.changes.length, 0);
    assert.equal(outOfRange.rejectedFields.length, 3);
  });

  await test('10. detectSupportedAudioMimeType safely returns null when MediaRecorder is unavailable', () => {
    assert.equal(detectSupportedAudioMimeType(), null);
  });

  console.log(`\nPhase 06B Voice Advisor tests complete: ${passed}/10 passed.`);
} finally {
  globalThis.fetch = originalFetch;
  await server.close();
}
