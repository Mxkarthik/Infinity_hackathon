import { ArrowRight, GitCompare } from 'lucide-react';
import { Badge } from '@/components/ui';
import type { VoiceComparisonSnapshot } from '../types/voice.types';
import { formatCurrencyInr } from '@/utils';

export interface OptimizationComparisonCardProps {
  comparison: VoiceComparisonSnapshot;
}

function fmtMin(val: number | null): string {
  return val === null ? '—' : `${val} min`;
}

function fmtInr(val: number | null): string {
  return val === null ? '—' : formatCurrencyInr(val);
}

/**
 * Compact before-and-after comparison table displayed inside the AI Advisor
 * transcript after a confirmed reoptimization or hypothetical what-if preview.
 */
export function OptimizationComparisonCard({
  comparison,
}: OptimizationComparisonCardProps) {
  const rows = [
    {
      metric: 'Strategy',
      prev: comparison.previousStrategyId ?? '—',
      rev: comparison.revisedStrategyId ?? 'None feasible',
    },
    {
      metric: 'Delivery allowance',
      prev: fmtMin(comparison.previousAllowanceMinutes),
      rev: fmtMin(comparison.revisedAllowanceMinutes),
    },
    {
      metric: 'Travel duration',
      prev: fmtMin(comparison.previousDurationMinutes),
      rev: fmtMin(comparison.revisedDurationMinutes),
    },
    {
      metric: 'Modeled expenditure',
      prev: fmtInr(comparison.previousExpenditureInr),
      rev: fmtInr(comparison.revisedExpenditureInr),
    },
    {
      metric: 'Outbound contribution',
      prev: fmtInr(comparison.previousContributionInr),
      rev: fmtInr(comparison.revisedContributionInr),
    },
    {
      metric: 'Delivery slack',
      prev: fmtMin(comparison.previousSlackMinutes),
      rev: fmtMin(comparison.revisedSlackMinutes),
    },
  ];

  if (
    comparison.returnRoundTripPreviousInr !== null ||
    comparison.returnRoundTripRevisedInr !== null
  ) {
    rows.push(
      {
        metric: 'Round-trip expenditure',
        prev: fmtInr(comparison.returnExpenditurePreviousInr),
        rev: fmtInr(comparison.returnExpenditureRevisedInr),
      },
      {
        metric: 'Expected round-trip contrib.',
        prev: fmtInr(comparison.returnRoundTripPreviousInr),
        rev: fmtInr(comparison.returnRoundTripRevisedInr),
      },
    );
  }

  return (
    <div className="mt-2 overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-subtle)] text-[10px]">
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[var(--border-subtle)] bg-white px-2.5 py-1.5">
        <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)]">
          <GitCompare className="h-3 w-3 text-[var(--color-teal-700)]" aria-hidden="true" />
          {comparison.isHypothetical ? 'Hypothetical Preview' : 'Before vs. Revised'}
          {comparison.revisionId ? ` · ${comparison.revisionId}` : ''}
        </span>
        <Badge
          variant={
            comparison.simulationStatus !== 'success'
              ? 'warning'
              : comparison.isHypothetical
                ? 'neutral'
                : 'positive'
          }
          className="text-[9px]"
        >
          {comparison.simulationStatus !== 'success'
            ? 'No feasible plan'
            : comparison.isHypothetical
              ? 'Not applied'
              : 'Recalculated'}
        </Badge>
      </div>

      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-[var(--border-subtle)] text-[9px] font-semibold uppercase text-[var(--text-muted)]">
            <th className="px-2.5 py-1">Metric</th>
            <th className="px-2 py-1 text-right">Previous</th>
            <th className="px-2.5 py-1 text-right">Revised</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)] bg-white/70">
          {rows.map((row) => (
            <tr key={row.metric}>
              <td className="px-2.5 py-1 font-medium text-[var(--text-secondary)]">
                {row.metric}
              </td>
              <td className="px-2 py-1 text-right text-[var(--text-muted)]">
                {row.prev}
              </td>
              <td className="px-2.5 py-1 text-right font-semibold text-[var(--text-primary)]">
                {row.rev}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {(comparison.durationDeltaMinutes !== null ||
        comparison.expenditureDeltaInr !== null ||
        comparison.contributionDeltaInr !== null) && (
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 border-t border-[var(--border-subtle)] px-2.5 py-1.5 text-[10px] text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-0.5 font-medium text-[var(--text-primary)]">
            {comparison.previousStrategyId ?? '—'}
            <ArrowRight className="h-2.5 w-2.5 text-[var(--text-subtle)]" aria-hidden="true" />
            {comparison.revisedStrategyId ?? 'None'}
          </span>
          {comparison.durationDeltaMinutes !== null && comparison.durationDeltaMinutes !== 0 && (
            <span>
              {comparison.durationDeltaMinutes < 0
                ? `Time −${Math.abs(comparison.durationDeltaMinutes)} min`
                : `Time +${comparison.durationDeltaMinutes} min`}
            </span>
          )}
          {comparison.expenditureDeltaInr !== null && comparison.expenditureDeltaInr !== 0 && (
            <span
              className={
                comparison.expenditureDeltaInr > 0
                  ? 'font-medium text-[var(--color-orange-700)]'
                  : 'font-medium text-[var(--color-emerald-700)]'
              }
            >
              {comparison.expenditureDeltaInr > 0
                ? `Cost +${formatCurrencyInr(comparison.expenditureDeltaInr)}`
                : `Cost −${formatCurrencyInr(Math.abs(comparison.expenditureDeltaInr))}`}
            </span>
          )}
          {comparison.contributionDeltaInr !== null && comparison.contributionDeltaInr !== 0 && (
            <span>
              {comparison.contributionDeltaInr < 0
                ? `Contrib. −${formatCurrencyInr(Math.abs(comparison.contributionDeltaInr))}`
                : `Contrib. +${formatCurrencyInr(comparison.contributionDeltaInr)}`}
            </span>
          )}
        </div>
      )}

      {comparison.note && (
        <p className="border-t border-[var(--border-subtle)] px-2.5 py-1 text-[9px] text-[var(--text-muted)]">
          {comparison.note}
        </p>
      )}
    </div>
  );
}

export function ServerComparisonCard({comparison:c}:{comparison:import('@/types/strategy.types').RevisionComparison}) {
  const {before:b,after:a}=c;
  const rows=[
    ['Vehicle',b.vehicleId,a.vehicleId],['Route',b.routeId,a.routeId],
    ['Expenditure',fmtInr(b.costInr),fmtInr(a.costInr)],
    ['Estimated contribution',fmtInr(b.contributionInr),fmtInr(a.contributionInr)],
    ['Completion',fmtMin(b.completionMinutes),fmtMin(a.completionMinutes)],
    ['Slack',fmtMin(b.slackMinutes),fmtMin(a.slackMinutes)],
  ];
  return <section className="fleet-planning-glass space-y-2 p-4 text-xs">
    <h3 className="font-bold">Revision comparison</h3>
    <table className="w-full table-fixed break-all text-left">
      <thead><tr><th>Metric</th><th>Previous</th><th>Revised</th></tr></thead>
      <tbody>{rows.map(([label,x,y])=><tr key={label}><td>{label}</td><td>{x??'—'}</td><td>{y??'—'}</td></tr>)}</tbody>
    </table>
    <p>{c.costSavingInr!==null && c.costSavingInr<0 ? 'Cost increase '+fmtInr(-c.costSavingInr) : 'Cost saving '+fmtInr(c.costSavingInr)}
      {' · '}Contribution change {fmtInr(c.contributionImprovementInr)} · Completion change {fmtMin(c.completionChangeMinutes)} · Slack change {fmtMin(c.slackChangeMinutes)}</p>
    {c.changedEvidence.length>0 && <p>Evidence changed · {c.changedEvidence.join(', ')}</p>}
    <p>{c.trace.join(' ')}</p>
  </section>;
}
