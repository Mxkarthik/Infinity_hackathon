const crypto = require("node:crypto");
const { compactParameters } = require("./schemas");
const { getTemplate, describeParams } = require("./nluService");
const { RoutingEngineError } = require("./routingAdapter");

function isUncertainEngineError(err) {
  return err?.code === "ENGINE_TIMEOUT" || err?.code === "ENGINE_UNREACHABLE";
}

function buildAudioDisabled() {
  return {
    available: false,
    mimeType: null,
    base64: null,
    codec: null,
  };
}

/**
 * Checks deterministic completeness invariants beyond LLM output so incomplete
 * updates can never hit Karthik's routing engine.
 */
function detectMissingParams(intent, params) {
  const missing = [];
  if (intent === "RECALCULATE") {
    const hasAnyParam =
      params.mileageKmpl !== undefined ||
      params.dieselPriceInr !== undefined ||
      params.dieselPriceDeltaInr !== undefined ||
      params.maxDurationHours !== undefined ||
      params.destination !== undefined ||
      params.origin !== undefined ||
      params.objective !== undefined;
    if (!hasAnyParam) missing.push("update_value");
  }
  if (intent === "CHANGE_CONSTRAINT") {
    const hasConstraint =
      params.maxDurationHours !== undefined ||
      params.destination !== undefined ||
      params.origin !== undefined ||
      params.objective !== undefined ||
      params.mileageKmpl !== undefined ||
      params.dieselPriceInr !== undefined;
    if (!hasConstraint) missing.push("constraint_value");
  }
  if (intent === "WHAT_IF") {
    const hasDelta =
      params.dieselPriceDeltaInr !== undefined ||
      params.dieselPriceInr !== undefined ||
      params.mileageKmpl !== undefined ||
      params.maxDurationHours !== undefined ||
      params.objective !== undefined;
    if (!hasDelta) missing.push("scenario_value");
  }
  if (intent === "COMPARE_OBJECTIVE" && !params.objective) {
    missing.push("objective");
  }
  return missing;
}

