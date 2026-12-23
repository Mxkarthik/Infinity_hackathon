import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Marker } from 'maplibre-gl';
import { AlertCircle, AlertTriangle, Clock, Loader2, Route } from 'lucide-react';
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
import {
  createEmptyVehicleGeoJson,
  toValidLngLat,
} from '@/components/map/utils/geojson';
import type { ShipmentInput } from '@/features/fleet-allocation/types/planning.types';
import type {
  RoutingFetchResult,
  SimulatedStrategy,
} from '@/types/optimization.types';
import { envConfig } from '@/config';
import { cn, formatCurrencyInr } from '@/utils';
import { computeEcoImpactMetrics } from '../ecoImpact';
import {
  buildStationaryTruckPlacements,
  computeCorridorBounds,
  computeRouteMidpoint,
  resolveActiveDistanceKm,
} from '../planningWorkspace.utils';
import { createFleet3DLayer } from '../visualization/Fleet3DLayer';
import { applyFleetPlanningBasemapStyle } from '../visualization/fleetPlanningStyle';
import {
  classifyAndDeduplicateRoutes,
  mountRouteTrackLayers,
  trafficFeatures, TRAFFIC_COLORS,
} from '../visualization/RouteTrackLayers';
import { EcoImpactPopup } from './EcoImpactPopup';
import { PlanningMapToolbar } from './PlanningMapToolbar';

const INITIAL_PITCH = 34;
const INITIAL_BEARING = -4;
const EMPTY_VEHICLES: VehicleFeatureCollection = createEmptyVehicleGeoJson();

function createEndpointPillElement(
  label: string,
  role: 'origin' | 'destination',
  sublabel?: string,
): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'fp-endpoint-marker';
  el.style.display = 'inline-flex';
  el.style.alignItems = 'center';
  el.style.gap = '6px';
  el.style.padding = '4px 10px';
  el.style.borderRadius = '9999px';
  el.style.background = '#0B3A3D';
  el.style.color = '#FFFFFF';
  el.style.fontFamily = 'var(--font-display, system-ui, sans-serif)';
  el.style.fontSize = '11.5px';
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

  if (sublabel) {
    const tag = document.createElement('span');
    tag.textContent = sublabel;
    tag.style.fontSize = '9.5px';
    tag.style.fontWeight = '600';
    tag.style.opacity = '0.8';
    tag.style.paddingLeft = '4px';
    tag.style.borderLeft = '1px solid rgba(255,255,255,0.35)';
    el.appendChild(tag);
  }

  return el;
}

function createRouteCalloutElement(
  text: string,
  variant: 'recommended' | 'preview' | 'alternative',
): HTMLDivElement {
  const el = document.createElement('div');
  el.className = variant === 'recommended' ? 'fp-route-label-primary' : 'fp-route-label-alt';
  el.textContent = text;
  el.style.padding = variant === 'recommended' ? '4px 11px' : '3px 10px';
  el.style.borderRadius = '9999px';
  el.style.background =
    variant === 'recommended'
      ? '#078675'
      : variant === 'preview'
        ? '#1E293B'
        : 'rgba(255,255,255,0.94)';
  el.style.color = variant === 'alternative' ? '#334155' : '#FFFFFF';
  el.style.border =
    variant === 'alternative'
      ? '1px solid rgba(100,116,139,0.45)'
      : '1.5px solid rgba(255,255,255,0.92)';
  el.style.fontFamily = 'var(--font-sans, system-ui, sans-serif)';
  el.style.fontSize = '11px';
  el.style.fontWeight = '700';
  el.style.whiteSpace = 'nowrap';
  el.style.boxShadow =
    variant === 'recommended'
      ? '0 6px 14px rgba(5, 78, 68, 0.28)'
      : '0 4px 12px rgba(15, 36, 45, 0.16)';
  el.style.pointerEvents = 'none';
  el.style.transition = 'opacity 420ms ease';
  return el;
}

