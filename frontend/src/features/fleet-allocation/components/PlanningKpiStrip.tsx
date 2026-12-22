import {
  Gauge,
  IndianRupee,
  PackageCheck,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { Card } from '@/components/ui';
import { formatCurrencyInr, formatWeightTonnes } from '@/utils';
import type { VehicleEligibilityAssessment } from '../types/planning.types';

export interface PlanningKpiStripProps {
  confirmedCargoKg: number;
  forecastLaneDemandKg: number;
  freightRevenueInr: number;
  eligibleCount: number;
  pendingCount: number;
  selectedAssessment: VehicleEligibilityAssessment | null;
}

export function PlanningKpiStrip({
  confirmedCargoKg,
  forecastLaneDemandKg,
  freightRevenueInr,
  eligibleCount,
  pendingCount,
  selectedAssessment,
}: PlanningKpiStripProps) {
  const unconfirmedKg = Math.max(0, forecastLaneDemandKg - confirmedCargoKg);

  const utilizationLabel = selectedAssessment
    ? `${selectedAssessment.confirmedUtilizationPercent}%`
    : 'By vehicle';
  const utilizationHint = selectedAssessment
    ? `${selectedAssessment.vehicle.id} (${formatWeightTonnes(selectedAssessment.vehicle.payloadCapacityKg)})`
    : 'Pin/focus candidate';

  const items = [
    {
      label: 'Confirmed cargo',
      value: formatWeightTonnes(confirmedCargoKg),
      hint: 'Booked payload',
      icon: PackageCheck,
      tone: 'text-[var(--color-emerald-700)] bg-[var(--color-emerald-50)]',
    },
    {
      label: 'Forecast demand',
      value: formatWeightTonnes(forecastLaneDemandKg),
      hint:
        unconfirmedKg > 0
          ? `${formatWeightTonnes(unconfirmedKg)} unconfirmed`
          : 'Matches confirmed',
      icon: TrendingUp,
      tone: 'text-[var(--color-teal-700)] bg-[var(--color-teal-50)]',
    },
    {
      label: 'Eligible vehicles',
      value: String(eligibleCount),
      hint: pendingCount > 0 ? `+ ${pendingCount} pending review` : 'Ready candidates',
      icon: Truck,
      tone: 'text-[#1d4ed8] bg-[#eff6ff]',
    },
    {
      label: 'Confirmed utilization',
      value: utilizationLabel,
      hint: utilizationHint,
      icon: Gauge,
      tone: 'text-[var(--color-navy-900)] bg-[var(--surface-muted)]',
    },
    {
      label: 'Freight revenue',
      value: formatCurrencyInr(freightRevenueInr),
      hint: 'Excl. trip expenditure',
      icon: IndianRupee,
      tone: 'text-[var(--color-emerald-700)] bg-[var(--color-emerald-50)]',
    },
  ] as const;

  return (
    <section
      aria-label="Fleet planning key indicators"
      className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5"
    >
      {items.map(({ label, value, hint, icon: Icon, tone }, idx) => (
        <Card
          key={label}
          variant={idx === 0 ? 'hero' : 'default'}
          className="v27-interactive-card flex min-w-0 items-center gap-2.5 overflow-hidden px-3.5 py-2.5"
        >
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-md)] ring-1 ring-inset ring-black/6 ${tone}`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[10px] font-medium text-[var(--text-muted)]">
              {label}
            </p>
            <p className="font-display truncate text-lg font-bold text-[var(--text-primary)]">
              {value}
            </p>
            <p className="truncate text-[10px] text-[var(--text-subtle)]">{hint}</p>
          </div>
        </Card>
      ))}
    </section>
  );
}
