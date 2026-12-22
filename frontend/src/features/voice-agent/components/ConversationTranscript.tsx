import { useEffect, useRef } from 'react';
import {
  AlertTriangle,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  User,
} from 'lucide-react';
import type { VoiceMessage } from '../types/voice.types';
import { cn } from '@/utils';

export interface ConversationTranscriptProps {
  messages: readonly VoiceMessage[];
  playingMessageId: string | null;
  autoplayBlockedMessageId: string | null;
  onReplayMessage: (message: VoiceMessage) => void;
  onQuickPrompt: (prompt: string) => void;
  isBusy: boolean;
}

const SUGGESTED_PROMPTS = [
  'Why was this route recommended?',
  'What is the modeled expenditure?',
  'What is the expected round-trip contribution?',
  'Why was the spot vehicle rejected?',
];

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ConversationTranscript({
  messages,
  playingMessageId,
  autoplayBlockedMessageId,
  onReplayMessage,
  onQuickPrompt,
  isBusy,
}: ConversationTranscriptProps) {
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, playingMessageId]);

  if (messages.length === 0) {
    return (
      <div className="flex flex-1 flex-col justify-center gap-4 px-4 py-6">
        <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] p-4 text-center">
          <Sparkles
            className="mx-auto h-5 w-5 text-[var(--color-teal-700)]"
            aria-hidden="true"
          />
          <p className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
            Ask about your current shipment plan
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
            Speech is transcribed by Sarvam STT and answered strictly from your active
            frontend planning, simulation, and return-journey state. Voice replies use
            Sarvam TTS when unmuted.
          </p>
        </div>

        <div className="space-y-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-subtle)]">
            Quick advisory prompts
          </p>
          <div className="grid gap-1.5">
            {SUGGESTED_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={isBusy}
                onClick={() => onQuickPrompt(prompt)}
                className="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-white px-3 py-2 text-left text-xs text-[var(--text-secondary)] transition-colors hover:border-[var(--color-teal-500)] hover:bg-[var(--color-teal-50)]/60 hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
      aria-label="Conversation transcript"
      role="log"
      aria-live="polite"
    >
      {messages.map((message) => {
        const isOwner = message.role === 'owner';
        const isPlayingThis = playingMessageId === message.id;
        const isAutoplayBlocked = autoplayBlockedMessageId === message.id;

        return (
          <div
            key={message.id}
            className={cn(
              'flex gap-2',
              isOwner ? 'justify-end' : 'justify-start',
            )}
          >
            {!isOwner && (
              <div
                className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--color-teal-50)] text-[var(--color-teal-700)] border border-[var(--color-teal-100)]"
                aria-hidden="true"
              >
                <Sparkles className="h-3 w-3" />
              </div>
            )}

            <div
              className={cn(
                'max-w-[85%] rounded-[var(--radius-lg)] border px-3 py-2.5 text-xs leading-relaxed',
                isOwner
                  ? 'border-[var(--color-navy-900)] bg-[var(--color-navy-900)] text-white'
                  : 'border-[var(--border-default)] bg-white text-[var(--text-primary)] shadow-[var(--shadow-card)]',
              )}
            >
              <div
                className={cn(
                  'mb-1 flex flex-wrap items-center gap-1.5 text-[10px]',
                  isOwner ? 'text-slate-300' : 'text-[var(--text-muted)]',
                )}
              >
                <span className="font-semibold">
                  {isOwner ? 'Fleet owner' : 'AI Advisor'}
                </span>
                <span>·</span>
                <span>{formatTime(message.timestampIso)}</span>
                {message.languageCode && (
                  <span
                    className={cn(
                      'rounded px-1.5 py-0.2 font-medium',
                      isOwner
                        ? 'bg-white/15 text-slate-100'
                        : 'bg-[var(--surface-muted)] text-[var(--text-secondary)]',
                    )}
                  >
                    {message.languageCode}
                  </span>
                )}
                {isOwner && message.source === 'speech' && (
                  <span className="rounded bg-white/15 px-1.5 py-0.2 text-slate-100">
                    STT
                  </span>
                )}
              </div>

              <p className="whitespace-pre-wrap">{message.text}</p>

              {!isOwner && message.groundingSummary && (
                <p className="mt-1.5 text-[10px] text-[var(--text-muted)]">
                  Source: {message.groundingSummary}
                </p>
              )}

              {/* Audio playback & status controls for advisor messages */}
              {!isOwner && (
                <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-1.5">
                  {message.ttsStatus === 'loading' && (
                    <span className="inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      Generating Sarvam voice…
                    </span>
                  )}

                  {message.audio && message.ttsStatus === 'ready' && (
                    <button
                      type="button"
                      onClick={() => onReplayMessage(message)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-2 py-0.5 text-[10px] font-medium transition-colors',
                        isAutoplayBlocked
                          ? 'border-[var(--color-teal-600)] bg-[var(--color-teal-700)] text-white hover:bg-[var(--color-teal-800)]'
                          : 'border-[var(--border-default)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      {isPlayingThis ? (
                        <>
                          <Pause className="h-3 w-3" aria-hidden="true" />
                          Pause
                        </>
                      ) : isAutoplayBlocked ? (
                        <>
                          <Play className="h-3 w-3" aria-hidden="true" />
                          Play Response
                        </>
                      ) : (
                        <>
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          Replay audio
                        </>
                      )}
                    </button>
                  )}

                  {message.ttsStatus === 'failed' && (
                    <span className="inline-flex items-center gap-1 text-[10px] text-[var(--color-amber-800)]">
                      <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                      {message.ttsError || 'Audio unavailable — text response preserved.'}
                    </span>
                  )}

                  {message.ttsStatus === 'skipped' && (
                    <span className="text-[10px] text-[var(--text-subtle)]">
                      Text only (muted or TTS unconfigured)
                    </span>
                  )}
                </div>
              )}
            </div>

            {isOwner && (
              <div
                className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--surface-muted)] text-[var(--text-secondary)] border border-[var(--border-default)]"
                aria-hidden="true"
              >
                <User className="h-3 w-3" />
              </div>
            )}
          </div>
        );
      })}
      <div ref={endRef} />
    </div>
  );
}
