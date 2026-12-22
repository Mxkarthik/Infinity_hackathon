import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { REGION_DEFINITIONS } from '@/components/map/map.config';
import type { MapRegionId } from '@/components/map/map.types';
import { Button } from '@/components/ui';
import type { FreightFiltersState } from '@/stores';
import type { FreightAvailabilityStatus } from '@/types';

export interface FreightFiltersProps {
  filters: FreightFiltersState;
  cargoCategories: readonly string[];
  filtersActive: boolean;
  onChange: (partial: Partial<FreightFiltersState>) => void;
  onReset: () => void;
}

const STATUS_OPTIONS: ReadonlyArray<{
  value: FreightAvailabilityStatus | 'all';
  label: string;
}> = [
  { value: 'all', label: 'All statuses' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'available', label: 'Available' },
  { value: 'unconfirmed', label: 'Unconfirmed' },
  { value: 'unavailable', label: 'Unavailable' },
];

const inputClass =
  'h-8 w-full rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--surface-card)] px-2 text-xs text-[var(--text-primary)] focus:border-[var(--color-teal-700)] focus:outline-none';

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

export function FreightFilters({
  filters,
  cargoCategories,
  filtersActive,
  onChange,
  onReset,
}: FreightFiltersProps) {
  return (
    <div className="space-y-2.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-primary)]">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--color-teal-700)]" aria-hidden="true" />
          Filter opportunities
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={onReset}
          disabled={!filtersActive}
          className="h-6 px-2 text-[11px]"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          Reset
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="block text-[10px] font-medium text-[var(--text-muted)]">
            Origin
          </span>
          <select
            value={filters.origin}
            onChange={(e) => onChange({ origin: e.target.value as MapRegionId })}
            className={inputClass}
          >
            {REGION_DEFINITIONS.map((region) => (
              <option key={region.id} value={region.id}>
                {region.label}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[10px] font-medium text-[var(--text-muted)]">
            Destination
          </span>
          <select
            value={filters.destination}
            onChange={(e) => onChange({ destination: e.target.value as MapRegionId })}
            className={inputClass}
          >
            {REGION_DEFINITIONS.map((region) => (
              <option key={region.id} value={region.id}>
                {region.label}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[10px] font-medium text-[var(--text-muted)]">
            Cargo category
          </span>
          <select
            value={filters.cargoCategory}
            onChange={(e) => onChange({ cargoCategory: e.target.value })}
            className={inputClass}
          >
            <option value="all">All categories</option>
            {cargoCategories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[10px] font-medium text-[var(--text-muted)]">
            Status
          </span>
          <select
            value={filters.availabilityStatus}
            onChange={(e) =>
              onChange({
                availabilityStatus: e.target.value as FreightAvailabilityStatus | 'all',
              })
            }
            className={inputClass}
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[10px] font-medium text-[var(--text-muted)]">
            Min weight (t)
          </span>
          <input
            type="number"
            min={0}
            step={1}
            placeholder="0"
            value={filters.minWeightTonnes ?? ''}
            onChange={(e) => onChange({ minWeightTonnes: parseOptionalNumber(e.target.value) })}
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="block text-[10px] font-medium text-[var(--text-muted)]">
            Max weight (t)
          </span>
          <input
            type="number"
            min={0}
            step={1}
            placeholder="Any"
            value={filters.maxWeightTonnes ?? ''}
            onChange={(e) => onChange({ maxWeightTonnes: parseOptionalNumber(e.target.value) })}
            className={inputClass}
          />
        </label>
      </div>
    </div>
  );
}
