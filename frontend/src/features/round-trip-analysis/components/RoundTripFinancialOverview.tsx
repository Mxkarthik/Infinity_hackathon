import { Gauge, Percent, TrendingUp, Truck } from 'lucide-react';
import { Card } from '@/components/ui';
import type { RoundTripFinancialSummary } from '@/types/returnJourney.types';
import { formatCurrencyInr, formatWeightTonnes, PLACEHOLDER_VALUE } from '@/utils';

export interface RoundTripFinancialOverviewProps {
  summary: RoundTripFinancialSummary;
  truckCapacityKg: number;
}

export function RoundTripFinancialOverview({
  summary,
  truckCapacityKg,
}: RoundTripFinancialOverviewProps) {
  const matchPct =
    summary.probabilityUsed !== null
      ? `${Math.round(summary.probabilityUsed * 100)}%`
      : PLACEHOLDER_VALUE;
  const emptyPct =
    summary.emptyReturnProbability !== null
      ? `${Math.round(summary.emptyReturnProbability * 100)}%`
      : PLACEHOLDER_VALUE;
  const expectedContrib =
    summary.expectedRoundTripContributionInr !== null
      ? formatCurrencyInr(summary.expectedRoundTripContributionInr)
      : PLACEHOLDER_VALUE;

  const cards = [
    {
      label: 'Illustrative return-load likelihood',
      value: matchPct,
      hint: summary.returnFreightId
        ? `For ${summary.returnFreightId} (unbooked)`
        : 'Empty return selected',
      icon: Percent,
      tone: 'bg-[var(--color-teal-50)] text-[var(--color-teal-700)]',
    },
    {
      label: 'Empty-return probability',
      value: emptyPct,
      hint:
        summary.expectedEmptyReturnDistanceKm !== null
          ? `Exp. empty: ${summary.expectedEmptyReturnDistanceKm} km`
          : 'Unassigned',
      icon: Truck,
      tone: 'bg-[var(--color-orange-50)] text-[var(--color-orange-700)]',
    },
    {
      label: 'Expected round-trip contribution',
      value: expectedContrib,
      hint:
        summary.expectedRoundTripMarginPercent !== null
          ? `${summary.expectedRoundTripMarginPercent.toFixed(2)}% of exp. revenue`
          : 'Not guaranteed profit',
      icon: TrendingUp,
      tone: 'bg-[var(--color-emerald-50)] text-[var(--color-emerald-700)]',
    },
    {
      label: 'Available return payload capacity',
      value: formatWeightTonnes(truckCapacityKg),
      hint: 'Full capacity after unloading',
      icon: Gauge,
      tone: 'bg-[var(--surface-muted)] text-[var(--color-navy-900)]',
    },
  ] as const;

  return (
    <section
      aria-label="Round-trip key performance indicators"
      className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 xl:grid-cols-4"
    >
      {cards.map(({ label, value, hint, icon: Icon, tone }, idx) => (
        <Card
          key={label}
          variant={idx === 2 ? 'hero' : 'default'}
          className="v27-interactive-card flex min-w-0 items-center gap-3 overflow-hidden px-4 py-3"
        >
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] ring-1 ring-inset ring-black/6 ${tone}`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[10px] font-medium text-[var(--text-muted)]">
              {label}
            </p>
            <p className="font-display mt-0.5 text-xl font-bold text-[var(--text-primary)]">
              {value}
            </p>
            <p className="truncate text-[10px] text-[var(--text-subtle)]">{hint}</p>
          </div>
        </Card>
      ))}
    </section>
  );
}
