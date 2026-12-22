import { AlertCircle, Clock, Truck } from 'lucide-react';
import { Badge } from '@/components/ui';
import type { SimulatedStrategy } from '@/types/optimization.types';
import { cn, formatCurrencyInr } from '@/utils';

export interface AlternativeStrategyCardProps {
  strategy: SimulatedStrategy;
  isInspected: boolean;
  onInspect: (strategyId: string) => void;
}

export function AlternativeStrategyCard({
  strategy,
  isInspected,
  onInspect,
}: AlternativeStrategyCardProps) {
  const isInfeasible = strategy.feasibilityStatus === 'infeasible';

  return (
    <button
      type="button"
      onClick={() => onInspect(strategy.strategyId)}
      aria-pressed={isInspected}
      className={cn(
        'w-full rounded-[var(--radius-lg)] border border-l-[3px] bg-[var(--surface-card)] p-3 text-left text-xs transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-teal-700)]',
        isInfeasible
          ? 'border-l-red-500'
          : 'border-l-[var(--color-teal-600)]',
        isInspected
          ? 'border-[var(--color-teal-700)] bg-[var(--color-teal-50)]/50 ring-1 ring-[var(--color-teal-700)]/20'
          : 'border-[var(--border-default)] hover:bg-[var(--surface-subtle)]',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="font-semibold text-[var(--text-primary)]">
          {strategy.label}
        </span>
        <Badge
          variant={isInfeasible ? 'neutral' : 'brand'}
          className={cn(
            'px-2 py-0 text-[10px]',
            isInfeasible && 'border-red-200 bg-red-50 text-red-700',
          )}
        >
          {isInfeasible ? 'Infeasible' : 'Feasible alt.'}
        </Badge>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[var(--text-secondary)]">
        <span className="inline-flex items-center gap-1 font-mono">
          <Truck className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
          {strategy.vehicleId} ({strategy.ownershipType})
        </span>
        <span>{strategy.distanceKm} km</span>
        <span className="inline-flex items-center gap-0.5">
          <Clock className="h-3 w-3" aria-hidden="true" />
          {strategy.travelDurationMinutes} min
        </span>
      </div>

      <div className="mt-2 flex items-center justify-between text-[11px]">
        <span className="text-[var(--text-muted)]">
          Cost:{' '}
          <strong className="text-[var(--text-primary)]">
            {formatCurrencyInr(strategy.modeledExpenditureInr)}
          </strong>
        </span>
        <span className="text-[var(--text-muted)]">
          Contribution:{' '}
          <strong className="text-[var(--color-emerald-700)]">
            {formatCurrencyInr(strategy.estimatedContributionInr)}
          </strong>
        </span>
      </div>

      {isInfeasible && strategy.constraintViolations[0] ? (
        <p className="mt-1.5 flex items-start gap-1 text-[10px] text-red-700">
          <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          {strategy.constraintViolations[0].message}
        </p>
      ) : (
        <p className="mt-1 text-[10px] text-[var(--text-subtle)]">
          Click to inspect financial details (does not auto-approve).
        </p>
      )}
    </button>
  );
}
