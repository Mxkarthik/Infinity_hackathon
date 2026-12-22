import { RotateCcw, Sliders } from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import type { RoundTripFinancialSummary } from '@/types/returnJourney.types';
import { formatCurrencyInr, PLACEHOLDER_VALUE } from '@/utils';

export interface ProbabilitySensitivityProps {
  currentProbability: number | null;
  isOverrideActive: boolean;
  summary: RoundTripFinancialSummary;
  onChangeProbability: (probability: number) => void;
  onResetBaseline: () => void;
}

export function ProbabilitySensitivity({
  currentProbability,
  isOverrideActive,
  summary,
  onChangeProbability,
  onResetBaseline,
}: ProbabilitySensitivityProps) {
  const sliderPct =
    currentProbability !== null ? Math.round(currentProbability * 100) : 50;

  return (
    <Card className="space-y-3 p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-[var(--color-teal-700)]" aria-hidden="true" />
          <h3 className="text-xs font-semibold text-[var(--text-primary)]">
            What-if return-load probability sensitivity
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={isOverrideActive ? 'brand' : 'warning'}>
            {isOverrideActive ? 'Owner what-if assumption' : 'Historical synthetic baseline'}
          </Badge>
          {isOverrideActive ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-[10px]"
              onClick={onResetBaseline}
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset baseline
            </Button>
          ) : null}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <label htmlFor="return-prob-slider" className="text-[var(--text-secondary)]">
            Illustrative probability of securing return load
          </label>
          <span className="font-mono text-sm font-bold text-[var(--color-teal-700)]">
            {currentProbability !== null ? `${sliderPct}%` : 'Unset'}
          </span>
        </div>
        <input
          id="return-prob-slider"
          type="range"
          min={0}
          max={100}
          step={1}
          value={sliderPct}
          onChange={(e) => onChangeProbability(Number(e.target.value) / 100)}
          className="h-2 w-full cursor-pointer accent-[var(--color-teal-700)]"
        />
        <div className="flex justify-between text-[10px] text-[var(--text-subtle)]">
          <span>0% (Empty return)</span>
          <span>50%</span>
          <span>100% (Loaded return)</span>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-3">
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2">
          <dt className="text-[10px] text-[var(--text-muted)]">Expected return revenue</dt>
          <dd className="font-bold text-[var(--text-primary)]">
            {summary.expectedReturnRevenueInr !== null
              ? formatCurrencyInr(summary.expectedReturnRevenueInr)
              : PLACEHOLDER_VALUE}
          </dd>
        </div>
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2">
          <dt className="text-[10px] text-[var(--text-muted)]">Expected total revenue</dt>
          <dd className="font-bold text-[var(--text-primary)]">
            {summary.expectedTotalRevenueInr !== null
              ? formatCurrencyInr(summary.expectedTotalRevenueInr)
              : PLACEHOLDER_VALUE}
          </dd>
        </div>
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2">
          <dt className="text-[10px] text-[var(--text-muted)]">Expected contribution</dt>
          <dd className="font-bold text-[var(--color-emerald-700)]">
            {summary.expectedRoundTripContributionInr !== null
              ? formatCurrencyInr(summary.expectedRoundTripContributionInr)
              : PLACEHOLDER_VALUE}
          </dd>
        </div>
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2">
          <dt className="text-[10px] text-[var(--text-muted)]">Expected return util.</dt>
          <dd className="font-bold text-[var(--text-primary)]">
            {summary.expectedReturnUtilizationPercent !== null
              ? `${summary.expectedReturnUtilizationPercent}%`
              : PLACEHOLDER_VALUE}
          </dd>
        </div>
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2">
          <dt className="text-[10px] text-[var(--text-muted)]">Empty-return prob.</dt>
          <dd className="font-bold text-[var(--color-orange-700)]">
            {summary.emptyReturnProbability !== null
              ? `${Math.round(summary.emptyReturnProbability * 100)}%`
              : PLACEHOLDER_VALUE}
          </dd>
        </div>
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2">
          <dt className="text-[10px] text-[var(--text-muted)]">Exp. empty distance</dt>
          <dd className="font-bold text-[var(--text-primary)]">
            {summary.expectedEmptyReturnDistanceKm !== null
              ? `${summary.expectedEmptyReturnDistanceKm} km`
              : PLACEHOLDER_VALUE}
          </dd>
        </div>
      </dl>

      <p className="text-[10px] text-[var(--text-muted)]">
        Statistical expectation across comparable journeys (not the actual empty distance
        for a single specific truck). Baseline synthetic match rate is preserved when you
        reset.
      </p>
    </Card>
  );
}
