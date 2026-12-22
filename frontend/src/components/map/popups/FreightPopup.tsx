import { ArrowRight, CalendarClock, X } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { formatCurrencyInr, formatWeightTonnes } from '@/utils';
import { FREIGHT_STATUS_LABELS } from '../map.config';
import type { SelectedFreightPopupDetails } from '../map.types';

export interface FreightPopupProps {
  freight: SelectedFreightPopupDetails;
  onDismiss: () => void;
  onPlanTrip?: (freightId: string) => void;
  rightOffsetPx?: number;
}

/**
 * Polished non-blocking Fleet AI freight summary card.
 * Explicitly distinguishes synthetic demonstration data — never shows "Live" for mocks.
 */
export function FreightPopup({
  freight,
  onDismiss,
  onPlanTrip,
  rightOffsetPx = 12,
}: FreightPopupProps) {
  const badgeVariant =
    freight.availabilityStatus === 'confirmed'
      ? 'positive'
      : freight.availabilityStatus === 'available'
        ? 'brand'
        : freight.availabilityStatus === 'unconfirmed'
          ? 'warning'
          : 'neutral';

  const dockAwareTopLeft = rightOffsetPx > 24;

  return (
    <div
      role="dialog"
      aria-label={`Selected freight ${freight.id}`}
      style={dockAwareTopLeft ? { left: '16px', top: '16px' } : { left: '16px', top: '16px' }}
      className="absolute z-10 w-[274px] max-w-[calc(100%-2rem)] rounded-[14px] border border-[#e2e8f0] bg-white p-3.5 text-xs shadow-[0_1px_3px_rgba(15,23,42,0.06),0_12px_28px_-10px_rgba(15,23,42,0.18)]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[11px] font-bold text-[#0b292c]">
              {freight.id}
            </span>
            <Badge variant={badgeVariant} className="text-[9px]">
              {FREIGHT_STATUS_LABELS[freight.availabilityStatus]}
            </Badge>
          </div>
          <p className="font-display mt-1 truncate text-[14px] font-bold text-[#0b292c]">
            {freight.cargoCategory}
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close freight summary card"
          className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[#0b292c]/6 hover:text-[#0b292c]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <p className="mt-2 flex items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/85 px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)]">
        <span className="font-semibold text-[#0b292c]">{freight.origin}</span>
        <ArrowRight className="h-3 w-3 shrink-0 text-[#0d8874]" aria-hidden="true" />
        <span className="font-semibold text-[#0b292c]">{freight.destination}</span>
      </p>

      <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px]">
        <div>
          <span className="block text-[10px] text-[var(--text-muted)]">Cargo weight</span>
          <span className="font-display text-sm font-bold text-[#0b292c]">
            {formatWeightTonnes(freight.weightKg)}
          </span>
        </div>
        <div className="text-right">
          <span className="block text-[10px] text-[var(--text-muted)]">Quoted freight</span>
          <span className="font-display text-sm font-bold text-[#006452]">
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
          className="mt-3 w-full bg-[#006452] hover:bg-[#004e40]"
          onClick={() => onPlanTrip(freight.id)}
        >
          Plan Trip
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
