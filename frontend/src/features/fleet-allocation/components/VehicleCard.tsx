import { AlertCircle, CheckCircle2, MapPin, Pin, PinOff, ShieldAlert } from 'lucide-react';
import { Badge, Button, type BadgeVariant } from '@/components/ui';
import { cn, formatCurrencyInr, formatWeightTonnes } from '@/utils';
import type {
  VehicleEligibilityAssessment,
  VehicleEligibilityStatus,
} from '../types/planning.types';

export interface VehicleCardProps {
  assessment: VehicleEligibilityAssessment;
  isFocused: boolean;
  onFocus: (vehicleId: string) => void;
  onTogglePin: (vehicleId: string) => void;
}

const statusMeta: Record<
  VehicleEligibilityStatus,
  { label: string; badgeVariant: BadgeVariant; borderClass: string; icon: typeof CheckCircle2 }
> = {
  eligible: {
    label: 'Eligible',
    badgeVariant: 'positive',
    borderClass: 'border-l-[var(--color-emerald-600)]',
    icon: CheckCircle2,
  },
  pending_verification: {
    label: 'Pending review',
    badgeVariant: 'warning',
    borderClass: 'border-l-[var(--color-orange-600)]',
    icon: ShieldAlert,
  },
  ineligible: {
    label: 'Ineligible',
    badgeVariant: 'neutral',
    borderClass: 'border-l-red-500',
    icon: AlertCircle,
  },
};

export function VehicleCard({
  assessment,
  isFocused,
  onFocus,
  onTogglePin,
}: VehicleCardProps) {
  const { vehicle, driver, status, reasons, warnings, confirmedUtilizationPercent, isPinned } =
    assessment;
  const meta = statusMeta[status];
  const StatusIcon = meta.icon;

  return (
    <div
      className={cn(
        'rounded-[var(--radius-md)] border border-l-[3px] bg-[var(--surface-card)] p-3 text-xs transition-colors',
        meta.borderClass,
        isPinned || isFocused
          ? 'border-[var(--color-teal-700)] bg-[var(--color-teal-50)]/45 ring-1 ring-[var(--color-teal-700)]/20'
          : 'border-[var(--border-default)] hover:bg-[var(--surface-subtle)]',
      )}
    >
      {/* Header row */}
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={() => onFocus(vehicle.id)}
          className="min-w-0 text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-teal-700)]"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-xs font-bold text-[var(--text-primary)]">
              {vehicle.id}
            </span>
            <Badge
              variant={vehicle.ownershipType === 'leased' ? 'brand' : 'neutral'}
              className={cn(
                'px-1.5 py-0 text-[10px]',
                vehicle.ownershipType === 'spot' &&
                  'border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]',
              )}
            >
              {vehicle.ownershipType === 'leased' ? 'Leased' : 'Spot'}
            </Badge>
            <Badge
              variant={meta.badgeVariant}
              className={cn(
                'gap-1 px-1.5 py-0 text-[10px]',
                status === 'ineligible' &&
                  'border-red-200 bg-red-50 text-red-700',
              )}
            >
              <StatusIcon className="h-3 w-3" aria-hidden="true" />
              {meta.label}
            </Badge>
          </div>
          <p className="mt-1 truncate text-[11px] font-medium text-[var(--text-secondary)]">
            {vehicle.vehicleType}
          </p>
        </button>

        <Button
          variant={isPinned ? 'primary' : 'outline'}
          size="sm"
          onClick={() => onTogglePin(vehicle.id)}
          title={isPinned ? 'Unpin vehicle constraint' : 'Pin as hard planning constraint'}
          className="h-6 shrink-0 px-2 text-[10px]"
        >
          {isPinned ? (
            <>
              <PinOff className="h-3 w-3" aria-hidden="true" />
              Pinned
            </>
          ) : (
            <>
              <Pin className="h-3 w-3" aria-hidden="true" />
              Pin
            </>
          )}
        </Button>
      </div>

      {/* Specs grid */}
      <dl className="mt-2 grid grid-cols-3 gap-x-2 gap-y-1 border-t border-[var(--border-subtle)] pt-2 text-[10px]">
        <div>
          <dt className="text-[var(--text-subtle)]">Capacity</dt>
          <dd className="font-semibold text-[var(--text-primary)]">
            {formatWeightTonnes(vehicle.payloadCapacityKg)}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--text-subtle)]">Mileage</dt>
          <dd className="font-semibold text-[var(--text-primary)]">
            {vehicle.mileageKmPerLitre !== null
              ? `${vehicle.mileageKmPerLitre} km/l`
              : 'N/A'}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--text-subtle)]">Utilization</dt>
          <dd
            className={cn(
              'font-semibold',
              confirmedUtilizationPercent > 100
                ? 'text-red-600'
                : 'text-[var(--text-primary)]',
            )}
          >
            {confirmedUtilizationPercent}%
          </dd>
        </div>
        <div>
          <dt className="text-[var(--text-subtle)]">Location</dt>
          <dd className="flex items-center gap-0.5 font-medium text-[var(--text-secondary)]">
            <MapPin className="h-2.5 w-2.5 shrink-0 text-[var(--text-subtle)]" aria-hidden="true" />
            {vehicle.currentHub}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--text-subtle)]">Status</dt>
          <dd className="font-medium capitalize text-[var(--text-secondary)]">
            {vehicle.availabilityStatus.replace('_', ' ')}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--text-subtle)]">Driver</dt>
          <dd className="font-medium capitalize text-[var(--text-secondary)]">
            {driver ? driver.availabilityStatus.replace('_', ' ') : 'None'}
          </dd>
        </div>
      </dl>

      {/* Spot quotation block */}
      {vehicle.spotQuotation ? (
        <div className="mt-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-[10px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-[var(--text-secondary)]">
              Spot quote ({vehicle.spotQuotation.quotationId})
            </span>
            <span className="font-bold text-[var(--text-primary)]">
              {formatCurrencyInr(vehicle.spotQuotation.amountInr)}
            </span>
          </div>
          <p className="mt-0.5 text-[var(--text-muted)]">
            Scope: {vehicle.spotQuotation.applicableFreightIds.join(', ')} ·{' '}
            Incl.: {vehicle.spotQuotation.includedExpenses.join(', ')}
          </p>
        </div>
      ) : null}

      {/* Explanation text */}
      <p
        className={cn(
          'mt-2 text-[10px] leading-snug',
          status === 'ineligible'
            ? 'text-red-700'
            : status === 'pending_verification'
              ? 'text-[var(--color-amber-800)]'
              : 'text-[var(--color-emerald-700)]',
        )}
      >
        {reasons[0]}
      </p>
      {status === 'eligible' && warnings.length > 0 ? (
        <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">{warnings[0]}</p>
      ) : null}
    </div>
  );
}
