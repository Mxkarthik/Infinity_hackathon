import { useEffect, useRef } from 'react';
import {
  AlertTriangle,
  Loader2,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import type { VoiceMessage, VoicePlanningProposal } from '../types/voice.types';
import { cn } from '@/utils';
import { OptimizationComparisonCard } from './OptimizationComparisonCard';
import { VoiceProposalCard } from './VoiceProposalCard';

export interface ConversationTranscriptProps {
  messages: readonly VoiceMessage[];
  pendingProposal: VoicePlanningProposal | null;
  playingMessageId: string | null;
  autoplayBlockedMessageId: string | null;
  onReplayMessage: (message: VoiceMessage) => void;
  onQuickPrompt: (prompt: string) => void;
  onConfirmProposal: (proposal: VoicePlanningProposal) => void;
  onRejectProposal: (proposal: VoicePlanningProposal) => void;
  onDismissProposal: () => void;
  isBusy: boolean;
}

const SUGGESTED_PROMPTS = [
  'Why was this route recommended?',
  'What is the modeled expenditure?',
  'Delivery within 80 minutes instead of 120 minutes',
];

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Clean, minimal conversational transcript avoiding oversized bubbles and
 * repeated avatars, with planning confirmation cards integrated in flow.
 */
export function ConversationTranscript({
  messages,
  pendingProposal,
  playingMessageId,
  autoplayBlockedMessageId,
  onReplayMessage,
  onQuickPrompt,
  onConfirmProposal,
  onRejectProposal,
  onDismissProposal,
  isBusy,
}: ConversationTranscriptProps) {
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, pendingProposal?.proposalId, pendingProposal?.status]);

  if (messages.length === 0 && !pendingProposal) {
    return (
      <div className="px-5 py-4">
        <p className="text-xs leading-relaxed text-[var(--text-muted)]">
          Tap the microphone to speak or type below. Questions are answered from your
          active shipment plan, and operational updates require your explicit confirmation.
        </p>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {SUGGESTED_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isBusy}
              onClick={() => onQuickPrompt(prompt)}
              className="rounded-full border border-[var(--border-default)] bg-white px-3 py-1.5 text-left text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[#087F7C] hover:text-[#087F7C] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      className="space-y-4 px-5 py-4"
      aria-label="Conversation transcript"
      role="log"
      aria-live="polite"
    >
      {messages.map((message) => {
        const isOwner = message.role === 'owner';
        const isPlayingThis = playingMessageId === message.id;
        const isAutoplayBlocked = autoplayBlockedMessageId === message.id;

        if (isOwner) {
          return (
            <div key={message.id} className="space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <span className="font-medium">You</span>
                {message.languageCode && (
                  <span className="text-[10px] text-[var(--text-subtle)]">
                    · {message.languageCode}
                  </span>
                )}
                {message.source === 'speech' && (
                  <span className="text-[10px] text-[var(--text-subtle)]">· Voice</span>
                )}
              </div>
              <p className="text-[13px] leading-relaxed text-[var(--text-primary)]">
                {message.text}
              </p>
            </div>
          );
        }

        return (
          <div
            key={message.id}
            className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-3"
          >
            <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
              <span className="font-medium">Fleet AI Advisor</span>
              <span className="text-[10px] text-[var(--text-subtle)]">
                {formatTime(message.timestampIso)}
              </span>
            </div>

            <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-[var(--text-primary)]">
              {message.text}
            </p>

            {message.comparison && (
              <OptimizationComparisonCard comparison={message.comparison} />
            )}

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              {message.groundingSummary ? (
                <span className="text-[10px] text-[var(--text-subtle)]">
                  {message.groundingSummary}
                </span>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                {message.ttsStatus === 'loading' && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    Synthesizing…
                  </span>
                )}

                {message.audio && message.ttsStatus === 'ready' && (
                  <button
                    type="button"
                    onClick={() => onReplayMessage(message)}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-medium transition-colors',
                      isAutoplayBlocked
                        ? 'border-[#087F7C] bg-[#087F7C] text-white hover:bg-[#066866]'
                        : 'border-[var(--border-default)] bg-white text-[var(--text-secondary)] hover:text-[#087F7C]',
                    )}
                  >
                    {isPlayingThis ? (
                      <>
                        <Pause className="h-2.5 w-2.5" aria-hidden="true" />
                        Pause
                      </>
                    ) : isAutoplayBlocked ? (
                      <>
                        <Play className="h-2.5 w-2.5" aria-hidden="true" />
                        Play Response
                      </>
                    ) : (
                      <>
                        <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
                        Replay
                      </>
                    )}
                  </button>
                )}

                {message.ttsStatus === 'failed' && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-[var(--color-amber-800)]">
                    <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                    {message.ttsError || 'Audio unavailable'}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })}

      {/* Integrated planning proposal card appearing naturally inside conversation flow */}
      {pendingProposal && (
        <VoiceProposalCard
          proposal={pendingProposal}
          isBusy={isBusy}
          onConfirm={onConfirmProposal}
          onReject={onRejectProposal}
          onDismiss={onDismissProposal}
        />
      )}

      <div ref={endRef} />
    </div>
  );
}
