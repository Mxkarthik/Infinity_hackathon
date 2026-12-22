import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useVideoSequence } from '@/hooks/useVideoSequence';
import styles from '@/styles/LandingPage.module.css';

export interface VideoBackgroundProps {
  onIntroCompleteChange?: (isComplete: boolean) => void;
}

export function VideoBackground({ onIntroCompleteChange }: VideoBackgroundProps) {
  const navigate = useNavigate();
  const {
    phase,
    isIntroComplete,
    autoplayBlocked,
    bothFailed,
    introVideoRef,
    loopVideoRef,
    handleManualPlay,
    handleRetry,
  } = useVideoSequence({
    introSrc: '/videos/Video1.mp4?v=2',
    loopSrc: '/videos/Video2.mp4',
  });

  useEffect(() => {
    onIntroCompleteChange?.(isIntroComplete);
  }, [isIntroComplete, onIntroCompleteChange]);

  const isLoopVisible = phase === 'transitioning' || phase === 'looping';
  const isIntroVisible = !isLoopVisible;

  return (
    <div className={styles.videoStage} aria-label="Fleet AI animated showcase">
      <video
        ref={loopVideoRef}
        className={`${styles.videoLayer} ${styles.loopLayer} ${
          isLoopVisible ? `${styles.loopActive} ${styles.videoVisible}` : styles.videoHidden
        }`}
        muted
        playsInline
        loop
        preload="auto"
        aria-hidden="true"
      />

      <video
        ref={introVideoRef}
        className={`${styles.videoLayer} ${styles.introLayer} ${
          isIntroVisible ? styles.videoVisible : styles.videoHidden
        }`}
        muted
        playsInline
        preload="auto"
        aria-hidden="true"
      />

      {autoplayBlocked && !bothFailed ? (
        <div className={styles.overlayControl}>
          <button
            type="button"
            className={styles.primaryButton}
            onClick={handleManualPlay}
          >
            Play animation
          </button>
        </div>
      ) : null}

      {bothFailed ? (
        <div className={styles.overlayControl} role="alert">
          <p>Unable to load the Fleet AI video sequence.</p>
          <div className={styles.actionRow}>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={handleRetry}
            >
              Retry
            </button>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => navigate('/')}
            >
              Open Dashboard
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
