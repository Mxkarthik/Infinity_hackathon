import { IndianRupee, PackageCheck, TrendingUp, Truck } from 'lucide-react';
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
  isSimulated, isEstimated,
}: PlanningSummaryPanelProps) {
  const items = [
    {
      label: 'Confirmed Cargo',
      value: formatWeightTonnes(confirmedCargoKg),
      icon: PackageCheck,
      accent: 'text-[#10242d]',
    },
    {
      label: 'Modeled Fleet',
      value: allocatedFleetCount !== null ? String(allocatedFleetCount) : PLACEHOLDER_VALUE,
      icon: Truck,
      accent: 'text-[#10242d]',
    },
    {
      label: 'Est. Contribution',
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
          {isSimulated && modeledExpenditureInr !== null
            ? `Exp. ${formatCurrencyInr(modeledExpenditureInr)}`
            : 'Pre-simulation'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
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
        {isEstimated?'Estimated round-trip contribution includes modeled lease/hire and probability-weighted return costs. Not dispatch-ready.':'Estimated contribution covers incremental costs only. Fixed lease expenditure is separate.'}
      </p>
    </section>
  );
}
