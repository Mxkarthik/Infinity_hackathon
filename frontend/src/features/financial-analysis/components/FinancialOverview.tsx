import { Clock, Gauge, IndianRupee, Percent, TrendingUp } from 'lucide-react';
import { Card } from '@/components/ui';
import type { SimulatedStrategy } from '@/types/optimization.types';
import { formatCurrencyInr } from '@/utils';

export interface FinancialOverviewProps {
  strategy: SimulatedStrategy;
  isOutdated?: boolean;
}

export function FinancialOverview({
  strategy,
  isOutdated = false,
}: FinancialOverviewProps) {
  const cards = [
    {
      label: 'Modeled transportation expenditure',
      value: formatCurrencyInr(strategy.modeledExpenditureInr),
      hint: `${formatCurrencyInr(strategy.costPerTonneInr)} / tonne`,
      icon: IndianRupee,
      tone: 'bg-[var(--color-orange-50)] text-[var(--color-orange-700)]',
    },
    {
      label: 'Estimated trip contribution',
      value: formatCurrencyInr(strategy.estimatedContributionInr),
      hint: `Revenue ${formatCurrencyInr(strategy.freightRevenueInr)}`,
      icon: TrendingUp,
      tone: 'bg-[var(--color-emerald-50)] text-[var(--color-emerald-700)]',
    },
    {
      label: 'Contribution margin',
      value: `${strategy.contributionMarginPercent.toFixed(2)}%`,
      hint: 'Confirmed cargo only',
      icon: Percent,
      tone: 'bg-[var(--color-teal-50)] text-[var(--color-teal-700)]',
    },
    {
      label: 'Confirmed capacity utilization',
      value: `${strategy.capacityUtilizationPercent}%`,
      hint: `${strategy.deliveryTimeSlackMinutes} min slack`,
      icon: strategy.deliveryTimeSlackMinutes < 0 ? Clock : Gauge,
      tone:
        strategy.deliveryTimeSlackMinutes < 0
          ? 'bg-red-50 text-red-700'
          : 'bg-[var(--surface-muted)] text-[var(--color-navy-900)]',
    },
  ] as const;

  return (
    <section
      aria-label="Simulation financial key performance indicators"
      className={
        isOutdated
          ? 'grid grid-cols-1 gap-2.5 opacity-65 sm:grid-cols-2 sm:gap-3 xl:grid-cols-4'
          : 'grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 xl:grid-cols-4'
      }
    >
      {cards.map(({ label, value, hint, icon: Icon, tone }, idx) => (
        <Card
          key={label}
          variant={idx === 1 ? 'hero' : 'default'}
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
