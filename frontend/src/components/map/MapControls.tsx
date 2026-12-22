import { useState } from 'react';
import {
  Compass,
  Crosshair,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  Plus,
  Sun,
} from 'lucide-react';
import { cn } from '@/utils';
import type {
  MapLayerVisibility,
  MapRegionId,
  MapTheme,
  RegionDefinition,
} from './map.types';

export interface MapControlsProps {
  regions?: readonly RegionDefinition[];
  selectedRegion?: MapRegionId;
  layerVisibility: MapLayerVisibility;
  mapTheme: MapTheme;
  isFullscreen: boolean;
  /** When 'left', moves appearance + nav stack under upper-left controls so upper-right stays clear */
  controlsSide?: 'split' | 'left';
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetViewport: () => void;
  onResetOrientation: () => void;
  onToggleFullscreen: () => void;
  onSetTheme: (theme: MapTheme) => void;
  onRegionChange?: (region: MapRegionId) => void;
  onToggleLayer?: (layerKey: keyof MapLayerVisibility) => void;
  showVehicleToggle?: boolean;
  showRouteToggle?: boolean;
}

/**
 * Compact floating Fleet AI map toolbar:
 * - Top-left: Region segmented control + expandable Layer visibility popover
 * - Top-right: Segmented Light/Dark appearance switch + Zoom, Fit, Reset orientation, Fullscreen
 * Never displays fake traffic or toll toggles.
 */
