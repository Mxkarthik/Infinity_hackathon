import { CheckCircle2, Info, Truck } from 'lucide-react';
import { Badge, Card } from '@/components/ui';
import type { SimulatedStrategy } from '@/types/optimization.types';
import { cn, formatCurrencyInr } from '@/utils';

export interface RecommendedStrategyCardProps {
  strategy: SimulatedStrategy;
  isInspected: boolean;
  isOutdated: boolean;
  onInspect: (strategyId: string) => void;
}

export function RecommendedStrategyCard({
  strategy,
  isInspected,
  isOutdated,
  onInspect,
}: RecommendedStrategyCardProps) {
  return (
    <Card
      variant="hero"
      className={cn(
        'v27-interactive-card border-l-4 border-l-[#006452] p-3.5 text-xs',
        isInspected && 'ring-1 ring-[#006452]/35',
        isOutdated && 'opacity-65',
      )}
    >
      <button
        type="button"
        onClick={() => onInspect(strategy.strategyId)}
        className="w-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-teal-700)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <CheckCircle2
              className="h-4 w-4 text-[#006452]"
              aria-hidden="true"
            />
            <span className="font-display font-bold text-[var(--text-primary)]">
              {strategy.label}
            </span>
          </div>
          <Badge variant="positive" className="px-2 py-0 text-[10px]">
            {isOutdated ? 'Stale' : 'Recommended'}
          </Badge>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1 font-mono font-semibold">
            <Truck className="h-3.5 w-3.5 text-[#006452]" aria-hidden="true" />
            {strategy.vehicleId}
          </span>
          <span className="capitalize">({strategy.ownershipType})</span>
          <span>• {strategy.distanceKm} km</span>
          <span>• {strategy.travelDurationMinutes} min</span>
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-[var(--radius-md)] border border-[#b6dccb]/60 bg-white/75 p-2.5">
          <div>
            <p className="text-[10px] text-[var(--text-muted)]">Expenditure</p>
            <p className="font-display text-sm font-bold text-[var(--text-primary)]">
              {formatCurrencyInr(strategy.modeledExpenditureInr)}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-[var(--text-muted)]">Contribution</p>
            <p className="font-display text-sm font-bold text-[var(--color-emerald-700)]">
              {formatCurrencyInr(strategy.estimatedContributionInr)}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-[var(--text-muted)]">Slack</p>
            <p className="font-display text-sm font-bold text-[#006452]">
              {strategy.deliveryTimeSlackMinutes} min
            </p>
          </div>
        </div>
      </button>

      <p className="mt-2 flex items-start gap-1 text-[10px] text-[var(--text-muted)]">
        <Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
        {strategy.dataProvenance}
      </p>
    </Card>
  );
}
