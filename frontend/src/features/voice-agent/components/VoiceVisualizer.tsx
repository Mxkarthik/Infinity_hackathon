import { useEffect, useState } from 'react';
import {
  VOICE_LANGUAGE_OPTIONS,
  type VoiceLanguageOption,
  type VoiceSessionState,
} from '../types/voice.types';
import { cn } from '@/utils';

export interface VoiceVisualizerProps {
  status: VoiceSessionState;
  isRecording: boolean;
  audioLevel: number;
  recordingElapsedSeconds: number;
  recordingMaxSeconds: number;
  sessionStartedAtIso: string | null;
  languagePreference: VoiceLanguageOption;
  detectedLanguage: string | null;
  onLanguageChange: (language: VoiceLanguageOption) => void;
  isExpanded?: boolean;
  disabled?: boolean;
}

const BAR_COUNT = 11;
/** Symmetrical base bar heights (out of 100 in SVG viewBox) — tallest in center. */
const BASE_BAR_HEIGHTS = [16, 26, 40, 58, 76, 90, 76, 58, 40, 26, 16] as const;
const BAR_WEIGHTS = [0.45, 0.6, 0.78, 0.92, 1.0, 1.08, 1.0, 0.92, 0.78, 0.6, 0.45] as const;
const BAR_WIDTH = 8;
const BAR_GAP = 6;
const WAVE_TOTAL_WIDTH = BAR_COUNT * BAR_WIDTH + (BAR_COUNT - 1) * BAR_GAP; // 148
const VIEW_SIZE = 220;