export function MapControls({
  regions,
  selectedRegion = 'all',
  layerVisibility,
  mapTheme,
  isFullscreen,
  controlsSide = 'split',
  onZoomIn,
  onZoomOut,
  onResetViewport,
  onResetOrientation,
  onToggleFullscreen,
  onSetTheme,
  onRegionChange,
  onToggleLayer,
  showVehicleToggle = false,
  showRouteToggle = false,
}: MapControlsProps) {
  const [layerMenuOpen, setLayerMenuOpen] = useState(false);
  const isDark = mapTheme === 'dark';

  const toolbarSurface = isDark
    ? 'glass-float-dark border text-slate-100'
    : 'glass-float border text-[var(--text-primary)]';

  const dividerColor = isDark ? 'border-slate-600/40' : 'border-[var(--border-subtle)]/80';

  const iconBtnClass = cn(
    'flex h-8 w-8 items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#0d8874]',
    isDark
      ? 'text-slate-200 hover:bg-white/10 hover:text-white'
      : 'text-[var(--text-secondary)] hover:bg-[#0b292c]/6 hover:text-[#0b292c]',
  );

  const layerOptions: Array<{
    key: keyof MapLayerVisibility;
    label: string;
    available: boolean;
  }> = [
    { key: 'freight', label: 'Freight opportunities', available: true },
    { key: 'demand', label: 'Demand visualization', available: true },
    { key: 'vehicles', label: 'Fleet vehicles', available: showVehicleToggle },
    { key: 'routes', label: 'Route geometry', available: showRouteToggle },
  ];

  return (
    <>
      {/* Top-left region segmented control + compact layer popover */}
      <div
        className={cn(
          'pointer-events-none absolute top-3 left-3 z-10 flex flex-wrap items-start gap-1.5',
          controlsSide === 'left' ? 'right-36 md:right-[336px] xl:right-[416px]' : 'right-28',
        )}
      >
        {regions && onRegionChange ? (
          <div
            role="group"
            aria-label="Filter map viewport by region"
            className={cn(
              'pointer-events-auto inline-flex flex-wrap items-center rounded-[var(--radius-md)] p-0.5',
              toolbarSurface,
            )}
          >
            {regions.map((region) => {
              const active = region.id === selectedRegion;
              return (
                <button
                  key={region.id}
                  type="button"
                  onClick={() => onRegionChange(region.id)}
                  aria-pressed={active}
                  className={cn(
                    'rounded-[var(--radius-sm)] px-2.5 py-1 text-[11px] font-semibold transition-all',
                    'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0d8874]',
                    active
                      ? isDark
                        ? 'bg-[#9cebc6] text-[#0a2428]'
                        : 'bg-[#0b292c] text-[#9cebc6]'
                      : isDark
                        ? 'text-slate-200 hover:bg-white/10 hover:text-white'
                        : 'text-[var(--text-secondary)] hover:bg-[#0b292c]/6 hover:text-[#0b292c]',
                  )}
                >
                  {region.shortLabel}
                </button>
              );
            })}
          </div>
        ) : null}

        {onToggleLayer ? (
          <div className="pointer-events-auto relative">
            <button
              type="button"
              onClick={() => setLayerMenuOpen((prev) => !prev)}
              aria-expanded={layerMenuOpen}
              aria-label="Toggle map layers menu"
              className={cn(
                'inline-flex h-[30px] items-center gap-1.5 rounded-[var(--radius-md)] px-2.5 text-[11px] font-semibold transition-all focus-visible:outline-2 focus-visible:outline-[#0d8874]',
                toolbarSurface,
                layerMenuOpen && (isDark ? 'border-[#9cebc6] text-[#9cebc6]' : 'border-[#006452] text-[#006452]'),
              )}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              Layers
            </button>

            {layerMenuOpen ? (
              <div
                role="menu"
                aria-label="Map layer visibility"
                className={cn(
                  'absolute top-9 left-0 w-48 rounded-[10px] p-2',
                  toolbarSurface,
                )}
              >
                {layerOptions
                  .filter((opt) => opt.available)
                  .map((opt) => (
                    <label
                      key={opt.key}
                      className={cn(
                        'flex cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2 py-1.5 text-[11px] transition-colors',
                        isDark ? 'hover:bg-slate-800' : 'hover:bg-[var(--surface-muted)]',
                      )}
                    >
                      <span>{opt.label}</span>
                      <input
                        type="checkbox"
                        checked={layerVisibility[opt.key]}
                        onChange={() => onToggleLayer(opt.key)}
                        className="h-3.5 w-3.5 accent-[#0d9488]"
                      />
                    </label>
                  ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Segmented Light/Dark map appearance toggle + vertical nav stack (left when right panel floats) */}
      <div
        className={cn(
          'absolute z-10 flex flex-col gap-1.5',
          controlsSide === 'left'
            ? 'top-13 left-3 items-start sm:top-[52px]'
            : 'top-3 right-3 items-end',
        )}
      >
        <div
          role="group"
          aria-label="Map appearance theme"
          className={cn(
            'inline-flex items-center rounded-[var(--radius-md)] p-0.5',
            toolbarSurface,
          )}
        >
          <button
            type="button"
            onClick={() => onSetTheme('light')}
            aria-pressed={!isDark}
            aria-label="Light map appearance"
            title="Light map (Positron)"
            className={cn(
              'flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] transition-colors focus-visible:outline-2 focus-visible:outline-[#0d8874]',
              !isDark
                ? 'bg-[#0b292c] text-[#9cebc6]'
                : 'text-slate-300 hover:bg-white/10 hover:text-white',
            )}
          >
            <Sun className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onSetTheme('dark')}
            aria-pressed={isDark}
            aria-label="Dark map appearance"
            title="Dark map"
            className={cn(
              'flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] transition-colors focus-visible:outline-2 focus-visible:outline-[#0d8874]',
              isDark
                ? 'bg-[#9cebc6] text-[#0a2428]'
                : 'text-[var(--text-muted)] hover:bg-[#0b292c]/6 hover:text-[#0b292c]',
            )}
          >
            <Moon className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div
          role="group"
          aria-label="Map navigation controls"
          className={cn(
            'flex flex-col overflow-hidden rounded-[var(--radius-md)]',
            toolbarSurface,
          )}
        >
          <button
            type="button"
            onClick={onZoomIn}
            aria-label="Zoom in"
            title="Zoom in"
            className={cn(iconBtnClass, 'border-b', dividerColor)}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onZoomOut}
            aria-label="Zoom out"
            title="Zoom out"
            className={cn(iconBtnClass, 'border-b', dividerColor)}
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onResetViewport}
            aria-label="Fit active route or freight regions"
            title="Fit active route / regions"
            className={cn(iconBtnClass, 'border-b', dividerColor)}
          >
            <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onResetOrientation}
            aria-label="Reset map orientation"
            title="Reset orientation (North)"
            className={cn(iconBtnClass, 'border-b', dividerColor)}
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen map' : 'Expand map fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            className={iconBtnClass}
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </>
  );
}
