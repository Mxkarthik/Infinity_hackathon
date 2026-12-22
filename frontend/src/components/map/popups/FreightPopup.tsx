import { ArrowRight, CalendarClock, X } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { formatCurrencyInr, formatWeightTonnes } from '@/utils';
import { FREIGHT_STATUS_LABELS } from '../map.config';
import type { SelectedFreightPopupDetails } from '../map.types';

export interface FreightPopupProps {
  freight: SelectedFreightPopupDetails;
  onDismiss: () => void;
  onPlanTrip?: (freightId: string) => void;
}

/**
 * Polished non-blocking Fleet AI freight summary card.
 * Explicitly distinguishes synthetic demonstration data — never shows "Live" for mocks.
 */
export function FreightPopup({ freight, onDismiss, onPlanTrip }: FreightPopupProps) {
  const badgeVariant =
    freight.availabilityStatus === 'confirmed'
      ? 'positive'
      : freight.availabilityStatus === 'available'
        ? 'brand'
        : freight.availabilityStatus === 'unconfirmed'
          ? 'warning'
          : 'neutral';

  return (
    <div
      role="dialog"
      aria-label={`Selected freight ${freight.id}`}
      className="absolute right-3 bottom-9 z-10 w-[268px] max-w-[calc(100%-1.5rem)] rounded-[12px] border border-[var(--border-default)] bg-white p-3.5 text-xs shadow-[var(--shadow-elevated)]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[11px] font-bold text-[#071827]">
              {freight.id}
            </span>
            <Badge variant={badgeVariant} className="text-[9px]">
              {FREIGHT_STATUS_LABELS[freight.availabilityStatus]}
            </Badge>
          </div>
          <p className="mt-1 truncate text-[13px] font-semibold text-[#071827]">
            {freight.cargoCategory}
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close freight summary card"
          className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <p className="mt-2 flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)]">
        <span className="font-semibold text-[#071827]">{freight.origin}</span>
        <ArrowRight className="h-3 w-3 shrink-0 text-[var(--text-subtle)]" aria-hidden="true" />
        <span className="font-semibold text-[#071827]">{freight.destination}</span>
      </p>

      <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px]">
        <div>
          <span className="block text-[10px] text-[var(--text-muted)]">Cargo weight</span>
          <span className="font-semibold text-[#071827]">
            {formatWeightTonnes(freight.weightKg)}
          </span>
        </div>
        <div className="text-right">
          <span className="block text-[10px] text-[var(--text-muted)]">Quoted freight</span>
          <span className="font-bold text-[#071827]">
            {formatCurrencyInr(freight.quotedRevenueInr)}
          </span>
        </div>
      </div>

      {freight.pickupWindowLabel && (
        <p className="mt-2 flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
          <CalendarClock className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{freight.pickupWindowLabel}</span>
        </p>
      )}

      <p className="mt-1.5 text-[10px] text-[var(--text-subtle)]">
        {freight.dataSourceLabel ?? 'Synthetic demonstration data'}
        {freight.isSynthetic ? ' · Not live' : ''}
      </p>

      {onPlanTrip && (
        <Button
          variant="primary"
          size="sm"
          className="mt-3 w-full bg-[#0d9488] hover:bg-[#0a6d65]"
          onClick={() => onPlanTrip(freight.id)}
        >
          Plan Trip
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
