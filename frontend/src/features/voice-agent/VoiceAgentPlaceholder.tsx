import { MicOff } from 'lucide-react';
import { Badge, Card } from '@/components/ui';

/**
 * Compact structural placeholder for the future voice-enabled AI replanning agent.
 * Inactive during Phase 01.
 */
export function VoiceAgentPlaceholder() {
  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <MicOff className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Voice update (replanning)
          </h2>
        </div>
        <Badge variant="warning">Upcoming</Badge>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 p-5">
        <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] p-4">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            AI advisor transcript slot
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
            Confirmed operational updates from the voice-enabled agent and resulting
            replanning prompts will appear here in a later phase.
          </p>
        </div>

        <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-muted)]/60 px-3 py-2 text-[11px] text-[var(--text-muted)]">
          <span>Voice input status</span>
          <span className="font-medium text-[var(--text-secondary)]">Disabled · Phase 01</span>
        </div>
      </div>
    </Card>
  );
}
