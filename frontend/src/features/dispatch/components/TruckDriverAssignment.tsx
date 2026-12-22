import { CheckCircle2, Truck, UserCheck } from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import type {
  DriverRecord,
  FleetCandidateRecord,
} from '@/features/fleet-allocation/types/planning.types';
import { formatDateTimeShort, formatWeightTonnes } from '@/utils';

export interface TruckDriverAssignmentProps {
  vehicle: FleetCandidateRecord | null;
  drivers: readonly DriverRecord[];
  selectedDriverId: string | null;
  outboundCargoKg: number;
  returnCargoKg: number;
  plannedDepartureIso: string;
  estimatedOutboundArrivalIso: string;
  estimatedReturnPickupIso: string | null;
  estimatedReturnArrivalIso: string | null;
  isVehicleAlreadyAssigned: boolean;
  canOpenReview: boolean;
  blockedReason?: string | null;
  onSelectDriver: (driverId: string) => void;
  onReviewAndAssign: () => void;
}

export function TruckDriverAssignment({
  vehicle,
  drivers,
  selectedDriverId,
  outboundCargoKg,
  returnCargoKg,
  plannedDepartureIso,
  estimatedOutboundArrivalIso,
  estimatedReturnPickupIso,
  estimatedReturnArrivalIso,
  isVehicleAlreadyAssigned,
  canOpenReview,
  blockedReason,
  onSelectDriver,
  onReviewAndAssign,
}: TruckDriverAssignmentProps) {
  return (
    <Card className="space-y-3 p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UserCheck className="h-4 w-4 text-[var(--color-teal-700)]" aria-hidden="true" />
          <div>
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">
              Truck &amp; driver assignment (demo)
            </h3>
            <p className="text-[10px] text-[var(--text-muted)]">
              Requires explicit owner approval — never auto-assigned by the optimizer
            </p>
          </div>
        </div>
        <Badge variant={isVehicleAlreadyAssigned ? 'positive' : 'neutral'}>
          {isVehicleAlreadyAssigned ? 'Assigned (Demo)' : 'Awaiting approval'}
        </Badge>
      </div>

      {/* Vehicle summary */}
      {vehicle ? (
        <div className="grid grid-cols-2 gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 sm:grid-cols-4 text-[11px]">
          <div>
            <p className="text-[10px] text-[var(--text-muted)]">Vehicle ID</p>
            <p className="flex items-center gap-1 font-mono font-bold text-[var(--text-primary)]">
              <Truck className="h-3.5 w-3.5 text-[var(--color-teal-700)]" aria-hidden="true" />
              {vehicle.id}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-[var(--text-muted)]">Ownership / Cap.</p>
            <p className="font-semibold capitalize text-[var(--text-primary)]">
              {vehicle.ownershipType} · {formatWeightTonnes(vehicle.payloadCapacityKg)}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-[var(--text-muted)]">Outbound cargo</p>
            <p className="font-semibold text-[var(--text-primary)]">
              {formatWeightTonnes(outboundCargoKg)}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-[var(--text-muted)]">Potential return</p>
            <p className="font-semibold text-[var(--color-amber-800)]">
              {returnCargoKg > 0 ? formatWeightTonnes(returnCargoKg) : 'Empty return'}
            </p>
          </div>
        </div>
      ) : null}

      {/* Driver selection */}
      <label className="block space-y-1">
        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
          Select eligible driver reference (synthetic records only)
        </span>
        <select
          value={selectedDriverId ?? ''}
          onChange={(e) => onSelectDriver(e.target.value)}
          className="h-9 w-full rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--color-teal-700)] focus:outline-none"
        >
          <option value="">Choose a driver…</option>
          {drivers.map((d) => (
            <option key={d.driverId} value={d.driverId}>
              {d.driverId} · Vehicle {d.vehicleId} · {d.providerType.replace('_', ' ')} ·{' '}
              {d.availabilityStatus.replace('_', ' ')}
              {d.remainingPermittedDutyMinutes !== null
                ? ` (${d.remainingPermittedDutyMinutes} min demo duty)`
                : ' (duty unverified)'}
            </option>
          ))}
        </select>
      </label>

      {/* Schedule strip */}
      <dl className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
        <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] px-2.5 py-1.5">
          <dt className="text-[10px] text-[var(--text-muted)]">Planned departure</dt>
          <dd className="font-medium text-[var(--text-primary)]">
            {formatDateTimeShort(plannedDepartureIso)} IST
          </dd>
        </div>
        <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] px-2.5 py-1.5">
          <dt className="text-[10px] text-[var(--text-muted)]">Est. outbound arrival</dt>
          <dd className="font-medium text-[var(--text-primary)]">
            {formatDateTimeShort(estimatedOutboundArrivalIso)} IST
          </dd>
        </div>
        <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] px-2.5 py-1.5">
          <dt className="text-[10px] text-[var(--text-muted)]">Est. return pickup</dt>
          <dd className="font-medium text-[var(--text-primary)]">
            {estimatedReturnPickupIso
              ? `${formatDateTimeShort(estimatedReturnPickupIso)} IST`
              : 'Unresolved'}
          </dd>
        </div>
        <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] px-2.5 py-1.5">
          <dt className="text-[10px] text-[var(--text-muted)]">Est. return arrival</dt>
          <dd className="font-medium text-[var(--text-primary)]">
            {estimatedReturnArrivalIso
              ? `${formatDateTimeShort(estimatedReturnArrivalIso)} IST`
              : 'Unresolved'}
          </dd>
        </div>
      </dl>

      <p className="text-[10px] text-[var(--text-muted)]">
        Legal driving-hour compliance is not claimed where duty logs are unverified.
        Loading, waiting, repositioning, and rest buffers remain subject to operational
        confirmation before real dispatch.
      </p>

      {blockedReason ? (
        <p className="text-[11px] font-medium text-red-700">{blockedReason}</p>
      ) : null}

      <div className="flex justify-end">
        <Button
          variant="primary"
          disabled={!canOpenReview}
          onClick={onReviewAndAssign}
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          Review and Assign Truck and Driver
        </Button>
      </div>
    </Card>
  );
}
