import { ArrowRight } from 'lucide-react';
import { Badge, Card } from '@/components/ui';
import type { SimulationResponse } from '@/types/optimization.types';
import { formatCurrencyInr } from '@/utils';

export interface FinancialComparisonProps {
  previous: SimulationResponse;
  revised: SimulationResponse;
}

export function FinancialComparison(props: FinancialComparisonProps | {
  result: SimulationResponse;
  candidates: SimulationResponse['alternatives'];
  selectedId: string;
}) {
  if ('result' in props) {
    const rows = props.result.financialComparison;
    if (!props.candidates.length || !rows?.length) return null;
    return <Card className="space-y-2 p-4 text-xs">
      <h3 className="font-semibold">Additional cost versus recommendation</h3>
      {rows.map(row => {
        const candidate = props.candidates.find(item => item.strategyId === row.strategyId);
        return candidate && <p key={row.strategyId} className={row.strategyId === props.selectedId ? 'font-bold' : ''}>
          {candidate.label} · {formatCurrencyInr(row.additionalCostInr)}
        </p>;
      })}
    </Card>;
  }
  return <RevisionComparison {...props} />;
}

function RevisionComparison({
  previous,
  revised,
}: FinancialComparisonProps) {
  const prevRec = previous.recommendedStrategy;
  const revRec = revised.recommendedStrategy;

  if (!prevRec || !revRec) {
    return null;
  }

  const costDelta = revRec.modeledExpenditureInr - prevRec.modeledExpenditureInr;
  const contributionDelta =
    revRec.estimatedContributionInr - prevRec.estimatedContributionInr;
  const durationDelta = revRec.travelDurationMinutes - prevRec.travelDurationMinutes;
  const prevShort = prevRec.label.split(' — ')[0] ?? prevRec.strategyId;
  const revShort = revRec.label.split(' — ')[0] ?? revRec.strategyId;

  return (
    <Card className="p-4 text-xs">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold text-[var(--text-primary)]">
            Financial impact comparison
          </h3>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
            {prevShort}
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
            {revShort}
          </span>
        </div>
        <Badge variant={costDelta > 0 ? 'warning' : 'positive'}>
          {costDelta > 0
            ? `Additional expenditure +${formatCurrencyInr(costDelta)}`
            : costDelta < 0
              ? `Expenditure reduced ${formatCurrencyInr(Math.abs(costDelta))}`
              : 'Unchanged cost'}
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5">
          <p className="text-[10px] text-[var(--text-muted)]">Expenditure delta</p>
          <p
            className={
              costDelta > 0
                ? 'mt-0.5 text-sm font-bold text-[var(--color-orange-700)]'
                : 'mt-0.5 text-sm font-bold text-[var(--color-emerald-700)]'
            }
          >
            {costDelta > 0 ? '+' : ''}
            {formatCurrencyInr(costDelta)}
          </p>
          <p className="text-[10px] text-[var(--text-subtle)]">
            {costDelta > 0 ? 'Additional cost (not a saving)' : 'Lower modeled cost'}
          </p>
        </div>

        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5">
          <p className="text-[10px] text-[var(--text-muted)]">Contribution delta</p>
          <p
            className={
              contributionDelta < 0
                ? 'mt-0.5 text-sm font-bold text-[var(--color-orange-700)]'
                : 'mt-0.5 text-sm font-bold text-[var(--color-emerald-700)]'
            }
          >
            {contributionDelta > 0 ? '+' : ''}
            {formatCurrencyInr(contributionDelta)}
          </p>
          <p className="text-[10px] text-[var(--text-subtle)]">
            {contributionDelta < 0 ? 'Contribution reduced' : 'Contribution preserved/higher'}
          </p>
        </div>

        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5">
          <p className="text-[10px] text-[var(--text-muted)]">Travel duration delta</p>
          <p className="mt-0.5 text-sm font-bold text-[var(--text-primary)]">
            {durationDelta > 0 ? `+${durationDelta}` : durationDelta} min
          </p>
          <p className="text-[10px] text-[var(--text-subtle)]">
            {durationDelta < 0
              ? `Reduced by ${Math.abs(durationDelta)} min`
              : durationDelta > 0
                ? `Increased by ${durationDelta} min`
                : 'Unchanged'}
          </p>
        </div>
      </div>
    </Card>
  );
}
