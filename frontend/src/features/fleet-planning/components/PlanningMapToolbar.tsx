import { useState } from 'react';
import {
  Compass,
  Crosshair,
  Layers,
  Minus,
  Moon,
  Plus,
  Sun,
} from 'lucide-react';
import type { MapLayerVisibility, MapTheme } from '@/components/map/map.types';
import { cn } from '@/utils';

export interface PlanningMapToolbarProps {
  layerVisibility: MapLayerVisibility;
  mapTheme: MapTheme;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitRoute: () => void;
  onResetOrientation: () => void;
  onToggleLayer: (key: keyof MapLayerVisibility) => void;
  onSetTheme: (theme: MapTheme) => void;
}

const LAYER_LABELS: ReadonlyArray<{ key: keyof MapLayerVisibility; label: string }> = [
  { key: 'routes', label: 'Route geometry' },
  { key: 'vehicles', label: '3D truck & fleet' },
  { key: 'freight', label: 'Freight markers' },
  { key: 'demand', label: 'Regional demand' },
];

/**
 * Compact vertical glassmorphic map toolbar positioned clear of both floating panels
 * and bottom attribution. Matches the calm minimalist enterprise reference aesthetic.
 */
export function PlanningMapToolbar({
  layerVisibility,
  mapTheme,
  onZoomIn,
  onZoomOut,
  onFitRoute,
  onResetOrientation,
  onToggleLayer,
  onSetTheme,
}: PlanningMapToolbarProps) {
  const [layersOpen, setLayersOpen] = useState(false);

  const btnClass =
    'flex h-8 w-8 items-center justify-center rounded-[10px] text-[#10242d] transition-colors hover:bg-white/75 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#087568]';

  return (
    <div className="pointer-events-auto absolute top-4 right-4 z-20 flex flex-col items-end gap-2">
      <div
        role="toolbar"
        aria-label="Map controls"
        className="fleet-planning-glass flex flex-col gap-0.5 rounded-[14px] p-1"
      >
        <button
          type="button"
          onClick={onZoomIn}
          aria-label="Zoom in"
          title="Zoom in"
          className={btnClass}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onZoomOut}
          aria-label="Zoom out"
          title="Zoom out"
          className={btnClass}
        >
          <Minus className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="mx-1.5 my-0.5 h-px bg-[#94a3b8]/35" aria-hidden="true" />

        <button
          type="button"
          onClick={onFitRoute}
          aria-label="Fit active corridor"
          title="Fit active corridor"
          className={btnClass}
        >
          <Crosshair className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onResetOrientation}
          aria-label="Reset camera orientation"
          title="Reset camera orientation"
          className={btnClass}
        >
          <Compass className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setLayersOpen((prev) => !prev)}
          aria-label="Toggle map layers menu"
          aria-expanded={layersOpen}
          title="Map layers & appearance"
          className={cn(btnClass, layersOpen && 'bg-[#e8f5f1] text-[#087568]')}
        >
          <Layers className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {layersOpen ? (
        <div
          role="region"
          aria-label="Map layers and appearance"
          className="fleet-planning-glass-strong w-48 space-y-2.5 rounded-[16px] p-3 text-xs text-[#10242d]"
        >
          <div>
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-[#647780]">
              Layers
            </p>
            <div className="space-y-1.5">
              {LAYER_LABELS.map((item) => (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-center justify-between gap-2 text-[11.5px]"
                >
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    checked={layerVisibility[item.key]}
                    onChange={() => onToggleLayer(item.key)}
                    className="h-3.5 w-3.5 accent-[#087568]"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="border-t border-[#cbd5e1]/60 pt-2">
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-[#647780]">
              Appearance
            </p>
            <div className="grid grid-cols-2 gap-1 rounded-[10px] bg-white/60 p-0.5">
              <button
                type="button"
                onClick={() => onSetTheme('light')}
                aria-pressed={mapTheme === 'light'}
                className={cn(
                  'inline-flex items-center justify-center gap-1 rounded-[8px] py-1 text-[11px] font-semibold',
                  mapTheme === 'light'
                    ? 'bg-[#087568] text-white'
                    : 'text-[#475569] hover:bg-white/80',
                )}
              >
                <Sun className="h-3 w-3" aria-hidden="true" />
                Light
              </button>
              <button
                type="button"
                onClick={() => onSetTheme('dark')}
                aria-pressed={mapTheme === 'dark'}
                className={cn(
                  'inline-flex items-center justify-center gap-1 rounded-[8px] py-1 text-[11px] font-semibold',
                  mapTheme === 'dark'
                    ? 'bg-[#087568] text-white'
                    : 'text-[#475569] hover:bg-white/80',
                )}
              >
                <Moon className="h-3 w-3" aria-hidden="true" />
                Dark
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
