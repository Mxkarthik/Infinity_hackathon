import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Crosshair,
  Layers,
  MapPin,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  Plus,
  Search,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { cn } from '@/utils';
import type {
  MapLayerVisibility,
  MapRegionId,
  MapTheme,
  RegionDefinition,
} from './map.types';

export interface MapControlDockProps {
  regions?: readonly RegionDefinition[];
  selectedRegion?: MapRegionId;
  searchableRegions?: boolean;
  layerVisibility: MapLayerVisibility;
  mapTheme: MapTheme;
  isFullscreen: boolean;
  /** Offset (px) from container right edge so dock shifts cleanly left of an expanded Freight Explorer */
  rightOffsetPx?: number;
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

type OpenPopover = 'region' | 'layers' | null;

/**
 * Unified Bottom-Right Geospatial Control Dock:
 * - Section A: Vertical navigation stack (Zoom in/out, Fit bounds, Compass, Fullscreen)
 * - Section B: Horizontal settings dock (Region upward dropdown, Layers popover, Light/Dark switch)
 * - Automatically shifts left of the Floating Freight Explorer via measured `rightOffsetPx`
 * - Collapses cleanly into a compact trigger pill on narrow mobile viewports
 */
export function MapControlDock({
  regions,
  selectedRegion = 'all',
  searchableRegions = false,
  layerVisibility,
  mapTheme,
  isFullscreen,
  rightOffsetPx = 16,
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
}: MapControlDockProps) {
  const [openPopover, setOpenPopover] = useState<OpenPopover>(null);
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [regionQuery, setRegionQuery] = useState('');
  const regionTriggerRef = useRef<HTMLButtonElement | null>(null);
  const layersTriggerRef = useRef<HTMLButtonElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);

  const isDark = mapTheme === 'dark';

  const activeRegionLabel =
    regions?.find((r) => r.id === selectedRegion)?.shortLabel ??
    regions?.find((r) => r.id === selectedRegion)?.label ??
    'All Regions';

  const normalizedRegionQuery = regionQuery.trim().toLowerCase();
  const visibleRegions = (regions ?? []).filter((region) => {
    if (!searchableRegions || !normalizedRegionQuery) return true;
    const haystack = [
      region.label,
      region.shortLabel,
      region.groupLabel,
      region.stateLabel,
      String(region.id),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedRegionQuery);
  });

  // Group regions preserving order of appearance when searchableRegions is enabled
  const groupedRegions: Array<{ groupLabel: string; items: RegionDefinition[] }> = [];
  if (searchableRegions) {
    const groupIndexByName = new Map<string, number>();
    for (const region of visibleRegions) {
      const group = region.groupLabel ?? 'Regions';
      const existingIdx = groupIndexByName.get(group);
      if (existingIdx === undefined) {
        groupIndexByName.set(group, groupedRegions.length);
        groupedRegions.push({ groupLabel: group, items: [region] });
      } else {
        groupedRegions[existingIdx]?.items.push(region);
      }
    }
  }

