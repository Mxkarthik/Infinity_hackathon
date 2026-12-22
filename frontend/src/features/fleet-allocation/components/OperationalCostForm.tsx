import { AlertCircle, Fuel } from 'lucide-react';
import { Badge } from '@/components/ui';
import type { OperationalCostInput } from '../types/planning.types';

export interface OperationalCostFormProps {
  costs: OperationalCostInput;
  onChange: (partial: Partial<OperationalCostInput>) => void;
}

const inputClass =
  'h-8 w-full rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--surface-card)] px-2 text-xs text-[var(--text-primary)] focus:border-[var(--color-teal-700)] focus:outline-none';

function parseNullableNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

export function OperationalCostForm({ costs, onChange }: OperationalCostFormProps) {
  return (
    <div className="space-y-3 text-xs">
      <div className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--color-amber-200)] bg-[var(--color-amber-100)]/65 px-2.5 py-1.5 text-[10px] text-[var(--color-amber-800)]">
        <Fuel className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          Illustrative owner-editable inputs — not live fuel prices. Fuel charge applies
          strictly according to each vehicle&apos;s fuel type (never both). Spot quotes
          exclude double-counted items listed on the vehicle card.
        </span>
      </div>

      {/* Fuel prices & mileage override */}
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            Diesel price (₹/L)
          </span>
          <input
            type="number"
            min={0}
            step={0.5}
            value={costs.dieselPriceInrPerLitre ?? ''}
            onChange={(e) =>
              onChange({ dieselPriceInrPerLitre: parseNullableNumber(e.target.value) })
            }
            placeholder="Required for diesel"
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            Petrol price (₹/L)
          </span>
          <input
            type="number"
            min={0}
            step={0.5}
            value={costs.petrolPriceInrPerLitre ?? ''}
            onChange={(e) =>
              onChange({ petrolPriceInrPerLitre: parseNullableNumber(e.target.value) })
            }
            placeholder="Only if petrol truck"
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            Mileage override (km/L)
          </span>
          <input
            type="number"
            min={0}
            step={0.5}
            value={costs.mileageOverrideKmPerLitre ?? ''}
            onChange={(e) =>
              onChange({
                mileageOverrideKmPerLitre: parseNullableNumber(e.target.value),
              })
            }
            placeholder="Use vehicle default"
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            Driver variable (₹/hr)
          </span>
          <input
            type="number"
            min={0}
            step={10}
            value={costs.driverVariableCostInrPerHour ?? ''}
            onChange={(e) =>
              onChange({
                driverVariableCostInrPerHour: parseNullableNumber(e.target.value),
              })
            }
            className={inputClass}
          />
        </label>
      </div>

      {/* Loading & handling */}
      <label className="block space-y-1">
        <span className="text-[10px] font-medium text-[var(--text-muted)]">
          Loading &amp; handling (INR)
        </span>
        <input
          type="number"
          min={0}
          step={50}
          value={costs.loadingAndHandlingInr ?? ''}
          onChange={(e) =>
            onChange({ loadingAndHandlingInr: parseNullableNumber(e.target.value) })
          }
          className={inputClass}
        />
      </label>

      {/* Explicitly tracked unknown / pending route costs (never silently 0) */}
      <div className="space-y-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[var(--text-secondary)]">Toll expenditure</span>
          <Badge variant="neutral" className="px-1.5 py-0 text-[10px]">
            Pending route evaluation
          </Badge>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[var(--text-secondary)]">Maintenance expenditure</span>
          <div className="flex items-center gap-1.5">
            <select
              aria-label="Maintenance cost status"
              value={costs.maintenanceCost.status}
              onChange={(e) => {
                const status = e.target.value as 'unknown' | 'specified';
                onChange({
                  maintenanceCost: {
                    status,
                    amountInr: status === 'unknown' ? null : costs.maintenanceCost.amountInr ?? 0,
                  },
                });
              }}
              className="h-6 rounded border border-[var(--border-default)] bg-[var(--surface-card)] px-1.5 text-[10px]"
            >
              <option value="unknown">Unknown</option>
              <option value="specified">Specified (INR)</option>
            </select>
            {costs.maintenanceCost.status === 'specified' ? (
              <input
                type="number"
                min={0}
                step={50}
                value={costs.maintenanceCost.amountInr ?? ''}
                onChange={(e) =>
                  onChange({
                    maintenanceCost: {
                      status: 'specified',
                      amountInr: parseNullableNumber(e.target.value),
                    },
                  })
                }
                className="h-6 w-20 rounded border border-[var(--border-default)] bg-[var(--surface-card)] px-1.5 text-right text-[10px]"
              />
            ) : null}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[var(--text-secondary)]">Fixed lease expenditure</span>
          <Badge variant="brand" className="px-1.5 py-0 text-[10px]">
            Tracked separately
          </Badge>
        </div>

        <p className="flex items-start gap-1 pt-1 text-[10px] text-[var(--text-muted)]">
          <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          Unknown toll or maintenance values are NOT treated as ₹0. Route-dependent
          costs are evaluated in Phase 04.
        </p>
      </div>
    </div>
  );
}
