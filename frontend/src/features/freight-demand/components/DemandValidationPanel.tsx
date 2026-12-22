import { Info, PackageCheck } from 'lucide-react';
import { Badge } from '@/components/ui';
import type { VehicleEligibilityAssessment } from '@/features/fleet-allocation/types/planning.types';
import { LANE_DEMAND_DISCLAIMER } from '@/services/mocks/demand.mock';
import { formatWeightTonnes } from '@/utils';

export interface DemandValidationPanelProps {
  origin: string;
  destination: string;
  confirmedCargoKg: number;
  forecastLaneDemandKg: number;
  selectedAssessment: VehicleEligibilityAssessment | null;
  onForecastChange: (valueKg: number) => void;
}

/**
 * Lane-specific demand validation panel (distinct from Phase 02 regional demand).
 * Shows confirmed cargo vs. unconfirmed forecast remainder and candidate-specific
 * capacity utilization without inventing ML confidence or probability percentages.
 */
export function DemandValidationPanel({
  origin,
  destination,
  confirmedCargoKg,
  forecastLaneDemandKg,
  selectedAssessment,
  onForecastChange,
}: DemandValidationPanelProps) {
  const effectiveForecastKg = Math.max(forecastLaneDemandKg, confirmedCargoKg);
  const unconfirmedRemainderKg = Math.max(0, forecastLaneDemandKg - confirmedCargoKg);

  const candidateCapacityKg = selectedAssessment?.vehicle.payloadCapacityKg ?? null;
  const confirmedUtilPct =
    candidateCapacityKg && candidateCapacityKg > 0
      ? Math.round((confirmedCargoKg / candidateCapacityKg) * 100)
      : null;
  const remainingCapacityKg =
    candidateCapacityKg !== null ? candidateCapacityKg - confirmedCargoKg : null;
  const potentialUtilPct =
    candidateCapacityKg && candidateCapacityKg > 0
      ? Math.min(100, Math.round((effectiveForecastKg / candidateCapacityKg) * 100))
      : null;

  const forecastScaleKg = Math.max(
    candidateCapacityKg ?? 0,
    effectiveForecastKg,
    confirmedCargoKg,
    1,
  );

  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium text-[var(--text-secondary)]">
          Lane: {origin || '—'} → {destination || '—'}
        </span>
        <Badge variant="warning" className="gap-1 px-2 py-0 text-[10px]">
          <Info className="h-3 w-3" aria-hidden="true" />
          Lane-specific
        </Badge>
      </div>

      {/* Confirmed vs unconfirmed forecast bars */}
      <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
            <PackageCheck className="h-3.5 w-3.5 text-[var(--color-emerald-600)]" aria-hidden="true" />
            Confirmed cargo
          </span>
          <span className="font-semibold text-[var(--color-emerald-700)]">
            {formatWeightTonnes(confirmedCargoKg)}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <label
            htmlFor="lane-forecast-demand-t"
            className="text-[var(--text-secondary)]"
          >
            Forecast lane demand (incl. confirmed)
          </label>
          <div className="flex items-center gap-1">
            <input
              id="lane-forecast-demand-t"
              type="number"
              min={0}
              step={0.5}
              value={Number((forecastLaneDemandKg / 1000).toFixed(2))}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                onForecastChange(Number.isFinite(parsed) && parsed >= 0 ? parsed * 1000 : 0);
              }}
              className="h-6 w-16 rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--surface-card)] px-1.5 text-right text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--color-teal-700)] focus:outline-none"
            />
            <span className="text-[11px] text-[var(--text-muted)]">t</span>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-[var(--text-muted)]">Unconfirmed forecast remainder</span>
          <span className="font-medium text-[var(--color-amber-800)]">
            {formatWeightTonnes(unconfirmedRemainderKg)}
          </span>
        </div>

        {/* Stacked progress bar */}
        <DemandBar {...{confirmedCargoKg, unconfirmedRemainderKg, forecastScaleKg}} />
      </div>

      {/* Candidate-specific capacity utilization */}
      <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3">
        {selectedAssessment ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--text-primary)]">
                Candidate {selectedAssessment.vehicle.id} capacity
              </span>
              <span className="font-semibold text-[var(--text-primary)]">
                {formatWeightTonnes(candidateCapacityKg)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">Confirmed utilization</span>
              <span className="font-semibold text-[var(--color-emerald-700)]">
                {confirmedUtilPct}%
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">Remaining payload capacity</span>
              <span
                className={
                  remainingCapacityKg !== null && remainingCapacityKg < 0
                    ? 'font-semibold text-red-600'
                    : 'font-medium text-[var(--text-primary)]'
                }
              >
                {formatWeightTonnes(remainingCapacityKg)}
              </span>
            </div>
            {unconfirmedRemainderKg > 0 ? (
              <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-1.5">
                <span className="text-[var(--text-muted)]">
                  Potential utilization (if forecast confirmed)
                </span>
                <span className="font-semibold text-[var(--color-teal-700)]">
                  {potentialUtilPct}%
                </span>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
            Pin or focus a specific vehicle candidate to evaluate its payload utilization.
            Confirmed utilization varies by vehicle capacity (no single synthetic figure assumed).
          </p>
        )}
      </div>

      <p className="rounded-[var(--radius-sm)] border border-[var(--color-amber-200)] bg-[var(--color-amber-100)]/65 px-2.5 py-1.5 text-[10px] font-medium text-[var(--color-amber-800)]">
        {LANE_DEMAND_DISCLAIMER} Remainder is not guaranteed cargo or revenue.
      </p>
    </div>
  );
}


export function DemandBar({confirmedCargoKg, unconfirmedRemainderKg, forecastScaleKg}: {
  confirmedCargoKg: number; unconfirmedRemainderKg: number; forecastScaleKg: number;
}) {
  return (
        <div className="pt-1">
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
            <div
              className="h-full bg-[var(--color-emerald-600)]"
              style={{
                width: `${Math.min(100, Math.round((confirmedCargoKg / forecastScaleKg) * 100))}%`,
              }}
              title="Confirmed cargo"
            />
            {unconfirmedRemainderKg > 0 ? (
              <div
                className="h-full bg-[var(--color-orange-600)]/45"
                style={{
                  width: `${Math.min(100, Math.round((unconfirmedRemainderKg / forecastScaleKg) * 100))}%`,
                }}
                title="Unconfirmed forecast remainder"
              />
            ) : null}
          </div>
          <div className="mt-1 flex items-center justify-between text-[10px] text-[var(--text-subtle)]">
            <span>Emerald: Confirmed</span>
            <span>Amber: Unconfirmed forecast</span>
          </div>
        </div>
  );
}
