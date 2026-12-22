import { useCallback, useEffect, useRef, useState } from 'react';
import type { VoiceAudioPayload } from '../types/voice.types';

export interface PlayMessageResult {
  started: boolean;
  autoplayBlocked: boolean;
  error?: string;
}

export interface UseAudioPlaybackOptions {
  muted: boolean;
  onPlaybackStart?: (messageId: string) => void;
  onPlaybackEnd?: (messageId: string) => void;
  onPlaybackError?: (messageId: string, errorMessage: string) => void;
}

function buildPlayableSrc(audio: VoiceAudioPayload): string | null {
  if (audio.dataUrl && audio.dataUrl.startsWith('data:')) {
    return audio.dataUrl;
  }
  if (audio.base64) {
    const mime = audio.mimeType || 'audio/mpeg';
    return `data:${mime};base64,${audio.base64}`;
  }
  return null;
}

export function useAudioPlayback(options: UseAudioPlaybackOptions) {
  const { muted } = options;
  const callbacksRef = useRef(options);
  callbacksRef.current = options;

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeMessageIdRef = useRef<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const [autoplayBlockedMessageId, setAutoplayBlockedMessageId] = useState<string | null>(null);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  const detachAndStop = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.onpause = null;
      audio.onplaying = null;
      try {
        audio.pause();
        audio.currentTime = 0;
        audio.src = '';
      } catch {
        // Ignore cleanup errors on detached audio elements
      }
      audioRef.current = null;
    }
    activeMessageIdRef.current = null;
    setIsPlaying(false);
    setActiveMessageId(null);
  }, []);

  const stop = useCallback(() => {
    const previousId = activeMessageIdRef.current;
    detachAndStop();
    setPlaybackError(null);
    if (previousId) {
      callbacksRef.current.onPlaybackEnd?.(previousId);
    }
  }, [detachAndStop]);

  const pause = useCallback(() => {
    const audio = audioRef.current;
    if (audio && !audio.paused) {
      audio.pause();
      setIsPlaying(false);
      if (activeMessageIdRef.current) {
        callbacksRef.current.onPlaybackEnd?.(activeMessageIdRef.current);
      }
    }
  }, []);

  const playMessage = useCallback(
    async (
      messageId: string,
      payload: VoiceAudioPayload,
      opts?: { forceUnmuteCheck?: boolean },
    ): Promise<PlayMessageResult> => {
      setPlaybackError(null);
      setAutoplayBlockedMessageId(null);

      const src = buildPlayableSrc(payload);
      if (!src) {
        const msg = 'No playable audio payload was returned for this response.';
        setPlaybackError(msg);
        callbacksRef.current.onPlaybackError?.(messageId, msg);
        return { started: false, autoplayBlocked: false, error: msg };
      }

      // Stop any existing playback first
      detachAndStop();

      const audio = new Audio(src);
      audio.preload = 'auto';
      audio.muted = opts?.forceUnmuteCheck ? false : muted;
      audioRef.current = audio;
      activeMessageIdRef.current = messageId;
      setActiveMessageId(messageId);

      audio.onplaying = () => {
        if (audioRef.current !== audio) return;
        setIsPlaying(true);
        setAutoplayBlockedMessageId(null);
        callbacksRef.current.onPlaybackStart?.(messageId);
      };

      audio.onended = () => {
        if (audioRef.current !== audio) return;
        detachAndStop();
        callbacksRef.current.onPlaybackEnd?.(messageId);
      };

      audio.onerror = () => {
        if (audioRef.current !== audio) return;
        const msg = 'Browser could not decode or play the returned audio.';
        detachAndStop();
        setPlaybackError(msg);
        callbacksRef.current.onPlaybackError?.(messageId, msg);
      };

      try {
        await audio.play();
        if (audioRef.current !== audio) {
          return { started: false, autoplayBlocked: false };
        }
        setIsPlaying(true);
        callbacksRef.current.onPlaybackStart?.(messageId);
        return { started: true, autoplayBlocked: false };
      } catch (error) {
        const errName = error instanceof Error ? error.name : '';
        if (errName === 'NotAllowedError') {
          detachAndStop();
          setAutoplayBlockedMessageId(messageId);
          return {
            started: false,
            autoplayBlocked: true,
            error: 'Autoplay blocked by browser. Click Play Response to listen.',
          };
        }
        const msg =
          error instanceof Error && error.message
            ? error.message
            : 'Audio playback failed.';
        detachAndStop();
        setPlaybackError(msg);
        callbacksRef.current.onPlaybackError?.(messageId, msg);
        return { started: false, autoplayBlocked: false, error: msg };
      }
    },
    [detachAndStop, muted],
  );

  // Sync mute toggles onto the currently playing element
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = muted;
    }
  }, [muted]);

  useEffect(() => {
    return () => {
      detachAndStop();
    };
  }, [detachAndStop]);

  return {
    isPlaying,
    activeMessageId,
    autoplayBlockedMessageId,
    playbackError,
    playMessage,
    pause,
    stop,
    clearAutoplayBlocked: () => setAutoplayBlockedMessageId(null),
  };
}
