import { Activity, Info } from 'lucide-react';
import { Badge, Card } from '@/components/ui';
import { DEMAND_FORECAST_DISCLAIMER } from '@/services/mocks/freight.mock';
import type { RegionalDemandRecord } from '@/types';
import { formatWeightTonnes } from '@/utils';

export interface RegionalDemandSummaryProps {
  records: readonly RegionalDemandRecord[];
  onSelectRegion?: (region: RegionalDemandRecord['region']) => void;
}

/**
 * Displays regional confirmed demo cargo alongside synthetic forecast placeholders.
 * Intentionally keeps confirmed shipments and synthetic forecast demand separate
 * without combining them into a misleading total or fabricating ML confidence scores.
 */
export function RegionalDemandSummary({
  records,
  onSelectRegion,
}: RegionalDemandSummaryProps) {
  const maxForecast = Math.max(...records.map((r) => r.forecastDemandKg), 1);

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[var(--color-teal-700)]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Regional demand overview
          </h2>
        </div>
        <Badge variant="warning" className="gap-1">
          <Info className="h-3 w-3" aria-hidden="true" />
          {DEMAND_FORECAST_DISCLAIMER}
        </Badge>
      </div>

      <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] md:grid-cols-3 md:divide-x md:divide-y-0">
        {records.map((record) => {
          const forecastBarPct = Math.round((record.forecastDemandKg / maxForecast) * 100);
          const confirmedBarPct = Math.min(
            Math.round((record.confirmedCargoKg / maxForecast) * 100),
            100,
          );

          return (
            <button
              key={record.region}
              type="button"
              onClick={() => onSelectRegion?.(record.region)}
              className="flex flex-col gap-2 px-4 py-3 text-left transition-colors hover:bg-[var(--surface-subtle)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--color-teal-700)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {record.region}
                </span>
                <span className="text-[10px] font-medium text-[var(--text-muted)]">
                  Synthetic hub
                </span>
              </div>

              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">Confirmed cargo</span>
                  <span className="font-semibold text-[var(--color-emerald-700)]">
                    {formatWeightTonnes(record.confirmedCargoKg)}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                  <div
                    className="h-full rounded-full bg-[var(--color-emerald-600)]"
                    style={{ width: `${confirmedBarPct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[var(--text-secondary)]">Forecast regional demand</span>
                  <span className="font-semibold text-[var(--color-teal-700)]">
                    {formatWeightTonnes(record.forecastDemandKg)}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                  <div
                    className="h-full rounded-full bg-[var(--color-teal-600)]/65"
                    style={{ width: `${forecastBarPct}%` }}
                  />
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
