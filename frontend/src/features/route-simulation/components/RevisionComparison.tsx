import { ArrowRight, GitCompare } from 'lucide-react';
import { Badge, Card } from '@/components/ui';
import type { SimulationRevision } from '@/types/optimization.types';
import { formatCurrencyInr } from '@/utils';

export interface RevisionComparisonProps {
  revision: SimulationRevision;
}

export function RevisionComparison({ revision }: RevisionComparisonProps) {
  const prevReq = revision.previousRequest;
  const revReq = revision.revisedRequest;
  const prevRec = revision.previousResponse?.recommendedStrategy ?? null;
  const revRec = revision.revisedResponse.recommendedStrategy;

  if (!prevReq || !prevRec || !revRec) {
    return null;
  }

  const prevAllowance = prevReq.constraints.hardConstraints.deliveryAllowanceMinutes;
  const revAllowance = revReq.constraints.hardConstraints.deliveryAllowanceMinutes;
  const prevShort = prevRec.label.split(' — ')[0] ?? prevRec.strategyId;
  const revShort = revRec.label.split(' — ')[0] ?? revRec.strategyId;

  const durationDelta = revRec.travelDurationMinutes - prevRec.travelDurationMinutes;
  const costDelta = revRec.modeledExpenditureInr - prevRec.modeledExpenditureInr;
  const contribDelta =
    revRec.estimatedContributionInr - prevRec.estimatedContributionInr;

  const rows = [
    {
      metric: 'Delivery allowance',
      prev: `${prevAllowance} min`,
      rev: `${revAllowance} min`,
    },
    { metric: 'Recommended strategy', prev: prevShort, rev: revShort },
    {
      metric: 'Travel duration',
      prev: `${prevRec.travelDurationMinutes} min`,
      rev: `${revRec.travelDurationMinutes} min`,
    },
    {
      metric: 'Modeled expenditure',
      prev: formatCurrencyInr(prevRec.modeledExpenditureInr),
      rev: formatCurrencyInr(revRec.modeledExpenditureInr),
    },
    {
      metric: 'Estimated contribution',
      prev: formatCurrencyInr(prevRec.estimatedContributionInr),
      rev: formatCurrencyInr(revRec.estimatedContributionInr),
    },
    {
      metric: 'Delivery-time slack',
      prev: `${prevRec.deliveryTimeSlackMinutes} min`,
      rev: `${revRec.deliveryTimeSlackMinutes} min`,
    },
  ] as const;

  return (
    <Card id="revision-comparison" className="overflow-hidden text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <GitCompare className="h-4 w-4 text-[var(--color-teal-700)]" aria-hidden="true" />
          <h3 className="text-xs font-semibold text-[var(--text-primary)]">
            Previous vs. revised strategy comparison ({revision.revisionId})
          </h3>
        </div>
        <Badge variant="brand" className="capitalize">
          Source: {revision.changeSource.replace('_', ' ')}
        </Badge>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[11px]">
          <thead>
            <tr className="border-b border-[var(--border-default)] bg-[var(--surface-subtle)] text-[10px] font-semibold text-[var(--text-muted)] uppercase">
              <th className="px-4 py-2">Metric</th>
              <th className="px-4 py-2 text-right">Previous</th>
              <th className="px-4 py-2 text-right">Revised</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {rows.map((row) => (
              <tr key={row.metric}>
                <td className="px-4 py-2 font-medium text-[var(--text-secondary)]">
                  {row.metric}
                </td>
                <td className="px-4 py-2 text-right text-[var(--text-secondary)]">
                  {row.prev}
                </td>
                <td className="px-4 py-2 text-right font-semibold text-[var(--text-primary)]">
                  {row.rev}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-1.5 border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-[11px]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-medium text-[var(--text-primary)]">
          <span className="inline-flex items-center gap-1">
            {prevShort}
            <ArrowRight className="h-3 w-3 text-[var(--text-subtle)]" aria-hidden="true" />
            {revShort}
          </span>
          <span>
            {durationDelta < 0
              ? `Travel duration reduced by ${Math.abs(durationDelta)} minutes`
              : durationDelta > 0
                ? `Travel duration increased by ${durationDelta} minutes`
                : 'Travel duration unchanged'}
          </span>
          <span
            className={
              costDelta > 0
                ? 'text-[var(--color-orange-700)]'
                : 'text-[var(--color-emerald-700)]'
            }
          >
            {costDelta > 0
              ? `Additional modeled expenditure of ${formatCurrencyInr(costDelta)}`
              : costDelta < 0
                ? `Modeled expenditure reduced by ${formatCurrencyInr(Math.abs(costDelta))}`
                : 'Modeled expenditure unchanged'}
          </span>
          <span
            className={
              contribDelta < 0
                ? 'text-[var(--color-orange-700)]'
                : 'text-[var(--color-emerald-700)]'
            }
          >
            {contribDelta < 0
              ? `Estimated contribution reduced by ${formatCurrencyInr(Math.abs(contribDelta))}`
              : contribDelta > 0
                ? `Estimated contribution increased by ${formatCurrencyInr(contribDelta)}`
                : 'Contribution unchanged'}
          </span>
        </div>

        <p className="text-[10px] text-[var(--text-muted)]">
          {prevShort !== revShort
            ? `Recommendation switched from ${prevShort} to ${revShort} to satisfy the revised constraints (additional expenditure is a constraint trade-off, not a saving).`
            : `Recommendation remained ${revShort} under the revised parameters.`}
        </p>
      </div>
    </Card>
  );
}
