import { AlertTriangle, CheckCircle2, Circle } from 'lucide-react';
import { Badge } from '@/components/ui';
import type { SimulatedStrategy } from '@/types/optimization.types';
import { cn, formatCurrencyInr } from '@/utils';

export interface RouteComparisonPanelProps {
  strategies: readonly SimulatedStrategy[];
  recommendedStrategyId: string | null;
  selectedPreviewId: string | null;
  approvedStrategyId?: string | null;
  emptyMessage?: string;
  distinctRouteCount?: number;
  isOutdated?: boolean;
  onSelectPreview: (strategyId: string) => void;
  onHoverStrategy?: (strategyId: string | null) => void;
}

/**
 * Compact glassmorphic route comparison panel strictly bound to actual evaluator output.
 * Distinguishes Recommended, Selected preview, Infeasible, and Previously approved states.
 */
export function RouteComparisonPanel({
  strategies,
  recommendedStrategyId,
  selectedPreviewId,
  approvedStrategyId = null,
  emptyMessage,
  distinctRouteCount = 1,
  isOutdated = false,
  onSelectPreview,
  onHoverStrategy,
}: RouteComparisonPanelProps) {
  return (
    <section
      aria-label="Route comparison"
      className="fleet-planning-glass-strong flex flex-col overflow-hidden p-4"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-sm font-bold text-[#10242d]">
          Route Comparison
        </h3>
        {isOutdated ? (
          <Badge variant="warning" className="text-[10px]">
            Outdated — rerun
          </Badge>
        ) : strategies.length > 0 ? (
          <span className="text-[11px] font-medium text-[#647780]">
            Max contribution · {strategies.length} evaluated
          </span>
        ) : (
          <span className="text-[11px] font-medium text-[#647780]">
            {emptyMessage ? 'No eligible route' : 'Awaiting simulation'}
          </span>
        )}
      </div>

      {strategies.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-[12px] border border-dashed border-[#cbd5e1]/80 bg-white/40 px-4 py-6 text-center text-xs text-[#647780]">
          {emptyMessage ?? 'Run Simulation to compare feasible routes, distances, durations, and modeled contribution.'}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[380px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#cbd5e1]/60 text-[10px] font-semibold uppercase text-[#647780]">
                <th className="py-1.5 pr-2">Route</th>
                <th className="px-2 py-1.5">Distance</th>
                <th className="px-2 py-1.5">ETA</th>
                <th className="px-2 py-1.5 text-right">Fuel / Toll</th>
                <th className="px-2 py-1.5 text-right">Total Cost</th>
                <th className="px-2 py-1.5 text-right">Est. Contrib.</th>
                <th className="py-1.5 pl-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#cbd5e1]/45">
              {strategies.map((s) => {
                const isRec = s.strategyId === recommendedStrategyId;
                const isPreview = s.strategyId === selectedPreviewId;
                const isApproved = s.strategyId === approvedStrategyId;
                const isFeasible = s.feasibilityStatus === 'feasible';
                const shortName = s.label.split(' — ')[0] ?? s.strategyId;

                return (
                  <tr
                    key={s.strategyId}
                    onClick={() => onSelectPreview(s.strategyId)}
                    onMouseEnter={() => onHoverStrategy?.(s.strategyId)}
                    onMouseLeave={() => onHoverStrategy?.(null)}
                    className={cn(
                      'cursor-pointer transition-colors',
                      isPreview && isFeasible && 'bg-[#e8f5f1]/75',
                      !isFeasible && 'bg-red-50/35 opacity-85',
                      isFeasible && !isPreview && 'hover:bg-white/55',
                    )}
                  >
                    <td className="py-2 pr-2">
                      <div className="flex items-center gap-2">
                        {isFeasible ? (
                          isRec ? (
                            <CheckCircle2
                              className="h-4 w-4 shrink-0 text-[#087568]"
                              aria-hidden="true"
                            />
                          ) : (
                            <Circle
                              className={cn(
                                'h-4 w-4 shrink-0',
                                isPreview ? 'text-[#087568]' : 'text-[#94a3b8]',
                              )}
                              aria-hidden="true"
                            />
                          )
                        ) : (
                          <AlertTriangle
                            className="h-4 w-4 shrink-0 text-[#dc2626]"
                            aria-hidden="true"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#10242d]">
                            <button type="button" aria-pressed={isPreview}>{s.routeProvider === 'synthetic_replay' ? 'Synthetic · ' : ''}{shortName}</button>
                          </p>
                          <p className="text-[10px] text-[#647780]">
                            {s.vehicleId} · {s.ownershipType} · {s.feasibilityStatus}
                            <br />{formatCurrencyInr(s.modeledExpenditureInr)} cost
                            {s.completionDurationMinutes != null && <> · {s.completionDurationMinutes} min total</>}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-2 font-mono text-[11px] text-[#334155]">
                      {s.distanceKm} km
                    </td>
                    <td
                      className={cn(
                        'px-2 py-2 font-mono text-[11px] font-semibold',
                        isRec ? 'text-[#087568]' : 'text-[#334155]',
                      )}
                    >
                      {s.travelDurationMinutes} min
                    </td>
                    <td className="px-2 py-2 text-right font-mono text-[10.5px] text-[#475569]">
                      {s.costBreakdown.fuelInr !== null
                        ? `${formatCurrencyInr(s.costBreakdown.fuelInr)} / ${formatCurrencyInr(s.costBreakdown.tollInr ?? 0)}`
                        : 'All-incl.'}
                    </td>
                    <td className="px-2 py-2 text-right font-mono text-[11px] font-semibold text-[#1e293b]">
                      {formatCurrencyInr(s.modeledExpenditureInr)}
                    </td>
                    <td
                      className={cn(
                        'px-2 py-2 text-right font-mono text-[11.5px] font-bold',
                        isFeasible ? 'text-[#087568]' : 'text-[#dc2626]',
                      )}
                    >
                      {formatCurrencyInr(s.estimatedContributionInr)}
                    </td>
                    <td className="py-2 pl-2 text-right">
                      {isApproved ? (
                        <Badge variant="positive" className="text-[9.5px]">Approved</Badge>
                      ) : !isFeasible ? (
                        <Badge
                          variant="neutral"
                          className="border-red-200 bg-red-50 text-[9.5px] text-red-700"
                        >
                          Infeasible
                        </Badge>
                      ) : isRec ? (
                        <Badge variant="positive" className="text-[9.5px]">Recommended</Badge>
                      ) : isPreview ? (
                        <Badge variant="brand" className="text-[9.5px]">Preview</Badge>
                      ) : (
                        <Badge variant="neutral" className="text-[9.5px]">Alternative Route</Badge>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {strategies.length > 0 ? (
        <p className="mt-2 text-[11px] leading-snug text-[#647780]">
          {distinctRouteCount > 1
            ? `${distinctRouteCount} distinct OSRM road corridors rendered (solid emerald recommended · dotted alternatives).`
            : 'One geographical route available. Multiple vehicle strategies evaluated.'}
        </p>
      ) : null}
    </section>
  );
}
