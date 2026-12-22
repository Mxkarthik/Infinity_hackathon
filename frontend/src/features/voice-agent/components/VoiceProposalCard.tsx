import { ArrowRight, Info } from 'lucide-react';
import { Badge } from '@/components/ui';
import type { VoiceProposalPreview } from '../types/voice.types';

export interface VoiceProposalCardProps {
  proposal: VoiceProposalPreview;
}

/**
 * Read-only preview card for future Phase 06C structured voice planning updates.
 * Phase 06B never applies or confirms mutations through this component.
 */
export function VoiceProposalCard({ proposal }: VoiceProposalCardProps) {
  return (
    <div className="mx-4 mb-3 rounded-[var(--radius-lg)] border border-[var(--color-amber-200)] bg-[var(--color-amber-100)]/40 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-[var(--text-primary)]">
          Proposed Planning Update
        </p>
        <Badge variant="warning">Pending Phase 06C</Badge>
      </div>

      {proposal.changes.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {proposal.changes.map((change) => (
            <li
              key={change.frontendField}
              className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-[11px]"
            >
              <span className="font-medium text-[var(--text-secondary)]">
                {change.label}
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-[var(--text-primary)]">
                <span className="text-[var(--text-muted)]">
                  {String(change.previousValue ?? '—')}
                </span>
                <ArrowRight className="h-3 w-3 text-[var(--text-subtle)]" aria-hidden="true" />
                <span className="font-semibold text-[var(--color-teal-700)]">
                  {String(change.proposedValue ?? '—')} {change.unit}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}

      {proposal.rejectedFields.length > 0 && (
        <div className="mt-2 text-[10px] text-red-700">
          Ignored unsupported fields:{' '}
          {proposal.rejectedFields.map((r) => r.field).join(', ')}
        </div>
      )}

      <p className="mt-2 flex items-start gap-1.5 text-[10px] text-[var(--color-amber-800)]">
        <Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
        <span>
          Read-only preview. No planning state or dispatch assignment has been modified.
        </span>
      </p>
    </div>
  );
}
