import { Layers, TrendingDown } from 'lucide-react';
import { Badge, Card } from '@/components/ui';
import type { FleetAllocationDemoResult } from '@/types/optimization.types';
import { cn, formatCurrencyInr } from '@/utils';

export interface FleetAllocationIntelligenceCardProps {
  demo: FleetAllocationDemoResult;
}

/**
 * Secondary multi-lane Leased-vs-Spot Fleet Allocation Intelligence demonstration.
 * Enumerates feasible 1-to-1 assignments for Route A (10 t) & Route B (10 t).
 */
export function FleetAllocationIntelligenceCard({
  demo,
}: FleetAllocationIntelligenceCardProps) {
  return (
    <Card className="overflow-hidden text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[var(--color-teal-700)]" aria-hidden="true" />
          <div>
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">
              Fleet Allocation Intelligence (Multi-Lane Demo)
            </h3>
            <p className="text-[10px] text-[var(--text-muted)]">
              Route A (10 t) &amp; Route B (10 t) · 1 leased truck · 2 spot options (1 shipment/vehicle)
            </p>
          </div>
        </div>
        <Badge variant="positive" className="gap-1">
          <TrendingDown className="h-3 w-3" aria-hidden="true" />
          -{formatCurrencyInr(demo.savingsInr)} ({demo.savingsPercent.toFixed(2)}%)
        </Badge>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] border-collapse text-left text-[11px]">
          <thead>
            <tr className="border-b border-[var(--border-default)] bg-[var(--surface-subtle)] text-[10px] font-semibold text-[var(--text-muted)] uppercase">
              <th className="px-4 py-2">Assignment</th>
              <th className="px-4 py-2">Route A (10 t)</th>
              <th className="px-4 py-2">Route B (10 t)</th>
              <th className="px-4 py-2 text-right">Total expenditure</th>
              <th className="px-4 py-2 text-right">Tag</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {demo.assignments.map((a) => (
              <tr
                key={a.assignmentId}
                className={cn(a.isOptimal && 'bg-[var(--color-emerald-50)]/60')}
              >
                <td className="px-4 py-2 font-medium text-[var(--text-primary)]">
                  {a.label}
                </td>
                <td className="px-4 py-2 capitalize text-[var(--text-secondary)]">
                  {a.routeAAssignment} ({formatCurrencyInr(a.routeACostInr)})
                </td>
                <td className="px-4 py-2 capitalize text-[var(--text-secondary)]">
                  {a.routeBAssignment} ({formatCurrencyInr(a.routeBCostInr)})
                </td>
                <td className="px-4 py-2 text-right font-bold text-[var(--text-primary)]">
                  {formatCurrencyInr(a.totalModeledExpenditureInr)}
                </td>
                <td className="px-4 py-2 text-right">
                  {a.isOptimal ? (
                    <Badge variant="positive" className="px-1.5 py-0 text-[9px]">
                      Optimized
                    </Badge>
                  ) : a.isBaseline ? (
                    <Badge variant="neutral" className="px-1.5 py-0 text-[9px]">
                      Baseline
                    </Badge>
                  ) : (
                    <Badge variant="neutral" className="px-1.5 py-0 text-[9px]">
                      Alt.
                    </Badge>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2 text-[10px] text-[var(--color-amber-800)]">
        {demo.disclaimer}
      </p>
    </Card>
  );
}
