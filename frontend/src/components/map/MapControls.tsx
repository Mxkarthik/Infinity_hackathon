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
    ? 'border-slate-700/85 bg-[#0f1f30]/94 text-slate-100'
    : 'border-[var(--border-default)] bg-white/95 text-[var(--text-primary)]';

  const dividerColor = isDark ? 'border-slate-700/80' : 'border-[var(--border-subtle)]';

  const iconBtnClass = cn(
    'flex h-8 w-8 items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#0d9488]',
    isDark
      ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]',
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
      <div className="pointer-events-none absolute top-3 left-3 right-28 z-10 flex flex-wrap items-start gap-1.5">
        {regions && onRegionChange ? (
          <div
            role="group"
            aria-label="Filter map viewport by region"
            className={cn(
              'pointer-events-auto inline-flex flex-wrap items-center rounded-[var(--radius-md)] border p-0.5 shadow-[var(--shadow-card)] backdrop-blur-xs',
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
                    'rounded-[var(--radius-sm)] px-2.5 py-1 text-[11px] font-medium transition-colors',
                    'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0d9488]',
                    active
                      ? isDark
                        ? 'bg-[#0d9488] text-white'
                        : 'bg-[#071827] text-white'
                      : isDark
                        ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]',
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
                'inline-flex h-[30px] items-center gap-1.5 rounded-[var(--radius-md)] border px-2.5 text-[11px] font-medium shadow-[var(--shadow-card)] backdrop-blur-xs transition-colors focus-visible:outline-2 focus-visible:outline-[#0d9488]',
                toolbarSurface,
                layerMenuOpen && (isDark ? 'border-[#2dd4bf] text-[#2dd4bf]' : 'border-[#0d9488] text-[#0d9488]'),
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
                  'absolute top-9 left-0 w-48 rounded-[10px] border p-2 shadow-[var(--shadow-elevated)] backdrop-blur-xs',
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

      {/* Top-right segmented Light/Dark map appearance toggle + vertical nav stack */}
      <div className="absolute top-3 right-3 z-10 flex flex-col items-end gap-1.5">
        <div
          role="group"
          aria-label="Map appearance theme"
          className={cn(
            'inline-flex items-center rounded-[var(--radius-md)] border p-0.5 shadow-[var(--shadow-card)] backdrop-blur-xs',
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
              'flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] transition-colors focus-visible:outline-2 focus-visible:outline-[#0d9488]',
              !isDark
                ? 'bg-[#071827] text-white'
                : 'text-slate-400 hover:bg-slate-800 hover:text-white',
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
              'flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] transition-colors focus-visible:outline-2 focus-visible:outline-[#0d9488]',
              isDark
                ? 'bg-[#0d9488] text-white'
                : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            <Moon className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div
          role="group"
          aria-label="Map navigation controls"
          className={cn(
            'flex flex-col overflow-hidden rounded-[var(--radius-md)] border shadow-[var(--shadow-card)] backdrop-blur-xs',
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
