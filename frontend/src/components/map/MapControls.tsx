import {
  Crosshair,
  Info,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Radio,
  Route,
  Truck,
} from 'lucide-react';
import { cn } from '@/utils';
import type {
  MapLayerVisibility,
  MapRegionId,
  RegionDefinition,
} from './map.types';

export interface MapControlsProps {
  regions?: readonly RegionDefinition[];
  selectedRegion?: MapRegionId;
  layerVisibility: MapLayerVisibility;
  isFullscreen: boolean;
  isLegendOpen: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetViewport: () => void;
  onToggleFullscreen: () => void;
  onRegionChange?: (region: MapRegionId) => void;
  onToggleLayer?: (layerKey: keyof MapLayerVisibility) => void;
  showVehicleToggle?: boolean;
  showRouteToggle?: boolean;
  onToggleLegend: () => void;
}

export function MapControls({
  regions,
  selectedRegion = 'all',
  layerVisibility,
  isFullscreen,
  isLegendOpen,
  onZoomIn,
  onZoomOut,
  onResetViewport,
  onToggleFullscreen,
  onRegionChange,
  onToggleLayer,
  showVehicleToggle = false,
  showRouteToggle = false,
  onToggleLegend,
}: MapControlsProps) {
  return (
    <>
      {/* Top-left compact region & layer toolbar */}
      <div className="pointer-events-none absolute top-3 left-3 right-14 z-10 flex flex-wrap items-center gap-2">
        {regions && onRegionChange ? (
          <div
            role="group"
            aria-label="Filter map viewport by region"
            className="pointer-events-auto inline-flex flex-wrap items-center rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-card)]/95 p-0.5 shadow-[var(--shadow-card)] backdrop-blur-xs"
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
                    'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-teal-700)]',
                    active
                      ? 'bg-[var(--color-navy-900)] text-white'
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
          <div
            role="group"
            aria-label="Map layer visibility"
            className="pointer-events-auto inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-card)]/95 p-0.5 shadow-[var(--shadow-card)] backdrop-blur-xs"
          >
            <button
              type="button"
              onClick={() => onToggleLayer('freight')}
              aria-pressed={layerVisibility.freight}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 py-1 text-[11px] font-medium transition-colors',
                'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-teal-700)]',
                layerVisibility.freight
                  ? 'bg-[var(--color-teal-50)] text-[var(--color-teal-700)]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)]',
              )}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              Freight
            </button>
            <button
              type="button"
              onClick={() => onToggleLayer('demand')}
              aria-pressed={layerVisibility.demand}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 py-1 text-[11px] font-medium transition-colors',
                'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-teal-700)]',
                layerVisibility.demand
                  ? 'bg-[var(--color-teal-50)] text-[var(--color-teal-700)]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)]',
              )}
            >
              <Radio className="h-3.5 w-3.5" aria-hidden="true" />
              Demand
            </button>
            {showVehicleToggle ? (
              <button
                type="button"
                onClick={() => onToggleLayer('vehicles')}
                aria-pressed={layerVisibility.vehicles}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 py-1 text-[11px] font-medium transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-teal-700)]',
                  layerVisibility.vehicles
                    ? 'bg-[var(--color-teal-50)] text-[var(--color-teal-700)]'
                    : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)]',
                )}
              >
                <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                Fleet
              </button>
            ) : null}
            {showRouteToggle ? (
              <button
                type="button"
                onClick={() => onToggleLayer('routes')}
                aria-pressed={layerVisibility.routes}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 py-1 text-[11px] font-medium transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-teal-700)]',
                  layerVisibility.routes
                    ? 'bg-[var(--color-teal-50)] text-[var(--color-teal-700)]'
                    : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)]',
                )}
              >
                <Route className="h-3.5 w-3.5" aria-hidden="true" />
                Routes
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Top-right stacked navigation controls */}
      <div
        role="group"
        aria-label="Map navigation controls"
        className="absolute top-3 right-3 z-10 flex flex-col overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-card)]/95 shadow-[var(--shadow-card)] backdrop-blur-xs"
      >
        <button
          type="button"
          onClick={onZoomIn}
          aria-label="Zoom in"
          title="Zoom in"
          className="flex h-8 w-8 items-center justify-center border-b border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--color-teal-700)]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onZoomOut}
          aria-label="Zoom out"
          title="Zoom out"
          className="flex h-8 w-8 items-center justify-center border-b border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--color-teal-700)]"
        >
          <Minus className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onResetViewport}
          aria-label="Reset map viewport"
          title="Reset viewport"
          className="flex h-8 w-8 items-center justify-center border-b border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--color-teal-700)]"
        >
          <Crosshair className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? 'Exit fullscreen map' : 'Enter fullscreen map'}
          title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          className="flex h-8 w-8 items-center justify-center border-b border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--color-teal-700)]"
        >
          {isFullscreen ? (
            <Minimize2 className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Maximize2 className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          onClick={onToggleLegend}
          aria-expanded={isLegendOpen}
          aria-label={isLegendOpen ? 'Hide map legend' : 'Show map legend'}
          title="Map legend"
          className={cn(
            'flex h-8 w-8 items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--color-teal-700)]',
            isLegendOpen
              ? 'bg-[var(--color-teal-50)] text-[var(--color-teal-700)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]',
          )}
        >
          <Info className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </>
  );
}
