import { DEMAND_FORECAST_DISCLAIMER } from '@/services/mocks/freight.mock';
import { FREIGHT_STATUS_COLORS, FREIGHT_STATUS_LABELS } from './map.config';
import type { MapLayerVisibility } from './map.types';

export interface MapLegendProps {
  layerVisibility: MapLayerVisibility;
}

const legendItems = [
  { key: 'confirmed', color: FREIGHT_STATUS_COLORS.confirmed, label: FREIGHT_STATUS_LABELS.confirmed },
  { key: 'available', color: FREIGHT_STATUS_COLORS.available, label: FREIGHT_STATUS_LABELS.available },
  { key: 'unconfirmed', color: FREIGHT_STATUS_COLORS.unconfirmed, label: FREIGHT_STATUS_LABELS.unconfirmed },
  { key: 'unavailable', color: FREIGHT_STATUS_COLORS.unavailable, label: FREIGHT_STATUS_LABELS.unavailable },
] as const;

export function MapLegend({ layerVisibility }: MapLegendProps) {
  return (
    <div
      aria-label="Map legend"
      className="absolute bottom-8 left-3 z-10 max-w-[230px] rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-card)]/95 px-3 py-2.5 text-[11px] shadow-[var(--shadow-card)] backdrop-blur-xs"
    >
      <p className="mb-1.5 font-semibold tracking-wide text-[var(--text-primary)] uppercase">
        Map Legend
      </p>

      {layerVisibility.freight ? (
        <ul className="space-y-1 text-[var(--text-secondary)]">
          {legendItems.map((item) => (
            <li key={item.key} className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full border border-white shadow-[0_0_0_1px_rgba(15,23,42,0.16)]"
                style={{ backgroundColor: item.color }}
                aria-hidden="true"
              />
              <span>{item.label}</span>
            </li>
          ))}
          <li className="flex items-center gap-2">
            <span
              className="flex h-2.5 w-2.5 shrink-0 items-center justify-center rounded-full border-2 border-[var(--color-teal-700)] bg-white"
              aria-hidden="true"
            />
            <span>Selected destination</span>
          </li>
        </ul>
      ) : null}

      {layerVisibility.routes ? (
        <div
          className={
            layerVisibility.freight || layerVisibility.vehicles || layerVisibility.demand
              ? 'mt-2 border-t border-[var(--border-subtle)] pt-2'
              : ''
          }
        >
          <p className="mb-1 text-[10px] font-semibold tracking-wide text-[var(--text-muted)] uppercase">
            Road Geometry
          </p>
          <ul className="space-y-1 text-[var(--text-secondary)]">
            <li className="flex items-center gap-2">
              <span className="h-1 w-4 rounded-full bg-[#0f6b6b]" aria-hidden="true" />
              <span>Primary / selected route</span>
            </li>
            <li className="flex items-center gap-2">
              <span
                className="h-0.5 w-4 border-t-2 border-dashed border-[#64748b]"
                aria-hidden="true"
              />
              <span>Alternative route</span>
            </li>
          </ul>
        </div>
      ) : null}

      {layerVisibility.vehicles ? (
        <div
          className={
            layerVisibility.freight || layerVisibility.demand
              ? 'mt-2 border-t border-[var(--border-subtle)] pt-2'
              : ''
          }
        >
          <p className="mb-1 text-[10px] font-semibold tracking-wide text-[var(--text-muted)] uppercase">
            Fleet Candidates
          </p>
          <ul className="space-y-1 text-[var(--text-secondary)]">
            <li className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#059669]" aria-hidden="true" />
              <span>Eligible vehicle</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#d97706]" aria-hidden="true" />
              <span>Pending verification</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#dc2626]" aria-hidden="true" />
              <span>Incompatible / unavailable</span>
            </li>
          </ul>
        </div>
      ) : null}

      {layerVisibility.demand ? (
        <div
          className={
            layerVisibility.freight
              ? 'mt-2 border-t border-[var(--border-subtle)] pt-2 text-[var(--text-muted)]'
              : 'text-[var(--text-muted)]'
          }
        >
          <div className="flex items-center gap-2 text-[var(--text-secondary)]">
            <span
              className="h-3 w-3 shrink-0 rounded-full border border-[var(--color-teal-700)] bg-[var(--color-teal-600)]/20"
              aria-hidden="true"
            />
            <span>Regional forecast demand</span>
          </div>
          <p className="mt-1 text-[10px] leading-snug text-[var(--color-amber-800)]">
            {DEMAND_FORECAST_DISCLAIMER}
          </p>
        </div>
      ) : null}
    </div>
  );
}
