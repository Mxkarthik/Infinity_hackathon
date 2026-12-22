import { AlertCircle, ArrowRight, CheckCircle2, ShieldAlert } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import type { ReturnCompatibilityResult } from '@/types/returnJourney.types';
import {
  cn,
  formatCurrencyInr,
  formatPickupWindow,
  formatWeightTonnes,
} from '@/utils';

export interface ReturnFreightCardProps {
  result: ReturnCompatibilityResult;
  isSelected: boolean;
  onSelect: (freightId: string) => void;
  onEvaluate: (freightId: string) => void;
}

export function ReturnFreightCard({
  result,
  isSelected,
  onSelect,
  onEvaluate,
}: ReturnFreightCardProps) {
  const { freight, isCompatible, reasons, returnCapacityUtilizationPercent } = result;

  return (
    <div
      className={cn(
        'rounded-[var(--radius-md)] border border-l-[3px] bg-[var(--surface-card)] p-3 text-xs transition-colors',
        !isCompatible
          ? 'border-l-red-500'
          : freight.availabilityStatus === 'confirmed'
            ? 'border-l-[var(--color-emerald-600)]'
            : 'border-l-[var(--color-orange-600)]',
        isSelected
          ? 'border-[var(--color-teal-700)] bg-[var(--color-teal-50)]/50 ring-1 ring-[var(--color-teal-700)]/20'
          : 'border-[var(--border-default)] hover:bg-[var(--surface-subtle)]',
      )}
    >
      <button
        type="button"
        onClick={() => onSelect(freight.id)}
        className="w-full text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-teal-700)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[11px] font-bold text-[var(--text-primary)]">
              {freight.id}
            </span>
            {freight.reusedFromPhase02 ? (
              <Badge variant="neutral" className="px-1.5 py-0 text-[9px]">
                Phase 02
              </Badge>
            ) : null}
          </div>
          <Badge
            variant={!isCompatible ? 'neutral' : 'warning'}
            className={cn(
              'gap-1 px-1.5 py-0 text-[10px]',
              !isCompatible && 'border-red-200 bg-red-50 text-red-700',
            )}
          >
            {!isCompatible ? (
              <AlertCircle className="h-3 w-3" aria-hidden="true" />
            ) : freight.availabilityStatus === 'confirmed' ? (
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            ) : (
              <ShieldAlert className="h-3 w-3" aria-hidden="true" />
            )}
            {!isCompatible ? 'Incompatible' : freight.availabilityStatus}
          </Badge>
        </div>

        <p className="mt-1 font-semibold text-[var(--text-primary)]">
          {freight.cargoCategory}
        </p>

        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
          <span>{freight.origin}</span>
          <ArrowRight className="h-3 w-3 text-[var(--text-subtle)]" aria-hidden="true" />
          <span>{freight.destination}</span>
        </div>

        <div className="mt-2 grid grid-cols-3 gap-1 text-[11px]">
          <div>
            <p className="text-[9px] text-[var(--text-subtle)]">Weight</p>
            <p className="font-semibold text-[var(--text-primary)]">
              {formatWeightTonnes(freight.weightKg)}
            </p>
          </div>
          <div>
            <p className="text-[9px] text-[var(--text-subtle)]">Revenue</p>
            <p className="font-semibold text-[var(--color-teal-700)]">
              {formatCurrencyInr(freight.quotedRevenueInr)}
            </p>
          </div>
          <div>
            <p className="text-[9px] text-[var(--text-subtle)]">Return util.</p>
            <p
              className={cn(
                'font-semibold',
                returnCapacityUtilizationPercent > 100
                  ? 'text-red-600'
                  : 'text-[var(--text-primary)]',
              )}
            >
              {returnCapacityUtilizationPercent}%
            </p>
          </div>
        </div>

        <p className="mt-1 text-[10px] text-[var(--text-muted)]">
          Pickup: {formatPickupWindow(freight.pickupWindowStartIso, freight.pickupWindowEndIso)}
        </p>

        <p
          className={cn(
            'mt-1.5 text-[10px] leading-snug',
            isCompatible ? 'text-[var(--color-amber-800)]' : 'text-red-700',
          )}
        >
          {reasons[0]}
        </p>
      </button>

      <div className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2">
        <span className="text-[9px] text-[var(--text-subtle)]">
          Repo.: ~{freight.estimatedRepositioningKm} km
        </span>
        <Button
          variant={isSelected ? 'primary' : 'outline'}
          size="sm"
          disabled={!isCompatible}
          onClick={() => onEvaluate(freight.id)}
          className="h-6 px-2 text-[10px]"
        >
          Evaluate This Return Load
        </Button>
      </div>
    </div>
  );
}