const STATE_COPY: Record<VoiceSessionState, string> = {
  idle: 'Ready to listen.',
  connecting: 'Connecting to Sarvam AI...',
  ready: 'Ready to listen.',
  requesting_permission: 'Requesting microphone access...',
  listening: 'Listening...',
  transcribing: 'Transcribing speech…',
  processing: 'Understanding your instruction...',
  recalculating: 'Recalculating transportation strategy.',
  speaking: 'Speaking...',
  awaiting_confirmation: 'Awaiting your confirmation.',
  error: 'Action needed — review error below.',
  ended: 'Conversation ended.',
};

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function VoiceVisualizer({
  status,
  isRecording,
  audioLevel,
  recordingElapsedSeconds,
  recordingMaxSeconds,
  sessionStartedAtIso,
  languagePreference,
  detectedLanguage,
  onLanguageChange,
  isExpanded = false,
  disabled = false,
}: VoiceVisualizerProps) {
  const [sessionSeconds, setSessionSeconds] = useState(0);

  useEffect(() => {
    if (!sessionStartedAtIso || status === 'ended' || status === 'idle') {
      setSessionSeconds(0);
      return;
    }
    const startMs = Date.parse(sessionStartedAtIso);
    if (!Number.isFinite(startMs)) {
      setSessionSeconds(0);
      return;
    }
    const tick = () => {
      setSessionSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [sessionStartedAtIso, status]);

  // Never display active listening visuals unless MediaRecorder is genuinely active
  const effectiveStatus: VoiceSessionState =
    status === 'listening' && !isRecording ? 'ready' : status;
  const isListeningActive = effectiveStatus === 'listening' && isRecording;
  const isSpeakingActive = effectiveStatus === 'speaking';
  const isProcessingActive =
    effectiveStatus === 'processing' ||
    effectiveStatus === 'transcribing' ||
    effectiveStatus === 'recalculating' ||
    effectiveStatus === 'connecting' ||
    effectiveStatus === 'requesting_permission';
  const isError = effectiveStatus === 'error';
  const isEnded = effectiveStatus === 'ended';

  const startX = (VIEW_SIZE - WAVE_TOTAL_WIDTH) / 2;
  const centerY = VIEW_SIZE / 2;

  const ringColorOuter = isError
    ? 'rgba(220, 38, 38, 0.08)'
    : isEnded
      ? 'rgba(148, 163, 184, 0.12)'
      : 'rgba(13, 148, 136, 0.09)';
  const ringColorMid = isError
    ? 'rgba(220, 38, 38, 0.12)'
    : isEnded
      ? 'rgba(148, 163, 184, 0.18)'
      : 'rgba(13, 148, 136, 0.14)';
  const ringColorInner = isError
    ? 'rgba(220, 38, 38, 0.16)'
    : isEnded
      ? 'rgba(148, 163, 184, 0.22)'
      : 'rgba(8, 127, 124, 0.20)';

  const barFill = isError
    ? '#B91C1C'
    : isEnded
      ? '#94A3B8'
      : isSpeakingActive
        ? '#0D9488'
        : '#087F7C';

  return (
    <div className="flex shrink-0 flex-col items-center px-5 pt-4 pb-3">
      {/* Large central 3-ring concentric circular waveform */}
      <div
        className={cn(
          'relative flex items-center justify-center transition-[width,height] duration-200',
          isExpanded
            ? 'h-[236px] w-[236px] [@media(max-height:740px)]:h-[188px] [@media(max-height:740px)]:w-[188px]'
            : 'h-[192px] w-[192px] [@media(max-height:740px)]:h-[152px] [@media(max-height:740px)]:w-[152px]',
        )}
        aria-hidden="true"
      >
        <svg
          viewBox={`0 0 ${VIEW_SIZE} ${VIEW_SIZE}`}
          className="h-full w-full overflow-visible"
          role="presentation"
        >
          {/* Outer concentric translucent teal ring */}
          <circle
            cx={VIEW_SIZE / 2}
            cy={VIEW_SIZE / 2}
            r="106"
            fill={ringColorOuter}
            className={cn(
              (isListeningActive || isSpeakingActive) && 'ai-ring-active origin-center',
            )}
          />
          {/* Middle concentric translucent teal ring */}
          <circle cx={VIEW_SIZE / 2} cy={VIEW_SIZE / 2} r="84" fill={ringColorMid} />
          {/* Inner stronger translucent teal circle */}
          <circle cx={VIEW_SIZE / 2} cy={VIEW_SIZE / 2} r="64" fill={ringColorInner} />

          {/* 11 symmetrical rounded vertical waveform bars */}
          {BASE_BAR_HEIGHTS.map((baseHeight, index) => {
            const x = startX + index * (BAR_WIDTH + BAR_GAP);
            const weight = BAR_WEIGHTS[index] ?? 1;

            // Live microphone amplitude reactivity during active recording
            const liveHeight = isListeningActive
              ? Math.max(
                  14,
                  Math.min(104, baseHeight * (0.48 + audioLevel * 1.15 * weight)),
                )
              : isEnded
                ? Math.max(10, baseHeight * 0.25)
                : isError
                  ? Math.max(12, baseHeight * 0.4)
                  : baseHeight * 0.88;

            const y = centerY - liveHeight / 2;

            const animationClass = isListeningActive
              ? undefined
              : isSpeakingActive
                ? 'ai-bar-speak'
                : isProcessingActive
                  ? 'ai-bar-process'
                  : effectiveStatus === 'ready' || effectiveStatus === 'idle'
                    ? 'ai-bar-idle'
                    : undefined;

            return (
              <rect
                key={`bar-${index}`}
                x={x}
                y={y}
                width={BAR_WIDTH}
                height={liveHeight}
                rx={BAR_WIDTH / 2}
                ry={BAR_WIDTH / 2}
                fill={barFill}
                className={cn(
                  animationClass,
                  isListeningActive && 'transition-[y,height] duration-75 ease-out',
                )}
                style={{
                  transformBox: 'fill-box',
                  transformOrigin: 'center',
                  animationDelay: animationClass
                    ? `${Math.abs(index - 5) * 90}ms`
                    : undefined,
                }}
              />
            );
          })}
        </svg>
      </div>

      {/* Heading, real state text, and optional live recording timer */}
      <div className="mt-2.5 text-center">
        <h3 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
          Fleet AI Advisor
        </h3>

        <div
          className="mt-0.5 flex flex-wrap items-center justify-center gap-2 text-xs text-[var(--text-muted)]"
          aria-live="polite"
        >
          <span>{STATE_COPY[effectiveStatus]}</span>

          {isListeningActive ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-red-700">
              <span className="h-1.5 w-1.5 rounded-full bg-red-600" aria-hidden="true" />
              {formatClock(recordingElapsedSeconds)} / {formatClock(recordingMaxSeconds)}
            </span>
          ) : sessionStartedAtIso && !isEnded ? (
            <span className="font-mono text-[10px] text-[var(--text-subtle)]">
              {formatClock(sessionSeconds)}
            </span>
          ) : null}
        </div>
      </div>

      {/* Compact inline language selector */}
      <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
        <div
          role="group"
          aria-label="Voice input language"
          className="inline-flex items-center rounded-full border border-[var(--border-default)] bg-[var(--surface-subtle)] p-0.5"
        >
          {VOICE_LANGUAGE_OPTIONS.map((opt) => {
            const active = languagePreference === opt.value;
            const shortDisplay = opt.value === 'unknown' ? 'Auto' : opt.label.split(' ')[0];
            return (
              <button
                key={opt.value}
                type="button"
                disabled={disabled || isListeningActive}
                onClick={() => onLanguageChange(opt.value)}
                aria-pressed={active}
                className={cn(
                  'rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#087F7C]',
                  active
                    ? 'bg-white text-[#087F7C] shadow-[var(--shadow-card)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                  'disabled:cursor-not-allowed disabled:opacity-60',
                )}
              >
                {shortDisplay}
              </button>
            );
          })}
        </div>

        {detectedLanguage ? (
          <span className="text-[10px] font-medium text-[var(--text-subtle)]">
            Detected: {detectedLanguage}
          </span>
        ) : null}
      </div>
    </div>
  );
}