function createVoiceOrchestrator({
  sessionStore,
  sarvamClient,
  nluService,
  routingEngine,
  logger = console,
}) {
  async function maybeSynthesize(text, languageCode, respondWithAudio, warnings) {
    if (!respondWithAudio || !text) {
      return buildAudioDisabled();
    }
    try {
      const tts = await sarvamClient.synthesizeSpeech({ text, languageCode });
      return {
        available: true,
        mimeType: tts.mimeType,
        base64: tts.base64,
        codec: tts.codec,
      };
    } catch (err) {
      logger.warn?.("[voice] TTS failed, returning text-only response:", err?.code || err?.message);
      warnings.push("TTS_UNAVAILABLE");
      return buildAudioDisabled();
    }
  }

  function formatErrorReply(replyLanguage, err) {
    const tpl = getTemplate(replyLanguage);
    if (err instanceof RoutingEngineError) {
      if (err.code === "ROUTING_ENGINE_NOT_CONNECTED") return tpl.engineNotConnected;
      return tpl.engineError(err.message);
    }
    return tpl.engineError(err?.message || "Unexpected error.");
  }

  async function finalizeResponse({
    session,
    status,
    modality,
    transcript,
    detectedLanguage,
    understanding = null,
    confirmation = { required: false, confirmationId: null, summary: null },
    routingResult = null,
    replyText,
    replyLanguage,
    respondWithAudio = true,
    warnings = [],
  }) {
    if (transcript) {
      sessionStore.appendTurn(session, "user", transcript, {
        intent: understanding?.intent || null,
      });
    }
    sessionStore.appendTurn(session, "assistant", replyText, { status });

    const audio = await maybeSynthesize(replyText, replyLanguage, respondWithAudio, warnings);

    return {
      sessionId: session.sessionId,
      status,
      input: {
        modality,
        transcript: transcript || null,
        detectedLanguage: detectedLanguage || session.preferredLanguage,
      },
      understanding,
      confirmation,
      routingResult,
      reply: {
        text: replyText,
        language: replyLanguage,
        audio,
      },
      warnings,
    };
  }

  async function executeApplyUpdate({ session, pendingAction, replyLanguage, warnings }) {
    const previousRoute = session.activeRoute;
    const engineData = await routingEngine.recalculateRoute({
      tripId: session.tripId,
      params: pendingAction.parameters,
      operationId: pendingAction.operationId,
      session,
    });

    if (previousRoute) {
      sessionStore.pushHistory(session, previousRoute);
    }
    session.activeRoute = engineData?.recommendedRoute || engineData?.route || engineData;

    const replyText = await nluService.verbalizeEngineResult({
      intent: pendingAction.intent,
      replyLanguage,
      data: engineData,
    });

    return {
      status: "ok",
      routingResult: {
        source: routingEngine.source || "engine",
        operationId: pendingAction.operationId,
        data: engineData,
      },
      replyText,
      warnings,
    };
  }

  async function executeRevert({ session, replyLanguage }) {
    const tpl = getTemplate(replyLanguage);
    const previous = sessionStore.popHistory(session);
    if (!previous) {
      return {
        status: "ok",
        routingResult: null,
        replyText: tpl.noHistory,
      };
    }

    const targetRouteId = previous.routeId || previous.id || undefined;
    const operationId = previous._revertOperationId || crypto.randomUUID();
    let engineData = previous;

    try {
      engineData = await routingEngine.revertToRoute({
        tripId: session.tripId,
        targetRouteId,
        previousRoute: previous,
        operationId,
        session,
      });
    } catch (err) {
      // Push back onto history if engine revert failed so user doesn't lose undo state,
      // preserving operationId across retries.
      sessionStore.pushHistory(session, { ...previous, _revertOperationId: operationId });
      throw err;
    }

    delete previous._revertOperationId;
    session.activeRoute = engineData?.recommendedRoute || engineData?.route || engineData;
    const routeName = session.activeRoute?.name || session.activeRoute?.label || null;

    return {
      status: "ok",
      routingResult: {
        source: routingEngine.source || "engine",
        operationId,
        data: engineData,
      },
      replyText: tpl.reverted(routeName),
    };
  }

  async function processText({
    sessionId,
    tripId,
    text,
    languageHint = "unknown",
    respondWithAudio = true,
    modality = "text",
    detectedLanguageOverride = null,
    initialWarnings = [],
  }) {
    const session = sessionStore.getOrCreate(sessionId, tripId);
    const warnings = [...initialWarnings];

    let nlu;
    try {
      nlu = await nluService.extractIntent({
        text,
        languageHint,
        session,
      });
    } catch (err) {
      logger.warn?.("[voice] NLU failed:", err?.code || err?.message);
      const replyLanguage =
        languageHint && languageHint !== "unknown" ? languageHint : session.preferredLanguage;
      return finalizeResponse({
        session,
        status: "error",
        modality,
        transcript: text,
        detectedLanguage: detectedLanguageOverride || languageHint,
        replyText:
          err?.code === "MISSING_API_KEY"
            ? nluService.getProvider?.() === "sarvam"
              ? "SARVAM_API_KEY is not configured yet in backend/.env. Add your Sarvam AI key (or switch NLU_PROVIDER=gemini with GEMINI_API_KEY)."
              : "GEMINI_API_KEY is not configured yet in backend/.env. Add your Gemini key (or switch NLU_PROVIDER=sarvam with SARVAM_API_KEY)."
            : err?.code === "NLU_INVALID_CREDENTIALS"
              ? "The configured AI API key was rejected. Please verify your credentials in backend/.env."
              : "Sorry, I had trouble understanding that request. Please rephrase it clearly.",
        replyLanguage,
        respondWithAudio: err?.code === "MISSING_API_KEY" ? false : respondWithAudio,
        warnings: [...warnings, err?.code || "NLU_FAILED"],
      });
    }

    const replyLanguage = nlu.replyLanguage || session.preferredLanguage || "en-IN";
    session.preferredLanguage = replyLanguage;
    const tpl = getTemplate(replyLanguage);
    const params = compactParameters(nlu.parameters);
    const understanding = {
      intent: nlu.intent,
      mode: nlu.mode,
      parameters: params,
      confidence: nlu.confidence,
    };
    const detectedLanguage = detectedLanguageOverride || nlu.detectedLanguage;

    // 1. Control: confirm pending action by voice
    if (nlu.intent === "CONFIRM_PENDING") {
      const pending = sessionStore.consumePending(session);
      if (!pending) {
        return finalizeResponse({
          session,
          status: "ok",
          modality,
          transcript: text,
          detectedLanguage,
          understanding,
          replyText: tpl.noPending,
          replyLanguage,
          respondWithAudio,
          warnings,
        });
      }
      if (pending.state === "uncertain") {
        session.pendingAction = pending;
        return finalizeResponse({
          session,
          status: "error",
          modality,
          transcript: text,
          detectedLanguage,
          understanding,
          confirmation: {
            required: false,
            confirmationId: pending.confirmationId,
            operationId: pending.operationId,
            summary: pending.summary,
          },
          replyText:
            "The previous update timed out with an uncertain routing engine outcome. Please check the current route before applying another update.",
          replyLanguage,
          respondWithAudio,
          warnings: [...warnings, "ENGINE_OUTCOME_UNCERTAIN"],
        });
      }
      try {
        const result = await executeApplyUpdate({ session, pendingAction: pending, replyLanguage, warnings });
        return finalizeResponse({
          session,
          status: result.status,
          modality,
          transcript: text,
          detectedLanguage,
          understanding,
          confirmation: {
            required: false,
            confirmationId: pending.confirmationId,
            operationId: pending.operationId,
            summary: pending.summary,
          },
          routingResult: result.routingResult,
          replyText: result.replyText,
          replyLanguage,
          respondWithAudio,
          warnings: result.warnings,
        });
      } catch (err) {
        const uncertain = isUncertainEngineError(err);
        if (err?.code === "ROUTING_ENGINE_NOT_CONNECTED" || uncertain) {
          if (pending.expiresAt > Date.now()) {
            session.pendingAction = uncertain ? { ...pending, state: "uncertain" } : pending;
          }
        }
        return finalizeResponse({
          session,
          status: "error",
          modality,
          transcript: text,
          detectedLanguage,
          understanding,
          confirmation: {
            required: false,
            confirmationId: pending.confirmationId,
            operationId: pending.operationId,
            summary: pending.summary,
          },
          replyText: uncertain
            ? "The routing engine request timed out or lost connection, so the update outcome is uncertain. I did not retry blindly—please check the current route."
            : formatErrorReply(replyLanguage, err),
          replyLanguage,
          respondWithAudio,
          warnings: uncertain
            ? [...warnings, err.code, "ENGINE_OUTCOME_UNCERTAIN"]
            : [...warnings, err?.code || "ENGINE_ERROR"],
        });
      }
    }

    // 2. Control: cancel pending action
    if (nlu.intent === "CANCEL_PENDING") {
      const hadPending = sessionStore.clearPending(session);
      return finalizeResponse({
        session,
        status: "ok",
        modality,
        transcript: text,
        detectedLanguage,
        understanding,
        replyText: hadPending ? tpl.cancelled : tpl.noPending,
        replyLanguage,
        respondWithAudio,
        warnings,
      });
    }

    // 3. Clarification / incomplete / ambiguous parameters
    const missingFromGuard = detectMissingParams(nlu.intent, params);
    if (nlu.intent === "CLARIFY" || nlu.missingFields.length > 0 || missingFromGuard.length > 0) {
      return finalizeResponse({
        session,
        status: "needs_clarification",
        modality,
        transcript: text,
        detectedLanguage,
        understanding: {
          ...understanding,
          missingFields: [...new Set([...nlu.missingFields, ...missingFromGuard])],
        },
        replyText: nlu.clarificationQuestion || tpl.genericClarify,
        replyLanguage,
        respondWithAudio,
        warnings,
      });
    }

    // 4. Small talk / unsupported
    if (nlu.intent === "SMALL_TALK" || nlu.intent === "UNSUPPORTED") {
      return finalizeResponse({
        session,
        status: "ok",
        modality,
        transcript: text,
        detectedLanguage,
        understanding,
        replyText: nlu.intent === "SMALL_TALK" ? tpl.smallTalk : tpl.unsupported,
        replyLanguage,
        respondWithAudio,
        warnings,
      });
    }

    // 5. Revert to previous route
    if (nlu.intent === "REVERT_ROUTE") {
      try {
        const result = await executeRevert({ session, replyLanguage });
        return finalizeResponse({
          session,
          status: result.status,
          modality,
          transcript: text,
          detectedLanguage,
          understanding,
          routingResult: result.routingResult,
          replyText: result.replyText,
          replyLanguage,
          respondWithAudio,
          warnings,
        });
      } catch (err) {
        return finalizeResponse({
          session,
          status: "error",
          modality,
          transcript: text,
          detectedLanguage,
          understanding,
          replyText: formatErrorReply(replyLanguage, err),
          replyLanguage,
          respondWithAudio,
          warnings: [...warnings, err?.code || "ENGINE_ERROR"],
        });
      }
    }

    // 6. Hypothetical scenario (never mutates active route or requires confirmation)
    if (nlu.intent === "WHAT_IF" || nlu.mode === "hypothetical") {
      try {
        const engineData = await routingEngine.simulateScenario({
          tripId: session.tripId,
          params,
          session,
        });
        const replyText = await nluService.verbalizeEngineResult({
          intent: "WHAT_IF",
          replyLanguage,
          data: engineData,
        });
        return finalizeResponse({
          session,
          status: "ok",
          modality,
          transcript: text,
          detectedLanguage,
          understanding: { ...understanding, mode: "hypothetical" },
          routingResult: {
            source: routingEngine.source || "engine",
            data: engineData,
          },
          replyText,
          replyLanguage,
          respondWithAudio,
          warnings,
        });
      } catch (err) {
        return finalizeResponse({
          session,
          status: "error",
          modality,
          transcript: text,
          detectedLanguage,
          understanding: { ...understanding, mode: "hypothetical" },
          replyText: formatErrorReply(replyLanguage, err),
          replyLanguage,
          respondWithAudio,
          warnings: [...warnings, err?.code || "ENGINE_ERROR"],
        });
      }
    }

    // 7. Read-only: explain current route or compare by objective
    if (nlu.intent === "EXPLAIN_ROUTE" || nlu.intent === "COMPARE_OBJECTIVE") {
      try {
        const engineData =
          nlu.intent === "EXPLAIN_ROUTE"
            ? await routingEngine.getCurrentRoute({ tripId: session.tripId, session })
            : await routingEngine.simulateScenario({ tripId: session.tripId, params, session });

        if (nlu.intent === "EXPLAIN_ROUTE" && engineData) {
          session.activeRoute = engineData?.recommendedRoute || engineData?.route || engineData;
        }

        const replyText = await nluService.verbalizeEngineResult({
          intent: nlu.intent,
          replyLanguage,
          data: engineData,
        });
        return finalizeResponse({
          session,
          status: "ok",
          modality,
          transcript: text,
          detectedLanguage,
          understanding,
          routingResult: {
            source: routingEngine.source || "engine",
            data: engineData,
          },
          replyText,
          replyLanguage,
          respondWithAudio,
          warnings,
        });
      } catch (err) {
        return finalizeResponse({
          session,
          status: "error",
          modality,
          transcript: text,
          detectedLanguage,
          understanding,
          replyText: formatErrorReply(replyLanguage, err),
          replyLanguage,
          respondWithAudio,
          warnings: [...warnings, err?.code || "ENGINE_ERROR"],
        });
      }
    }

    // 8. Consequential update (RECALCULATE / CHANGE_CONSTRAINT): require confirmation
    const summary = describeParams(params);
    const shouldConfirm =
      nlu.requiresConfirmation ||
      nlu.intent === "RECALCULATE" ||
      nlu.intent === "CHANGE_CONSTRAINT" ||
      nlu.mode === "actual_update";

    if (shouldConfirm) {
      let previewData = null;
      try {
        previewData = await routingEngine.simulateScenario({
          tripId: session.tripId,
          params,
          session,
        });
      } catch (err) {
        if (err instanceof RoutingEngineError && err.code === "INFEASIBLE_CONSTRAINT") {
          return finalizeResponse({
            session,
            status: "error",
            modality,
            transcript: text,
            detectedLanguage,
            understanding,
            replyText: formatErrorReply(replyLanguage, err),
            replyLanguage,
            respondWithAudio,
            warnings: [...warnings, err.code],
          });
        }
        // Preview is optional when engine is temporarily unavailable or not connected
        if (err?.code) warnings.push(`PREVIEW_${err.code}`);
      }

      const pending = sessionStore.setPending(session, {
        intent: nlu.intent,
        parameters: params,
        summary,
      });

      const previewLine = previewData
        ? ` ${nluService.formatEngineDataDeterministic(nlu.intent, replyLanguage, previewData)}`
        : "";

      return finalizeResponse({
        session,
        status: "needs_confirmation",
        modality,
        transcript: text,
        detectedLanguage,
        understanding,
        confirmation: {
          required: true,
          confirmationId: pending.confirmationId,
          operationId: pending.operationId,
          summary,
        },
        routingResult: previewData
          ? { source: routingEngine.source || "engine", isPreview: true, data: previewData }
          : null,
        replyText: `${tpl.confirmNeeded(summary)}${previewLine}`,
        replyLanguage,
        respondWithAudio,
        warnings,
      });
    }

    return finalizeResponse({
      session,
      status: "needs_clarification",
      modality,
      transcript: text,
      detectedLanguage,
      understanding,
      replyText: tpl.genericClarify,
      replyLanguage,
      respondWithAudio,
      warnings,
    });
  }

  async function handleAudioTurn({
    sessionId,
    tripId,
    audioBuffer,
    mimeType,
    filename,
    languageHint = "unknown",
    respondWithAudio = true,
  }) {
    const session = sessionStore.getOrCreate(sessionId, tripId);
    let sttResult;
    try {
      sttResult = await sarvamClient.transcribeAudio({
        buffer: audioBuffer,
        mimeType,
        filename,
        languageCode: languageHint || "unknown",
        mode: "codemix",
      });
    } catch (err) {
      logger.warn?.("[voice] STT failed, triggering text fallback:", err?.code || err?.message);
      const replyLanguage =
        languageHint && languageHint !== "unknown" ? languageHint : session.preferredLanguage;
      const tpl = getTemplate(replyLanguage);
      return finalizeResponse({
        session,
        status: "stt_fallback",
        modality: "audio",
        transcript: null,
        detectedLanguage: languageHint,
        replyText: tpl.sttFallback,
        replyLanguage,
        respondWithAudio: false,
        warnings: [err?.code || "STT_UNAVAILABLE"],
      });
    }

    return processText({
      sessionId,
      tripId,
      text: sttResult.transcript,
      languageHint: sttResult.languageCode || languageHint,
      respondWithAudio,
      modality: "audio",
      detectedLanguageOverride: sttResult.languageCode,
    });
  }

  async function handleTextTurn(payload) {
    return processText({
      ...payload,
      modality: "text",
    });
  }

  async function handleConfirm({ sessionId, confirmationId, decision, respondWithAudio = true }) {
    const session = sessionStore.getOrCreate(sessionId);
    const replyLanguage = session.preferredLanguage || "en-IN";
    const tpl = getTemplate(replyLanguage);

    const pending = sessionStore.consumePending(session, confirmationId);
    if (!pending) {
      const notFoundError = new Error("Confirmation ID not found or expired.");
      notFoundError.status = 404;
      notFoundError.code = "CONFIRMATION_NOT_FOUND";
      throw notFoundError;
    }

    if (decision === "cancel") {
      return finalizeResponse({
        session,
        status: "ok",
        modality: "control",
        transcript: null,
        detectedLanguage: replyLanguage,
        understanding: { intent: "CANCEL_PENDING", mode: "control", parameters: {}, confidence: 1 },
        replyText: tpl.cancelled,
        replyLanguage,
        respondWithAudio,
        warnings: [],
      });
    }

    if (pending.state === "uncertain") {
      session.pendingAction = pending;
      return finalizeResponse({
        session,
        status: "error",
        modality: "control",
        transcript: null,
        detectedLanguage: replyLanguage,
        understanding: {
          intent: pending.intent,
          mode: "actual_update",
          parameters: pending.parameters,
          confidence: 1,
        },
        confirmation: {
          required: false,
          confirmationId: pending.confirmationId,
          operationId: pending.operationId,
          summary: pending.summary,
        },
        replyText:
          "The previous update timed out with an uncertain routing engine outcome. Please check the current route before applying another update.",
        replyLanguage,
        respondWithAudio,
        warnings: ["ENGINE_OUTCOME_UNCERTAIN"],
      });
    }

    try {
      const result = await executeApplyUpdate({
        session,
        pendingAction: pending,
        replyLanguage,
        warnings: [],
      });
      return finalizeResponse({
        session,
        status: result.status,
        modality: "control",
        transcript: null,
        detectedLanguage: replyLanguage,
        understanding: {
          intent: pending.intent,
          mode: "actual_update",
          parameters: pending.parameters,
          confidence: 1,
        },
        confirmation: {
          required: false,
          confirmationId: pending.confirmationId,
          operationId: pending.operationId,
          summary: pending.summary,
        },
        routingResult: result.routingResult,
        replyText: result.replyText,
        replyLanguage,
        respondWithAudio,
        warnings: result.warnings,
      });
    } catch (err) {
      const uncertain = isUncertainEngineError(err);
      if (err?.code === "ROUTING_ENGINE_NOT_CONNECTED" || uncertain) {
        if (pending.expiresAt > Date.now()) {
          session.pendingAction = uncertain ? { ...pending, state: "uncertain" } : pending;
        }
      }
      return finalizeResponse({
        session,
        status: "error",
        modality: "control",
        transcript: null,
        detectedLanguage: replyLanguage,
        understanding: {
          intent: pending.intent,
          mode: "actual_update",
          parameters: pending.parameters,
          confidence: 1,
        },
        confirmation: {
          required: false,
          confirmationId: pending.confirmationId,
          operationId: pending.operationId,
          summary: pending.summary,
        },
        replyText: uncertain
          ? "The routing engine request timed out or lost connection, so the update outcome is uncertain. I did not retry blindly—please check the current route."
          : formatErrorReply(replyLanguage, err),
        replyLanguage,
        respondWithAudio,
        warnings: uncertain ? [err.code, "ENGINE_OUTCOME_UNCERTAIN"] : [err?.code || "ENGINE_ERROR"],
      });
    }
  }

  return {
    finalizeResponse,
    handleAudioTurn,
    handleTextTurn,
    handleConfirm,
  };
}

module.exports = {
  createVoiceOrchestrator,
};
