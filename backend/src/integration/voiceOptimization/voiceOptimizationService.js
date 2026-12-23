const { createSessionStore } = require("../../voice/sessionStore");
const { applyChanges } = require("../../strategy/decisionPatch");
const { StrategyError } = require("../../strategy/strategyRepository");
const { createGroqInterpreter, interpret } = require("./decisionInterpreter");
const { explain, proposal, forecastReply, projectKnowledge, answerQuestionFallback } = require("./responseFormatter");

function createVoiceOptimizationService({ strategies, demand, sarvamClient, finalizeResponse,
  interpreter = createGroqInterpreter(), now = Date.now, pendingTtlMs = 300000 }) {
  // Separate namespace prevents a legacy unauthenticated turn consuming strategy proposals.
  const store = createSessionStore({pendingTtlMs});

  function currentSimulation(row, forecast) {
    const result = row.result;
    const summarize = candidate => candidate && ({
      vehicle: candidate.vehicleId, ownershipStrategy: candidate.ownershipType,
      distanceKm: candidate.distanceKm, travelDurationMinutes: candidate.travelDurationMinutes,
      trafficDelayMinutes: candidate.trafficDelayMinutes, freightRevenueInr: candidate.freightRevenueInr,
      modeledExpenditureInr: candidate.modeledExpenditureInr,
      estimatedContributionInr: candidate.estimatedContributionInr,
      contributionMarginPercent: candidate.contributionMarginPercent,
      capacityKg: candidate.vehicleCapacityKg, capacityUtilizationPercent: candidate.capacityUtilizationPercent,
      estimatedCo2Kg: candidate.estimatedCo2Kg,
      trafficFuelLitres: candidate.tripEstimate?.trafficFuelLitres ?? null,
      costBreakdown: candidate.costBreakdown,
      routeProvider: candidate.routeProvider, trafficDataStatus: candidate.trafficDataStatus,
      isSyntheticMetrics: candidate.isSyntheticMetrics,
    });
    return {
      status: result.status,
      statusMessage: result.statusMessage,
      evaluationMode: result.metadata?.evaluationMode,
      sourceLabel: result.metadata?.sourceLabel,
      isSyntheticFinancialFixture: result.metadata?.isSyntheticFinancialFixture,
      dispatchReady: result.metadata?.dispatchReady ?? false,
      shipment: {
        origin: row.request.shipment.originHub,
        destination: row.request.shipment.destinationHub,
        cargoCategory: row.request.shipment.cargoCategory,
        confirmedCargoKg: row.request.shipment.confirmedCargoKg,
        freightRevenueInr: row.request.shipment.freightRevenueInr,
      },
      recommendation: summarize(result.recommendedStrategy),
      alternatives: result.alternatives.slice(0,5).map(summarize),
      supportingInsights: result.decisionExplanation?.supportingInsights ?? [],
      assumptions: result.assumptions?.map(item=>item.text) ?? [],
      forecast,
    };
  }

  async function turn(owner, strategyId, input, file) {
    const { sessionId, confirmationId, respondWithAudio, languageHint } = input;
    const session = store.getOrCreate(JSON.stringify([owner,sessionId]),strategyId);
    if (session.busy) throw new StrategyError(409,"VOICE_SESSION_BUSY");
    let row;
    let transcript = input.text ?? null;
    let language = languageHint;
    let action = {intent:"clarify"};
    let forecast = null;
    const warnings = [];
    async function reply(status, message, confirmationStatus = "none") {
      const result = row?.result;
      const selected = result?.recommendedStrategy ?? null;
      const pending = store.getActivePending(session);
      const synthetic = result?.metadata.isSyntheticFinancialFixture || row?.request.metadata.isSyntheticData;
      const prefix = synthetic && !forecast ? "Synthetic scenario. " : "";
      const pendingSummary = pending && status !== "confirmation_required" ? " Still pending. " + pending.summary : "";
      const confirmation = {
        required:!!pending, confirmationId:pending?.confirmationId ?? null, summary:pending?.summary ?? null,
        status:pending ? "pending" : confirmationStatus, changes:pending?.changes ?? null,
        expectedRevision:pending?.revision ?? null, expiresAtIso:pending ? new Date(pending.expiresAt).toISOString() : null,
      };
      const replyLanguage = ["en-IN","hi-IN","te-IN"].includes(language) ? language : "en-IN";
      const response = await finalizeResponse({
        session, status, modality:file ? "audio" : input.decision ? "confirm" : "text",
        transcript, detectedLanguage:language, understanding:{intent:action.intent}, confirmation,
        replyText:prefix + message + pendingSummary, replyLanguage, respondWithAudio:respondWithAudio && status !== "stt_fallback",
        warnings,
      });
      if (transcript) store.appendTurn(session,"user",transcript,{languageCode:language});
      store.appendTurn(session,"assistant",message);
      return { ...response, sessionId, strategyId, revision:row?.revision ?? null, intent:action.intent,
        strategyStatus:row?.status ?? null, recommendedStrategy:selected, comparison:row?.comparison ?? null,
        routeGeometry:selected?.routeGeometry ?? null, constraintResults:row?.constraintResults ?? [],
        alternatives:result?.alternatives ?? [], rejectedCandidates:result?.rejectedCandidates ?? [],
        evidenceWarnings:result?.warnings ?? [], forecast };
    }

    session.busy = true;
    try {
      try { row = await strategies.latest(owner,strategyId); }
      catch (err) {
        if (err.status === 404) return await reply("select_strategy","Please create or select a valid strategy first.");
        throw err;
      }
      if (file) {
        try {
          const stt = await sarvamClient.transcribeAudio({ buffer:file.buffer, mimeType:file.mimetype,
            filename:file.originalname, languageCode:languageHint, mode:"codemix" });
          transcript = stt.transcript.trim();
          language = stt.languageCode;
          if (!transcript || transcript.length > 2000) throw new Error();
        } catch {
          transcript = null;
          warnings.push("STT_UNAVAILABLE");
          return await reply("stt_fallback","I could not transcribe that clearly. Please type the instruction.");
        }
      }
      action = input.decision ? {intent:input.decision} : await interpret(interpreter,transcript);
      if (session.tripId !== strategyId) throw new StrategyError(409,"STRATEGY_CHANGED");
      session.revision = row.revision;
      if (action.intent === "confirm" || action.intent === "cancel") {
        const pending = store.getActivePending(session);
        if (!pending || pending.strategyId !== strategyId || pending.confirmationId !== confirmationId) {
          throw new StrategyError(409,"INVALID_OR_EXPIRED_CONFIRMATION");
        }
        store.consumePending(session,confirmationId);
        if (action.intent === "cancel") return await reply("cancelled","Proposed change cancelled.","cancelled");
        row = await strategies.reevaluate(owner,strategyId,pending.operationId,{
          expectedRevision:pending.revision,changes:pending.changes,reason:"Confirmed voice instruction",
        });
        session.revision = row.revision;
        return await reply(row.status,explain(row,{intent:"compare"}),"confirmed");
      }
      if (action.intent === "clarify" || action.intent === "unsupported") {
        if (action.warning) warnings.push(action.warning);
        return await reply(action.intent,action.intent === "unsupported" ?
          "That operation is unsupported. No strategy change was made." :
          "I could not verify that instruction. Please restate one request with explicit units or use manual controls.");
      }
      if (action.intent === "propose_strategy_change") {
        const changes = action.changes;
        applyChanges(row,changes,now());
        const summary = proposal(row.request,changes);
        store.setPending(session,{strategyId,revision:row.revision,changes,summary});
        return await reply("confirmation_required",summary);
      }
      if (["return_demand","forward_demand","return_load_forecasting"].includes(action.intent)) {
        const returning = action.intent !== "forward_demand";
        const today = new Date(now()).toISOString().slice(0,10);
        const {origin,destination,cargoCategory} = row.request.shipment;
        forecast = demand.forecast({ originHub:returning ? destination : origin,
          destinationHub:returning ? origin : destination, cargoCategory, predictionDate:input.predictionDate ?? today });
        session.forecast = forecast;
        session.forecastStrategyId = strategyId;
        return await reply(forecast.status,forecastReply(forecast,returning,today));
      }
      if (["general_conversation","project_question"].includes(action.intent)) {
        const context = {
          PROJECT_KNOWLEDGE:projectKnowledge(),
          CURRENT_SIMULATION:currentSimulation(row,
            session.forecastStrategyId === strategyId ? forecast ?? session.forecast : forecast),
          CONVERSATION_HISTORY:session.turns.slice(-6),
        };
        const generated = typeof interpreter.answerQuestion === "function"
          ? await interpreter.answerQuestion({text:transcript,context,languageHint:language})
          : null;
        const message = generated?.text ?? answerQuestionFallback(transcript);
        return await reply(row.status,message);
      }
      action.text = transcript;
      return await reply(row.status,explain(row,action));
    } finally {
      session.busy = false;
    }
  }
  return { turn };
}

module.exports = { createVoiceOptimizationService };
