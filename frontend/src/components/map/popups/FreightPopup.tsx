import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Clock,
  Loader2,
  RotateCcw,
  Route,
  Truck,
  X,
} from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import {
  VEHICLE_CLASS_OPTIONS,
  type PricingSourceClassification,
  type VehicleClassId,
} from '@/services/api/pricing.api';
import { formatCurrencyInr, formatWeightTonnes } from '@/utils';
import { FREIGHT_STATUS_LABELS } from '../map.config';
import type { SelectedFreightPopupDetails } from '../map.types';

export interface FreightPopupProps {
  freight: SelectedFreightPopupDetails;
  onDismiss: () => void;
  onPlanTrip?: (freightId: string) => void;
  rightOffsetPx?: number;
}

const CLASSIFICATION_META: Record<
  PricingSourceClassification,
  { label: string; variant: 'positive' | 'brand' | 'warning' | 'neutral' }
> = {
  verified_carrier_quote: { label: 'Verified carrier quote', variant: 'positive' },
  published_market_benchmark: { label: 'Published market benchmark', variant: 'brand' },
  calculated_market_estimate: { label: 'Calculated market estimate', variant: 'warning' },
  pricing_unavailable: { label: 'Pricing unavailable', variant: 'neutral' },
};

function formatDurationMinutes(minutes: number): string {
  const rounded = Math.max(1, Math.round(minutes));
  const hrs = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (hrs === 0) return `${mins} min`;
  if (mins === 0) return `${hrs} hr`;
  return `${hrs}h ${mins}m`;
}

