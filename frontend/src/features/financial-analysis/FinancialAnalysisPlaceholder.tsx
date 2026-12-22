import { BarChart3, ArrowRight } from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import { ReturnLoadsPlaceholderStrip } from '@/features/return-loads';
import { PLACEHOLDER_VALUE } from '@/utils';

const summaryMetricSlots = [
  { label: 'Incremental cost' },
  { label: 'Trip contribution' },
  { label: 'Estimated duration' },
] as const;

/**
 * Financial analysis & strategy comparison placeholder panel.
 * Displays empty structural slots only — no calculated figures or recommendations.
 */
export function FinancialAnalysisPlaceholder() {
  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[var(--color-teal-700)]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Financial analysis &amp; plan comparison
          </h2>
        </div>
        <Badge variant="neutral">Recharts · Phase 02</Badge>
      </div>

      <div className="flex flex-1 flex-col gap-4 p-5">
        {/* Top outcome metric placeholders */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {summaryMetricSlots.map(({ label }) => (
            <div
              key={label}
              className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-3"
            >
              <p className="text-lg font-semibold text-[var(--text-subtle)]">
                {PLACEHOLDER_VALUE}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">{label}</p>
            </div>
          ))}
        </div>

        {/* Previous vs Revised comparison slots */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3.5 py-3">
            <p className="text-[11px] font-medium text-[var(--text-muted)]">
              Previous strategy
            </p>
            <p className="mt-1 text-xs text-[var(--text-subtle)]">
              Awaiting baseline record
            </p>
          </div>
          <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--color-emerald-200)] bg-[var(--color-emerald-50)]/60 px-3.5 py-3">
            <p className="text-[11px] font-medium text-[var(--color-emerald-700)]">
              Revised strategy
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Awaiting optimization output
            </p>
          </div>
          <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-3">
            <p className="text-[11px] font-medium text-[var(--text-muted)]">
              Cost delta
            </p>
            <p className="mt-1 text-sm font-semibold text-[var(--text-subtle)]">
              {PLACEHOLDER_VALUE}
            </p>
          </div>
        </div>

        {/* Bottom return-load opportunity strip & assignment CTA slot */}
        <div className="mt-auto flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-4 lg:flex-row lg:items-center lg:justify-between">
          <ReturnLoadsPlaceholderStrip />
          <Button variant="primary" size="sm" disabled className="shrink-0">
            Review assignment
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </Card>
  );
}
