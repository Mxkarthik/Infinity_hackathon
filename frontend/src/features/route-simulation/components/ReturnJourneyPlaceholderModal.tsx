import { Repeat2, X } from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import { PLACEHOLDER_VALUE } from '@/utils';

export interface ReturnJourneyPlaceholderProps {
  onOpenModal: () => void;
}

const RESERVED_SLOTS = [
  'Return-load opportunities',
  'Historical return-load match rate',
  'Expected return cargo',
  'Empty-return exposure',
  'Round-trip expenditure',
  'Expected round-trip contribution',
] as const;

export function ReturnJourneySection({ onOpenModal }: ReturnJourneyPlaceholderProps) {
  return (
    <Card className="overflow-hidden text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
        <div className="flex items-center gap-2">
          <Repeat2 className="h-4 w-4 text-[var(--color-teal-700)]" aria-hidden="true" />
          <div>
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">
              Return Journey Intelligence
            </h3>
            <p className="text-[10px] text-[var(--text-muted)]">
              Reserved for Phase 05 — no unsupported probabilities or match rates shown
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="neutral">Phase 05 pending</Badge>
          <Button variant="outline" size="sm" onClick={onOpenModal}>
            Evaluate Return Journey
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 p-4 md:grid-cols-3 lg:grid-cols-6">
        {RESERVED_SLOTS.map((label) => (
          <div
            key={label}
            className="rounded-[var(--radius-md)] border border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2.5"
          >
            <p className="text-sm font-semibold text-[var(--text-subtle)]">
              {PLACEHOLDER_VALUE}
            </p>
            <p className="mt-0.5 text-[10px] leading-snug text-[var(--text-muted)]">
              {label}
            </p>
          </div>
        ))}
      </div>
    </Card>
  );
}

export function ReturnJourneyModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Return Journey Intelligence Phase 05 placeholder"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-navy-950)]/40 p-4 backdrop-blur-[1px]"
    >
      <div className="w-full max-w-lg rounded-[var(--radius-xl)] border border-[var(--border-default)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-elevated)]">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-teal-50)] text-[var(--color-teal-700)]">
              <Repeat2 className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Return Journey Intelligence
              </h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                Scheduled for Phase 05 implementation
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-[var(--radius-sm)] p-1 text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
          Phase 05 will evaluate return-load opportunities, historical match rates,
          empty-return exposure, and round-trip contribution before enabling final truck
          and driver assignment. No synthetic probabilities are calculated in Phase 04.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2 text-[11px]">
          {RESERVED_SLOTS.map((slot) => (
            <div
              key={slot}
              className="rounded-[var(--radius-md)] border border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 text-[var(--text-muted)]"
            >
              {slot}: <strong>{PLACEHOLDER_VALUE}</strong>
            </div>
          ))}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <Button variant="primary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