function formatUpdatedDate(iso: string | undefined): string {
  if (!iso) return 'Unavailable';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

/**
 * Contextual Fleet AI freight & vehicle details card.
 * Displays source-backed market pricing, road distance/duration, one-way vs round-trip
 * pricing, truck class selection, and transparent source classification.
 */
export function FreightPopup({
  freight,
  onDismiss,
  onPlanTrip,
  rightOffsetPx = 12,
}: FreightPopupProps) {
  const mp = freight.marketPricing;

  const badgeVariant =
    freight.availabilityStatus === 'confirmed'
      ? 'positive'
      : freight.availabilityStatus === 'available'
        ? 'brand'
        : freight.availabilityStatus === 'unconfirmed'
          ? 'warning'
          : 'neutral';

  const dockAwareTopLeft = rightOffsetPx > 24;
  const classification = mp?.estimate?.sourceClassification ?? 'calculated_market_estimate';
  const classificationMeta =
    mp?.status === 'unavailable'
      ? CLASSIFICATION_META.pricing_unavailable
      : CLASSIFICATION_META[classification];

  const cardWidthClass = mp ? 'w-[348px]' : 'w-[274px]';

  return (
    <div
      role="dialog"
      aria-label={`Selected freight ${freight.id}`}
      style={dockAwareTopLeft ? { left: '16px', top: '16px' } : { left: '16px', top: '16px' }}
      className={`absolute z-10 ${cardWidthClass} max-h-[calc(100%-32px)] max-w-[calc(100%-2rem)] overflow-y-auto rounded-[14px] border border-[#e2e8f0] bg-white/95 p-3.5 text-xs shadow-[0_1px_3px_rgba(15,23,42,0.06),0_12px_28px_-10px_rgba(15,23,42,0.18)] backdrop-blur-md`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[11px] font-bold text-[#0b292c]">
              {freight.id}
            </span>
            <Badge variant={mp ? classificationMeta.variant : badgeVariant} className="text-[9px]">
              {mp ? classificationMeta.label : FREIGHT_STATUS_LABELS[freight.availabilityStatus]}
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

      {/* Origin -> Destination (with destination switcher when marketPricing is active) */}
      <div className="mt-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/85 px-2.5 py-2 text-[11px] text-[var(--text-secondary)]">
        <div className="flex items-center justify-between gap-1.5">
          <span className="font-semibold text-[#0b292c]">{freight.origin}</span>
          <ArrowRight className="h-3 w-3 shrink-0 text-[#0d8874]" aria-hidden="true" />
          {mp && mp.onChangeDestination && mp.availableDestinations.length > 0 ? (
            <select
              aria-label="Select destination hub"
              value={mp.selectedDestination}
              onChange={(e) => mp.onChangeDestination?.(e.target.value)}
              className="max-w-[140px] rounded border border-[#cbd5e1] bg-white px-1.5 py-0.5 text-[11px] font-semibold text-[#0b292c] outline-none focus:border-[#0f766e]"
            >
              {mp.availableDestinations
                .filter((city) => city !== freight.origin)
                .map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
            </select>
          ) : (
            <span className="font-semibold text-[#0b292c]">{freight.destination}</span>
          )}
        </div>

        {mp?.estimate ? (
          <div className="mt-1.5 flex items-center justify-between border-t border-[#e2e8f0]/80 pt-1.5 text-[10.5px] text-[#475569]">
            <span className="inline-flex items-center gap-1">
              <Route className="h-3 w-3 text-[#0f766e]" aria-hidden="true" />
              <strong className="text-[#0f172a]">{mp.estimate.distanceKm.toLocaleString('en-IN')} km</strong> road
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3 text-[#0f766e]" aria-hidden="true" />
              {formatDurationMinutes(mp.estimate.durationMinutes)}
            </span>
          </div>
        ) : null}
      </div>

      {/* Truck type & Cargo weight */}
      {mp ? (
        <div className="mt-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={`vehicle-class-${freight.id}`}
              className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#475569]"
            >
              <Truck className="h-3 w-3 text-[#0f766e]" aria-hidden="true" />
              Truck class
            </label>
            <select
              id={`vehicle-class-${freight.id}`}
              value={mp.selectedVehicleClassId}
              onChange={(e) => mp.onChangeVehicleClass?.(e.target.value as VehicleClassId)}
              className="rounded border border-[#cbd5e1] bg-white px-2 py-1 text-[11px] font-medium text-[#0f172a] outline-none focus:border-[#0f766e]"
            >
              {VEHICLE_CLASS_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label} ({opt.payloadTonnes}t)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-[var(--radius-md)] border border-[#e2e8f0] bg-[#f8fafc] px-2.5 py-1.5 text-[11px]">
            <div>
              <span className="block text-[10px] text-[var(--text-muted)]">Cargo weight</span>
              <span className="font-semibold text-[#0b292c]">
                {freight.weightKg > 0 ? formatWeightTonnes(freight.weightKg) : 'Not specified'}
              </span>
            </div>
            <div className="text-right">
              <span className="block text-[10px] text-[var(--text-muted)]">Booking status</span>
              <span className="font-semibold text-[#92400e]">
                {freight.verificationStatus ?? 'Unverified live'}
              </span>
            </div>
          </div>

          {mp.estimate?.capacityExceeded ? (
            <p className="flex items-center gap-1.5 rounded-md border border-[#fecaca] bg-[#fef2f2] px-2 py-1 text-[10.5px] font-medium text-[#b91c1c]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Cargo ({formatWeightTonnes(freight.weightKg)}) exceeds {mp.estimate.vehicleClass.payloadTonnes}t payload
            </p>
          ) : null}

          {/* Loading / Unavailable / Market Pricing Breakdown */}
          {mp.status === 'loading' ? (
            <div className="flex items-center justify-center gap-2 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] py-4 text-[11px] text-[#475569]">
              <Loader2 className="h-4 w-4 animate-spin text-[#0f766e]" aria-hidden="true" />
              Calculating road route &amp; market rate...
            </div>
          ) : mp.status === 'unavailable' ? (
            <div className="rounded-lg border border-[#fde68a] bg-[#fffbeb] p-2.5 text-[11px] text-[#92400e]">
              <p className="font-semibold">Market pricing unavailable</p>
              <p className="mt-0.5 text-[10.5px] opacity-90">
                {mp.errorMessage ?? 'Live road routing or pricing benchmark could not be reached.'}
              </p>
              {mp.onRetry ? (
                <button
                  type="button"
                  onClick={mp.onRetry}
                  className="mt-2 inline-flex items-center gap-1 rounded bg-white px-2 py-1 text-[10.5px] font-semibold text-[#0f766e] ring-1 ring-[#cbd5e1] hover:bg-[#f8fafc]"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Retry estimate
                </button>
              ) : null}
            </div>
          ) : mp.estimate ? (
            <div className="space-y-2 rounded-lg border border-[#e2e8f0] bg-white p-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="block text-[10px] text-[var(--text-muted)]">
                    One-way market ({mp.estimate.gstMode})
                  </span>
                  <span className="font-display text-sm font-bold text-[#006452]">
                    {formatCurrencyInr(mp.estimate.oneWay.totalMarketPriceInr)}
                  </span>
                  <span className="block text-[10px] text-[#64748b]">
                    ₹{mp.estimate.oneWay.pricePerKmInr}/km · OpEx {formatCurrencyInr(mp.estimate.oneWay.operatingCostInr)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="block text-[10px] text-[var(--text-muted)]">
                    Round-trip market
                  </span>
                  <span className="font-display text-sm font-bold text-[#0f172a]">
                    {formatCurrencyInr(mp.estimate.roundTrip.totalMarketPriceInr)}
                  </span>
                  <span className="block text-[10px] text-[#64748b]">
                    ₹{mp.estimate.roundTrip.pricePerKmInr}/km · OpEx {formatCurrencyInr(mp.estimate.roundTrip.operatingCostInr)}
                  </span>
                </div>
              </div>

              {mp.estimate.publishedBenchmark ? (
                <div className="rounded border border-[#bfdbfe] bg-[#eff6ff] px-2 py-1 text-[10px] text-[#1e40af]">
                  <strong>{mp.estimate.publishedBenchmark.source}:</strong>{' '}
                  {formatCurrencyInr(mp.estimate.publishedBenchmark.roundTripRangeInr[0])} –{' '}
                  {formatCurrencyInr(mp.estimate.publishedBenchmark.roundTripRangeInr[1])} (18t RT)
                </div>
              ) : null}

              <div className="border-t border-[#f1f5f9] pt-1.5 text-[10px] text-[#64748b]">
                <p className="truncate">
                  Diesel: ₹{mp.estimate.costBreakdownOneWay.dieselPriceInrPerL}/L · Toll: ₹{mp.estimate.costBreakdownOneWay.tollPerKmInr}/km
                </p>
                <p className="mt-0.5 truncate">
                  Source: {mp.estimate.pricingSourceLabel}
                </p>
                <p className="mt-0.5 flex items-center justify-between gap-1">
                  <span>Updated: {formatUpdatedDate(mp.estimate.benchmarkUpdatedAt)}</span>
                  {mp.estimate.isCached ? (
                    <span className="rounded bg-[#f1f5f9] px-1.5 py-0.5 text-[9px] font-medium text-[#475569]">
                      Cached route
                    </span>
                  ) : null}
                </p>
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <>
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
            {freight.dataSourceLabel ?? 'Market benchmark dataset'}
          </p>
        </>
      )}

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
