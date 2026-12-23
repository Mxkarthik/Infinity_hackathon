import { useCallback, useEffect, useRef } from 'react';
import {
  fetchVoiceHealth,
  isVoiceApiClientError,
  synthesizeVoiceSpeech,
  transcribeVoiceAudio,
} from '@/services/api/voice.api';
import { useSimulationStore } from '@/stores/simulation.store';
import { useVoiceStore } from '@/stores/voice.store';
import type {
  VoiceComparisonSnapshot,
  VoiceMessage,
  VoicePlanningProposal,
  VoiceReplyLanguage,
} from '../types/voice.types';
import { generateGroundedAdvisorReply } from '../utils/advisorResponses';
import { buildPlanningContextSnapshot } from '../utils/planningContext';
import { extractVoiceIntent } from '../utils/voiceIntentExtractor';
import {
  executeConfirmedVoiceProposal,
  runHypotheticalWhatIfPreview,
} from '../utils/voiceReoptimization';
import { useAudioPlayback } from './useAudioPlayback';
import {
  MAX_RECORDING_SECONDS,
  useVoiceRecorder,
  type RecordedAudioResult,
  type RecorderError,
} from './useVoiceRecorder';

/**
 * Coordinates the global turn-based AI Advisor voice session:
 * - Passive backend health check (`GET /api/voice/health`)
 * - Local demonstration pipeline while `routingEngineSource === "unconfigured"`:
 *   1. Record owner speech via `useVoiceRecorder`
 *   2. Transcribe via real Sarvam `POST /api/voice/stt`
 *   3. Build deterministic grounded response from live Zustand planning context
 *   4. Synthesize via real Sarvam `POST /api/voice/tts` & play via `HTMLAudioElement`
 * - Strict cancellation guard (`sessionGeneration` + `AbortController`) so late
 *   responses after End Conversation are discarded silently.
 * - Never calls `/api/voice/confirm` or mutates planning/dispatch stores.
 */
