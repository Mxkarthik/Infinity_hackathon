import { Pin, PinOff } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { cn, formatCurrencyInr, formatWeightTonnes } from '@/utils';
import type { VehicleEligibilityAssessment } from '../types/planning.types';

export interface FleetComparisonTableProps {
  assessments: readonly VehicleEligibilityAssessment[];
  onTogglePin: (vehicleId: string) => void;
  onFocusVehicle: (vehicleId: string) => void;
}

export function FleetComparisonTable({
  assessments,
  onTogglePin,
  onFocusVehicle,
}: FleetComparisonTableProps) {
  return (
    <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border-default)]">
      <table className="w-full min-w-[640px] border-collapse text-left text-[11px]">
        <thead className="bg-[var(--surface-subtle)] text-[10px] font-semibold tracking-wide text-[var(--text-muted)] uppercase">
          <tr className="border-b border-[var(--border-default)]">
            <th className="px-2.5 py-2">Vehicle</th>
            <th className="px-2.5 py-2">Type</th>
            <th className="px-2.5 py-2">Capacity</th>
            <th className="px-2.5 py-2">Mileage</th>
            <th className="px-2.5 py-2">Hub</th>
            <th className="px-2.5 py-2">Util.</th>
            <th className="px-2.5 py-2">Spot Quote</th>
            <th className="px-2.5 py-2">Eligibility</th>
            <th className="px-2.5 py-2 text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)] bg-[var(--surface-card)]">
          {assessments.map((item) => {
            const { vehicle, status, confirmedUtilizationPercent, isPinned } = item;
            return (
              <tr
                key={vehicle.id}
                className={cn(
                  'transition-colors hover:bg-[var(--surface-subtle)]',
                  isPinned && 'bg-[var(--color-teal-50)]/60',
                )}
              >
                <td className="px-2.5 py-2">
                  <button
                    type="button"
                    onClick={() => onFocusVehicle(vehicle.id)}
                    className="font-mono font-bold text-[var(--text-primary)] hover:underline"
                  >
                    {vehicle.id}
                  </button>
                </td>
                <td className="px-2.5 py-2">
                  {vehicle.ownershipType === 'spot' ? (
                    <span className="inline-flex rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-1.5 py-0 text-[10px] font-semibold text-[#1d4ed8]">
                      Spot
                    </span>
                  ) : (
                    <span className="inline-flex rounded-full border border-[var(--color-teal-100)] bg-[var(--color-teal-50)] px-1.5 py-0 text-[10px] font-semibold text-[#006452]">
                      Leased
                    </span>
                  )}
                </td>
                <td className="px-2.5 py-2 font-medium text-[var(--text-primary)]">
                  {formatWeightTonnes(vehicle.payloadCapacityKg)}
                </td>
                <td className="px-2.5 py-2 text-[var(--text-secondary)]">
                  {vehicle.mileageKmPerLitre !== null
                    ? `${vehicle.mileageKmPerLitre} km/l`
                    : 'N/A'}
                </td>
                <td className="px-2.5 py-2 text-[var(--text-secondary)]">
                  {vehicle.currentHub}
                </td>
                <td
                  className={cn(
                    'px-2.5 py-2 font-semibold',
                    confirmedUtilizationPercent > 100
                      ? 'text-red-600'
                      : 'text-[var(--text-primary)]',
                  )}
                >
                  {confirmedUtilizationPercent}%
                </td>
                <td className="px-2.5 py-2 text-[var(--text-secondary)]">
                  {vehicle.spotQuotation
                    ? formatCurrencyInr(vehicle.spotQuotation.amountInr)
                    : '—'}
                </td>
                <td className="px-2.5 py-2">
                  <Badge
                    variant={
                      status === 'eligible'
                        ? 'positive'
                        : status === 'pending_verification'
                          ? 'warning'
                          : 'neutral'
                    }
                    className={cn(
                      'px-1.5 py-0 text-[10px]',
                      status === 'ineligible' &&
                        'border-red-200 bg-red-50 text-red-700',
                    )}
                  >
                    {status === 'eligible'
                      ? 'Eligible'
                      : status === 'pending_verification'
                        ? 'Pending'
                        : 'Ineligible'}
                  </Badge>
                </td>
                <td className="px-2.5 py-2 text-right">
                  <Button
                    variant={isPinned ? 'primary' : 'outline'}
                    size="sm"
                    onClick={() => onTogglePin(vehicle.id)}
                    className="h-6 px-2 text-[10px]"
                  >
                    {isPinned ? (
                      <PinOff className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <Pin className="h-3 w-3" aria-hidden="true" />
                    )}
                    {isPinned ? 'Unpin' : 'Pin'}
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-[10px] text-[var(--text-muted)]">
        Vehicles are compared as candidates only. Final recommendation requires running route and contribution evaluation.
      </p>
    </div>
  );
}
