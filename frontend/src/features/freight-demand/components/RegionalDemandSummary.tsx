import { Activity, ArrowUpRight, Info } from 'lucide-react';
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
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]/75 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#e3f2ea] text-[#006452] ring-1 ring-inset ring-[#94cdb9]/60">
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Regional demand overview
            </h2>
            <p className="text-[10px] text-[var(--text-muted)]">
              Select a corridor hub to focus the map viewport
            </p>
          </div>
        </div>
        <Badge variant="warning" className="gap-1 leading-tight">
          <Info className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{DEMAND_FORECAST_DISCLAIMER}</span>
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
              className="group flex flex-col gap-2.5 px-4 py-3.5 text-left transition-colors hover:bg-[#e3f2ea]/45 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--color-teal-700)]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="font-display text-[13px] font-bold text-[var(--text-primary)]">
                    {record.region}
                  </span>
                  <ArrowUpRight
                    className="h-3.5 w-3.5 text-[var(--text-subtle)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#006452]"
                    aria-hidden="true"
                  />
                </div>
                <span className="rounded-full border border-[var(--border-subtle)] bg-white/75 px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                  Synthetic hub
                </span>
              </div>

              <div className="space-y-2 text-[11px]">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-[var(--text-secondary)]">Confirmed cargo</span>
                    <span className="font-display text-xs font-bold text-[var(--color-emerald-700)]">
                      {formatWeightTonnes(record.confirmedCargoKg)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                    <div
                      className="h-full rounded-full bg-[#006452] transition-[width] duration-300"
                      style={{ width: `${confirmedBarPct}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-[var(--text-secondary)]">Forecast demand</span>
                    <span className="font-display text-xs font-bold text-[#0d8874]">
                      {formatWeightTonnes(record.forecastDemandKg)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                    <div
                      className="h-full rounded-full bg-[#0d8874]/55 transition-[width] duration-300"
                      style={{ width: `${forecastBarPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
