import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

export type VideoSequencePhase =
  | 'loading'
  | 'intro'
  | 'transitioning'
  | 'looping'
  | 'fallback';

export interface UseVideoSequenceOptions {
  introSrc: string;
  loopSrc: string;
  crossfadeMs?: number;
  startupTimeoutMs?: number;
}

export interface UseVideoSequenceResult {
  phase: VideoSequencePhase;
  isIntroComplete: boolean;
  autoplayBlocked: boolean;
  bothFailed: boolean;
  reducedMotion: boolean;
  introVideoRef: RefObject<HTMLVideoElement | null>;
  loopVideoRef: RefObject<HTMLVideoElement | null>;
  handleManualPlay: () => void;
  handleRetry: () => void;
}

type VideoWithFrameCallback = HTMLVideoElement & {
  requestVideoFrameCallback?: (callback: () => void) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

function releaseVideoElement(video: HTMLVideoElement | null) {
  if (!video) return;
  try {
    video.pause();
    video.removeAttribute('src');
    video.load();
  } catch {
    // Ignore cleanup errors on detached elements
  }
}

export function useVideoSequence({
  introSrc,
  loopSrc,
  crossfadeMs = 160,
  startupTimeoutMs = 6000,
}: UseVideoSequenceOptions): UseVideoSequenceResult {
  const introVideoRef = useRef<HTMLVideoElement | null>(null);
  const loopVideoRef = useRef<HTMLVideoElement | null>(null);

  const [phase, setPhase] = useState<VideoSequencePhase>('loading');
  const [isIntroComplete, setIsIntroComplete] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [bothFailed, setBothFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [retryToken, setRetryToken] = useState(0);

  const phaseRef = useRef<VideoSequencePhase>('loading');
  const introFailedRef = useRef(false);
  const loopFailedRef = useRef(false);
  const handoffStartedRef = useRef(false);

  const watchdogTimerRef = useRef<number | null>(null);
  const fadeTimerRef = useRef<number | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const rvfcIdRef = useRef<number | null>(null);

  const updatePhase = useCallback((next: VideoSequencePhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const clearTimers = useCallback(() => {
    if (watchdogTimerRef.current !== null) {
      window.clearTimeout(watchdogTimerRef.current);
      watchdogTimerRef.current = null;
    }
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    const loopVideo = loopVideoRef.current as VideoWithFrameCallback | null;
    if (rvfcIdRef.current !== null && loopVideo?.cancelVideoFrameCallback) {
      loopVideo.cancelVideoFrameCallback(rvfcIdRef.current);
      rvfcIdRef.current = null;
    }
  }, []);

  const startLoopPlayback = useCallback(
    (skipCrossfade = false) => {
      const loopVideo = loopVideoRef.current as VideoWithFrameCallback | null;
      if (!loopVideo || handoffStartedRef.current) return;

      handoffStartedRef.current = true;
      loopVideo.currentTime = 0;

      const completeTransition = () => {
        if (fadeTimerRef.current !== null) {
          window.clearTimeout(fadeTimerRef.current);
        }
        if (skipCrossfade) {
          updatePhase('looping');
          setIsIntroComplete(true);
          releaseVideoElement(introVideoRef.current);
          return;
        }
        updatePhase('transitioning');
        fadeTimerRef.current = window.setTimeout(() => {
          updatePhase('looping');
          setIsIntroComplete(true);
          releaseVideoElement(introVideoRef.current);
        }, crossfadeMs);
      };

      const waitForFirstFrame = () => {
        if (typeof loopVideo.requestVideoFrameCallback === 'function') {
          rvfcIdRef.current = loopVideo.requestVideoFrameCallback(() => {
            rvfcIdRef.current = null;
            completeTransition();
          });
        } else {
          rafIdRef.current = window.requestAnimationFrame(() => {
            rafIdRef.current = null;
            completeTransition();
          });
        }
      };

      loopVideo
        .play()
        .then(() => {
          setAutoplayBlocked(false);
          waitForFirstFrame();
        })
        .catch((err: unknown) => {
          handoffStartedRef.current = false;
          if (err instanceof DOMException && err.name === 'NotAllowedError') {
            setAutoplayBlocked(true);
          } else {
            loopFailedRef.current = true;
            if (introFailedRef.current) {
              setBothFailed(true);
            }
            updatePhase('fallback');
            setIsIntroComplete(true);
          }
        });
    },
    [crossfadeMs, updatePhase],
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotionChange = (e: MediaQueryListEvent) => {
      setReducedMotion(e.matches);
    };
    mediaQuery.addEventListener('change', onMotionChange);
    return () => mediaQuery.removeEventListener('change', onMotionChange);
  }, []);

  useEffect(() => {
    const introVideo = introVideoRef.current;
    const loopVideo = loopVideoRef.current;
    if (!introVideo || !loopVideo) return;

    clearTimers();
    introFailedRef.current = false;
    loopFailedRef.current = false;
    handoffStartedRef.current = false;
    setBothFailed(false);
    setAutoplayBlocked(false);

    if (reducedMotion) {
      introVideo.pause();
      loopVideo.pause();
      updatePhase('fallback');
      setIsIntroComplete(true);
      return;
    }

    updatePhase('loading');
    setIsIntroComplete(false);

    introVideo.src = introSrc;
    introVideo.preload = 'auto';
    introVideo.muted = true;
    introVideo.playsInline = true;
    introVideo.loop = false;

    loopVideo.src = loopSrc;
    loopVideo.preload = 'auto';
    loopVideo.muted = true;
    loopVideo.playsInline = true;
    loopVideo.loop = true;
    loopVideo.pause();

    const onIntroPlaying = () => {
      if (watchdogTimerRef.current !== null) {
        window.clearTimeout(watchdogTimerRef.current);
        watchdogTimerRef.current = null;
      }
      if (phaseRef.current === 'loading') {
        updatePhase('intro');
      }
    };

    const onIntroEnded = () => {
      startLoopPlayback(false);
    };

    const onIntroError = () => {
      introFailedRef.current = true;
      if (loopFailedRef.current) {
        setBothFailed(true);
        updatePhase('fallback');
        setIsIntroComplete(true);
        return;
      }
      startLoopPlayback(true);
    };

    const onLoopError = () => {
      loopFailedRef.current = true;
      if (introFailedRef.current) {
        setBothFailed(true);
        updatePhase('fallback');
        setIsIntroComplete(true);
      } else if (handoffStartedRef.current) {
        // Keep last frame of intro visible
        updatePhase('fallback');
        setIsIntroComplete(true);
      }
    };

    introVideo.addEventListener('playing', onIntroPlaying);
    introVideo.addEventListener('ended', onIntroEnded);
    introVideo.addEventListener('error', onIntroError);
    loopVideo.addEventListener('error', onLoopError);

    watchdogTimerRef.current = window.setTimeout(() => {
      if (phaseRef.current === 'loading') {
        if (!loopFailedRef.current) {
          startLoopPlayback(true);
        } else {
          setBothFailed(true);
          updatePhase('fallback');
          setIsIntroComplete(true);
        }
      }
    }, startupTimeoutMs);

    introVideo.play().catch((err: unknown) => {
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setAutoplayBlocked(true);
        if (watchdogTimerRef.current !== null) {
          window.clearTimeout(watchdogTimerRef.current);
          watchdogTimerRef.current = null;
        }
      }
    });

    const onVisibilityChange = () => {
      const currentPhase = phaseRef.current;
      if (document.hidden) {
        if (currentPhase === 'intro' || currentPhase === 'loading') {
          introVideo.pause();
        } else if (currentPhase === 'looping' || currentPhase === 'transitioning') {
          loopVideo.pause();
        }
      } else {
        if (currentPhase === 'intro') {
          introVideo.play().catch(() => {});
        } else if (currentPhase === 'looping' || currentPhase === 'transitioning') {
          loopVideo.play().catch(() => {});
        }
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      clearTimers();
      introVideo.removeEventListener('playing', onIntroPlaying);
      introVideo.removeEventListener('ended', onIntroEnded);
      introVideo.removeEventListener('error', onIntroError);
      loopVideo.removeEventListener('error', onLoopError);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      releaseVideoElement(introVideo);
      releaseVideoElement(loopVideo);
    };
  }, [
    clearTimers,
    introSrc,
    loopSrc,
    reducedMotion,
    retryToken,
    startLoopPlayback,
    startupTimeoutMs,
    updatePhase,
  ]);

  const handleManualPlay = useCallback(() => {
    setAutoplayBlocked(false);
    if (phaseRef.current === 'looping' || phaseRef.current === 'transitioning') {
      loopVideoRef.current?.play().catch(() => {});
    } else {
      introVideoRef.current
        ?.play()
        .then(() => {
          updatePhase('intro');
        })
        .catch(() => {});
    }
  }, [updatePhase]);

  const handleRetry = useCallback(() => {
    setRetryToken((prev) => prev + 1);
  }, []);

  return {
    phase,
    isIntroComplete,
    autoplayBlocked,
    bothFailed,
    reducedMotion,
    introVideoRef,
    loopVideoRef,
    handleManualPlay,
    handleRetry,
  };
}
