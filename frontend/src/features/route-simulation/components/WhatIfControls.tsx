import { AlertTriangle, RefreshCw, RotateCcw, Sliders } from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import type { VehicleSelectionMode } from '@/features/fleet-allocation/types/planning.types';

export interface WhatIfValues {
  dieselPriceInrPerLitre: number;
  freightRevenueInr: number;
  confirmedCargoKg: number;
  deliveryAllowanceMinutes: number;
  driverVariableCostInrPerHour: number;
  loadingAndHandlingInr: number;
  maxBudgetInr: number | null;
  allowTollRoads: boolean;
  vehicleSelectionMode: VehicleSelectionMode;
}

export interface WhatIfControlsProps {
  values: WhatIfValues;
  isOutdated: boolean;
  hasPrevious: boolean;
  isRunning: boolean;
  onChange: (partial: Partial<WhatIfValues>) => void;
  onRecalculate: () => void;
  onResetInitial: () => void;
  onJumpToComparison: () => void;
}

const inputClass =
  'h-8 w-full rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--surface-card)] px-2 text-xs text-[var(--text-primary)] focus:border-[var(--color-teal-700)] focus:outline-none';

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

export function WhatIfControls({
  values,
  isOutdated,
  hasPrevious,
  isRunning,
  onChange,
  onRecalculate,
  onResetInitial,
  onJumpToComparison,
}: WhatIfControlsProps) {
  return (
    <Card className="space-y-3 p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-[var(--color-teal-700)]" aria-hidden="true" />
          <h3 className="text-xs font-semibold text-[var(--text-primary)]">
            What-if simulation controls
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            className="h-6 px-2 text-[10px]"
            onClick={() => onChange({ deliveryAllowanceMinutes: 80 })}
          >
            Set 80 min window
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-[10px]"
            onClick={onResetInitial}
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset initial
          </Button>
        </div>
      </div>

      {isOutdated ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-amber-200)] bg-[var(--color-amber-100)]/75 px-3 py-2 text-[11px] font-medium text-[var(--color-amber-800)]"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Inputs changed — existing recommendation is outdated. Click Recalculate Strategy.
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        <label className="space-y-1">
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            Delivery allowance (min)
          </span>
          <input
            type="number"
            min={1}
            step={5}
            value={values.deliveryAllowanceMinutes}
            onChange={(e) =>
              onChange({
                deliveryAllowanceMinutes: Number(e.target.value) || 0,
              })
            }
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            Diesel price (₹/L)
          </span>
          <input
            type="number"
            min={1}
            step={1}
            value={values.dieselPriceInrPerLitre}
            onChange={(e) =>
              onChange({
                dieselPriceInrPerLitre: Number(e.target.value) || 0,
              })
            }
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            Freight revenue (INR)
          </span>
          <input
            type="number"
            min={0}
            step={100}
            value={values.freightRevenueInr}
            onChange={(e) =>
              onChange({ freightRevenueInr: Number(e.target.value) || 0 })
            }
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            Confirmed cargo (kg)
          </span>
          <input
            type="number"
            min={100}
            step={500}
            value={values.confirmedCargoKg}
            onChange={(e) =>
              onChange({ confirmedCargoKg: Number(e.target.value) || 0 })
            }
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            Driver cost (₹/hr)
          </span>
          <input
            type="number"
            min={0}
            step={10}
            value={values.driverVariableCostInrPerHour}
            onChange={(e) =>
              onChange({
                driverVariableCostInrPerHour: Number(e.target.value) || 0,
              })
            }
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            Handling cost (INR)
          </span>
          <input
            type="number"
            min={0}
            step={50}
            value={values.loadingAndHandlingInr}
            onChange={(e) =>
              onChange({ loadingAndHandlingInr: Number(e.target.value) || 0 })
            }
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            Max budget (INR)
          </span>
          <input
            type="number"
            min={0}
            step={100}
            placeholder="No limit"
            value={values.maxBudgetInr ?? ''}
            onChange={(e) =>
              onChange({ maxBudgetInr: parseOptionalNumber(e.target.value) })
            }
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            Vehicle mode
          </span>
          <select
            value={values.vehicleSelectionMode}
            onChange={(e) =>
              onChange({
                vehicleSelectionMode: e.target.value as VehicleSelectionMode,
              })
            }
            className={inputClass}
          >
            <option value="automatic">Automatic</option>
            <option value="leased_only">Leased only</option>
            <option value="spot_only">Spot only</option>
          </select>
        </label>

        <label className="col-span-2 inline-flex h-8 items-center gap-2 self-end rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 text-[11px] text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={values.allowTollRoads}
            onChange={(e) => onChange({ allowTollRoads: e.target.checked })}
          />
          Allow toll roads
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
        <div className="flex items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            onClick={onRecalculate}
            disabled={isRunning}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Recalculate Strategy
          </Button>
          {hasPrevious ? (
            <Button variant="outline" size="sm" onClick={onJumpToComparison}>
              Compare With Previous Decision
            </Button>
          ) : null}
        </div>
        {isOutdated ? (
          <Badge variant="warning">Pending recalculation</Badge>
        ) : (
          <Badge variant="positive">Synchronized</Badge>
        )}
      </div>
    </Card>
  );
}
