import { IndianRupee, Leaf, PackageCheck, TrendingUp, Truck } from 'lucide-react';
import { formatCurrencyInr, formatWeightTonnes, PLACEHOLDER_VALUE } from '@/utils';

export interface PlanningSummaryPanelProps {
  confirmedCargoKg: number;
  allocatedFleetCount: number | null;
  utilizationPercent: number | null;
  estimatedRevenueInr: number;
  modeledExpenditureInr: number | null;
  estimatedContributionInr: number | null;
  isSimulated: boolean;
  isEstimated?: boolean;
  isPreview?: boolean;
  selectedVehicleLabel?: string | null;
  selectedRouteLabel?: string | null;
  contributionMarginPercent?: number | null;
  estimatedCo2Kg?: number | null;
  costRows?: readonly { name: string; value: number | null; note: string }[];
}

/**
 * Compact glassmorphic Planning Summary card strictly powered by active inputs/evaluator output.
 * Distinguishes modeled contribution from net profit when overheads are excluded.
 */
export function PlanningSummaryPanel({
  confirmedCargoKg,
  allocatedFleetCount,
  utilizationPercent,
  estimatedRevenueInr,
  modeledExpenditureInr,
  estimatedContributionInr,
  isSimulated, isEstimated, isPreview = false, selectedVehicleLabel = null, selectedRouteLabel = null,
  contributionMarginPercent = null, estimatedCo2Kg = null, costRows = [],
}: PlanningSummaryPanelProps) {
  const items = [
    {
      label: 'Confirmed Cargo',
      value: formatWeightTonnes(confirmedCargoKg),
      icon: PackageCheck,
      accent: 'text-[#10242d]',
    },
    {
      label: 'Selected Vehicle',
      value: selectedVehicleLabel ?? (allocatedFleetCount !== null ? `${allocatedFleetCount} vehicle` : PLACEHOLDER_VALUE),
      icon: Truck,
      accent: 'text-[#10242d]',
    },
    {
      label: isEstimated ? 'Est. Profit' : 'Est. Contribution',
      value:
        estimatedContributionInr !== null
          ? formatCurrencyInr(estimatedContributionInr)
          : PLACEHOLDER_VALUE,
      icon: TrendingUp,
      accent: 'text-[#087568]',
    },
    {
      label: 'Est. Revenue',
      value: formatCurrencyInr(estimatedRevenueInr),
      icon: IndianRupee,
      accent: 'text-[#10242d]',
    },
    {
      label: 'Est. CO₂',
      value: estimatedCo2Kg !== null ? `${estimatedCo2Kg.toFixed(1)} kg` : PLACEHOLDER_VALUE,
      icon: Leaf,
      accent: 'text-[#087568]',
    },
  ] as const;

  return (
    <section
      aria-label="Planning summary"
      className="fleet-planning-glass-strong flex flex-col justify-between p-4"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h3 className="font-display text-sm font-bold text-[#10242d]">
          Planning Summary
        </h3>
        <span className="text-[10.5px] font-medium text-[#647780]">
          {isPreview
            ? 'Pre-simulation · Demo Estimate'
            : isSimulated && modeledExpenditureInr !== null
            ? `${isEstimated ? 'Demo · ' : ''}Exp. ${formatCurrencyInr(modeledExpenditureInr)}`
            : 'Pre-simulation'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {items.map(({ label, value, icon: Icon, accent }) => (
          <div
            key={label}
            className="flex flex-col items-start rounded-[12px] border border-white/75 bg-white/55 px-2.5 py-2"
          >
            <Icon className="h-3.5 w-3.5 text-[#087568]" aria-hidden="true" />
            <p className="mt-1.5 text-[9.5px] font-medium leading-tight text-[#647780]">
              {label}
            </p>
            <p className={`font-display mt-0.5 text-sm font-bold tabular-nums ${accent}`}>
              {value}
            </p>
          </div>
        ))}
      </div>

      <p className="mt-2 text-[9.5px] text-[#647780]">
        {utilizationPercent !== null ? `${utilizationPercent}% payload utilization · ` : ''}
        {isPreview
          ? 'Outbound-only demo estimate. Return costs/revenue and dispatch verification are not included.'
          : isEstimated?'Estimated round-trip contribution includes modeled lease/hire and probability-weighted return costs. Not dispatch-ready.':'Estimated contribution covers incremental costs only. Fixed lease expenditure is separate.'}
      </p>
      {(selectedRouteLabel || contributionMarginPercent !== null || costRows.length > 0) && (
        <div className="mt-2 space-y-1 text-[10px] text-slate-600">
          <p>
            {selectedRouteLabel && <>Route {selectedRouteLabel} · </>}
            {contributionMarginPercent !== null && `${contributionMarginPercent.toFixed(1)}% margin`}
          </p>
          {costRows.length > 0 && (
            <details>
              <summary className="cursor-pointer font-semibold text-[#087568]">Cost breakdown · {isEstimated ? 'Demo Estimates' : 'Modeled'}</summary>
              <ul className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5">
                {costRows.map((row) => (
                  <li key={row.name} className="flex justify-between gap-2">
                    <span>{row.name}</span>
                    <span className="font-mono">{row.value === null ? row.note : formatCurrencyInr(row.value)}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </section>
  );
}
