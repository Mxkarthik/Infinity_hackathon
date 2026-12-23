import { useState, type FormEvent } from 'react';
import {
  Mic,
  PhoneOff,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { VoiceSessionState } from '../types/voice.types';
import { cn } from '@/utils';

export interface VoiceControlsProps {
  status: VoiceSessionState;
  isRecording: boolean;
  isMuted: boolean;
  isRecorderSupported: boolean;
  canRetry: boolean;
  onStartRecording: () => void;
  onStopAndSend: () => void;
  onToggleMute: () => void;
  onEndSession: () => void;
  onRetry: () => void;
}

/**
 * Centered horizontal voice call control bar:
 * Mute (46px) · Primary Teal Mic (64px) · End Call (46px)
 */
export function VoiceControls({
  status,
  isRecording,
  isMuted,
  isRecorderSupported,
  canRetry,
  onStartRecording,
  onStopAndSend,
  onToggleMute,
  onEndSession,
  onRetry,
}: VoiceControlsProps) {
  const isBusy =
    status === 'processing' ||
    status === 'transcribing' ||
    status === 'recalculating' ||
    status === 'connecting' ||
    status === 'requesting_permission';

  return (
    <div className="shrink-0 px-5 pt-1 pb-4">
      <div className="flex items-start justify-center gap-7 sm:gap-8">
        {/* Left: Mute / Unmute */}
        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute assistant audio playback' : 'Mute assistant audio playback'}
            aria-pressed={isMuted}
            title={isMuted ? 'Unmute assistant voice' : 'Mute assistant voice'}
            className={cn(
              'flex h-[46px] w-[46px] items-center justify-center rounded-full border transition-colors',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087F7C]',
              isMuted
                ? 'border-[var(--border-strong)] bg-[var(--surface-muted)] text-[var(--text-primary)]'
                : 'border-[var(--border-default)] bg-white text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]',
            )}
          >
            {isMuted ? (
              <VolumeX className="h-[18px] w-[18px]" aria-hidden="true" />
            ) : (
              <Volume2 className="h-[18px] w-[18px]" aria-hidden="true" />
            )}
          </button>
          <span className="text-[11px] font-medium text-[var(--text-muted)]">
            {isMuted ? 'Unmute' : 'Mute'}
          </span>
        </div>

        {/* Center: Primary teal microphone button */}
        <div className="flex flex-col items-center gap-1.5">
          {isRecording ? (
            <button
              type="button"
              onClick={onStopAndSend}
              aria-label="Stop recording and send audio"
              title="Stop recording and send to Sarvam STT"
              className="flex h-[64px] w-[64px] -mt-2 items-center justify-center rounded-full bg-red-600 text-white shadow-md transition-colors hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              <Square className="h-5 w-5 fill-current" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              disabled={isBusy || !isRecorderSupported}
              onClick={onStartRecording}
              aria-label="Start voice recording"
              title={
                isRecorderSupported
                  ? 'Start turn-based recording (max 25s)'
                  : 'Microphone recording unavailable — use text input below'
              }
              className="flex h-[64px] w-[64px] -mt-2 items-center justify-center rounded-full bg-[#087F7C] text-white shadow-md transition-colors hover:bg-[#066866] disabled:cursor-not-allowed disabled:bg-[#087F7C]/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087F7C]"
            >
              <Mic className="h-6 w-6" aria-hidden="true" />
            </button>
          )}
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
            {isRecording
              ? 'Stop & send'
              : status === 'ended'
                ? 'Restart'
                : isBusy
                  ? 'Please wait'
                  : 'Speak'}
          </span>
        </div>

        {/* Right: End call */}
        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={onEndSession}
            aria-label="End conversation"
            title="End conversation and release microphone"
            className="flex h-[46px] w-[46px] items-center justify-center rounded-full border border-red-200 bg-red-600 text-white transition-colors hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
          >
            <PhoneOff className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
          <span className="text-[11px] font-medium text-[var(--text-muted)]">End</span>
        </div>
      </div>

      {status === 'error' && canRetry && (
        <div className="mt-3 flex justify-center">
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-white px-3 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] focus-visible:outline-2 focus-visible:outline-[#087F7C]"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#087F7C]" aria-hidden="true" />
            Retry last request
          </button>
        </div>
      )}
    </div>
  );
}

export interface VoiceTextInputProps {
  status: VoiceSessionState;
  isMuted: boolean;
  onSendText: (text: string) => void;
}

/**
 * Minimal bottom text-input fallback sharing the same conversation session.
 */
export function VoiceTextInput({ status, isMuted, onSendText }: VoiceTextInputProps) {
  const [draft, setDraft] = useState('');
  const isBusy =
    status === 'processing' ||
    status === 'transcribing' ||
    status === 'recalculating' ||
    status === 'connecting' ||
    status === 'requesting_permission';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || isBusy) return;
    onSendText(cleaned);
    setDraft('');
  };

  return (
    <div className="shrink-0 border-t border-[var(--border-subtle)] bg-white px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 rounded-full border border-[var(--border-default)] bg-[var(--surface-subtle)] py-1 pr-1.5 pl-4 transition-colors focus-within:border-[#087F7C] focus-within:bg-white"
      >
        <input
          type="text"
          value={draft}
          disabled={isBusy}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Type your question or instruction..."
          aria-label="Type your question or instruction"
          className="h-8 min-w-0 flex-1 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-subtle)] focus:outline-none disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={!draft.trim() || isBusy}
          aria-label="Send message"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#087F7C] text-white transition-colors hover:bg-[#066866] disabled:cursor-not-allowed disabled:bg-[var(--border-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087F7C]"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </form>
      <div className="mt-1.5 flex items-center justify-between px-2 text-[10px] text-[var(--text-subtle)]">
        <span>Turn-based voice · Max 25s</span>
        <span>{isMuted ? 'Voice output muted' : 'Sarvam TTS active'}</span>
      </div>
    </div>
  );
}
