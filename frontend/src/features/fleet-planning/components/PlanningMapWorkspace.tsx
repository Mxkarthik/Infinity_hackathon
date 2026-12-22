import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Marker } from 'maplibre-gl';
import { AlertCircle, Clock, Loader2, Route } from 'lucide-react';
import { MapView } from '@/components/map/MapView';
import {
  DEFAULT_OVERVIEW_CENTER,
  DEFAULT_OVERVIEW_ZOOM,
} from '@/components/map/map.config';
import type {
  FreightFeatureCollection,
  LngLatTuple,
  MapFocusTarget,
  MapInstanceContext,
  MapLayerVisibility,
  MapTheme,
  VehicleFeatureCollection,
} from '@/components/map/map.types';
import { toValidLngLat } from '@/components/map/utils/geojson';
import type { ShipmentInput } from '@/features/fleet-allocation/types/planning.types';
import type {
  RoutingFetchResult,
  SimulatedStrategy,
} from '@/types/optimization.types';
import { cn } from '@/utils';
import {
  buildStationaryTruckPlacements,
  resolveActiveDistanceKm,
} from '../planningWorkspace.utils';
import { createDestinationTerminalLayer } from '../visualization/DestinationTerminalLayer';
import { applyFleetPlanningBasemapStyle } from '../visualization/fleetPlanningStyle';
import { mountRouteTrackLayers } from '../visualization/RouteTrackLayers';
import { createStaticTruckLayer } from '../visualization/StaticTruckLayer';
import { PlanningMapToolbar } from './PlanningMapToolbar';

const INITIAL_PITCH = 28;
const INITIAL_BEARING = -4;

function createEndpointPillElement(
  label: string,
  role: 'origin' | 'destination',
): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'fp-endpoint-marker';
  el.style.display = 'inline-flex';
  el.style.alignItems = 'center';
  el.style.gap = '6px';
  el.style.padding = '5px 11px';
  el.style.borderRadius = '9999px';
  el.style.background = '#0B3A3D';
  el.style.color = '#FFFFFF';
  el.style.fontFamily = 'var(--font-display, system-ui, sans-serif)';
  el.style.fontSize = '12px';
  el.style.fontWeight = '700';
  el.style.letterSpacing = '-0.01em';
  el.style.border = '1.5px solid rgba(255,255,255,0.92)';
  el.style.boxShadow = '0 8px 20px rgba(6, 48, 52, 0.28)';
  el.style.whiteSpace = 'nowrap';
  el.style.pointerEvents = 'none';

  const dot = document.createElement('span');
  dot.style.width = '10px';
  dot.style.height = '10px';
  dot.style.borderRadius = '9999px';
  dot.style.flexShrink = '0';
  if (role === 'origin') {
    dot.style.background = '#34D399';
    dot.style.boxShadow = '0 0 0 3px rgba(165, 243, 208, 0.45)';
  } else {
    dot.style.background = '#087568';
    dot.style.border = '2px solid #FFFFFF';
    dot.style.boxShadow = '0 0 0 3px rgba(45, 212, 191, 0.45)';
  }

  const text = document.createElement('span');
  text.textContent = label;

  el.appendChild(dot);
  el.appendChild(text);
  return el;
}

export interface PlanningMapWorkspaceProps {
  shipment: ShipmentInput;
  freightGeoJson: FreightFeatureCollection;
  vehicleGeoJson: VehicleFeatureCollection;
  deliveryAllowanceMinutes: number;
  routingStatus: 'idle' | 'loading' | 'ready' | 'error';
  routingResult: RoutingFetchResult | null;
  selectedOsrmRouteId: string | null;
  candidateLabel?: string;
  recommendedStrategy: SimulatedStrategy | null;
  layerVisibility: MapLayerVisibility;
  focusTarget: MapFocusTarget | null;
  pickingTarget: 'origin' | 'destination' | null;
  hasSimulation: boolean;
  onToggleLayer: (key: keyof MapLayerVisibility) => void;
  onSelectOsrmRouteId: (routeId: string) => void;
  onSelectFreight: (id: string | null) => void;
  onSelectVehicle: (id: string | null) => void;
  onMapClickCoordinates: (coords: LngLatTuple) => void;
  onCancelPicking: () => void;
  onFitRoute: () => void;
}

