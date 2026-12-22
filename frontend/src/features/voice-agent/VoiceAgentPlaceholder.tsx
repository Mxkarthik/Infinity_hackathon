import { Phone } from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import { useVoiceStore } from '@/stores/voice.store';

/**
 * Compact dashboard summary card linked to the global Sarvam AI Advisor drawer.
 */
export function VoiceAgentPlaceholder() {
  const openDrawer = useVoiceStore((s) => s.openDrawer);
  const backendStatus = useVoiceStore((s) => s.backendStatus);
  const messageCount = useVoiceStore((s) => s.messages.length);

  const badgeVariant =
    backendStatus === 'connected'
      ? 'positive'
      : backendStatus === 'degraded' || backendStatus === 'checking'
        ? 'warning'
        : 'neutral';

  const badgeLabel =
    backendStatus === 'connected'
      ? 'Sarvam Ready'
      : backendStatus === 'degraded'
        ? 'Partial Config'
        : backendStatus === 'checking'
          ? 'Checking'
          : 'Offline';

  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <Phone className="h-4 w-4 text-[var(--color-teal-700)]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Voice update (replanning)
          </h2>
        </div>
        <Badge variant={badgeVariant}>{badgeLabel}</Badge>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 p-5">
        <div className="rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--surface-subtle)] p-4">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Fleet AI Advisor · Powered by Sarvam AI
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
            Ask about routes, costs, and return loads, or request constraint updates
            (like delivery allowance or diesel price) with explicit owner confirmation
            and instant recalculation.
          </p>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-[var(--text-muted)]">
            {messageCount > 0 ? `${messageCount} transcript messages` : 'No active session'}
          </span>
          <Button variant="primary" size="sm" onClick={openDrawer}>
            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
            Open AI Advisor
          </Button>
        </div>
      </div>
    </Card>
  );
}
