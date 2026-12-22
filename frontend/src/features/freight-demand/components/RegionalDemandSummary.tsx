import { useEffect, useRef } from 'react';
import { Activity, ArrowUpRight, Info, PanelRightClose, RotateCcw } from 'lucide-react';
import type { MapRegionId } from '@/components/map/map.types';
import { Badge, Card } from '@/components/ui';
import { DEMAND_FORECAST_DISCLAIMER } from '@/services/mocks/freight.mock';
import type { RegionalDemandRecord } from '@/types';
import { cn, formatWeightTonnes } from '@/utils';

export interface RegionalDemandSummaryProps {
  records: readonly RegionalDemandRecord[];
  selectedRegion?: MapRegionId;
  variant?: 'horizontal' | 'panel';
  onSelectRegion?: (region: RegionalDemandRecord['region']) => void;
  onResetView?: () => void;
  onCollapse?: () => void;
}

/**
 * Displays regional confirmed cargo alongside synthetic forecast placeholders.
 * - `horizontal`: compact 3-column strip below Overview map
 * - `panel`: vertical 25%-width glassmorphic analytics rail for Freight Demand 75:25 bento
 */
export function RegionalDemandSummary({
  records,
  selectedRegion = 'all',
  variant = 'horizontal',
  onSelectRegion,
  onResetView,
  onCollapse,
}: RegionalDemandSummaryProps) {
  const maxForecast = Math.max(...records.map((r) => r.forecastDemandKg), 1);
  const cardRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Scroll selected regional card into view smoothly when triggered from a map demand marker
  useEffect(() => {
    if (variant !== 'panel' || selectedRegion === 'all') return;
    const target = cardRefs.current[String(selectedRegion)];
    target?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [variant, selectedRegion]);

  if (variant === 'panel') {
    return (
      <aside
        aria-label="Regional demand overview"
        className="flex h-full min-h-0 flex-col overflow-hidden rounded-[22px] border border-white/85 bg-white/76 shadow-[0_14px_34px_rgba(15,49,58,0.08)] backdrop-blur-[20px] backdrop-saturate-150"
      >
        {/* Panel Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#e2e8f0]/80 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] bg-[#087E74]/12 text-[#087E74] ring-1 ring-inset ring-[#087E74]/20">
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display truncate text-sm font-semibold text-[#16343A]">
                Regional Demand
              </h2>
              <p className="truncate text-[10.5px] text-[#627478]">
                Click hub or demand circle
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {selectedRegion !== 'all' && onResetView ? (
              <button
                type="button"
                onClick={onResetView}
                title="Restore regional overview"
                aria-label="Restore regional overview"
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#cbd5e1]/80 bg-white/80 px-2 text-[10.5px] font-medium text-[#16343A] transition-colors hover:bg-[#e8f5f1] hover:text-[#087E74] focus-visible:outline-2 focus-visible:outline-[#087E74]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Reset
              </button>
            ) : null}
            {onCollapse ? (
              <button
                type="button"
                onClick={onCollapse}
                title="Collapse Regional Demand panel"
                aria-label="Collapse Regional Demand panel"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[#627478] transition-colors hover:bg-[#e2e8f0]/60 hover:text-[#16343A] focus-visible:outline-2 focus-visible:outline-[#087E74]"
              >
                <PanelRightClose className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Vertically Stacked Compact Regional Cards */}
        <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto p-3">
          {records.map((record) => {
            const isSelected = selectedRegion === record.region;
            const forecastBarPct = Math.round((record.forecastDemandKg / maxForecast) * 100);
            const confirmedBarPct = Math.min(
              Math.round((record.confirmedCargoKg / maxForecast) * 100),
              100,
            );

            return (
              <button
                key={record.region}
                ref={(el) => {
                  cardRefs.current[record.region] = el;
                }}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectRegion?.(record.region)}
                className={cn(
                  'group flex w-full flex-col gap-2.5 rounded-[15px] border p-3.5 text-left transition-all duration-200',
                  'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#087E74]',
                  isSelected
                    ? 'border-[#087E74]/65 bg-[#087E74]/[0.08] shadow-[0_6px_18px_rgba(8,126,116,0.10)]'
                    : 'border-[#e2e8f0]/90 bg-white/75 hover:border-[#087E74]/35 hover:bg-white/95',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-display text-[14px] font-semibold text-[#16343A]">
                      {record.region}
                    </span>
                    <ArrowUpRight
                      className={cn(
                        'h-3.5 w-3.5 transition-transform',
                        isSelected
                          ? 'text-[#087E74]'
                          : 'text-[#94a3b8] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#087E74]',
                      )}
                      aria-hidden="true"
                    />
                  </div>
                  <span
                    className={cn(
                      'rounded-full border px-2 py-0.5 text-[10px] font-medium',
                      isSelected
                        ? 'border-[#087E74]/30 bg-[#087E74]/10 text-[#087E74]'
                        : 'border-[#e2e8f0] bg-[#f8fafc] text-[#627478]',
                    )}
                  >
                    Synthetic hub
                  </span>
                </div>

                <div className="space-y-2">
                  <div>
                    <div className="mb-1 flex items-baseline justify-between">
                      <span className="text-[11px] font-medium text-[#627478]">
                        Confirmed cargo
                      </span>
                      <span className="font-display text-[15px] font-semibold text-[#16343A]">
                        {formatWeightTonnes(record.confirmedCargoKg)}
                      </span>
                    </div>
                    <div className="h-[5.5px] w-full overflow-hidden rounded-full bg-[#e2e8f0]/80">
                      <div
                        className="h-full rounded-full bg-[#087E74] transition-[width] duration-300"
                        style={{ width: `${confirmedBarPct}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex items-baseline justify-between">
                      <span className="text-[11px] font-medium text-[#627478]">
                        Forecast demand
                      </span>
                      <span className="font-display text-[15px] font-semibold text-[#087E74]">
                        {formatWeightTonnes(record.forecastDemandKg)}
                      </span>
                    </div>
                    <div className="h-[5.5px] w-full overflow-hidden rounded-full bg-[#e2e8f0]/80">
                      <div
                        className="h-full rounded-full bg-[#0d9488]/45 transition-[width] duration-300"
                        style={{ width: `${forecastBarPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Preserved synthetic-data disclosure footer */}
        <div className="shrink-0 border-t border-[#e2e8f0]/80 bg-[#EFF5F3]/75 px-3.5 py-2.5 text-[10.5px] text-[#627478]">
          <p className="flex items-start gap-1.5 leading-snug">
            <Info className="mt-0.5 h-3 w-3 shrink-0 text-[#087E74]" aria-hidden="true" />
            <span>{DEMAND_FORECAST_DISCLAIMER}</span>
          </p>
        </div>
      </aside>
    );
  }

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
