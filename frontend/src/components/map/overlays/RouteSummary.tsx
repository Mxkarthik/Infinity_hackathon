import { cn, formatCurrencyInr } from '@/utils';
import type { MapTheme, RouteSummaryOverlayData } from '../map.types';

export interface RouteSummaryProps {
  summary: RouteSummaryOverlayData;
  mapTheme: MapTheme;
}

/**
 * Compact route summary overlay placed safely on the map during route simulation
 * or before-and-after comparison. Displays only actual evaluator values.
 */
export function RouteSummary({ summary, mapTheme }: RouteSummaryProps) {
  const isDark = mapTheme === 'dark';

  return (
    <div
      aria-label="Active route summary"
      className={cn(
        'absolute right-3 bottom-9 z-10 max-w-[270px] rounded-[12px] border px-3 py-2.5 text-[11px] shadow-[var(--shadow-elevated)] backdrop-blur-xs',
        isDark
          ? 'border-slate-700/80 bg-[#0f1f30]/94 text-slate-100'
          : 'border-[var(--border-default)] bg-white/95 text-[var(--text-primary)]',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-semibold">{summary.strategyLabel}</span>
        <span
          className={cn(
            'shrink-0 text-[10px] font-medium',
            isDark ? 'text-[#2dd4bf]' : 'text-[#0d9488]',
          )}
        >
          {summary.distanceKm} km · {summary.durationMinutes} min
        </span>
      </div>

      <div className="mt-1.5 flex items-center justify-between gap-3 text-[11px]">
        <div>
          <span className={cn('block text-[9px]', isDark ? 'text-slate-400' : 'text-[var(--text-muted)]')}>
            Expenditure
          </span>
          <span className="font-bold">{formatCurrencyInr(summary.expenditureInr)}</span>
        </div>
        {summary.contributionInr !== null && summary.contributionInr !== undefined && (
          <div className="text-right">
            <span className={cn('block text-[9px]', isDark ? 'text-slate-400' : 'text-[var(--text-muted)]')}>
              Contribution
            </span>
            <span className="font-bold text-[#059669]">
              {formatCurrencyInr(summary.contributionInr)}
            </span>
          </div>
        )}
      </div>

      {summary.comparison && (
        <div
          className={cn(
            'mt-1.5 border-t pt-1.5 text-[10px]',
            isDark ? 'border-slate-700/80 text-slate-300' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]',
          )}
        >
          vs {summary.comparison.previousLabel ?? 'previous'}:{' '}
          {summary.comparison.costDeltaInr > 0
            ? `+${formatCurrencyInr(summary.comparison.costDeltaInr)}`
            : summary.comparison.costDeltaInr < 0
              ? `−${formatCurrencyInr(Math.abs(summary.comparison.costDeltaInr))}`
              : '₹0'}
          {' · '}
          {summary.comparison.durationDeltaMinutes < 0
            ? `−${Math.abs(summary.comparison.durationDeltaMinutes)} min`
            : summary.comparison.durationDeltaMinutes > 0
              ? `+${summary.comparison.durationDeltaMinutes} min`
              : '0 min'}
        </div>
      )}

      <p className={cn('mt-1 text-[9px]', isDark ? 'text-slate-400' : 'text-[var(--text-subtle)]')}>
        {summary.provenanceLabel}
      </p>
    </div>
  );
}
