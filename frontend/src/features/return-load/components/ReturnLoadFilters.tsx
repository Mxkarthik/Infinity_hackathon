import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui';
import type { ReturnLoadFiltersState } from '@/stores/returnJourney.store';

export interface ReturnLoadFiltersProps {
  filters: ReturnLoadFiltersState;
  destinations: readonly string[];
  cargoCategories: readonly string[];
  onChange: (partial: Partial<ReturnLoadFiltersState>) => void;
  onReset: () => void;
}

const inputClass =
  'h-7 w-full rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--surface-card)] px-2 text-[11px] text-[var(--text-primary)] focus:border-[var(--color-teal-700)] focus:outline-none';

export function ReturnLoadFilters({
  filters,
  destinations,
  cargoCategories,
  onChange,
  onReset,
}: ReturnLoadFiltersProps) {
  return (
    <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5 text-[11px]">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1 font-semibold text-[var(--text-primary)]">
          <SlidersHorizontal className="h-3 w-3 text-[var(--color-teal-700)]" aria-hidden="true" />
          Filter return freight
        </span>
        <Button variant="ghost" size="sm" className="h-5 px-1.5 text-[10px]" onClick={onReset}>
          <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
          Reset
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-0.5">
          <span className="text-[10px] text-[var(--text-muted)]">Destination</span>
          <select
            value={filters.destination}
            onChange={(e) => onChange({ destination: e.target.value })}
            className={inputClass}
          >
            <option value="all">All</option>
            {destinations.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-0.5">
          <span className="text-[10px] text-[var(--text-muted)]">Cargo</span>
          <select
            value={filters.cargoCategory}
            onChange={(e) => onChange({ cargoCategory: e.target.value })}
            className={inputClass}
          >
            <option value="all">All</option>
            {cargoCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-0.5">
          <span className="text-[10px] text-[var(--text-muted)]">Status</span>
          <select
            value={filters.availabilityStatus}
            onChange={(e) => onChange({ availabilityStatus: e.target.value })}
            className={inputClass}
          >
            <option value="all">All</option>
            <option value="available">Available</option>
            <option value="unconfirmed">Unconfirmed</option>
            <option value="confirmed">Confirmed</option>
          </select>
        </label>

        <label className="space-y-0.5">
          <span className="text-[10px] text-[var(--text-muted)]">Max weight (t)</span>
          <input
            type="number"
            min={0}
            step={1}
            placeholder="Any"
            value={filters.maxWeightTonnes ?? ''}
            onChange={(e) => {
              const raw = e.target.value.trim();
              const num = Number(raw);
              onChange({
                maxWeightTonnes: raw && Number.isFinite(num) && num >= 0 ? num : null,
              });
            }}
            className={inputClass}
          />
        </label>
      </div>

      <label className="inline-flex items-center gap-1.5 text-[10px] text-[var(--text-secondary)]">
        <input
          type="checkbox"
          checked={filters.compatibleOnly}
          onChange={(e) => onChange({ compatibleOnly: e.target.checked })}
        />
        Compatible freight only
      </label>
    </div>
  );
}
