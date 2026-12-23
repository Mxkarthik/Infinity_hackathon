import { Fragment } from 'react';
import { AlertTriangle, CheckCircle2, Circle } from 'lucide-react';
import { Badge } from '@/components/ui';
import type { SimulatedStrategy } from '@/types/optimization.types';
import { cn, formatCurrencyInr } from '@/utils';
import type { DemoRouteEstimate } from '../planningPreview';
import { expenseRows } from '../strategyView';

export interface RouteComparisonPanelProps {
  strategies: readonly SimulatedStrategy[];
  demoEstimates?: readonly DemoRouteEstimate[];
  selectedDemoRouteId?: string | null;
  recommendedStrategyId: string | null;
  selectedPreviewId: string | null;
  approvedStrategyId?: string | null;
  emptyMessage?: string;
  distinctRouteCount?: number;
  isOutdated?: boolean;
  onSelectPreview: (strategyId: string) => void;
  onSelectDemoRoute?: (routeId: string) => void;
  onHoverStrategy?: (strategyId: string | null) => void;
}

/**
 * Compares evaluated strategies or explicitly synthetic outbound-only route previews.
 */
export function RouteComparisonPanel({
  strategies,
  demoEstimates = [],
  selectedDemoRouteId = null,
  recommendedStrategyId,
  selectedPreviewId,
  approvedStrategyId = null,
  emptyMessage,
  distinctRouteCount = 1,
  isOutdated = false,
  onSelectPreview,
  onSelectDemoRoute,
  onHoverStrategy,
}: RouteComparisonPanelProps) {
  const estimated = strategies.some((strategy) => strategy.tripEstimate);
  const routeNameById = new Map<string, string>();
  for (const strategy of strategies) {
    if (!routeNameById.has(strategy.routeId)) {
      routeNameById.set(strategy.routeId, `Route ${routeNameById.size + 1}`);
    }
  }
  const lowestEmissionKg = strategies
    .map((strategy) => strategy.estimatedCo2Kg)
    .filter((value): value is number => value != null && Number.isFinite(value))
    .reduce<number | null>((lowest, value) => lowest === null ? value : Math.min(lowest, value), null);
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
            {estimated ? 'Demo Estimates · Estimated profitability' : `Max contribution · ${strategies.length} evaluated`}
          </span>
        ) : demoEstimates.length > 0 ? (
          <span className="text-[11px] font-medium text-[#647780]">
            Demo Estimates · Outbound trip costs and profit
          </span>
        ) : (
          <span className="text-[11px] font-medium text-[#647780]">
            {emptyMessage ? 'No eligible route' : 'Awaiting simulation'}
          </span>
        )}
      </div>

      {strategies.length === 0 && demoEstimates.length > 0 ? (
        <div className="space-y-2 overflow-y-auto">
          {demoEstimates.map((estimate) => {
            const isSelected = estimate.routeId === selectedDemoRouteId;
            return (
              <article
                key={estimate.routeId}
                className={cn(
                  'rounded-xl border p-2.5 transition-colors',
                  isSelected ? 'border-teal-300 bg-[#e8f5f1]/80' : 'border-slate-200 bg-white/55',
                  !estimate.isFeasible && 'opacity-75',
                )}
              >
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectDemoRoute?.(estimate.routeId)}
                  className="grid w-full grid-cols-2 gap-x-3 gap-y-1 text-left sm:grid-cols-4"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-bold text-[#10242d]">
                      {estimate.isRecommended && <CheckCircle2 className="mr-1 inline h-3.5 w-3.5 text-[#087568]" aria-hidden="true" />}
                      {estimate.routeName}
                    </span>
                    <span className="text-[10px] text-slate-500">{estimate.distanceKm.toFixed(1)} km · {estimate.travelDurationMinutes.toFixed(0)} min</span>
                  </span>
                  <span className="text-[10px] text-slate-600">
                    {estimate.vehicleId} · {estimate.ownershipType} · {estimate.utilizationPercent}% payload
                    <span className="block">{estimate.trafficDelayMinutes == null ? 'Traffic delay unavailable' : `${estimate.trafficDelayMinutes.toFixed(0)} min traffic delay`}</span>
                  </span>
                  <span className="text-[10px] text-slate-600">
                    Est. trip cost
                    <strong className="block font-mono text-xs text-[#10242d]">{formatCurrencyInr(estimate.expenditureInr)}</strong>
                  </span>
                  <span className="text-[10px] text-slate-600">
                    Est. profit
                    <strong className="block font-mono text-xs text-[#087568]">
                      {formatCurrencyInr(estimate.profitInr)} · {estimate.marginPercent.toFixed(1)}%
                    </strong>
                  </span>
                </button>
                <div className="mt-1 flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-semibold text-emerald-800">
                    {estimate.co2Kg.toFixed(1)} kg CO₂ direct
                    {estimate.trafficCo2Kg != null && ` · +${estimate.trafficCo2Kg.toFixed(1)} kg from delay`}
                  </span>
                  <span className={estimate.isFeasible ? 'font-semibold text-emerald-700' : 'font-semibold text-red-700'}>
                    {estimate.isRecommended
                      ? 'Most profitable estimate within allowance'
                      : estimate.isFeasible ? 'Within delivery allowance' : 'Outside delivery allowance'}
                  </span>
                </div>
                <details className="mt-1.5 border-t border-slate-200/70 pt-1.5 text-[10px]">
                  <summary className="cursor-pointer font-semibold text-[#087568]">
                    Trip cost breakdown · Demo assumptions
                  </summary>
                  <ul className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 sm:grid-cols-3">
                    {estimate.costs.map((cost) => (
                      <li key={cost.name} className="flex justify-between gap-2 text-slate-600">
                        <span>{cost.name}</span>
                        <span className="font-mono">
                          {cost.valueInr === null ? cost.note : formatCurrencyInr(cost.valueInr)}
                        </span>
                      </li>
                    ))}
                    <li className="flex justify-between gap-2 font-semibold text-[#10242d]">
                      <span>Trip revenue</span>
                      <span className="font-mono">{formatCurrencyInr(estimate.revenueInr)}</span>
                    </li>
                  </ul>
                  <p className="mt-1 text-slate-500">
                    Fuel {estimate.fuelLitres.toFixed(1)} L · {estimate.mileageKmPerLitre} km/L ·
                    profit {formatCurrencyInr(estimate.profitPerKmInr)}/km. Outbound only; no return revenue or costs included.
                  </p>
                </details>
              </article>
            );
          })}
        </div>
      ) : strategies.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-[12px] border border-dashed border-[#cbd5e1]/80 bg-white/40 px-4 py-6 text-center text-xs text-[#647780]">
          {emptyMessage ?? 'Run Simulation to compare feasible routes, distances, durations, and modeled contribution.'}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#cbd5e1]/60 text-[10px] font-semibold uppercase text-[#647780]">
                <th className="py-1.5 pr-2">Route</th>
                <th className="px-2 py-1.5">Distance</th>
                <th className="px-2 py-1.5">Travel / Delay</th>
                <th className="px-2 py-1.5 text-right">Est. Cost</th>
                <th className="px-2 py-1.5 text-right">Est. Profit</th>
                <th className="px-2 py-1.5 text-right">Direct CO₂</th>
                <th className="py-1.5 pl-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#cbd5e1]/45">
              {strategies.map((s) => {
                const isRec = s.strategyId === recommendedStrategyId;
                const isPreview = s.strategyId === selectedPreviewId;
                const isApproved = s.strategyId === approvedStrategyId;
                const isFeasible = s.feasibilityStatus === 'feasible';
                const isLowestEmission = s.estimatedCo2Kg != null && lowestEmissionKg !== null &&
                  Math.abs(s.estimatedCo2Kg - lowestEmissionKg) < 0.05;
                const shortName = routeNameById.get(s.routeId) ?? s.label.split(' — ')[0] ?? s.strategyId;

                return (
                  <Fragment key={s.strategyId}>
                  <tr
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
                            {s.vehicleId} · {estimated ? 'Synthetic ' : ''}{s.ownershipType} · {s.feasibilityStatus}
                          </p>
                          {isLowestEmission && <span className="text-[9px] font-semibold text-emerald-700">Lowest estimated emissions</span>}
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
                      <span className="block text-[9px] font-normal text-slate-500">
                        {s.trafficDelayMinutes == null ? 'delay unavailable' : `${s.trafficDelayMinutes.toFixed(0)} min traffic delay`}
                      </span>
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
                      <span className="block text-[9px] font-medium">
                        {s.contributionMarginPercent.toFixed(1)}% margin
                        {s.tripEstimate && <> · ₹{s.tripEstimate.estimatedProfitPerKmInr.toFixed(2)}/round-trip km</>}
                      </span>
                    </td>
                    <td className="px-2 py-2 text-right font-mono text-[11px] font-semibold text-emerald-800">
                      {s.estimatedCo2Kg == null ? '—' : `${s.estimatedCo2Kg.toFixed(1)} kg`}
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
                  <tr>
                    <td colSpan={7} className="px-2 pb-2">
                      <details className="text-[10px]">
                        <summary className="cursor-pointer font-semibold text-[#087568]">
                          Trip cost breakdown · {estimated ? 'Demo Estimates' : 'Modeled'}
                        </summary>
                        <ul className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 sm:grid-cols-3">
                          {expenseRows(s).map((cost) => (
                            <li key={cost.name} className="flex justify-between gap-2 text-slate-600">
                              <span>{cost.name}</span>
                              <span className="font-mono">
                                {cost.value === null ? cost.note : formatCurrencyInr(cost.value)}
                              </span>
                            </li>
                          ))}
                          <li className="flex justify-between gap-2 font-semibold text-[#10242d]">
                            <span>Freight revenue</span>
                            <span className="font-mono">{formatCurrencyInr(s.freightRevenueInr)}</span>
                          </li>
                        </ul>
                      </details>
                    </td>
                  </tr>
                  </Fragment>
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
