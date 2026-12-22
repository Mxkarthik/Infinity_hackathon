import { useCallback, useEffect, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { AlertCircle } from 'lucide-react';
import { cn } from '@/utils';
import { useMap } from './hooks/useMap';
import { DemandLayer } from './layers/DemandLayer';
import { FreightLayer } from './layers/FreightLayer';
import { RouteLayer } from './layers/RouteLayer';
import { VehicleLayer } from './layers/VehicleLayer';
import {
  DEFAULT_LAYER_VISIBILITY,
  DEFAULT_MAP_STYLE_URL,
} from './map.config';
import type { MapViewProps } from './map.types';
import { MapControls } from './MapControls';
import { MapErrorState } from './MapErrorState';
import { MapLegend } from './MapLegend';
import { MapLoadingState } from './MapLoadingState';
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

/**
 * Independent, reusable MapLibre GL JS map component.
 * Contains zero business logic, data fetching, cost calculation, or store coupling.
 */
export function MapView({
  initialCenter,
  initialZoom,
  styleUrl = DEFAULT_MAP_STYLE_URL,
  freightGeoJson,
  demandGeoJson = EMPTY_DEMAND,
  vehicleGeoJson = EMPTY_VEHICLES,
  routeGeoJson = EMPTY_ROUTES,
  selectedDestinationGeoJson = EMPTY_DESTINATIONS,
  selectedFreightId = null,
  layerVisibility = DEFAULT_LAYER_VISIBILITY,
  focusTarget = null,
  regions,
  selectedRegion,
  onSelectFreight,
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
  const [isLegendOpen, setIsLegendOpen] = useState(true);

  const { map, isLoaded, error, tileWarningCount } = useMap({
    containerRef,
    initialCenter,
    initialZoom,
    styleUrl,
    retryKey,
    onMapReady,
    onMapError,
  });

  // Track browser fullscreen transitions (including Escape key exit)
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === wrapperRef.current);
      window.setTimeout(() => {
        map?.resize();
      }, 100);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [map]);

  // Smoothly apply external focus commands without recreating the map
  useEffect(() => {
    if (!map || !isLoaded || !focusTarget) {
      return;
    }

    if (focusTarget.kind === 'point') {
      const [lng, lat] = focusTarget.center;
      if (!isValidLngLat(lng, lat)) {
        return;
      }
      map.flyTo({
        center: [lng, lat],
        zoom: focusTarget.zoom,
        duration: 750,
        essential: true,
      });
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
        padding: focusTarget.padding ?? 72,
        maxZoom: focusTarget.maxZoom ?? 12.2,
        duration: 750,
      },
    );
  }, [map, isLoaded, focusTarget]);

  const handleZoomIn = useCallback(() => {
    map?.zoomIn({ duration: 250 });
  }, [map]);

  const handleZoomOut = useCallback(() => {
    map?.zoomOut({ duration: 250 });
  }, [map]);

  const handleReset = useCallback(() => {
    if (onResetViewport) {
      onResetViewport();
      return;
    }
    map?.flyTo({
      center: [initialCenter[0], initialCenter[1]],
      zoom: initialZoom,
      duration: 600,
    });
  }, [map, initialCenter, initialZoom, onResetViewport]);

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

  return (
    <div
      ref={wrapperRef}
      className={cn(
        'relative h-full min-h-[420px] w-full overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border-default)] bg-[#e9eff3]',
        isFullscreen && 'rounded-none border-0',
        className,
      )}
    >
      {/* MapLibre mount node */}
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="Interactive freight and regional demand map"
      />

      {/* Headless declarative GeoJSON layers */}
      <DemandLayer
        map={map}
        isLoaded={isLoaded}
        data={demandGeoJson}
        visible={layerVisibility.demand}
      />
      <RouteLayer
        map={map}
        isLoaded={isLoaded}
        data={routeGeoJson}
        visible={layerVisibility.routes}
      />
      <VehicleLayer
        map={map}
        isLoaded={isLoaded}
        data={vehicleGeoJson}
        visible={layerVisibility.vehicles}
      />
      <FreightLayer
        map={map}
        isLoaded={isLoaded}
        data={freightGeoJson}
        selectedFreightId={selectedFreightId}
        selectedDestinationData={selectedDestinationGeoJson}
        visible={layerVisibility.freight}
        onSelectFreight={onSelectFreight}
      />

      {/* Controls & legend */}
      {showControls ? (
        <MapControls
          regions={regions}
          selectedRegion={selectedRegion}
          layerVisibility={layerVisibility}
          isFullscreen={isFullscreen}
          isLegendOpen={isLegendOpen}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onResetViewport={handleReset}
          onToggleFullscreen={handleToggleFullscreen}
          onRegionChange={onRegionChange}
          onToggleLayer={onToggleLayer}
          onToggleLegend={() => setIsLegendOpen((prev) => !prev)}
        />
      ) : null}

      {showLegend && isLegendOpen && !error ? (
        <MapLegend layerVisibility={layerVisibility} />
      ) : null}

      {/* Non-fatal tile warning indicator */}
      {tileWarningCount > 0 && !error ? (
        <div
          role="status"
          className="absolute bottom-8 right-3 z-10 inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-amber-200)] bg-[var(--color-amber-100)]/95 px-2.5 py-1 text-[10px] font-medium text-[var(--color-amber-800)] shadow-xs"
        >
          <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
          Some map tiles failed to load
        </div>
      ) : null}

      {/* Loading & fatal error overlays */}
      {!isLoaded && !error ? <MapLoadingState /> : null}
      {error ? <MapErrorState error={error} onRetry={handleRetry} /> : null}
    </div>
  );
}
