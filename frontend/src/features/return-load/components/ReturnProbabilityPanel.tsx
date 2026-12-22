import { Info, Scale } from 'lucide-react';
import { Badge, Card } from '@/components/ui';
import type {
  ReturnLoadAssessmentResult,
  RoundTripFinancialSummary,
} from '@/types/returnJourney.types';

export interface ReturnProbabilityPanelProps {
  assessment: ReturnLoadAssessmentResult | null;
  financials: RoundTripFinancialSummary | null;
}

export function ReturnProbabilityPanel({
  assessment,
  financials,
}: ReturnProbabilityPanelProps) {
  const matchPct =
    assessment?.matchRateProbability !== null &&
    assessment?.matchRateProbability !== undefined
      ? Math.round(assessment.matchRateProbability * 100)
      : null;
  const emptyPct =
    assessment?.emptyReturnProbability !== null &&
    assessment?.emptyReturnProbability !== undefined
      ? Math.round(assessment.emptyReturnProbability * 100)
      : null;

  const breakEvenPct =
    financials?.breakEvenProbability !== null &&
    financials?.breakEvenProbability !== undefined
      ? (financials.breakEvenProbability * 100).toFixed(2)
      : null;

  return (
    <Card className="space-y-3 p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Scale className="h-4 w-4 text-[var(--color-teal-700)]" aria-hidden="true" />
          <h3 className="text-xs font-semibold text-[var(--text-primary)]">
            Return-load likelihood &amp; break-even
          </h3>
        </div>
        <Badge
          variant={
            assessment?.probabilitySource === 'what_if_override'
              ? 'brand'
              : assessment?.probabilitySource === 'synthetic_historical'
                ? 'warning'
                : 'neutral'
          }
        >
          {assessment?.probabilitySource === 'what_if_override'
            ? 'What-if assumption'
            : assessment?.probabilitySource === 'synthetic_historical'
              ? 'Synthetic historical'
              : 'Insufficient data'}
        </Badge>
      </div>

      {assessment?.status === 'assessed' && matchPct !== null && emptyPct !== null ? (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-[var(--radius-md)] border border-[var(--color-teal-100)] bg-[var(--color-teal-50)] p-2.5">
              <p className="text-[10px] text-[var(--text-muted)]">
                Illustrative return-load likelihood
              </p>
              <p className="text-xl font-bold text-[var(--color-teal-700)]">
                {matchPct}%
              </p>
              {assessment.sampleSize !== null ? (
                <p className="text-[10px] text-[var(--text-secondary)]">
                  {assessment.matchedJourneys} / {assessment.sampleSize} synthetic journeys
                </p>
              ) : null}
            </div>
            <div className="rounded-[var(--radius-md)] border border-[var(--color-orange-200)] bg-[var(--color-orange-50)] p-2.5">
              <p className="text-[10px] text-[var(--text-muted)]">
                Empty-return probability
              </p>
              <p className="text-xl font-bold text-[var(--color-orange-700)]">
                {emptyPct}%
              </p>
              {assessment.sampleSize !== null ? (
                <p className="text-[10px] text-[var(--text-secondary)]">
                  {assessment.emptyJourneys} / {assessment.sampleSize} empty journeys
                </p>
              ) : null}
            </div>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--color-orange-100)]">
            <div
              className="h-full bg-[var(--color-teal-600)]"
              style={{ width: `${matchPct}%` }}
            />
          </div>
        </div>
      ) : (
        <p className="rounded-[var(--radius-md)] border border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] p-3 text-[11px] text-[var(--text-muted)]">
          Insufficient historical data for this return freight scenario. No probability
          is assumed — use the sensitivity slider to test an owner what-if assumption.
        </p>
      )}

      {/* Break-even probability */}
      <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-[var(--text-secondary)]">
            Incremental return break-even probability
          </span>
          <span className="font-bold text-[var(--text-primary)]">
            {financials?.breakEvenStatus === 'achievable' && breakEvenPct
              ? `${breakEvenPct}%`
              : financials?.breakEvenStatus === 'above_100_percent'
                ? '> 100% (unprofitable)'
                : 'N/A'}
          </span>
        </div>
        <p className="mt-1 text-[10px] text-[var(--text-muted)]">
          Compares return revenue against return expenditure only (not the complete round
          trip or mandatory repositioning back to the origin yard).
        </p>
      </div>

      <p className="flex items-start gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-amber-200)] bg-[var(--color-amber-100)]/65 px-2.5 py-1.5 text-[10px] font-medium text-[var(--color-amber-800)]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {assessment?.disclaimer ??
          'Synthetic historical match rate used for demonstration. Not a calibrated ML prediction or a guarantee of booking.'}
      </p>
    </Card>
  );
}