export function useVoiceSession() {
  const isOpen = useVoiceStore((s) => s.isOpen);
  const isMinimized = useVoiceStore((s) => s.isMinimized);
  const isExpanded = useVoiceStore((s) => s.isExpanded);
  const status = useVoiceStore((s) => s.status);
  const backendStatus = useVoiceStore((s) => s.backendStatus);
  const health = useVoiceStore((s) => s.health);
  const languagePreference = useVoiceStore((s) => s.languagePreference);
  const detectedLanguage = useVoiceStore((s) => s.detectedLanguage);
  const messages = useVoiceStore((s) => s.messages);
  const isMuted = useVoiceStore((s) => s.isMuted);
  const error = useVoiceStore((s) => s.error);
  const sessionId = useVoiceStore((s) => s.sessionId);
  const sessionStartedAtIso = useVoiceStore((s) => s.sessionStartedAtIso);
  const pendingProposalPreview = useVoiceStore((s) => s.pendingProposalPreview);
  const autoplayBlockedMessageId = useVoiceStore((s) => s.autoplayBlockedMessageId);
  const playingMessageId = useVoiceStore((s) => s.playingMessageId);

  const requestAbortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);
  const lastAudioRef = useRef<RecordedAudioResult | null>(null);
  const lastTextRef = useRef<string | null>(null);

  const abortActiveRequests = useCallback(() => {
    if (requestAbortRef.current) {
      requestAbortRef.current.abort();
      requestAbortRef.current = null;
    }
    inFlightRef.current = false;
  }, []);

  const playback = useAudioPlayback({
    muted: isMuted,
    onPlaybackStart: (messageId) => {
      const store = useVoiceStore.getState();
      store.setPlayingMessageId(messageId);
      store.setAutoplayBlockedMessageId(null);
      if (store.status !== 'ended') {
        store.transitionStatus('speaking');
      }
    },
    onPlaybackEnd: () => {
      const store = useVoiceStore.getState();
      store.setPlayingMessageId(null);
      if (store.status === 'speaking') {
        const hasPending = store.pendingProposalPreview?.status === 'pending';
        store.transitionStatus(hasPending ? 'awaiting_confirmation' : 'ready');
      }
    },
    onPlaybackError: (messageId, msg) => {
      const store = useVoiceStore.getState();
      store.setPlayingMessageId(null);
      store.updateMessageTts(messageId, { ttsStatus: 'failed', ttsError: msg });
      if (store.status === 'speaking') {
        const hasPending = store.pendingProposalPreview?.status === 'pending';
        store.transitionStatus(hasPending ? 'awaiting_confirmation' : 'ready');
      }
    },
  });

  const emitAdvisorReply = useCallback(
    async (params: {
      text: string;
      replyLanguage: VoiceReplyLanguage;
      source: 'speech' | 'text';
      groundingSummary: string;
      comparison?: VoiceComparisonSnapshot | null;
      generation: number;
      signal: AbortSignal;
      afterState: 'ready' | 'awaiting_confirmation';
    }) => {
      const shouldSynthesize =
        !useVoiceStore.getState().isMuted &&
        Boolean(useVoiceStore.getState().health?.providers.ttsConfigured);

      const advisorMessage = useVoiceStore.getState().appendMessage({
        role: 'advisor',
        text: params.text,
        languageCode: params.replyLanguage,
        source: params.source,
        audio: null,
        ttsStatus: shouldSynthesize ? 'loading' : 'skipped',
        groundingSummary: params.groundingSummary,
        comparison: params.comparison ?? null,
      });

      if (!shouldSynthesize) {
        useVoiceStore.getState().transitionStatus(params.afterState);
        return;
      }

      try {
        const ttsResult = await synthesizeVoiceSpeech({
          text: params.text,
          languageCode: params.replyLanguage,
          signal: params.signal,
        });

        if (
          useVoiceStore.getState().sessionGeneration !== params.generation ||
          params.signal.aborted
        ) {
          return;
        }

        useVoiceStore.getState().updateMessageTts(advisorMessage.id, {
          ttsStatus: 'ready',
          audio: ttsResult.audio,
          ttsRequestId: ttsResult.requestId,
        });

        const playOutcome = await playback.playMessage(advisorMessage.id, ttsResult.audio);
        if (useVoiceStore.getState().sessionGeneration !== params.generation) {
          playback.stop();
          return;
        }
        if (playOutcome.autoplayBlocked) {
          useVoiceStore.getState().setAutoplayBlockedMessageId(advisorMessage.id);
          useVoiceStore.getState().transitionStatus(params.afterState);
        } else if (!playOutcome.started) {
          useVoiceStore.getState().transitionStatus(params.afterState);
        }
      } catch (ttsError) {
        if (
          useVoiceStore.getState().sessionGeneration !== params.generation ||
          params.signal.aborted ||
          (isVoiceApiClientError(ttsError) && ttsError.code === 'ABORTED')
        ) {
          return;
        }
        const message = isVoiceApiClientError(ttsError)
          ? ttsError.message
          : 'Voice playback synthesis failed. The text response and calculation are preserved above.';
        useVoiceStore.getState().updateMessageTts(advisorMessage.id, {
          ttsStatus: 'failed',
          ttsError: message,
        });
        useVoiceStore.getState().transitionStatus(params.afterState);
      }
    },
    [playback],
  );

  const checkHealth = useCallback(async () => {
    const store = useVoiceStore.getState();
    store.setBackendStatus('checking');
    try {
      const result = await fetchVoiceHealth();
      useVoiceStore.getState().setHealth(result);
      return result;
    } catch {
      const next = useVoiceStore.getState();
      next.setHealth(null);
      next.setBackendStatus('offline');
      return null;
    }
  }, []);

  const ensureSessionReady = useCallback(async (): Promise<boolean> => {
    const store = useVoiceStore.getState();
    if (!store.sessionId || store.status === 'idle' || store.status === 'ended') {
      store.startSession();
    }
    if (store.status === 'idle' || store.status === 'ended' || store.status === 'connecting') {
      const latestHealth = store.health ?? (await checkHealth());
      if (useVoiceStore.getState().status === 'ended') {
        return false;
      }
      if (!latestHealth) {
        useVoiceStore.getState().setError({
          code: 'BACKEND_OFFLINE',
          message:
            'Voice backend is unreachable at the configured URL. Start the voice server or use the UI directly.',
          recoverable: true,
        });
        useVoiceStore.getState().transitionStatus('error');
        return false;
      }
      useVoiceStore.getState().clearError();
      useVoiceStore.getState().transitionStatus('ready');
    }
    return true;
  }, [checkHealth]);

  const runAdvisorTurnFromText = useCallback(
    async (params: {
      ownerText: string;
      detectedLang: string | null;
      source: 'speech' | 'text';
      sttRequestId?: string;
      generation: number;
      signal: AbortSignal;
    }) => {
      const store = useVoiceStore.getState();
      if (store.sessionGeneration !== params.generation || params.signal.aborted) {
        return;
      }

      if (params.detectedLang) {
        store.setDetectedLanguage(params.detectedLang);
      }

      store.appendMessage({
        role: 'owner',
        text: params.ownerText,
        languageCode: params.detectedLang,
        source: params.source,
        audio: null,
        ttsStatus: 'none',
        sttRequestId: params.sttRequestId,
      });

      // Read fresh planning/simulation/return context on demand — never duplicated
      const contextSnapshot = buildPlanningContextSnapshot();
      const intent = extractVoiceIntent(params.ownerText, contextSnapshot);

      // 1. Spoken "yes" / "no" must never bypass explicit button confirmation
      if (intent.kind === 'confirmation_attempt' || intent.kind === 'rejection_attempt') {
        const pending = useVoiceStore.getState().pendingProposalPreview;
        const hasPending = pending?.status === 'pending';
        const replyText = hasPending
          ? 'Spoken confirmations do not bypass human-in-the-loop controls. Please click Confirm & Recalculate or Reject on the proposal card below.'
          : 'There is no pending planning proposal to confirm or reject right now.';
        await emitAdvisorReply({
          text: replyText,
          replyLanguage: 'en-IN',
          source: params.source,
          groundingSummary: 'Explicit confirmation policy',
          generation: params.generation,
          signal: params.signal,
          afterState: hasPending ? 'awaiting_confirmation' : 'ready',
        });
        return;
      }

      // 2. Ambiguous or unsupported operational instructions
      if (intent.kind === 'ambiguous' || intent.kind === 'unsupported') {
        await emitAdvisorReply({
          text:
            intent.clarificationMessage ??
            'I could not safely map that instruction to a supported planning field. Please specify an exact supported value and unit.',
          replyLanguage: 'en-IN',
          source: params.source,
          groundingSummary: `Deterministic demo intent · ${intent.kind}`,
          generation: params.generation,
          signal: params.signal,
          afterState:
            useVoiceStore.getState().pendingProposalPreview?.status === 'pending'
              ? 'awaiting_confirmation'
              : 'ready',
        });
        return;
      }

      // 3. Hypothetical what-if preview (STRICTLY non-mutating)
      if (intent.kind === 'hypothetical_what_if') {
        const simState = useSimulationStore.getState();
        if (!simState.currentRequest || !simState.currentResponse) {
          await emitAdvisorReply({
            text: 'No active simulation exists yet. Please click Simulate Transportation Plan in Fleet Planning first so I can run a hypothetical preview.',
            replyLanguage: 'en-IN',
            source: params.source,
            groundingSummary: 'Hypothetical preview · No active simulation',
            generation: params.generation,
            signal: params.signal,
            afterState: 'ready',
          });
          return;
        }
        try {
          const preview = runHypotheticalWhatIfPreview(
            simState.currentRequest,
            simState.currentResponse,
            intent.changes,
          );
          await emitAdvisorReply({
            text: preview.explanation,
            replyLanguage: 'en-IN',
            source: params.source,
            groundingSummary: 'Hypothetical preview · Deterministic evaluator (not applied)',
            comparison: preview.comparison,
            generation: params.generation,
            signal: params.signal,
            afterState:
              useVoiceStore.getState().pendingProposalPreview?.status === 'pending'
                ? 'awaiting_confirmation'
                : 'ready',
          });
        } catch (err) {
          await emitAdvisorReply({
            text:
              err instanceof Error
                ? `Could not evaluate hypothetical scenario: ${err.message}`
                : 'Could not evaluate hypothetical scenario.',
            replyLanguage: 'en-IN',
            source: params.source,
            groundingSummary: 'Hypothetical preview error',
            generation: params.generation,
            signal: params.signal,
            afterState: 'ready',
          });
        }
        return;
      }

      // 4. Explicit operational change request -> create unconfirmed proposal
      if (intent.kind === 'operational_change') {
        if (!contextSnapshot.hasSimulation || !contextSnapshot.simulationId) {
          await emitAdvisorReply({
            text: 'No active simulation exists yet, so I cannot propose an operational update. Run Simulate Transportation Plan in Fleet Planning first.',
            replyLanguage: 'en-IN',
            source: params.source,
            groundingSummary: 'No active simulation',
            generation: params.generation,
            signal: params.signal,
            afterState: 'ready',
          });
          return;
        }

        const warnings: string[] = [];
        if (contextSnapshot.isSimulationOutdated) {
          warnings.push(
            'Current simulation inputs are outdated; recalculate manually before confirming this proposal.',
          );
        }
        if (contextSnapshot.hasActiveDispatchForShipment) {
          warnings.push(
            `Shipment ${contextSnapshot.shipmentId ?? ''} already has an active approved dispatch assignment. Approved truck/driver records are immutable and cannot be replaced via voice.`,
          );
        }

        const proposal: VoicePlanningProposal = {
          proposalId: `VPROP-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
          sessionId: useVoiceStore.getState().sessionId ?? 'local',
          source: params.source === 'speech' ? 'voice' : 'text',
          transcript: params.ownerText,
          baseSimulationId: contextSnapshot.simulationId,
          basePlanningRevision: contextSnapshot.planningRevision,
          shipmentId: contextSnapshot.shipmentId,
          changes: intent.changes,
          rejectedFields: intent.rejectedFields,
          warnings,
          interpretationSource: 'deterministic',
          status: 'pending',
          confirmationRequired: true,
          createdAt: new Date().toISOString(),
          hasActiveApprovedDispatch: contextSnapshot.hasActiveDispatchForShipment,
        };

        useVoiceStore.getState().setPendingProposalPreview(proposal);

        const changeSummary = intent.changes
          .map(
            (c) =>
              `${c.label} from ${c.previousValue ?? 'unset'} to ${c.proposedValue} ${c.unit}`,
          )
          .join(', ');

        const replyText = contextSnapshot.hasActiveDispatchForShipment
          ? `I prepared a proposal to change ${changeSummary}, but shipment ${contextSnapshot.shipmentId ?? ''} already has an approved dispatch assignment. Confirmation is blocked until that assignment is reviewed.`
          : `I prepared a proposal to update ${changeSummary}. Nothing has changed yet. Click Confirm & Recalculate on the proposal card below to apply it, or Reject to keep your current plan.`;

        await emitAdvisorReply({
          text: replyText,
          replyLanguage: 'en-IN',
          source: params.source,
          groundingSummary: 'Deterministic demo intent · Confirmation required',
          generation: params.generation,
          signal: params.signal,
          afterState: 'awaiting_confirmation',
        });
        return;
      }

      // 5. Informational / advisory questions (Phase 06B grounded responder)
      const reply = generateGroundedAdvisorReply(params.ownerText, contextSnapshot);
      await emitAdvisorReply({
        text: reply.text,
        replyLanguage: reply.replyLanguage,
        source: params.source,
        groundingSummary: reply.groundingSummary,
        generation: params.generation,
        signal: params.signal,
        afterState:
          useVoiceStore.getState().pendingProposalPreview?.status === 'pending'
            ? 'awaiting_confirmation'
            : 'ready',
      });
    },
    [emitAdvisorReply],
  );

  const processRecordedAudio = useCallback(
    async (recorded: RecordedAudioResult) => {
      if (inFlightRef.current) {
        return;
      }

      const store = useVoiceStore.getState();
      if (!store.sessionId) {
        store.startSession();
      }

      inFlightRef.current = true;
      lastAudioRef.current = recorded;
      lastTextRef.current = null;
      const generation = useVoiceStore.getState().sessionGeneration;
      const controller = new AbortController();
      requestAbortRef.current = controller;

      useVoiceStore.getState().clearError();
      useVoiceStore.getState().transitionStatus('transcribing');

      try {
        const sttResult = await transcribeVoiceAudio({
          audioBlob: recorded.blob,
          languageCode: useVoiceStore.getState().languagePreference,
          mode: 'codemix',
          signal: controller.signal,
        });

        if (
          useVoiceStore.getState().sessionGeneration !== generation ||
          controller.signal.aborted
        ) {
          return;
        }

        useVoiceStore.getState().transitionStatus('processing');
        await runAdvisorTurnFromText({
          ownerText: sttResult.transcript,
          detectedLang: sttResult.languageCode,
          source: 'speech',
          sttRequestId: sttResult.requestId,
          generation,
          signal: controller.signal,
        });
      } catch (sttError) {
        if (
          useVoiceStore.getState().sessionGeneration !== generation ||
          controller.signal.aborted ||
          (isVoiceApiClientError(sttError) && sttError.code === 'ABORTED')
        ) {
          return;
        }

        const errMessage = isVoiceApiClientError(sttError)
          ? sttError.message
          : 'Speech recognition failed. Please retry or use text input.';
        const errCode = isVoiceApiClientError(sttError) ? sttError.code : 'STT_ERROR';
        const recoverable = isVoiceApiClientError(sttError) ? sttError.retryable : true;

        useVoiceStore.getState().setError({
          code: errCode,
          message: errMessage,
          recoverable,
        });
        useVoiceStore.getState().transitionStatus('error');
      } finally {
        if (requestAbortRef.current === controller) {
          requestAbortRef.current = null;
        }
        inFlightRef.current = false;
      }
    },
    [runAdvisorTurnFromText],
  );

  const handleAutoStop = useCallback(
    (result: RecordedAudioResult | null, err?: RecorderError) => {
      if (err) {
        useVoiceStore.getState().setError({
          code: err.code,
          message: err.message,
          recoverable: true,
        });
        useVoiceStore.getState().transitionStatus('error');
        return;
      }
      if (result) {
        void processRecordedAudio(result);
      } else {
        useVoiceStore.getState().transitionStatus('ready');
      }
    },
    [processRecordedAudio],
  );

  const recorder = useVoiceRecorder({
    maxSeconds: MAX_RECORDING_SECONDS,
    onAutoStop: handleAutoStop,
  });

  const handleStartRecording = useCallback(async () => {
    if (inFlightRef.current || recorder.isRecording) {
      return;
    }

    // Prevent simultaneous recording and playback
    playback.stop();

    const ready = await ensureSessionReady();
    if (!ready) {
      return;
    }

    const store = useVoiceStore.getState();
    store.clearError();
    store.transitionStatus('requesting_permission');

    const { started, error: recError } = await recorder.startRecording();
    if (useVoiceStore.getState().status === 'ended') {
      recorder.cancelRecording();
      return;
    }
    if (!started || recError) {
      useVoiceStore.getState().setError({
        code: recError?.code ?? 'RECORDER_ERROR',
        message: recError?.message ?? 'Unable to access microphone.',
        recoverable: true,
      });
      useVoiceStore.getState().transitionStatus('error');
      return;
    }

    // Only transition to `listening` once MediaRecorder is confirmed active
    useVoiceStore.getState().transitionStatus('listening');
  }, [ensureSessionReady, playback, recorder]);

  const handleStopAndSend = useCallback(async () => {
    if (!recorder.isRecording || inFlightRef.current) {
      return;
    }

    const recorded = await recorder.stopRecording();
    if (useVoiceStore.getState().status === 'ended') {
      return;
    }
    if (!recorded) {
      const recErr = recorder.recorderError;
      if (recErr) {
        useVoiceStore.getState().setError({
          code: recErr.code,
          message: recErr.message,
          recoverable: true,
        });
        useVoiceStore.getState().transitionStatus('error');
      } else {
        useVoiceStore.getState().transitionStatus('ready');
      }
      return;
    }

    await processRecordedAudio(recorded);
  }, [processRecordedAudio, recorder]);

  const handleSendText = useCallback(
    async (rawText: string) => {
      const cleaned = rawText.trim();
      if (!cleaned || inFlightRef.current) {
        return;
      }

      if (recorder.isRecording) {
        recorder.cancelRecording();
      }
      playback.stop();

      const store = useVoiceStore.getState();
      if (!store.sessionId || store.status === 'idle' || store.status === 'ended') {
        store.startSession();
        // Refresh health quietly if unknown so TTS status is accurate
        if (!useVoiceStore.getState().health) {
          await checkHealth();
        }
      }

      if (useVoiceStore.getState().status === 'ended') {
        return;
      }

      inFlightRef.current = true;
      lastAudioRef.current = null;
      lastTextRef.current = cleaned;
      if (useVoiceStore.getState().status === 'connecting') useVoiceStore.getState().transitionStatus('ready');

      const generation = useVoiceStore.getState().sessionGeneration;
      const controller = new AbortController();
      requestAbortRef.current = controller;

      useVoiceStore.getState().clearError();
      useVoiceStore.getState().transitionStatus('processing');

      try {
        const pref = useVoiceStore.getState().languagePreference;
        await runAdvisorTurnFromText({
          ownerText: cleaned,
          detectedLang: pref === 'unknown' ? 'en-IN' : pref,
          source: 'text',
          generation,
          signal: controller.signal,
        });
      } finally {
        if (requestAbortRef.current === controller) {
          requestAbortRef.current = null;
        }
        inFlightRef.current = false;
      }
    },
    [checkHealth, playback, recorder, runAdvisorTurnFromText],
  );

  const handleRetry = useCallback(async () => {
    if (inFlightRef.current) {
      return;
    }
    if (lastAudioRef.current) {
      await processRecordedAudio(lastAudioRef.current);
      return;
    }
    if (lastTextRef.current) {
      await handleSendText(lastTextRef.current);
      return;
    }
    useVoiceStore.getState().clearError();
    await checkHealth();
    useVoiceStore.getState().transitionStatus('ready');
  }, [checkHealth, handleSendText, processRecordedAudio]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = !useVoiceStore.getState().isMuted;
    useVoiceStore.getState().setMuted(nextMuted);
    if (nextMuted && playback.isPlaying) {
      playback.stop();
    }
  }, [playback]);

  const handleReplayMessage = useCallback(
    async (message: VoiceMessage) => {
      if (!message.audio) {
        return;
      }
      if (recorder.isRecording) {
        recorder.cancelRecording();
      }
      if (playback.isPlaying && playback.activeMessageId === message.id) {
        playback.pause();
        return;
      }
      await playback.playMessage(message.id, message.audio, {
        forceUnmuteCheck: true,
      });
    },
    [playback, recorder],
  );

  const handleMinimize = useCallback(() => {
    // Stop active recording on minimize while preserving transcript
    if (recorder.isRecording) {
      recorder.cancelRecording();
      useVoiceStore.getState().transitionStatus('ready');
    }
    useVoiceStore.getState().minimizeDrawer();
  }, [recorder]);

  const handleConfirmProposal = useCallback(
    async (proposal: VoicePlanningProposal) => {
      if (inFlightRef.current || proposal.status !== 'pending') {
        return;
      }

      // Never record during critical confirmation execution
      if (recorder.isRecording) {
        recorder.cancelRecording();
      }
      playback.stop();

      inFlightRef.current = true;
      const generation = useVoiceStore.getState().sessionGeneration;
      const controller = new AbortController();
      requestAbortRef.current = controller;

      useVoiceStore.getState().updateProposalStatus(proposal.proposalId, 'applying');
      useVoiceStore.getState().transitionStatus('recalculating');

      try {
        const liveContext = buildPlanningContextSnapshot();
        const result = await executeConfirmedVoiceProposal(proposal, liveContext);

        // Even if the user ended the voice session during apply, never silently undo
        // an already-committed revision — only skip UI TTS playback if cancelled.
        if (!result.ok) {
          useVoiceStore.getState().updateProposalStatus(
            proposal.proposalId,
            result.status === 'stale' ? 'stale' : 'failed',
            { errorMessage: result.error },
          );
          if (useVoiceStore.getState().sessionGeneration === generation) {
            useVoiceStore.getState().appendMessage({
              role: 'advisor',
              text: result.error ?? 'Could not apply the proposed update. Your original plan is unchanged.',
              languageCode: 'en-IN',
              source: proposal.source === 'voice' ? 'speech' : 'text',
              audio: null,
              ttsStatus: 'skipped',
              groundingSummary:
                result.status === 'stale' ? 'Stale proposal rejected' : 'Update blocked',
            });
            useVoiceStore.getState().transitionStatus('ready');
          }
          return;
        }

        useVoiceStore.getState().updateProposalStatus(proposal.proposalId, 'applied', {
          appliedRevisionId: result.revisionId,
        });

        if (useVoiceStore.getState().sessionGeneration !== generation) {
          return;
        }

        await emitAdvisorReply({
          text:
            result.explanation ??
            'The transportation plan has been recalculated using the shared evaluator.',
          replyLanguage: 'en-IN',
          source: proposal.source === 'voice' ? 'speech' : 'text',
          groundingSummary: `Shared evaluator · ${result.revisionId ?? 'Revision committed'}`,
          comparison: result.comparison ?? null,
          generation,
          signal: controller.signal,
          afterState: 'ready',
        });
      } finally {
        if (requestAbortRef.current === controller) {
          requestAbortRef.current = null;
        }
        inFlightRef.current = false;
      }
    },
    [emitAdvisorReply, playback, recorder],
  );

  const handleRejectProposal = useCallback((proposal: VoicePlanningProposal) => {
    if (proposal.status !== 'pending') {
      return;
    }
    useVoiceStore.getState().updateProposalStatus(proposal.proposalId, 'rejected');
    useVoiceStore.getState().appendMessage({
      role: 'advisor',
      text: 'Okay, I rejected that proposed change. Your active transportation plan, strategy recommendation, and financial figures remain unchanged.',
      languageCode: 'en-IN',
      source: proposal.source === 'voice' ? 'speech' : 'text',
      audio: null,
      ttsStatus: 'skipped',
      groundingSummary: 'Proposal rejected · No revision applied',
    });
    if (useVoiceStore.getState().status === 'awaiting_confirmation') {
      useVoiceStore.getState().transitionStatus('ready');
    }
  }, []);

  const handleDismissProposal = useCallback(() => {
    useVoiceStore.getState().setPendingProposalPreview(null);
    if (useVoiceStore.getState().status === 'awaiting_confirmation') {
      useVoiceStore.getState().transitionStatus('ready');
    }
  }, []);

  const handleEndSession = useCallback(() => {
    recorder.cancelRecording();
    playback.stop();
    abortActiveRequests();
    lastAudioRef.current = null;
    lastTextRef.current = null;
    useVoiceStore.getState().endSession();
  }, [abortActiveRequests, playback, recorder]);

  // Automatically mark a pending voice proposal stale if manual planning changes occur
  const activeSimId = useSimulationStore((s) => s.currentResponse?.simulationId ?? null);
  const activeRevCount = useSimulationStore((s) => s.revisions.length);
  const activeSimOutdated = useSimulationStore((s) => s.isOutdated);
  const activeShipmentId = useSimulationStore(
    (s) => s.currentRequest?.shipment.shipmentId ?? null,
  );

  useEffect(() => {
    const proposal = useVoiceStore.getState().pendingProposalPreview;
    if (!proposal || proposal.status !== 'pending') {
      return;
    }
    const mismatchedSim =
      proposal.baseSimulationId !== null && activeSimId !== proposal.baseSimulationId;
    const mismatchedRev = activeRevCount !== proposal.basePlanningRevision;
    const mismatchedShipment =
      proposal.shipmentId !== null && activeShipmentId !== proposal.shipmentId;

    if (mismatchedSim || mismatchedRev || mismatchedShipment || activeSimOutdated) {
      useVoiceStore.getState().updateProposalStatus(proposal.proposalId, 'stale', {
        warnings: [
          ...proposal.warnings,
          'Planning state changed manually while this proposal was pending. Please generate a fresh proposal.',
        ],
      });
      if (useVoiceStore.getState().status === 'awaiting_confirmation') {
        useVoiceStore.getState().transitionStatus('ready');
      }
    }
  }, [activeSimId, activeRevCount, activeSimOutdated, activeShipmentId]);

  const handleCloseDrawer = useCallback(() => {
    if (recorder.isRecording) {
      recorder.cancelRecording();
      useVoiceStore.getState().transitionStatus('ready');
    }
    useVoiceStore.getState().closeDrawer();
  }, [recorder]);

  // Passive initial health probe on mount (no chargeable calls)
  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  // Keep latest cleanup callbacks in refs so unmount stops mic, playback & in-flight requests cleanly
  const cancelRecordingRef = useRef(recorder.cancelRecording);
  const stopPlaybackRef = useRef(playback.stop);
  const abortRef = useRef(abortActiveRequests);
  useEffect(() => {
    cancelRecordingRef.current = recorder.cancelRecording;
    stopPlaybackRef.current = playback.stop;
    abortRef.current = abortActiveRequests;
  }, [recorder.cancelRecording, playback.stop, abortActiveRequests]);

  useEffect(() => {
    return () => {
      cancelRecordingRef.current();
      stopPlaybackRef.current();
      abortRef.current();
      useVoiceStore.getState().suspendForRouteChange();
    };
  }, []);

  // Re-check health when drawer opens if offline/unknown
  useEffect(() => {
    if (isOpen && (backendStatus === 'unknown' || backendStatus === 'offline')) {
      void checkHealth();
    }
  }, [backendStatus, checkHealth, isOpen]);

  return {
    isOpen,
    isMinimized,
    isExpanded,
    status,
    backendStatus,
    health,
    languagePreference,
    detectedLanguage,
    messages,
    isMuted,
    error,
    sessionId,
    sessionStartedAtIso,
    pendingProposalPreview,
    autoplayBlockedMessageId,
    playingMessageId,
    recorder,
    playback,
    checkHealth,
    openDrawer: useVoiceStore.getState().openDrawer,
    restoreDrawer: useVoiceStore.getState().restoreDrawer,
    toggleExpanded: useVoiceStore.getState().toggleExpanded,
    setLanguagePreference: useVoiceStore.getState().setLanguagePreference,
    handleStartRecording,
    handleStopAndSend,
    handleSendText,
    handleRetry,
    handleToggleMute,
    handleReplayMessage,
    handleMinimize,
    handleEndSession,
    handleCloseDrawer,
    handleConfirmProposal,
    handleRejectProposal,
    handleDismissProposal,
  };
}
