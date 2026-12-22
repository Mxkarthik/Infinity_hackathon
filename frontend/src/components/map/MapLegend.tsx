import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { DEMAND_FORECAST_DISCLAIMER } from '@/services/mocks/freight.mock';
import { cn } from '@/utils';
import type { MapLayerVisibility, MapTheme } from './map.types';
import { MAP_OPERATIONAL_COLORS } from './theme/mapTheme.tokens';

export interface MapLegendProps {
  layerVisibility: MapLayerVisibility;
  mapTheme: MapTheme;
}

/**
 * Compact horizontal Fleet AI map legend with expandable details for
 * route styles, vehicle states, cluster counts, and synthetic demand disclaimer.
 */
export function MapLegend({ layerVisibility, mapTheme }: MapLegendProps) {
  const [expanded, setExpanded] = useState(false);
  const isDark = mapTheme === 'dark';

  const surface = isDark
    ? 'border-slate-700/80 bg-[#0f1f30]/92 text-slate-200'
    : 'border-[var(--border-default)] bg-white/95 text-[var(--text-secondary)]';

  return (
    <div
      aria-label="Map legend"
      className={cn(
        'absolute bottom-7 left-3 z-10 max-w-[calc(100vw-2.5rem)] rounded-[var(--radius-md)] border text-[11px] shadow-[var(--shadow-card)] backdrop-blur-xs sm:max-w-[460px]',
        surface,
      )}
    >
      {expanded && (
        <div
          className={cn(
            'space-y-2 border-b px-3 py-2.5 text-[10px]',
            isDark ? 'border-slate-700/80' : 'border-[var(--border-subtle)]',
          )}
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full border border-white"
                style={{ backgroundColor: MAP_OPERATIONAL_COLORS.freightUnavailable }}
                aria-hidden="true"
              />
              Unavailable
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full border-2 border-white ring-1 ring-[#0d9488]"
                style={{ backgroundColor: MAP_OPERATIONAL_COLORS.freightSelected }}
                aria-hidden="true"
              />
              Selected pickup
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className={cn(
                  'h-2.5 w-2.5 rounded-full border border-white',
                  isDark ? 'bg-slate-100' : 'bg-[#071827]',
                )}
                aria-hidden="true"
              />
              Destination
            </span>
            <span className="text-[var(--text-subtle)]">
              Cluster badge = record count
            </span>
          </div>

          {layerVisibility.routes && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-1 w-4 rounded-full"
                  style={{
                    backgroundColor: isDark
                      ? MAP_OPERATIONAL_COLORS.selectedRouteDark
                      : MAP_OPERATIONAL_COLORS.selectedRouteLight,
                  }}
                  aria-hidden="true"
                />
                Optimized route
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-0.5 w-4"
                  style={{ backgroundColor: MAP_OPERATIONAL_COLORS.alternativeRoute }}
                  aria-hidden="true"
                />
                Alternative / previous
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-0.5 w-4 border-t-2 border-dashed"
                  style={{ borderColor: MAP_OPERATIONAL_COLORS.returnRoute }}
                  aria-hidden="true"
                />
                Return (unconfirmed)
              </span>
            </div>
          )}

          {layerVisibility.vehicles && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: MAP_OPERATIONAL_COLORS.vehicleAvailable }}
                  aria-hidden="true"
                />
                Available truck
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: MAP_OPERATIONAL_COLORS.attentionRisk }}
                  aria-hidden="true"
                />
                Pending check
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: MAP_OPERATIONAL_COLORS.unavailableBlocked }}
                  aria-hidden="true"
                />
                Blocked
              </span>
            </div>
          )}

          {layerVisibility.demand && (
            <p className={cn('leading-snug', isDark ? 'text-amber-300' : 'text-[var(--color-amber-800)]')}>
              Synthetic demand halo: {DEMAND_FORECAST_DISCLAIMER}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2.5 py-1.5">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: MAP_OPERATIONAL_COLORS.freightConfirmed }}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">Confirmed</span>
          <span className="sm:hidden">Conf.</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: MAP_OPERATIONAL_COLORS.freightAvailable }}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">Available</span>
          <span className="sm:hidden">Avail.</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: MAP_OPERATIONAL_COLORS.freightUnconfirmed }}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">Unconfirmed</span>
          <span className="sm:hidden">Unconf.</span>
        </span>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className={cn(
            'inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors',
            isDark
              ? 'text-[#2dd4bf] hover:bg-slate-800'
              : 'text-[#0d9488] hover:bg-[var(--color-teal-50)]',
          )}
        >
          {expanded ? 'Less' : 'Legend'}
          {expanded ? (
            <ChevronDown className="h-3 w-3" aria-hidden="true" />
          ) : (
            <ChevronUp className="h-3 w-3" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}