export interface PlanningMapWorkspaceProps {
  shipment: ShipmentInput;
  freightGeoJson: FreightFeatureCollection;
  deliveryAllowanceMinutes: number;
  dieselPriceInrPerLitre?: number | null;
  mileageKmPerLitre?: number | null;
  routingStatus: 'idle' | 'loading' | 'ready' | 'error';
  routingResult: RoutingFetchResult | null;
  selectedOsrmRouteId: string | null;
  candidateLabel?: string;
  highlightedOsrmRouteId?: string | null;
  recommendedStrategy: SimulatedStrategy | null;
  inspectedStrategy?: SimulatedStrategy | null;
  layerVisibility: MapLayerVisibility;
  focusTarget: MapFocusTarget | null;
  pickingTarget: 'origin' | 'destination' | null;
  hasSimulation: boolean;
  liveTraffic?: boolean;
  isAssistantVisible: boolean;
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
 * - Unified Three.js 3D Custom Layer (Fleet3DLayer) displaying stationary Fleet AI trucks
 *   at real origin & destination + genuine port gantry-crane terminal (or inland depot)
 * - Layered emerald OSRM road route + directional white chevrons + dashed slate alternatives
 * - Route-midpoint callout marker anchored directly onto the actual OSRM geometry
 * - Smart resize + asymmetric corridor fitBounds when Fleet Assistant opens/closes
 */
export function PlanningMapWorkspace({
  shipment,
  freightGeoJson,
  deliveryAllowanceMinutes,
  dieselPriceInrPerLitre = null,
  mileageKmPerLitre = null,
  routingStatus,
  routingResult,
  selectedOsrmRouteId,
  candidateLabel,
  highlightedOsrmRouteId = null,
  recommendedStrategy,
  inspectedStrategy = null,
  layerVisibility,
  focusTarget,
  pickingTarget,
  hasSimulation,
  liveTraffic = false,
  isAssistantVisible,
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
  const [render3dError, setRender3dError] = useState<string | null>(null);
  const [ecoPopupOpen, setEcoPopupOpen] = useState(false);
  const [ecoAnchorPoint, setEcoAnchorPoint] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const workspaceRef = useRef<HTMLDivElement | null>(null);

  const ecoMetrics = useMemo(
    () =>
      hasSimulation
        ? computeEcoImpactMetrics({
            recommendedStrategy:
              inspectedStrategy && inspectedStrategy.strategyId !== recommendedStrategy?.strategyId
                ? inspectedStrategy
                : recommendedStrategy,
            routingResult,
            selectedOsrmRouteId,
            dieselPriceInrPerLitre,
            mileageKmPerLitre,
            confirmedCargoKg: shipment.confirmedCargoKg,
            co2KgPerLitre: envConfig.co2KgPerLitre,
          })
        : null,
    [
      hasSimulation,
      inspectedStrategy,
      recommendedStrategy,
      routingResult,
      selectedOsrmRouteId,
      dieselPriceInrPerLitre,
      mileageKmPerLitre,
      shipment.confirmedCargoKg,
    ],
  );

  // Close eco popup if simulation resets
  useEffect(() => {
    if (!hasSimulation) {
      setEcoPopupOpen(false);
    }
  }, [hasSimulation]);

  // Measure workspace container for responsive popup edge-clamping
  useEffect(() => {
    const el = workspaceRef.current;
    if (!el) return;
    const update = () => {
      setContainerSize({ width: el.clientWidth, height: el.clientHeight });
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [trafficClock,setTrafficClock]=useState(Date.now);
  useEffect(()=>{const timer=window.setInterval(()=>setTrafficClock(Date.now()),15000);return ()=>window.clearInterval(timer);},[]);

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

  const primaryRoad=routingResult?.routes.find(r=>r.routeId===selectedOsrmRouteId) ?? routingResult?.routes[0];
  const activeDistanceKm = primaryRoad?.distanceKm ?? resolveActiveDistanceKm(recommendedStrategy,routingResult,selectedOsrmRouteId);
  const trafficExpired=!(Date.parse(primaryRoad?.trafficExpiresAtIso ?? '')>trafficClock);
  const trafficAvailable=Boolean(primaryRoad && !trafficExpired && trafficFeatures(primaryRoad,trafficClock,envConfig.trafficThresholds).features.some(f=>f.properties?.color!==TRAFFIC_COLORS.gray));

  // Refit map cleanly on initial load, when Assistant opens/closes, or when simulation route arrives
  const prevAssistantRef = useRef(isAssistantVisible);
  const initialFramedKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const map = mapCtx.map;
    if (!map || !mapCtx.isLoaded) {
      return;
    }

    const endpointKey = originCoords && destCoords
      ? `${originCoords[0]},${originCoords[1]}|${destCoords[0]},${destCoords[1]}`
      : null;
    const needsInitialFrame = Boolean(endpointKey && initialFramedKeyRef.current !== endpointKey);
    const assistantChanged = prevAssistantRef.current !== isAssistantVisible;
    prevAssistantRef.current = isAssistantVisible;

    if (
      !needsInitialFrame &&
      !assistantChanged &&
      routingResult?.status !== 'available'
    ) {
      return;
    }

    const bounds = computeCorridorBounds(
      originCoords,
      destCoords,
      routingResult,
      selectedOsrmRouteId,
    );
    if (!bounds) return;

    if (needsInitialFrame) {
      initialFramedKeyRef.current = endpointKey;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const timerId = window.setTimeout(() => {
      map.resize();
      map.fitBounds(
        [
          [bounds[0][0], bounds[0][1]],
          [bounds[1][0], bounds[1][1]],
        ],
        {
          padding: { top: 108, bottom: 78, left: 96, right: 156 },
          pitch: INITIAL_PITCH,
          bearing: INITIAL_BEARING,
          maxZoom: 11.2,
          duration: prefersReduced || needsInitialFrame ? 0 : 380,
        },
      );
    }, assistantChanged ? 300 : 80);

    return () => window.clearTimeout(timerId);
  }, [
    mapCtx.map,
    mapCtx.isLoaded,
    isAssistantVisible,
    hasSimulation,
    routingResult,
    selectedOsrmRouteId,
    originCoords,
    destCoords,
  ]);

  // Mount layered emerald OSRM road geometry + alternatives cleanly BELOW the 3D assets
  useEffect(() => {
    const map = mapCtx.map;
    if (!map || !mapCtx.isLoaded) {
      return;
    }
    const cleanup = mountRouteTrackLayers(map, {
      routingResult,
      selectedRouteId: selectedOsrmRouteId,
      highlightedRouteId: highlightedOsrmRouteId,
      visible: layerVisibility.routes && routingResult?.status === 'available',
      mapTheme: mapCtx.mapTheme,
      trafficThresholds:envConfig.trafficThresholds,
      onSelectAltRoute: onSelectOsrmRouteId,
    });
    if (map.getLayer('fp-fleet-3d-assets')) {
      map.moveLayer('fp-fleet-3d-assets');
    }
    return cleanup;
  }, [
    mapCtx.map,
    mapCtx.isLoaded,
    mapCtx.styleVersion,
    mapCtx.mapTheme,
    routingResult,
    selectedOsrmRouteId,
    highlightedOsrmRouteId,
    layerVisibility.routes,
    hasSimulation,
    onSelectOsrmRouteId,
    trafficExpired,
  ]);

  // Mount unified Three.js stationary 3D Fleet AI trucks + port crane/depot terminal
  useEffect(() => {
    const map = mapCtx.map;
    if (!map || !mapCtx.isLoaded) {
      return;
    }

    setRender3dError(null);
    const layerId = 'fp-fleet-3d-assets';
    if (map.getLayer(layerId)) {
      map.removeLayer(layerId);
    }

    // Strictly ONE stationary hero truck at the real origin + ONE destination terminal at real destination
    const trucks = buildStationaryTruckPlacements(originCoords, destCoords);
    const terminal = destCoords
      ? {
          destinationName: shipment.destination,
          coordinates: destCoords,
          targetWidthPx: 105,
        }
      : null;

    if (trucks.length > 0 || terminal) {
      map.addLayer(
        createFleet3DLayer({
          id: layerId,
          trucks,
          terminal,
          isVisible: () => layerVisRef.current.vehicles,
          onError: (msg) => {
            setRender3dError(msg);
          },
        }),
      );
    }

    map.triggerRepaint();

    return () => {
      try {
        if (map.getStyle() && map.getLayer(layerId)) {
          map.removeLayer(layerId);
        }
      } catch {
        // Map may already be removed during unmount
      }
    };
  }, [
    mapCtx.map,
    mapCtx.isLoaded,
    mapCtx.styleVersion,
    originCoords,
    destCoords,
    shipment.destination,
  ]);

  // Mount rounded Origin / Destination pills BELOW 3D trucks + midpoint route callout labels
  useEffect(() => {
    const map = mapCtx.map;
    if (!map || !mapCtx.isLoaded) {
      return;
    }
    const markers: Marker[] = [];

    if (originCoords) {
      const el = createEndpointPillElement(shipment.origin, 'origin');
      markers.push(
        new Marker({ element: el, anchor: 'top', offset: [0, 32] })
          .setLngLat([originCoords[0], originCoords[1]])
          .addTo(map),
      );
    }

    if (destCoords) {
      const el = createEndpointPillElement(
        shipment.destination,
        'destination',
        'Planned',
      );
      markers.push(
        new Marker({ element: el, anchor: 'top', offset: [0, 34] })
          .setLngLat([destCoords[0], destCoords[1]])
          .addTo(map),
      );
    }

    // Anchor route callout badge directly onto the real OSRM geometry midpoint
    if (
      layerVisibility.routes &&
      routingResult?.status === 'available' &&
      routingResult.routes.length > 0
    ) {
      const classified = classifyAndDeduplicateRoutes(
        routingResult.routes,
        selectedOsrmRouteId,
      );
      for (const item of classified) {
        const mid = computeRouteMidpoint(item.route.geometry);
        if (!mid) continue;

        if (item.role === 'optimized') {
          const isPreviewingAlt =
            Boolean(inspectedStrategy) &&
            inspectedStrategy?.strategyId !== recommendedStrategy?.strategyId;
          const activeStrat = (isPreviewingAlt ? inspectedStrategy : recommendedStrategy);
          const distLabel = activeStrat
            ? `${activeStrat.distanceKm} km`
            : `${item.route.distanceKm} km`;
          const durLabel = activeStrat
            ? `${activeStrat.travelDurationMinutes} min`
            : `${item.route.durationMinutes} min`;
          const prefix = candidateLabel
            ? candidateLabel
            : item.route.isRecommended ? 'Recommended' : 'Selected route';
          const calloutText =
            isPreviewingAlt && activeStrat
              ? `Preview · ${activeStrat.label.split(' — ')[0]} · ${distLabel} · ${durLabel} · ${formatCurrencyInr(activeStrat.modeledExpenditureInr)}`
              : `${prefix} · ${distLabel} · ${durLabel}`;
          const labelEl = createRouteCalloutElement(
            calloutText,
            isPreviewingAlt ? 'preview' : 'recommended',
          );

          // Wrap recommended route pill + interactive photorealistic natural leaf side-by-side
          const wrapper = document.createElement('div');
          wrapper.style.display = 'inline-flex';
          wrapper.style.alignItems = 'center';
          wrapper.style.gap = '7px';
          wrapper.style.pointerEvents = 'none';
          wrapper.appendChild(labelEl);

          if (ecoMetrics) {
            const leafBtn = document.createElement('button');
            leafBtn.type = 'button';
            leafBtn.className = 'fp-eco-leaf-btn fp-eco-leaf-breathe';
            leafBtn.style.pointerEvents = 'auto';
            leafBtn.style.width = 'auto';
            leafBtn.style.height = '34px';
            leafBtn.style.gap = '4px';
            leafBtn.style.padding = '4px 8px';
            leafBtn.style.whiteSpace = 'nowrap';
            leafBtn.setAttribute('aria-label', 'View Eco Impact Intelligence');
            leafBtn.setAttribute('title', 'Route Sustainability & Eco Impact');
            const leafImg = document.createElement('img');
            leafImg.src = '/assets/eco/natural-leaf.webp';
            leafImg.alt = '';
            leafImg.style.width = '24px';
            leafImg.style.height = '24px';
            leafImg.style.objectFit = 'contain';
            leafImg.style.pointerEvents = 'none';
            leafBtn.appendChild(leafImg);
            const emissions = document.createElement('span');
            emissions.textContent = `${ecoMetrics.estimatedDirectCo2Kg.toFixed(1)} kg CO₂`;
            emissions.style.fontSize = '10px';
            emissions.style.fontWeight = '700';
            emissions.style.color = '#065f46';
            leafBtn.appendChild(emissions);
            leafBtn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              const projected = map.project([mid[0], mid[1]]);
              setEcoAnchorPoint({ x: projected.x, y: projected.y });
              setEcoPopupOpen((prev) => !prev);
            });
            wrapper.appendChild(leafBtn);
          }

          markers.push(
            new Marker({ element: wrapper, anchor: 'bottom', offset: [0, -14] })
              .setLngLat([mid[0], mid[1]])
              .addTo(map),
          );

        }
      }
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
    layerVisibility.routes,
    hasSimulation,
    routingResult,
    selectedOsrmRouteId,
    recommendedStrategy,
    inspectedStrategy,
    ecoMetrics,
    candidateLabel,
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
    <div
      ref={workspaceRef}
      className="relative h-full min-h-[460px] w-full overflow-hidden rounded-[22px] border border-white/85 shadow-[0_14px_38px_rgba(15,49,58,0.1)]"
    >
      {/* Pass EMPTY_VEHICLES so circular VehicleLayer dots never cover the 3D Fleet AI trucks */}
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
        vehicleGeoJson={EMPTY_VEHICLES}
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
        <p className="font-display truncate text-[18px] leading-tight font-bold sm:text-[20px]">
          {shipment.origin} ↔ {shipment.destination}
        </p>
        <div
          className={cn(
            'mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] font-medium',
            isDark ? 'text-slate-300' : 'text-[#475569]',
          )}
        >
          <span className="inline-flex items-center gap-1">
            <Route className="h-3.5 w-3.5 text-[#087568]" aria-hidden="true" />
            {candidateLabel && candidateLabel + ' · '}{activeDistanceKm !== null ? `${activeDistanceKm} km` : 'Awaiting route'}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-[#087568]" aria-hidden="true" />
            {primaryRoad && <>{Math.round(primaryRoad.durationMinutes)} min travel · </>}
            Allowance: {deliveryAllowanceMinutes} min
          </span>
          {routingStatus === 'loading' ? (
            <span className="inline-flex items-center gap-1 text-[#087568]">
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              Fetching road route…
            </span>
          ) : null}
          {routingResult && (routingResult.status !== 'available' || routingStatus==='error') ? (
            <span className="inline-flex items-center gap-1 text-[#b45309]">
              <AlertCircle className="h-3 w-3" aria-hidden="true" />
              {routingResult.message ?? 'Road geometry unavailable'}
            </span>
          ) : null}
          {liveTraffic && primaryRoad && (!recommendedStrategy || recommendedStrategy.tripEstimate) && <span>Truck clearance unverified</span>}
          {liveTraffic && primaryRoad && <span className="font-semibold" title="Time-dependent ETA; segment-level prediction unavailable.">{trafficAvailable ? 'TomTom observed flow · matched sections only' : 'Traffic data unavailable for route'+(primaryRoad.flowStatus ? ' · '+primaryRoad.flowStatus.toLowerCase().replaceAll('_',' ') : '')}</span>}
          {liveTraffic && primaryRoad && <span>Segment predictions unavailable</span>}
          {liveTraffic && primaryRoad?.estimatedArrivalTimeIso && <span>ETA: {new Date(primaryRoad.estimatedArrivalTimeIso).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})}</span>}

        </div>
        {routingResult?.status==='available' && routingResult.routes.length>0 && (
          <div className="pointer-events-auto mt-2 flex flex-wrap gap-1.5" aria-label="Available routes">
            {routingResult.routes.map((road,i)=>{
              const selected=road.routeId===primaryRoad?.routeId;
              return <button type="button" key={road.routeId} aria-pressed={selected} onClick={()=>onSelectOsrmRouteId(road.routeId)}
                className={cn('rounded-lg border px-2.5 py-1.5 text-left text-[11px] leading-tight transition-colors',
                  selected?'border-teal-500 bg-teal-50 text-teal-900':isDark?'border-slate-600 bg-slate-800 text-slate-100':'border-slate-200 bg-white/90 text-slate-600')}>
                <span className="block font-bold">{road.isRecommended?'Recommended': i===0 && !routingResult.routes.some(r=>r.isRecommended)?'Route preview':i===0?'Route 1': 'Alternative '+i}{selected?' · Selected':''}</span>
                <span>{Math.round(road.distanceKm*10)/10} km · {Math.round(road.durationMinutes)} min</span>
                <span className="block">{road.trafficDelayMinutes==null?'Delay unavailable':Math.round(road.trafficDelayMinutes)+' min delay'+(recommendedStrategy?' (simulation)':'')} · {road.estimatedCostInr==null?'Cost unavailable':formatCurrencyInr(road.estimatedCostInr)}</span>
              </button>;
            })}
          </div>
        )}
      </div>

      {/* Explicit 3D failure disclosure — never silently hides errors behind ordinary dots */}
      {render3dError ? (
        <div
          role="alert"
          className="absolute top-[86px] left-4 z-20 inline-flex max-w-[360px] items-center gap-1.5 rounded-[12px] border border-red-200 bg-red-50/95 px-3 py-1.5 text-[10.5px] font-medium text-red-700 shadow-sm"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>3D layer error: {render3dError}</span>
        </div>
      ) : null}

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

      {/* Interactive Eco Impact Intelligence Glass Popup */}
      {ecoPopupOpen && ecoMetrics ? (
        <EcoImpactPopup
          metrics={ecoMetrics}
          anchorPoint={ecoAnchorPoint}
          containerSize={containerSize}
          onClose={() => setEcoPopupOpen(false)}
        />
      ) : null}

      {/* Bottom Compact Glass Legend (clear of MapLibre bottom-left attribution) */}
      <div
        className={cn(
          'pointer-events-none absolute right-4 bottom-3 z-20 flex flex-wrap items-center gap-3 rounded-full px-3.5 py-1.5 text-[11px] font-semibold',
          isDark
            ? 'border border-slate-700/80 bg-slate-900/78 text-slate-100 backdrop-blur-md'
            : 'fleet-planning-glass text-[#10242d]',
        )}
      >
        {liveTraffic && routingResult?.status==='available' && <>
          <span className="inline-flex items-center gap-1"><span className="h-1.5 w-3 rounded-full bg-[#16A34A]"/>≥{Math.round(envConfig.trafficThresholds.green*100)}%</span>
          <span className="inline-flex items-center gap-1"><span className="h-1.5 w-3 rounded-full bg-[#EAB308]"/>{Math.round(envConfig.trafficThresholds.yellow*100)}–{Math.round(envConfig.trafficThresholds.green*100)-1}%</span>
          <span className="inline-flex items-center gap-1"><span className="h-1.5 w-3 rounded-full bg-[#DC2626]"/>Below {Math.round(envConfig.trafficThresholds.yellow*100)}%</span>
          <span className="inline-flex items-center gap-1"><span className="h-1.5 w-3 rounded-full bg-[#94A3B8]"/>No data</span>
        </>}
        {routingResult?.status==='available' && routingResult.routes.length>1 &&
          <span className="inline-flex items-center gap-1"><span className="w-3 border-t-2 border-dotted border-slate-500"/>Alternative</span>}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#EA580C]" aria-hidden="true" />
          Fleet 3D (static)
        </span>
      </div>
    </div>
  );
}