  // Close popovers on Escape (restoring trigger focus) or outside click
  useEffect(() => {
    if (!openPopover) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const prev = openPopover;
        setOpenPopover(null);
        if (prev === 'region') regionTriggerRef.current?.focus();
        if (prev === 'layers') layersTriggerRef.current?.focus();
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [openPopover]);

  const panelSurface = isDark
    ? 'border-[#334155] bg-[#0f1f30] text-slate-100 shadow-[0_2px_4px_rgba(2,6,23,0.35),0_14px_30px_-8px_rgba(2,6,23,0.65)]'
    : 'border-[#e2e8f0] bg-white text-[#0f172a] shadow-[0_1px_3px_rgba(15,23,42,0.06),0_12px_28px_-10px_rgba(15,23,42,0.18)]';

  const dividerColor = isDark ? 'border-slate-700/80' : 'border-[#e2e8f0]';

  const navBtnClass = cn(
    'flex h-10 w-10 items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#0f766e]',
    isDark
      ? 'text-slate-200 hover:bg-white/10 hover:text-white'
      : 'text-[#475569] hover:bg-[#f1f5f9] hover:text-[#0f172a]',
  );

  const layerOptions: Array<{
    key: keyof MapLayerVisibility;
    label: string;
    available: boolean;
  }> = [
    { key: 'freight', label: 'Freight opportunities', available: true },
    { key: 'demand', label: 'Regional demand', available: true },
    { key: 'vehicles', label: 'Vehicle markers', available: showVehicleToggle },
    { key: 'routes', label: 'Route geometry', available: showRouteToggle },
  ];

  const renderDockContent = () => (
    <div className="flex flex-col items-end gap-2">
      {/* Section A: Compact vertical map navigation stack */}
      <div
        role="group"
        aria-label="Map navigation controls"
        className={cn(
          'flex flex-col overflow-hidden rounded-[14px] border',
          panelSurface,
        )}
      >
        <button
          type="button"
          onClick={onZoomIn}
          aria-label="Zoom in"
          title="Zoom in"
          className={cn(navBtnClass, 'border-b', dividerColor)}
        >
          <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onZoomOut}
          aria-label="Zoom out"
          title="Zoom out"
          className={cn(navBtnClass, 'border-b', dividerColor)}
        >
          <Minus className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onResetViewport}
          aria-label="Fit operational locations"
          title="Fit operational locations"
          className={cn(navBtnClass, 'border-b', dividerColor)}
        >
          <Crosshair className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onResetOrientation}
          aria-label="Reset map bearing to North"
          title="Reset bearing (North)"
          className={cn(navBtnClass, 'border-b', dividerColor)}
        >
          <Compass className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? 'Exit fullscreen map' : 'Enter fullscreen map'}
          title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen map'}
          className={navBtnClass}
        >
          {isFullscreen ? (
            <Minimize2 className="h-[18px] w-[18px]" aria-hidden="true" />
          ) : (
            <Maximize2 className="h-[18px] w-[18px]" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Section B: Horizontal map settings dock */}
      <div
        role="group"
        aria-label="Map settings dock"
        className={cn(
          'relative flex items-center gap-1.5 rounded-[16px] border p-1.5',
          panelSurface,
        )}
      >
        {/* Region upward dropdown */}
        {regions && onRegionChange ? (
          <div className="relative">
            <button
              ref={regionTriggerRef}
              type="button"
              onClick={() =>
                setOpenPopover((prev) => (prev === 'region' ? null : 'region'))
              }
              aria-expanded={openPopover === 'region'}
              aria-haspopup="listbox"
              aria-label={`Map region focus: ${activeRegionLabel}`}
              title="Focus map on region (does not filter global freight counts)"
              className={cn(
                'inline-flex h-10 items-center gap-1.5 rounded-[10px] border px-2.5 text-xs font-medium transition-colors',
                'focus-visible:outline-2 focus-visible:outline-[#0f766e]',
                openPopover === 'region'
                  ? isDark
                    ? 'border-[#2dd4bf] bg-white/10 text-[#9cebc6]'
                    : 'border-[#0f766e]/40 bg-[#e8f5f1] text-[#0f766e]'
                  : isDark
                    ? 'border-slate-700 bg-slate-800/60 text-slate-100 hover:bg-slate-800'
                    : 'border-[#e2e8f0] bg-[#f8fafc] text-[#0f172a] hover:bg-[#f1f5f9]',
              )}
            >
              <MapPin
                className={cn('h-4 w-4 shrink-0', isDark ? 'text-[#9cebc6]' : 'text-[#0f766e]')}
                aria-hidden="true"
              />
              <span className="max-w-[92px] truncate">{activeRegionLabel}</span>
              {openPopover === 'region' ? (
                <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
              )}
            </button>

            {openPopover === 'region' ? (
              <div
                role="listbox"
                aria-label="Select region focus"
                className={cn(
                  'absolute right-0 bottom-12 z-30 rounded-[14px] border p-1.5',
                  searchableRegions ? 'w-64' : 'w-44',
                  panelSurface,
                )}
              >
                {searchableRegions ? (
                  <div className="mb-1.5 px-1 pt-0.5">
                    <div
                      className={cn(
                        'flex items-center gap-1.5 rounded-[9px] border px-2 py-1.5',
                        isDark
                          ? 'border-slate-700 bg-slate-900/70 text-slate-100'
                          : 'border-[#e2e8f0] bg-[#f8fafc] text-[#0f172a]',
                      )}
                    >
                      <Search
                        className={cn(
                          'h-3.5 w-3.5 shrink-0',
                          isDark ? 'text-slate-400' : 'text-[#64748b]',
                        )}
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={regionQuery}
                        onChange={(e) => setRegionQuery(e.target.value)}
                        placeholder="Search city or region..."
                        aria-label="Search city or region"
                        autoFocus
                        className="w-full bg-transparent text-xs outline-none placeholder:text-slate-400"
                      />
                    </div>
                  </div>
                ) : (
                  <p
                    className={cn(
                      'px-2.5 py-1 text-[10px] font-medium',
                      isDark ? 'text-slate-400' : 'text-[#64748b]',
                    )}
                  >
                    Camera focus region
                  </p>
                )}

                <div className={cn(searchableRegions && 'max-h-64 overflow-y-auto pr-0.5')}>
                  {searchableRegions ? (
                    groupedRegions.length > 0 ? (
                      groupedRegions.map((group) => (
                        <div key={group.groupLabel} className="mb-1 last:mb-0">
                          <p
                            className={cn(
                              'px-2.5 pt-1.5 pb-0.5 text-[10px] font-semibold tracking-wide uppercase',
                              isDark ? 'text-slate-400' : 'text-[#64748b]',
                            )}
                          >
                            {group.groupLabel}
                          </p>
                          {group.items.map((region) => {
                            const selected = region.id === selectedRegion;
                            return (
                              <button
                                key={region.id}
                                type="button"
                                role="option"
                                aria-selected={selected}
                                onClick={() => {
                                  onRegionChange(region.id);
                                  setRegionQuery('');
                                  setOpenPopover(null);
                                  regionTriggerRef.current?.focus();
                                }}
                                className={cn(
                                  'flex w-full items-center justify-between gap-2 rounded-[9px] px-2.5 py-1.5 text-left text-xs transition-colors',
                                  selected
                                    ? isDark
                                      ? 'bg-[#0f766e] font-semibold text-white'
                                      : 'bg-[#e8f5f1] font-semibold text-[#0f766e]'
                                    : isDark
                                      ? 'text-slate-200 hover:bg-white/10'
                                      : 'text-[#334155] hover:bg-[#f1f5f9]',
                                )}
                              >
                                <span className="truncate">{region.label}</span>
                                {region.stateLabel ? (
                                  <span
                                    className={cn(
                                      'shrink-0 text-[10px]',
                                      selected
                                        ? isDark
                                          ? 'text-teal-100'
                                          : 'text-[#0f766e]/80'
                                        : isDark
                                          ? 'text-slate-400'
                                          : 'text-[#94a3b8]',
                                    )}
                                  >
                                    {region.stateLabel}
                                  </span>
                                ) : null}
                              </button>
                            );
                          })}
                        </div>
                      ))
                    ) : (
                      <p
                        className={cn(
                          'px-2.5 py-3 text-center text-xs',
                          isDark ? 'text-slate-400' : 'text-[#64748b]',
                        )}
                      >
                        No matching city or region
                      </p>
                    )
                  ) : (
                    regions.map((region) => {
                      const selected = region.id === selectedRegion;
                      return (
                        <button
                          key={region.id}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => {
                            onRegionChange(region.id);
                            setOpenPopover(null);
                            regionTriggerRef.current?.focus();
                          }}
                          className={cn(
                            'flex w-full items-center justify-between rounded-[9px] px-2.5 py-2 text-left text-xs transition-colors',
                            selected
                              ? isDark
                                ? 'bg-[#0f766e] font-semibold text-white'
                                : 'bg-[#e8f5f1] font-semibold text-[#0f766e]'
                              : isDark
                                ? 'text-slate-200 hover:bg-white/10'
                                : 'text-[#334155] hover:bg-[#f1f5f9]',
                          )}
                        >
                          <span>{region.label}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Layers upward popover */}
        {onToggleLayer ? (
          <div className="relative">
            <button
              ref={layersTriggerRef}
              type="button"
              onClick={() =>
                setOpenPopover((prev) => (prev === 'layers' ? null : 'layers'))
              }
              aria-expanded={openPopover === 'layers'}
              aria-label="Toggle map layers menu"
              title="Map layers"
              className={cn(
                'inline-flex h-10 items-center gap-1.5 rounded-[10px] border px-2.5 text-xs font-medium transition-colors',
                'focus-visible:outline-2 focus-visible:outline-[#0f766e]',
                openPopover === 'layers'
                  ? isDark
                    ? 'border-[#2dd4bf] bg-white/10 text-[#9cebc6]'
                    : 'border-[#0f766e]/40 bg-[#e8f5f1] text-[#0f766e]'
                  : isDark
                    ? 'border-slate-700 bg-slate-800/60 text-slate-100 hover:bg-slate-800'
                    : 'border-[#e2e8f0] bg-[#f8fafc] text-[#0f172a] hover:bg-[#f1f5f9]',
              )}
            >
              <Layers className="h-[17px] w-[17px]" aria-hidden="true" />
              <span className="hidden sm:inline">Layers</span>
            </button>

            {openPopover === 'layers' ? (
              <div
                role="menu"
                aria-label="Supported map layers"
                className={cn(
                  'absolute right-0 bottom-12 z-30 w-52 rounded-[14px] border p-2',
                  panelSurface,
                )}
              >
                <p
                  className={cn(
                    'px-2 pb-1 text-[10px] font-medium',
                    isDark ? 'text-slate-400' : 'text-[#64748b]',
                  )}
                >
                  Operational overlays
                </p>
                {layerOptions
                  .filter((opt) => opt.available)
                  .map((opt) => (
                    <label
                      key={opt.key}
                      className={cn(
                        'flex cursor-pointer items-center justify-between gap-2 rounded-[8px] px-2 py-2 text-xs transition-colors',
                        isDark ? 'hover:bg-white/10' : 'hover:bg-[#f1f5f9]',
                      )}
                    >
                      <span>{opt.label}</span>
                      <input
                        type="checkbox"
                        checked={layerVisibility[opt.key]}
                        onChange={() => onToggleLayer(opt.key)}
                        className="h-4 w-4 accent-[#0f766e]"
                      />
                    </label>
                  ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Divider */}
        <span aria-hidden="true" className={cn('h-6 w-px border-l', dividerColor)} />

        {/* Segmented Light / Dark map appearance switcher */}
        <div
          role="group"
          aria-label="Map appearance theme"
          className={cn(
            'inline-flex items-center rounded-[10px] border p-0.5',
            isDark
              ? 'border-slate-700 bg-slate-900/70'
              : 'border-[#e2e8f0] bg-[#f8fafc]',
          )}
        >
          <button
            type="button"
            onClick={() => onSetTheme('light')}
            aria-pressed={!isDark}
            aria-label="Light map appearance"
            title="Light map (Positron)"
            className={cn(
              'flex h-9 w-9 items-center justify-center rounded-[8px] transition-colors focus-visible:outline-2 focus-visible:outline-[#0f766e]',
              !isDark
                ? 'bg-white text-[#0f766e] shadow-xs ring-1 ring-[#e2e8f0]'
                : 'text-slate-400 hover:bg-white/10 hover:text-white',
            )}
          >
            <Sun className="h-[17px] w-[17px]" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onSetTheme('dark')}
            aria-pressed={isDark}
            aria-label="Dark map appearance"
            title="Dark map"
            className={cn(
              'flex h-9 w-9 items-center justify-center rounded-[8px] transition-colors focus-visible:outline-2 focus-visible:outline-[#0f766e]',
              isDark
                ? 'bg-[#0f766e] text-white'
                : 'text-[#64748b] hover:bg-[#e2e8f0]/60 hover:text-[#0f172a]',
            )}
          >
            <Moon className="h-[17px] w-[17px]" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div
      ref={dockRef}
      onWheel={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      style={{ right: `${rightOffsetPx}px` }}
      className="pointer-events-auto absolute bottom-4 z-10 motion-safe:transition-[right] motion-safe:duration-200"
    >
      {/* Desktop: always visible unified bottom-right control dock */}
      <div className="hidden md:block">{renderDockContent()}</div>

      {/* Mobile: compact expandable toggle so bottom sheet never collides */}
      <div className="flex flex-col items-end gap-2 md:hidden">
        {mobileExpanded ? renderDockContent() : null}
        <button
          type="button"
          onClick={() => setMobileExpanded((prev) => !prev)}
          aria-expanded={mobileExpanded}
          aria-label={mobileExpanded ? 'Close map controls' : 'Open map controls'}
          className={cn(
            'inline-flex h-10 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold',
            panelSurface,
          )}
        >
          {mobileExpanded ? (
            <X className="h-4 w-4" aria-hidden="true" />
          ) : (
            <SlidersHorizontal className="h-4 w-4 text-[#0f766e]" aria-hidden="true" />
          )}
          <span>{mobileExpanded ? 'Close' : 'Controls'}</span>
        </button>
      </div>
    </div>
  );
}
