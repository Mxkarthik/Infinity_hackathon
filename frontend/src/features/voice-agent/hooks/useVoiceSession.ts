import { useCallback, useEffect, useRef } from 'react';
import {
  fetchVoiceHealth,
  isVoiceApiClientError,
  synthesizeVoiceSpeech,
  transcribeVoiceAudio,
} from '@/services/api/voice.api';
import { useVoiceStore } from '@/stores/voice.store';
import type { VoiceMessage } from '../types/voice.types';
import { generateGroundedAdvisorReply } from '../utils/advisorResponses';
import { buildPlanningContextSnapshot } from '../utils/planningContext';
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
        store.transitionStatus('ready');
      }
    },
    onPlaybackError: (messageId, msg) => {
      const store = useVoiceStore.getState();
      store.setPlayingMessageId(null);
      store.updateMessageTts(messageId, { ttsStatus: 'failed', ttsError: msg });
      if (store.status === 'speaking') {
        store.transitionStatus('ready');
      }
    },
  });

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
      const reply = generateGroundedAdvisorReply(params.ownerText, contextSnapshot);

      const shouldSynthesize =
        !useVoiceStore.getState().isMuted &&
        Boolean(useVoiceStore.getState().health?.providers.ttsConfigured);

      const advisorMessage = useVoiceStore.getState().appendMessage({
        role: 'advisor',
        text: reply.text,
        languageCode: reply.replyLanguage,
        source: params.source,
        audio: null,
        ttsStatus: shouldSynthesize ? 'loading' : 'skipped',
        groundingSummary: reply.groundingSummary,
      });

      if (!shouldSynthesize) {
        useVoiceStore.getState().transitionStatus('ready');
        return;
      }

      try {
        const ttsResult = await synthesizeVoiceSpeech({
          text: reply.text,
          languageCode: reply.replyLanguage,
          signal: params.signal,
        });

        // Guard against late response after End Conversation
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

        // Play audio via HTMLAudioElement; if autoplay blocked, expose manual Play button
        const playOutcome = await playback.playMessage(advisorMessage.id, ttsResult.audio);
        if (useVoiceStore.getState().sessionGeneration !== params.generation) {
          playback.stop();
          return;
        }
        if (playOutcome.autoplayBlocked) {
          useVoiceStore.getState().setAutoplayBlockedMessageId(advisorMessage.id);
          useVoiceStore.getState().transitionStatus('ready');
        } else if (!playOutcome.started) {
          useVoiceStore.getState().transitionStatus('ready');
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
          : 'Voice playback synthesis failed. The text response is preserved above.';
        useVoiceStore.getState().updateMessageTts(advisorMessage.id, {
          ttsStatus: 'failed',
          ttsError: message,
        });
        useVoiceStore.getState().transitionStatus('ready');
      }
    },
    [playback],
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
      useVoiceStore.getState().transitionStatus('processing');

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

  const handleEndSession = useCallback(() => {
    recorder.cancelRecording();
    playback.stop();
    abortActiveRequests();
    lastAudioRef.current = null;
    lastTextRef.current = null;
    useVoiceStore.getState().endSession();
  }, [abortActiveRequests, playback, recorder]);

  const handleCloseDrawer = useCallback(() => {
    if (recorder.isRecording) {
      recorder.cancelRecording();
      useVoiceStore.getState().transitionStatus('ready');
    }
    useVoiceStore.getState().closeDrawer();
  }, [recorder]);

  // Passive initial health probe on global mount (no chargeable calls)
  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  // Re-check health when drawer opens if offline/unknown
  useEffect(() => {
    if (isOpen && (backendStatus === 'unknown' || backendStatus === 'offline')) {
      void checkHealth();
    }
  }, [backendStatus, checkHealth, isOpen]);

  return {
    isOpen,
    isMinimized,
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
  };
}
