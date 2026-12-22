import { Badge, type BadgeVariant } from '@/components/ui';
import { formatDateTimeShort } from '@/utils';
import type {
  DriverAvailabilityStatus,
  DriverRecord,
} from '../types/planning.types';

export interface DriverAvailabilityPanelProps {
  drivers: readonly DriverRecord[];
}

const driverBadgeVariant: Record<DriverAvailabilityStatus, BadgeVariant> = {
  available: 'positive',
  standby: 'brand',
  unconfirmed: 'warning',
  on_trip: 'neutral',
  unavailable: 'neutral',
};

export function DriverAvailabilityPanel({ drivers }: DriverAvailabilityPanelProps) {
  return (
    <div className="space-y-2 text-xs">
      <p className="text-[10px] text-[var(--text-muted)]">
        Synthetic driver records. Legal driving-hour compliance is not claimed where
        permitted duty duration is missing or unverified. Final assignment occurs only
        after strategy approval.
      </p>

      <ul className="space-y-1.5" aria-label="Driver availability records">
        {drivers.map((driver) => (
          <li
            key={driver.driverId}
            className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[11px] font-bold text-[var(--text-primary)]">
                  {driver.driverId}
                </span>
                <span className="text-[10px] text-[var(--text-muted)]">
                  ({driver.vehicleId})
                </span>
                <Badge variant="neutral" className="px-1.5 py-0 text-[9px]">
                  {driver.providerType === 'vendor_provided'
                    ? 'Vendor-provided'
                    : 'Owner-provided'}
                </Badge>
              </div>
              <Badge
                variant={driverBadgeVariant[driver.availabilityStatus]}
                className="px-1.5 py-0 text-[10px] capitalize"
              >
                {driver.availabilityStatus.replace('_', ' ')}
              </Badge>
            </div>

            <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
              <span>
                Earliest:{' '}
                {driver.earliestAvailableDepartureIso
                  ? `${formatDateTimeShort(driver.earliestAvailableDepartureIso)} IST`
                  : 'Pending'}
              </span>
              <span>
                Duty remaining:{' '}
                {driver.remainingPermittedDutyMinutes !== null
                  ? `${driver.remainingPermittedDutyMinutes} min (demo)`
                  : 'Unverified'}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
