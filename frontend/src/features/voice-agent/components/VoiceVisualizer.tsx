import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Mic,
  MicOff,
  Radio,
  Volume2,
} from 'lucide-react';
import {
  VOICE_LANGUAGE_OPTIONS,
  type VoiceLanguageOption,
  type VoiceSessionState,
} from '../types/voice.types';
import { cn } from '@/utils';

export interface VoiceVisualizerProps {
  status: VoiceSessionState;
  isRecording: boolean;
  recordingElapsedSeconds: number;
  recordingMaxSeconds: number;
  sessionStartedAtIso: string | null;
  languagePreference: VoiceLanguageOption;
  detectedLanguage: string | null;
  onLanguageChange: (language: VoiceLanguageOption) => void;
  disabled?: boolean;
}

const STATE_LABELS: Record<VoiceSessionState, { title: string; subtitle: string }> = {
  idle: {
    title: 'Ready to start',
    subtitle: 'Tap Start Recording or ask a question below.',
  },
  connecting: {
    title: 'Connecting…',
    subtitle: 'Checking Sarvam voice backend status.',
  },
  ready: {
    title: 'Ready',
    subtitle: 'Turn-based voice or text input ready.',
  },
  requesting_permission: {
    title: 'Requesting microphone',
    subtitle: 'Approve microphone access in your browser.',
  },
  listening: {
    title: 'Listening',
    subtitle: 'Recording active — tap Stop & Send when finished.',
  },
  processing: {
    title: 'Processing',
    subtitle: 'Running Sarvam STT / preparing grounded reply.',
  },
  speaking: {
    title: 'Speaking',
    subtitle: 'Playing advisor audio response.',
  },
  awaiting_confirmation: {
    title: 'Awaiting confirmation',
    subtitle: 'Review the preview before applying any change.',
  },
  error: {
    title: 'Action needed',
    subtitle: 'Review the error below or retry with text.',
  },
  ended: {
    title: 'Conversation ended',
    subtitle: 'Start a new recording or message to begin again.',
  },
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
  recordingElapsedSeconds,
  recordingMaxSeconds,
  sessionStartedAtIso,
  languagePreference,
  detectedLanguage,
  onLanguageChange,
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

  // Never show active Listening visuals unless MediaRecorder is truly recording
  const effectiveStatus: VoiceSessionState =
    status === 'listening' && !isRecording ? 'ready' : status;
  const meta = STATE_LABELS[effectiveStatus];
  const isListeningActive = effectiveStatus === 'listening' && isRecording;
  const isSpeakingActive = effectiveStatus === 'speaking';
  const isBusy =
    effectiveStatus === 'processing' ||
    effectiveStatus === 'connecting' ||
    effectiveStatus === 'requesting_permission';

  return (
    <div className="border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3.5">
      <div className="flex items-center gap-3.5">
        {/* Circular status visualizer */}
        <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
          {(isListeningActive || isSpeakingActive) && (
            <span
              className={cn(
                'absolute inset-0 rounded-full opacity-35 motion-safe:animate-ping',
                isListeningActive
                  ? 'bg-[var(--color-teal-500)]'
                  : 'bg-[var(--color-emerald-600)]',
              )}
              aria-hidden="true"
            />
          )}
          <div
            className={cn(
              'relative flex h-12 w-12 items-center justify-center rounded-full border-2 transition-colors',
              isListeningActive &&
                'border-[var(--color-teal-600)] bg-[var(--color-teal-50)] text-[var(--color-teal-700)]',
              isSpeakingActive &&
                'border-[var(--color-emerald-600)] bg-[var(--color-emerald-50)] text-[var(--color-emerald-700)]',
              isBusy &&
                'border-[var(--color-teal-500)] bg-white text-[var(--color-teal-700)]',
              effectiveStatus === 'error' &&
                'border-red-300 bg-red-50 text-red-700',
              effectiveStatus === 'ended' &&
                'border-[var(--border-strong)] bg-[var(--surface-muted)] text-[var(--text-muted)]',
              !isListeningActive &&
                !isSpeakingActive &&
                !isBusy &&
                effectiveStatus !== 'error' &&
                effectiveStatus !== 'ended' &&
                'border-[var(--color-teal-100)] bg-white text-[var(--color-teal-700)]',
            )}
          >
            {isListeningActive ? (
              <Mic className="h-5 w-5" aria-hidden="true" />
            ) : isSpeakingActive ? (
              <Volume2 className="h-5 w-5" aria-hidden="true" />
            ) : isBusy ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : effectiveStatus === 'error' ? (
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
            ) : effectiveStatus === 'ended' ? (
              <MicOff className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Radio className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
        </div>

        {/* Status copy & session timer */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold text-[var(--text-primary)]" aria-live="polite">
              {meta.title}
            </p>
            {isListeningActive ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700 border border-red-200">
                <span className="h-1.5 w-1.5 rounded-full bg-red-600" aria-hidden="true" />
                REC {formatClock(recordingElapsedSeconds)} / {formatClock(recordingMaxSeconds)}
              </span>
            ) : sessionStartedAtIso && effectiveStatus !== 'ended' ? (
              <span className="rounded bg-[var(--surface-muted)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                {formatClock(sessionSeconds)}
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)]">
            {meta.subtitle}
          </p>
        </div>
      </div>

      {/* Language selector & detected language readout */}
      <div className="mt-3 flex items-center justify-between gap-2 text-[11px]">
        <label className="flex items-center gap-1.5 text-[var(--text-secondary)]">
          <span className="font-medium text-[var(--text-muted)]">Input language:</span>
          <select
            aria-label="Voice input language"
            value={languagePreference}
            disabled={disabled || isListeningActive}
            onChange={(e) => onLanguageChange(e.target.value as VoiceLanguageOption)}
            className="rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-white px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] focus:outline-2 focus:outline-[var(--color-teal-700)] disabled:opacity-60"
          >
            {VOICE_LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        {detectedLanguage ? (
          <span className="rounded-full border border-[var(--border-default)] bg-white px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
            Detected: {detectedLanguage}
          </span>
        ) : null}
      </div>
    </div>
  );
}
