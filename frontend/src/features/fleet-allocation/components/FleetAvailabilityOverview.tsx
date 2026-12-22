import { Building2, Gauge, PackageCheck, Truck } from 'lucide-react';
import { Card } from '@/components/ui';
import { formatWeightTonnes } from '@/utils';
import type { VehicleEligibilityAssessment } from '../types/planning.types';

export interface FleetAvailabilityOverviewProps {
  assessments: readonly VehicleEligibilityAssessment[];
  confirmedCargoKg: number;
}

/**
 * Compact metrics derived directly from live fleet assessments.
 * Strictly separates total fleet capacity from eligible usable capacity
 * (unavailable, maintenance, in-transit, expired-quote, and rejected vehicles
 * are excluded from usable capacity).
 */
export function FleetAvailabilityOverview({
  assessments,
  confirmedCargoKg,
}: FleetAvailabilityOverviewProps) {
  const leased = assessments.filter((a) => a.vehicle.ownershipType === 'leased');
  const spot = assessments.filter((a) => a.vehicle.ownershipType === 'spot');

  const eligibleLeased = leased.filter((a) => a.status === 'eligible');
  const eligibleSpot = spot.filter((a) => a.status === 'eligible');

  const eligiblePayloadKg = assessments
    .filter((a) => a.status === 'eligible')
    .reduce((sum, a) => sum + a.vehicle.payloadCapacityKg, 0);

  const totalFleetPayloadKg = assessments.reduce(
    (sum, a) => sum + a.vehicle.payloadCapacityKg,
    0,
  );

  const cards = [
    {
      label: 'Leased fleet',
      value: `${eligibleLeased.length} / ${leased.length}`,
      hint: `${eligibleLeased.length} eligible of ${leased.length} total`,
      icon: Building2,
      tone: 'bg-[#e3f2ea] text-[#006452]',
    },
    {
      label: 'Spot fleet',
      value: `${eligibleSpot.length} / ${spot.length}`,
      hint: `${eligibleSpot.length} eligible of ${spot.length} total`,
      icon: Truck,
      tone: 'bg-[#eff6ff] text-[#1d4ed8]',
    },
    {
      label: 'Confirmed cargo demand',
      value: formatWeightTonnes(confirmedCargoKg),
      hint: 'Active shipment payload',
      icon: PackageCheck,
      tone: 'bg-[var(--color-emerald-50)] text-[var(--color-emerald-700)]',
    },
    {
      label: 'Eligible payload capacity',
      value: formatWeightTonnes(eligiblePayloadKg),
      hint: `Excl. unavailable (${formatWeightTonnes(totalFleetPayloadKg)} total fleet)`,
      icon: Gauge,
      tone: 'bg-[var(--surface-muted)] text-[#0b292c]',
    },
  ] as const;

  return (
    <section
      aria-label="Fleet availability overview"
      className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4"
    >
      {cards.map(({ label, value, hint, icon: Icon, tone }) => (
        <Card
          key={label}
          className="flex min-w-0 items-center gap-3 overflow-hidden px-3.5 py-2.5"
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
            <p className="font-display text-lg font-bold text-[var(--text-primary)]">
              {value}
            </p>
            <p className="truncate text-[10px] text-[var(--text-subtle)]">{hint}</p>
          </div>
        </Card>
      ))}
    </section>
  );
}
