import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Database,
  MapPin,
  Package,
  ShieldAlert,
  Truck,
  X,
} from 'lucide-react';
import { FREIGHT_STATUS_LABELS } from '@/components/map/map.config';
import { Badge, Button, type BadgeVariant } from '@/components/ui';
import type {
  FreightAvailabilityStatus,
  FreightOpportunity,
  FreightVerificationStatus,
} from '@/types';
import {
  formatCurrencyInr,
  formatDateTimeShort,
  formatPickupWindow,
  formatWeightKg,
  formatWeightTonnes,
} from '@/utils';

export interface FreightDetailsCardProps {
  freight: FreightOpportunity;
  onClose?: () => void;
  onPlanShipment?: (freight: FreightOpportunity) => void;
  isSelectedForPlanning?: boolean;
  readOnly?: boolean;
}

const statusBadgeVariant: Record<FreightAvailabilityStatus, BadgeVariant> = {
  confirmed: 'positive',
  available: 'brand',
  unconfirmed: 'warning',
  unavailable: 'neutral',
};

const verificationLabels: Record<FreightVerificationStatus, string> = {
  verified_demo: 'Verified demo',
  pending_verification: 'Pending verification',
  unverified: 'Unverified demo',
};

export function FreightDetailsCard({
  freight,
  onClose,
  onPlanShipment,
  isSelectedForPlanning = false,
  readOnly = false,
}: FreightDetailsCardProps) {
  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--surface-card)] p-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-xs font-bold text-[var(--text-primary)]">
              {freight.id}
            </span>
            <Badge variant={statusBadgeVariant[freight.availabilityStatus]}>
              {FREIGHT_STATUS_LABELS[freight.availabilityStatus]}
            </Badge>
            {freight.demoTag ? <Badge variant="neutral">{freight.demoTag}</Badge> : null}
          </div>
          <h3 className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
            {freight.cargoCategory}
          </h3>
        </div>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shipment details"
            className="rounded-[var(--radius-sm)] p-1 text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Origin -> Destination strip */}
      <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
        <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--color-emerald-600)]" aria-hidden="true" />
        <span className="font-semibold text-[var(--text-primary)]">{freight.origin}</span>
        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-subtle)]" aria-hidden="true" />
        <span className="font-semibold text-[var(--text-primary)]">{freight.destination}</span>
      </div>

      {/* Key numbers */}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2">
          <p className="text-[10px] font-medium text-[var(--text-muted)]">Cargo weight</p>
          <p className="text-sm font-bold text-[var(--text-primary)]">
            {formatWeightTonnes(freight.weightKg)}
          </p>
          <p className="text-[10px] text-[var(--text-subtle)]">
            {formatWeightKg(freight.weightKg)}
          </p>
        </div>
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2">
          <p className="text-[10px] font-medium text-[var(--text-muted)]">Quoted revenue</p>
          <p className="text-sm font-bold text-[var(--text-primary)]">
            {formatCurrencyInr(freight.quotedRevenueInr, freight.currency)}
          </p>
          <p className="text-[10px] text-[var(--text-subtle)]">
            Allowance: {freight.deliveryAllowanceMinutes} min
          </p>
        </div>
      </div>

      {/* Metadata details list */}
      <dl className="space-y-1.5 text-xs">
        <div className="flex items-start gap-2">
          <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <dt className="text-[10px] font-medium text-[var(--text-muted)]">Pickup window</dt>
            <dd className="text-[var(--text-primary)]">
              {formatPickupWindow(freight.pickupWindowStart, freight.pickupWindowEnd)}
            </dd>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <Package className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <dt className="text-[10px] font-medium text-[var(--text-muted)]">Delivery deadline</dt>
            <dd className="text-[var(--text-primary)]">
              {formatDateTimeShort(freight.deliveryDeadline)} IST
            </dd>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <Truck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <dt className="text-[10px] font-medium text-[var(--text-muted)]">Required vehicle</dt>
            <dd className="text-[var(--text-primary)]">{freight.requiredVehicleType}</dd>
          </div>
        </div>
        <div className="flex items-start gap-2">
          {freight.verificationStatus === 'verified_demo' ? (
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-emerald-600)]" aria-hidden="true" />
          ) : (
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-orange-600)]" aria-hidden="true" />
          )}
          <div className="min-w-0 flex-1">
            <dt className="text-[10px] font-medium text-[var(--text-muted)]">Verification</dt>
            <dd className="text-[var(--text-primary)]">
              {verificationLabels[freight.verificationStatus]}
            </dd>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <Database className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <dt className="text-[10px] font-medium text-[var(--text-muted)]">Data source</dt>
            <dd className="text-[var(--text-secondary)]">
              {freight.dataSource}
              {freight.isSynthetic ? ' · Synthetic record' : ''}
            </dd>
          </div>
        </div>
      </dl>

      {/* Primary CTA */}
      {!readOnly && onPlanShipment ? (
        <Button
          variant="primary"
          className="mt-1 w-full"
          onClick={() => onPlanShipment(freight)}
        >
          {isSelectedForPlanning ? 'Open in Fleet Planning' : 'Plan This Shipment'}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}
