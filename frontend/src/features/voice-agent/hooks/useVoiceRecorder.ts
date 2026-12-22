import { useCallback, useEffect, useRef, useState } from 'react';

export const MAX_RECORDING_SECONDS = 25;

const PREFERRED_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
] as const;

export interface RecordedAudioResult {
  blob: Blob;
  mimeType: string;
  durationSeconds: number;
}

export interface RecorderError {
  code:
    | 'UNSUPPORTED_BROWSER'
    | 'PERMISSION_DENIED'
    | 'NO_DEVICE'
    | 'DEVICE_BUSY'
    | 'EMPTY_RECORDING'
    | 'RECORDER_ERROR';
  message: string;
}

export function detectSupportedAudioMimeType(): string | null {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return null;
  }
  for (const candidate of PREFERRED_MIME_TYPES) {
    if (MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return null;
}

function mapMediaError(error: unknown): RecorderError {
  const errName = error instanceof Error ? error.name : '';
  if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
    return {
      code: 'PERMISSION_DENIED',
      message:
        'Microphone permission was denied. Allow microphone access in your browser or use text input below.',
    };
  }
  if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
    return {
      code: 'NO_DEVICE',
      message: 'No microphone device was detected. Connect a microphone or use text input below.',
    };
  }
  if (errName === 'NotReadableError' || errName === 'TrackStartError') {
    return {
      code: 'DEVICE_BUSY',
      message:
        'Your microphone is currently in use by another application. Close it or use text input.',
    };
  }
  return {
    code: 'RECORDER_ERROR',
    message:
      error instanceof Error && error.message
        ? error.message
        : 'Could not start microphone recording. Use text input as a fallback.',
  };
}

export interface UseVoiceRecorderOptions {
  maxSeconds?: number;
  onAutoStop?: (result: RecordedAudioResult | null, error?: RecorderError) => void;
}

