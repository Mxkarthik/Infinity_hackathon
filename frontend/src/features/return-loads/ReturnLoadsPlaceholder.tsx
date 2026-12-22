import { Repeat2 } from 'lucide-react';
import { Badge } from '@/components/ui';

/**
 * Compact placeholder strip embedded in the financial summary panel.
 */
export function ReturnLoadsPlaceholderStrip() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] bg-[var(--surface-muted)] text-[var(--text-muted)]">
        <Repeat2 className="h-4 w-4" aria-hidden="true" />
      </div>
      <div className="leading-tight">
        <p className="text-xs font-semibold text-[var(--text-primary)]">
          Return-load analysis
        </p>
        <p className="text-[11px] text-[var(--text-muted)]">
          Historical match metrics unavailable in Phase 01
        </p>
      </div>
      <Badge variant="neutral">Phase 02</Badge>
    </div>
  );
}
