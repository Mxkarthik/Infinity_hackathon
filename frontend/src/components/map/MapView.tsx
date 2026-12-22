import { useCallback, useEffect, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { AlertCircle, Loader2, RotateCcw } from 'lucide-react';
import { useVoiceStore } from '@/stores/voice.store';
import { cn, formatWeightTonnes } from '@/utils';
import { useMap } from './hooks/useMap';
import { useMapAppearance } from './hooks/useMapAppearance';
import { DemandLayer } from './layers/DemandLayer';
import { FreightLayer, type FreightHoverInfo } from './layers/FreightLayer';
import { RouteLayer } from './layers/RouteLayer';
import { VehicleLayer } from './layers/VehicleLayer';
import {
  DEFAULT_LAYER_VISIBILITY,
  DEFAULT_MAP_DARK_STYLE_URL,
  DEFAULT_MAP_STYLE_URL,
  FREIGHT_STATUS_LABELS,
} from './map.config';
import type { MapViewProps } from './map.types';
import { MapControls } from './MapControls';
import { MapErrorState } from './MapErrorState';
import { MapLegend } from './MapLegend';
import { MapLoadingState } from './MapLoadingState';
import { RouteSummary } from './overlays/RouteSummary';
import { FreightPopup } from './popups/FreightPopup';
import {
  createEmptyDemandGeoJson,
  createEmptyDestinationGeoJson,
  createEmptyRouteGeoJson,
  createEmptyVehicleGeoJson,
  isValidLngLat,
} from './utils/geojson';

const EMPTY_DEMAND = createEmptyDemandGeoJson();
const EMPTY_DESTINATIONS = createEmptyDestinationGeoJson();
const EMPTY_VEHICLES = createEmptyVehicleGeoJson();
const EMPTY_ROUTES = createEmptyRouteGeoJson();

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Independent, plug-and-play Fleet AI MapLibre GL JS component:
 * - Verified OpenFreeMap Positron (light) & Dark basemaps with independent persistence
 * - Race-condition-safe style switching preserving camera, selection, routes, and layers
 * - Automatic rollback + retry if a style swap fails
 * - Resize-aware when sidebar collapses or Fleet AI Advisor drawer opens
 * - Compact hover preview, FreightPopup, RouteSummary, and horizontal expandable Legend
 */
export function MapView({
  initialCenter,
  initialZoom,
  styleUrl = DEFAULT_MAP_STYLE_URL,
  darkStyleUrl = DEFAULT_MAP_DARK_STYLE_URL,
  mapTheme: controlledTheme,
  onMapThemeChange,
  freightGeoJson,
  demandGeoJson = EMPTY_DEMAND,
  vehicleGeoJson = EMPTY_VEHICLES,
  routeGeoJson = EMPTY_ROUTES,
  selectedDestinationGeoJson = EMPTY_DESTINATIONS,
  selectedFreightId = null,
  selectedFreightDetails = null,
  routeSummaryOverlay = null,
  onPlanSelectedFreight,
  layerVisibility = DEFAULT_LAYER_VISIBILITY,
  focusTarget = null,
  regions,
  selectedRegion,
  onSelectFreight,
  onSelectVehicle,
  onMapClickCoordinates,
  isPickingCoordinates = false,
  onRegionChange,
  onToggleLayer,
  onResetViewport,
  onMapReady,
  onMapError,
  showControls = true,
  showLegend = true,
  className,
}: MapViewProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [dismissedPopupId, setDismissedPopupId] = useState<string | null>(null);
  const [hoverInfo, setHoverInfo] = useState<FreightHoverInfo | null>(null);

  const { appearance: activeTheme, setAppearance } = useMapAppearance(
    controlledTheme,
    onMapThemeChange,
  );
  const resolvedStyleUrl = activeTheme === 'dark' ? darkStyleUrl : styleUrl;

  // Keep map canvas synced when Fleet AI Advisor opens, closes, or expands
  const advisorOpen = useVoiceStore((s) => s.isOpen);
  const advisorExpanded = useVoiceStore((s) => s.isExpanded);

  const {
    map,
    isLoaded,
    isSwitchingStyle,
    styleVersion,
    error,
    styleSwitchError,
    retryStyleSwitch,
    tileWarningCount,
  } = useMap({
    containerRef,
    initialCenter,
    initialZoom,
    styleUrl: resolvedStyleUrl,
    mapTheme: activeTheme,
    retryKey,
    onMapReady,
    onMapError,
    onStyleSwitchRollback: setAppearance,
  });

  useEffect(() => {
    if (!map || !isLoaded) {
      return;
    }
    const id = window.setTimeout(() => map.resize(), 220);
    return () => window.clearTimeout(id);
  }, [map, isLoaded, advisorOpen, advisorExpanded]);

  const onMapClickRef = useRef(onMapClickCoordinates);
  useEffect(() => {
    onMapClickRef.current = onMapClickCoordinates;
  }, [onMapClickCoordinates]);

  useEffect(() => {
    setDismissedPopupId(null);
  }, [selectedFreightId]);

  useEffect(() => {
    if (!map || !isLoaded || !isPickingCoordinates) {
      return;
    }

    const canvas = map.getCanvas();
    const prevCursor = canvas.style.cursor;
    canvas.style.cursor = 'crosshair';

    const handleMapClick = (event: { lngLat: { lng: number; lat: number } }) => {
      const { lng, lat } = event.lngLat;
      if (isValidLngLat(lng, lat)) {
        onMapClickRef.current?.([Number(lng.toFixed(5)), Number(lat.toFixed(5))]);
      }
    };

    map.on('click', handleMapClick);
    return () => {
      map.off('click', handleMapClick);
      canvas.style.cursor = prevCursor;
    };
  }, [map, isLoaded, isPickingCoordinates]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === wrapperRef.current);
      window.setTimeout(() => map?.resize(), 100);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, [map]);

  useEffect(() => {
    if (!map || !isLoaded || !focusTarget) {
      return;
    }

    const duration = prefersReducedMotion() ? 0 : 700;

    if (focusTarget.kind === 'point') {
      const [lng, lat] = focusTarget.center;
      if (!isValidLngLat(lng, lat)) {
        return;
      }
      map.flyTo({ center: [lng, lat], zoom: focusTarget.zoom, duration, essential: true });
      return;
    }

    const [[minLng, minLat], [maxLng, maxLat]] = focusTarget.bounds;
    if (!isValidLngLat(minLng, minLat) || !isValidLngLat(maxLng, maxLat)) {
      return;
    }

    map.fitBounds(
      [
        [minLng, minLat],
        [maxLng, maxLat],
      ],
      {
        padding: focusTarget.padding ?? { top: 68, right: 64, bottom: 72, left: 48 },
        maxZoom: focusTarget.maxZoom ?? 12.2,
        duration,
      },
    );
  }, [map, isLoaded, focusTarget]);

  const handleZoomIn = useCallback(() => {
    map?.zoomIn({ duration: prefersReducedMotion() ? 0 : 240 });
  }, [map]);

  const handleZoomOut = useCallback(() => {
    map?.zoomOut({ duration: prefersReducedMotion() ? 0 : 240 });
  }, [map]);

  const handleReset = useCallback(() => {
    if (onResetViewport) {
      onResetViewport();
      return;
    }
    map?.flyTo({
      center: [initialCenter[0], initialCenter[1]],
      zoom: initialZoom,
      duration: prefersReducedMotion() ? 0 : 600,
    });
  }, [map, initialCenter, initialZoom, onResetViewport]);

  const handleResetOrientation = useCallback(() => {
    map?.easeTo({ bearing: 0, pitch: 0, duration: prefersReducedMotion() ? 0 : 300 });
  }, [map]);

  const handleToggleFullscreen = useCallback(() => {
    const el = wrapperRef.current;
    if (!el) {
      return;
    }
    if (document.fullscreenElement === el) {
      void document.exitFullscreen().catch(() => undefined);
    } else if (typeof el.requestFullscreen === 'function') {
      void el.requestFullscreen().catch(() => undefined);
    }
  }, []);

  const handleRetry = useCallback(() => {
    setRetryKey((k) => k + 1);
  }, []);

  const showPopup =
    Boolean(selectedFreightDetails) &&
    selectedFreightDetails?.id !== dismissedPopupId &&
    !error;

  return (
    <div
      ref={wrapperRef}
      className={cn(
        'relative h-full min-h-[420px] w-full overflow-hidden rounded-[var(--radius-xl)] border',
        activeTheme === 'dark'
          ? 'border-slate-700 bg-[#111C2B]'
          : 'border-[var(--border-default)] bg-[#F1F4F2]',
        isFullscreen && 'rounded-none border-0',
        className,
      )}
    >
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="Interactive freight and regional demand map"
      />

      <DemandLayer
        map={map}
        isLoaded={isLoaded}
        styleVersion={styleVersion}
        mapTheme={activeTheme}
        data={demandGeoJson}
        visible={layerVisibility.demand}
      />
      <RouteLayer
        map={map}
        isLoaded={isLoaded}
        styleVersion={styleVersion}
        mapTheme={activeTheme}
        data={routeGeoJson}
        visible={layerVisibility.routes}
      />
      <VehicleLayer
        map={map}
        isLoaded={isLoaded}
        styleVersion={styleVersion}
        mapTheme={activeTheme}
        data={vehicleGeoJson}
        visible={layerVisibility.vehicles}
        onSelectVehicle={onSelectVehicle}
      />
      <FreightLayer
        map={map}
        isLoaded={isLoaded}
        styleVersion={styleVersion}
        mapTheme={activeTheme}
        data={freightGeoJson}
        selectedFreightId={selectedFreightId}
        selectedDestinationData={selectedDestinationGeoJson}
        visible={layerVisibility.freight}
        onSelectFreight={onSelectFreight}
        onHoverFreight={setHoverInfo}
      />

      {showControls ? (
        <MapControls
          regions={regions}
          selectedRegion={selectedRegion}
          layerVisibility={layerVisibility}
          mapTheme={activeTheme}
          isFullscreen={isFullscreen}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onResetViewport={handleReset}
          onResetOrientation={handleResetOrientation}
          onToggleFullscreen={handleToggleFullscreen}
          onSetTheme={setAppearance}
          onRegionChange={onRegionChange}
          onToggleLayer={onToggleLayer}
          showVehicleToggle={vehicleGeoJson.features.length > 0}
          showRouteToggle={routeGeoJson.features.length > 0}
        />
      ) : null}

      {showLegend && !error ? (
        <MapLegend layerVisibility={layerVisibility} mapTheme={activeTheme} />
      ) : null}

      {/* Compact hover tooltip clamped inside container */}
      {hoverInfo && !error && !isSwitchingStyle ? (
        <div
          className="pointer-events-none absolute z-20 rounded-[8px] border border-[var(--border-default)] bg-white/95 px-2.5 py-1.5 text-[10px] shadow-[var(--shadow-card)]"
          style={{
            left: Math.min(hoverInfo.x + 12, Math.max(12, (wrapperRef.current?.clientWidth ?? 400) - 180)),
            top: Math.max(48, hoverInfo.y - 44),
          }}
        >
          <p className="font-semibold text-[#071827]">
            {hoverInfo.properties.id} · {formatWeightTonnes(hoverInfo.properties.weightKg)}
          </p>
          <p className="text-[var(--text-muted)]">
            {hoverInfo.properties.origin} → {hoverInfo.properties.destination} ·{' '}
            {FREIGHT_STATUS_LABELS[hoverInfo.properties.availabilityStatus]}
          </p>
        </div>
      ) : null}

      {/* Selected freight popup card */}
      {showPopup && selectedFreightDetails ? (
        <FreightPopup
          freight={selectedFreightDetails}
          onDismiss={() => setDismissedPopupId(selectedFreightDetails.id)}
          onPlanTrip={onPlanSelectedFreight}
        />
      ) : routeSummaryOverlay && !error ? (
        <RouteSummary summary={routeSummaryOverlay} mapTheme={activeTheme} />
      ) : null}

      {/* Subtle loading pill during live style swaps */}
      {isSwitchingStyle && !error ? (
        <div
          role="status"
          className="absolute top-3 left-1/2 z-20 -translate-x-1/2 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-white/95 px-3 py-1 text-[11px] font-medium text-[#071827] shadow-[var(--shadow-card)]"
        >
          <Loader2 className="h-3 w-3 animate-spin text-[#0d9488]" aria-hidden="true" />
          Switching map appearance…
        </div>
      ) : null}

      {/* Non-fatal rollback banner if a style switch failed */}
      {styleSwitchError && !error ? (
        <div
          role="alert"
          className="absolute top-12 left-1/2 z-20 -translate-x-1/2 inline-flex items-center gap-2 rounded-full border border-[var(--color-amber-200)] bg-[var(--color-amber-100)]/95 px-3 py-1 text-[10px] font-medium text-[var(--color-amber-800)] shadow-xs"
        >
          <span>{styleSwitchError.message}</span>
          <button
            type="button"
            onClick={retryStyleSwitch}
            className="inline-flex items-center gap-1 underline"
          >
            <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : null}

      {tileWarningCount > 0 && !error && !styleSwitchError ? (
        <div
          role="status"
          className="absolute right-3 bottom-2 z-10 inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-amber-200)] bg-[var(--color-amber-100)]/95 px-2.5 py-1 text-[10px] font-medium text-[var(--color-amber-800)] shadow-xs"
        >
          <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
          Some map tiles failed to load
        </div>
      ) : null}

      {!isLoaded && !error ? <MapLoadingState /> : null}
      {error ? <MapErrorState error={error} onRetry={handleRetry} /> : null}
    </div>
  );
}
