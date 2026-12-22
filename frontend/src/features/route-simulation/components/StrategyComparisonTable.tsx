import { Badge, Card } from '@/components/ui';
import type { RejectedCandidate, SimulatedStrategy } from '@/types/optimization.types';
import { cn, formatCurrencyInr } from '@/utils';

export interface StrategyComparisonTableProps {
  strategies: readonly SimulatedStrategy[];
  recommendedStrategyId: string | null;
  inspectedStrategyId: string | null;
  rejectedCandidates: readonly RejectedCandidate[];
  onInspect: (strategyId: string) => void;
}

export function StrategyComparisonTable({
  strategies,
  recommendedStrategyId,
  inspectedStrategyId,
  rejectedCandidates,
  onInspect,
}: StrategyComparisonTableProps) {
  if (strategies.length === 0) {
    return null;
  }

  const rows: ReadonlyArray<{
    label: string;
    render: (s: SimulatedStrategy) => string;
  }> = [
    { label: 'Vehicle', render: (s) => s.vehicleId },
    {
      label: 'Vehicle ownership',
      render: (s) => (s.ownershipType === 'leased' ? 'Leased' : 'Spot'),
    },
    { label: 'Distance (fixture)', render: (s) => `${s.distanceKm} km` },
    { label: 'Travel duration', render: (s) => `${s.travelDurationMinutes} min` },
    {
      label: 'Modeled expenditure',
      render: (s) => formatCurrencyInr(s.modeledExpenditureInr),
    },
    {
      label: 'Estimated contribution',
      render: (s) => formatCurrencyInr(s.estimatedContributionInr),
    },
    {
      label: 'Contribution margin',
      render: (s) => `${s.contributionMarginPercent.toFixed(2)}%`,
    },
    {
      label: 'Capacity utilization',
      render: (s) => `${s.capacityUtilizationPercent}%`,
    },
    {
      label: 'Delivery-time slack',
      render: (s) => `${s.deliveryTimeSlackMinutes} min`,
    },
    {
      label: 'Status',
      render: (s) =>
        s.strategyId === recommendedStrategyId
          ? 'Recommended'
          : s.feasibilityStatus === 'feasible'
            ? 'Feasible'
            : 'Infeasible',
    },
  ];

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-[var(--border-subtle)] px-4 py-2.5">
        <h3 className="text-xs font-semibold text-[var(--text-primary)]">
          Strategy comparison matrix
        </h3>
        <p className="text-[11px] text-[var(--text-muted)]">
          Click any strategy column to inspect its cost breakdown without approving it
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[540px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--border-default)] bg-[var(--surface-subtle)]">
              <th className="px-4 py-2.5 text-[11px] font-semibold text-[var(--text-muted)]">
                Metric
              </th>
              {strategies.map((s) => {
                const isRec = s.strategyId === recommendedStrategyId;
                const isInsp = s.strategyId === inspectedStrategyId;
                const shortName = s.label.split(' — ')[0] ?? s.strategyId;
                return (
                  <th
                    key={s.strategyId}
                    className={cn(
                      'px-4 py-2.5 text-right',
                      isRec && 'bg-[var(--color-emerald-50)]/70',
                      isInsp && 'border-t-2 border-t-[var(--color-teal-700)]',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => onInspect(s.strategyId)}
                      className="inline-flex flex-col items-end gap-1 focus-visible:outline-2 focus-visible:outline-[var(--color-teal-700)]"
                    >
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {shortName}
                      </span>
                      {isRec ? (
                        <Badge variant="positive" className="px-1.5 py-0 text-[9px]">
                          Recommended
                        </Badge>
                      ) : s.feasibilityStatus === 'infeasible' ? (
                        <Badge
                          variant="neutral"
                          className="border-red-200 bg-red-50 px-1.5 py-0 text-[9px] text-red-700"
                        >
                          Infeasible
                        </Badge>
                      ) : (
                        <Badge variant="brand" className="px-1.5 py-0 text-[9px]">
                          Alternative
                        </Badge>
                      )}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {rows.map((row) => (
              <tr key={row.label}>
                <td className="px-4 py-2 text-[11px] font-medium text-[var(--text-secondary)]">
                  {row.label}
                </td>
                {strategies.map((s) => {
                  const isRec = s.strategyId === recommendedStrategyId;
                  return (
                    <td
                      key={`${row.label}-${s.strategyId}`}
                      className={cn(
                        'px-4 py-2 text-right text-[11px] font-semibold text-[var(--text-primary)]',
                        isRec && 'bg-[var(--color-emerald-50)]/40',
                        row.label === 'Status' &&
                          s.feasibilityStatus === 'infeasible' &&
                          'text-red-700',
                        row.label === 'Status' &&
                          isRec &&
                          'text-[var(--color-emerald-700)]',
                      )}
                    >
                      {row.render(s)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {rejectedCandidates.length > 0 ? (
        <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2.5 text-[11px]">
          <p className="font-semibold text-[var(--text-secondary)]">
            Constraint rejection notes
          </p>
          <ul className="mt-1 space-y-0.5 text-red-700">
            {rejectedCandidates.map((rej) => (
              <li key={rej.id}>
                • <strong>{rej.label.split(' — ')[0]}:</strong> {rej.reasons[0]}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Card>
  );
}
