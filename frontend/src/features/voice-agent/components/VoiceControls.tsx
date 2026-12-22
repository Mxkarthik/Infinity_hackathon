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
import { Button } from '@/components/ui';
import type { VoiceSessionState } from '../types/voice.types';

export interface VoiceControlsProps {
  status: VoiceSessionState;
  isRecording: boolean;
  isMuted: boolean;
  isRecorderSupported: boolean;
  canRetry: boolean;
  onStartRecording: () => void;
  onStopAndSend: () => void;
  onSendText: (text: string) => void;
  onToggleMute: () => void;
  onEndSession: () => void;
  onRetry: () => void;
}

export function VoiceControls({
  status,
  isRecording,
  isMuted,
  isRecorderSupported,
  canRetry,
  onStartRecording,
  onStopAndSend,
  onSendText,
  onToggleMute,
  onEndSession,
  onRetry,
}: VoiceControlsProps) {
  const [draft, setDraft] = useState('');

  const isProcessing =
    status === 'processing' ||
    status === 'connecting' ||
    status === 'requesting_permission';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || isProcessing) return;
    onSendText(cleaned);
    setDraft('');
  };

  return (
    <div className="shrink-0 space-y-2.5 border-t border-[var(--border-default)] bg-white p-3.5">
      {/* Primary voice action buttons */}
      <div className="flex items-center gap-2">
        {isRecording ? (
          <Button
            variant="primary"
            size="md"
            onClick={onStopAndSend}
            className="flex-1 bg-red-600 hover:bg-red-700"
            aria-label="Stop recording and send audio"
          >
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            Stop &amp; Send
          </Button>
        ) : (
          <Button
            variant="primary"
            size="md"
            disabled={isProcessing || !isRecorderSupported}
            onClick={onStartRecording}
            className="flex-1"
            aria-label="Start voice recording"
            title={
              isRecorderSupported
                ? 'Start turn-based recording (max 25 seconds)'
                : 'Microphone recording unavailable in this browser — use text input'
            }
          >
            <Mic className="h-4 w-4" aria-hidden="true" />
            Start Recording
          </Button>
        )}

        <Button
          variant="outline"
          size="md"
          onClick={onToggleMute}
          aria-label={isMuted ? 'Unmute assistant audio playback' : 'Mute assistant audio playback'}
          title={isMuted ? 'Unmute assistant voice' : 'Mute assistant voice'}
          className="px-2.5"
        >
          {isMuted ? (
            <VolumeX className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          ) : (
            <Volume2 className="h-4 w-4 text-[var(--color-teal-700)]" aria-hidden="true" />
          )}
        </Button>

        {status === 'error' && canRetry && (
          <Button
            variant="secondary"
            size="md"
            onClick={onRetry}
            aria-label="Retry last voice request"
            title="Retry last request"
            className="px-2.5"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}

        <Button
          variant="outline"
          size="md"
          onClick={onEndSession}
          aria-label="End conversation"
          title="End conversation and release microphone"
          className="border-red-200 px-2.5 text-red-700 hover:bg-red-50"
        >
          <PhoneOff className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      {/* Text fallback form */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          type="text"
          value={draft}
          disabled={isProcessing}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Type a question (fallback or silent mode)…"
          aria-label="Type message to AI Advisor"
          className="h-9 min-w-0 flex-1 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-subtle)] focus:border-[var(--color-teal-600)] focus:bg-white focus:outline-none disabled:opacity-60"
        />
        <Button
          type="submit"
          variant="secondary"
          size="md"
          disabled={!draft.trim() || isProcessing}
          aria-label="Send text message"
          className="px-3"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </form>

      <div className="flex items-center justify-between text-[10px] text-[var(--text-subtle)]">
        <span>Turn-based voice · Max 25s per recording</span>
        <span>{isMuted ? 'TTS muted' : 'Sarvam TTS enabled'}</span>
      </div>
    </div>
  );
}