/**
 * Central Fleet Planning Map Workspace hosting:
 * - Single MapLibre GL JS instance with opt-in Fleet Planning basemap grading
 * - Stationary 3D Fleet AI trucks + genuine port gantry crane / depot pad
 * - Layered emerald OSRM road route + directional white chevrons + dashed slate alternatives
 * - Rounded Origin / Destination HTML markers strictly bound to real WGS84 coordinates
 * - Clean top corridor banner (NO fabricated weather) & compact vertical glass toolbar
 */
export function PlanningMapWorkspace({
  shipment,
  freightGeoJson,
  vehicleGeoJson,
  deliveryAllowanceMinutes,
  routingStatus,
  routingResult,
  selectedOsrmRouteId,
  candidateLabel,
  recommendedStrategy,
  layerVisibility,
  focusTarget,
  pickingTarget,
  hasSimulation,
  onToggleLayer,
  onSelectOsrmRouteId,
  onSelectFreight,
  onSelectVehicle,
  onMapClickCoordinates,
  onCancelPicking,
  onFitRoute,
}: PlanningMapWorkspaceProps) {
  const [mapCtx, setMapCtx] = useState<MapInstanceContext>({
    map: null,
    isLoaded: false,
    styleVersion: 0,
    mapTheme: 'light',
  });
  const [controlledTheme, setControlledTheme] = useState<MapTheme>('light');

  const layerVisRef = useRef(layerVisibility);
  useEffect(() => {
    layerVisRef.current = layerVisibility;
    mapCtx.map?.triggerRepaint();
  }, [layerVisibility, mapCtx.map]);

  const handleMapInstanceChange = useCallback((next: MapInstanceContext) => {
    setMapCtx(next);
  }, []);

  const originCoords = useMemo(
    () => toValidLngLat(shipment.originCoordinates),
    [shipment.originCoordinates],
  );
  const destCoords = useMemo(
    () => toValidLngLat(shipment.destinationCoordinates),
    [shipment.destinationCoordinates],
  );

  const activeDistanceKm = resolveActiveDistanceKm(
    recommendedStrategy,
    routingResult,
    selectedOsrmRouteId,
  );

  // Mount layered emerald OSRM road geometry + alternatives cleanly
  useEffect(() => {
    const map = mapCtx.map;
    if (!map || !mapCtx.isLoaded) {
      return;
    }
    return mountRouteTrackLayers(map, {
      routingResult,
      selectedRouteId: selectedOsrmRouteId,
      visible: layerVisibility.routes,
      mapTheme: mapCtx.mapTheme,
      onSelectAltRoute: onSelectOsrmRouteId,
    });
  }, [
    mapCtx.map,
    mapCtx.isLoaded,
    mapCtx.styleVersion,
    mapCtx.mapTheme,
    routingResult,
    selectedOsrmRouteId,
    layerVisibility.routes,
    onSelectOsrmRouteId,
  ]);

  // Mount stationary 3D Fleet AI trucks + port crane/depot strictly on real coordinates
  useEffect(() => {
    const map = mapCtx.map;
    if (!map || !mapCtx.isLoaded) {
      return;
    }

    const addedLayerIds: string[] = [];
    const safeRemove = (id: string) => {
      if (map.getLayer(id)) {
        map.removeLayer(id);
      }
    };

    const placements = buildStationaryTruckPlacements(
      originCoords,
      destCoords,
      hasSimulation || Boolean(destCoords),
    );

    if (placements.length > 0) {
      const truckLayerId = 'fp-static-trucks-3d';
      safeRemove(truckLayerId);
      map.addLayer(
        createStaticTruckLayer(truckLayerId, placements, () => layerVisRef.current.vehicles),
      );
      addedLayerIds.push(truckLayerId);
    }

    if (destCoords) {
      const termLayerId = 'fp-dest-terminal-3d';
      safeRemove(termLayerId);
      map.addLayer(
        createDestinationTerminalLayer(
          termLayerId,
          shipment.destination,
          destCoords,
          () => layerVisRef.current.vehicles,
        ),
      );
      addedLayerIds.push(termLayerId);
    }

    map.triggerRepaint();

    return () => {
      for (const id of addedLayerIds) {
        try {
          if (map.getStyle() && map.getLayer(id)) {
            map.removeLayer(id);
          }
        } catch {
          // Map may already be destroyed during unmount
        }
      }
    };
  }, [
    mapCtx.map,
    mapCtx.isLoaded,
    mapCtx.styleVersion,
    originCoords,
    destCoords,
    shipment.destination,
    hasSimulation,
  ]);

  // Mount crisp Origin / Destination pill markers
  useEffect(() => {
    const map = mapCtx.map;
    if (!map || !mapCtx.isLoaded) {
      return;
    }
    const markers: Marker[] = [];

    if (originCoords) {
      const el = createEndpointPillElement(shipment.origin, 'origin');
      const m = new Marker({ element: el, anchor: 'top', offset: [0, 14] })
        .setLngLat([originCoords[0], originCoords[1]])
        .addTo(map);
      markers.push(m);
    }

    if (destCoords) {
      const el = createEndpointPillElement(shipment.destination, 'destination');
      const m = new Marker({ element: el, anchor: 'top', offset: [0, 14] })
        .setLngLat([destCoords[0], destCoords[1]])
        .addTo(map);
      markers.push(m);
    }

    return () => {
      for (const m of markers) {
        m.remove();
      }
    };
  }, [
    mapCtx.map,
    mapCtx.isLoaded,
    originCoords,
    destCoords,
    shipment.origin,
    shipment.destination,
  ]);

  const handleZoomIn = useCallback(() => {
    mapCtx.map?.zoomIn({ duration: 240 });
  }, [mapCtx.map]);

  const handleZoomOut = useCallback(() => {
    mapCtx.map?.zoomOut({ duration: 240 });
  }, [mapCtx.map]);

  const handleResetOrientation = useCallback(() => {
    mapCtx.map?.easeTo({
      pitch: INITIAL_PITCH,
      bearing: INITIAL_BEARING,
      duration: 320,
    });
  }, [mapCtx.map]);

  const isDark = mapCtx.mapTheme === 'dark';

  return (
    <div className="relative h-full min-h-[460px] w-full overflow-hidden rounded-[22px] border border-white/85 shadow-[0_14px_38px_rgba(15,49,58,0.1)]">
      <MapView
        initialCenter={DEFAULT_OVERVIEW_CENTER}
        initialZoom={DEFAULT_OVERVIEW_ZOOM}
        initialPitch={INITIAL_PITCH}
        initialBearing={INITIAL_BEARING}
        mapTheme={controlledTheme}
        onMapThemeChange={setControlledTheme}
        styleTransform={applyFleetPlanningBasemapStyle}
        onMapInstanceChange={handleMapInstanceChange}
        freightGeoJson={freightGeoJson}
        vehicleGeoJson={vehicleGeoJson}
        layerVisibility={layerVisibility}
        focusTarget={focusTarget}
        isPickingCoordinates={pickingTarget !== null}
        onMapClickCoordinates={onMapClickCoordinates}
        onSelectFreight={onSelectFreight}
        onSelectVehicle={onSelectVehicle}
        showControls={false}
        showLegend={false}
        showHoverTooltip={false}
        className="h-full rounded-[22px] border-0 shadow-none"
      />

      {/* Top Glass Corridor Banner (zero fabricated weather) */}
      <div
        className={cn(
          'pointer-events-none absolute top-4 left-4 z-20 max-w-[calc(100%-84px)] rounded-[16px] px-4 py-2.5',
          isDark
            ? 'border border-slate-700/80 bg-slate-900/78 text-slate-100 backdrop-blur-md'
            : 'fleet-planning-glass-strong text-[#10242d]',
        )}
      >
        <p className="font-display truncate text-base leading-tight font-bold sm:text-[19px]">
          {shipment.origin} ↔ {shipment.destination}
        </p>
        <div
          className={cn(
            'mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-medium',
            isDark ? 'text-slate-300' : 'text-[#475569]',
          )}
        >
          <span className="inline-flex items-center gap-1">
            <Route className="h-3.5 w-3.5 text-[#087568]" aria-hidden="true" />
            {candidateLabel && candidateLabel + ' · '}{activeDistanceKm !== null ? `${activeDistanceKm} km` : 'Awaiting route'}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-[#087568]" aria-hidden="true" />
            {candidateLabel && recommendedStrategy && <>{recommendedStrategy.travelDurationMinutes} min travel · </>}
            Allowance: {deliveryAllowanceMinutes} min
          </span>
          {routingStatus === 'loading' ? (
            <span className="inline-flex items-center gap-1 text-[#087568]">
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              Fetching road route…
            </span>
          ) : null}
          {hasSimulation && routingResult && routingResult.status !== 'available' ? (
            <span className="inline-flex items-center gap-1 text-[#b45309]">
              <AlertCircle className="h-3 w-3" aria-hidden="true" />
              Road geometry unavailable
            </span>
          ) : null}
        </div>
      </div>

      {/* Picking Coordinates Prompt */}
      {pickingTarget ? (
        <div className="absolute top-[86px] left-4 z-20 inline-flex items-center gap-2 rounded-full border border-[#087568]/30 bg-white/95 px-3.5 py-1.5 text-xs font-medium text-[#087568] shadow-md">
          <span>
            Click map to set <strong>{pickingTarget}</strong> coordinates
          </span>
          <button
            type="button"
            onClick={onCancelPicking}
            className="font-bold underline"
          >
            Cancel
          </button>
        </div>
      ) : null}

      {/* Compact Vertical Glass Toolbar */}
      <PlanningMapToolbar
        layerVisibility={layerVisibility}
        mapTheme={controlledTheme}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onFitRoute={onFitRoute}
        onResetOrientation={handleResetOrientation}
        onToggleLayer={onToggleLayer}
        onSetTheme={setControlledTheme}
      />

      {/* Active Route Callout Badge (only when genuine OSRM route loaded) */}
      {hasSimulation &&
      recommendedStrategy &&
      routingResult?.status === 'available' ? (
        <div className="pointer-events-none absolute bottom-12 left-1/2 z-20 -translate-x-1/2">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/85 bg-[#087568] px-3.5 py-1 text-[11.5px] font-semibold text-white shadow-[0_8px_20px_rgba(6,95,85,0.3)]">
            <span>
              {candidateLabel ?? 'Recommended'} · {recommendedStrategy.distanceKm} km ·{' '}
              {recommendedStrategy.travelDurationMinutes} min
            </span>
          </div>
        </div>
      ) : null}

      {/* Bottom Compact Glass Legend (clear of MapLibre bottom-left attribution) */}
      <div
        className={cn(
          'pointer-events-none absolute right-4 bottom-3 z-20 flex flex-wrap items-center gap-3 rounded-full px-3.5 py-1.5 text-[10.5px] font-semibold',
          isDark
            ? 'border border-slate-700/80 bg-slate-900/78 text-slate-100 backdrop-blur-md'
            : 'fleet-planning-glass text-[#10242d]',
        )}
      >
        {candidateLabel === undefined || routingResult?.status === 'available' ? <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#008F79]" aria-hidden="true" />
          {candidateLabel ?? 'Recommended'}
        </span> : null}
        {candidateLabel === undefined && <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-0.5 w-4 border-t-2 border-dashed border-[#64748B]"
            aria-hidden="true"
          />
          Alternative
        </span>}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#EA580C]" aria-hidden="true" />
          Fleet 3D
        </span>
      </div>
    </div>
  );
}