export function useVoiceRecorder(options?: UseVoiceRecorderOptions) {
  const maxSeconds = options?.maxSeconds ?? MAX_RECORDING_SECONDS;
  const onAutoStopRef = useRef(options?.onAutoStop);
  onAutoStopRef.current = options?.onAutoStop;

  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [recorderError, setRecorderError] = useState<RecorderError | null>(null);
  const [supportedMimeType] = useState<string | null>(() => detectSupportedAudioMimeType());

  const isSupported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const levelRafRef = useRef<number | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const startedAtRef = useRef<number>(0);
  const tickTimerRef = useRef<number | null>(null);
  const autoStopTimerRef = useRef<number | null>(null);
  const cancelFlagRef = useRef(false);
  const resolveStopRef = useRef<((res: RecordedAudioResult | null) => void) | null>(null);

  const stopAudioMeter = useCallback(() => {
    if (levelRafRef.current !== null) {
      window.cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    const ctx = audioCtxRef.current;
    if (ctx) {
      audioCtxRef.current = null;
      void ctx.close().catch(() => {});
    }
    setAudioLevel(0);
  }, []);

  const clearTimers = useCallback(() => {
    if (tickTimerRef.current !== null) {
      window.clearInterval(tickTimerRef.current);
      tickTimerRef.current = null;
    }
    if (autoStopTimerRef.current !== null) {
      window.clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
  }, []);

  const releaseTracks = useCallback(() => {
    stopAudioMeter();
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, [stopAudioMeter]);

  const cleanupMedia = useCallback(() => {
    clearTimers();
    releaseTracks();
    mediaRecorderRef.current = null;
    chunksRef.current = [];
    setIsRecording(false);
    setElapsedSeconds(0);
  }, [clearTimers, releaseTracks]);

  const stopRecording = useCallback((): Promise<RecordedAudioResult | null> => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      cleanupMedia();
      return Promise.resolve(null);
    }

    cancelFlagRef.current = false;
    clearTimers();

    return new Promise<RecordedAudioResult | null>((resolve) => {
      resolveStopRef.current = resolve;
      try {
        recorder.stop();
      } catch {
        resolveStopRef.current = null;
        cleanupMedia();
        resolve(null);
      }
    });
  }, [cleanupMedia, clearTimers]);

  const cancelRecording = useCallback(() => {
    cancelFlagRef.current = true;
    const pendingResolve = resolveStopRef.current;
    resolveStopRef.current = null;

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // Ignore stop error on cancelled recorder
      }
    }
    cleanupMedia();
    pendingResolve?.(null);
  }, [cleanupMedia]);

  const startRecording = useCallback(async (): Promise<{
    started: boolean;
    error: RecorderError | null;
  }> => {
    setRecorderError(null);

    if (!isSupported) {
      const err: RecorderError = {
        code: 'UNSUPPORTED_BROWSER',
        message:
          'Audio recording is not supported in this browser. Please use the text input below.',
      };
      setRecorderError(err);
      return { started: false, error: err };
    }

    // Never start overlapping recorders
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      return { started: true, error: null };
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      const err = mapMediaError(error);
      setRecorderError(err);
      return { started: false, error: err };
    }

    streamRef.current = stream;
    chunksRef.current = [];
    cancelFlagRef.current = false;

    const mimeType = detectSupportedAudioMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
    } catch (error) {
      releaseTracks();
      const err = mapMediaError(error);
      setRecorderError(err);
      return { started: false, error: err };
    }

    mediaRecorderRef.current = recorder;
    startedAtRef.current = Date.now();

    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };

    recorder.onerror = () => {
      const err: RecorderError = {
        code: 'RECORDER_ERROR',
        message: 'Recording stopped unexpectedly. Please try again or use text input.',
      };
      setRecorderError(err);
      const pending = resolveStopRef.current;
      resolveStopRef.current = null;
      cleanupMedia();
      if (pending) {
        pending(null);
      } else {
        onAutoStopRef.current?.(null, err);
      }
    };

    recorder.onstop = () => {
      const wasCancelled = cancelFlagRef.current;
      const recordedChunks = chunksRef.current.slice();
      const durationSeconds = Math.max(
        0,
        Math.round(((Date.now() - startedAtRef.current) / 1000) * 10) / 10,
      );
      const actualMime =
        recorder.mimeType || mimeType || (recordedChunks[0] instanceof Blob ? recordedChunks[0].type : '') || 'audio/webm';

      const pending = resolveStopRef.current;
      resolveStopRef.current = null;
      cleanupMedia();

      if (wasCancelled) {
        pending?.(null);
        return;
      }

      const blob = new Blob(recordedChunks, { type: actualMime });
      if (blob.size === 0) {
        const err: RecorderError = {
          code: 'EMPTY_RECORDING',
          message:
            'No audio was captured. Please hold and speak clearly before stopping the recording.',
        };
        setRecorderError(err);
        if (pending) {
          pending(null);
        } else {
          onAutoStopRef.current?.(null, err);
        }
        return;
      }

      const result: RecordedAudioResult = {
        blob,
        mimeType: blob.type || actualMime,
        durationSeconds,
      };
      if (pending) {
        pending(result);
      } else {
        onAutoStopRef.current?.(result);
      }
    };

    try {
      recorder.start(250);
    } catch (error) {
      cleanupMedia();
      const err = mapMediaError(error);
      setRecorderError(err);
      return { started: false, error: err };
    }

    // Best-effort live microphone amplitude meter (zero impact if Web Audio unavailable)
    try {
      const AudioCtx = window.AudioContext;
      if (AudioCtx) {
        const audioCtx = new AudioCtx();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const dataArray = new Uint8Array(analyser.fftSize);
        audioCtxRef.current = audioCtx;

        const sampleLevel = () => {
          if (!audioCtxRef.current) return;
          analyser.getByteTimeDomainData(dataArray);
          let sumSq = 0;
          for (let i = 0; i < dataArray.length; i += 1) {
            const sample = ((dataArray[i] ?? 128) - 128) / 128;
            sumSq += sample * sample;
          }
          const rms = Math.sqrt(sumSq / dataArray.length);
          const normalized = Math.min(1, rms * 4.5);
          setAudioLevel((prev) => prev * 0.55 + normalized * 0.45);
          levelRafRef.current = window.requestAnimationFrame(sampleLevel);
        };
        levelRafRef.current = window.requestAnimationFrame(sampleLevel);
      }
    } catch {
      // Safe fallback: waveform animates with subtle listening state if AudioContext fails
    }

    setIsRecording(true);
    setElapsedSeconds(0);

    tickTimerRef.current = window.setInterval(() => {
      const seconds = Math.min(
        maxSeconds,
        Math.floor((Date.now() - startedAtRef.current) / 1000),
      );
      setElapsedSeconds(seconds);
    }, 200);

    autoStopTimerRef.current = window.setTimeout(() => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          cleanupMedia();
        }
      }
    }, maxSeconds * 1000);

    return { started: true, error: null };
  }, [cleanupMedia, isSupported, maxSeconds, releaseTracks]);

  useEffect(() => {
    return () => {
      cancelFlagRef.current = true;
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // Ignore cleanup errors on unmount
        }
      }
      clearTimers();
      releaseTracks();
      mediaRecorderRef.current = null;
    };
  }, [clearTimers, releaseTracks]);

  return {
    isSupported,
    supportedMimeType,
    isRecording,
    elapsedSeconds,
    maxSeconds,
    audioLevel,
    recorderError,
    clearRecorderError: () => setRecorderError(null),
    startRecording,
    stopRecording,
    cancelRecording,
  };
}
