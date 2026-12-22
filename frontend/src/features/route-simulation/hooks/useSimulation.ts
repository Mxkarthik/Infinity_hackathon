import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  MapFocusTarget,
  RouteFeatureCollection,
  VehicleFeatureCollection,
} from '@/components/map/map.types';
import { computeBounds, toValidLngLat } from '@/components/map/utils/geojson';
import type { PlanningRequest } from '@/features/fleet-allocation/types/planning.types';
import {
  selectAllStrategies,
  selectInspectedStrategy,
  useSimulationStore,
} from '@/stores';
import type { WhatIfValues } from '../components/WhatIfControls';

function extractWhatIfValues(request: PlanningRequest): WhatIfValues {
  return {
    dieselPriceInrPerLitre: request.operationalCosts.dieselPriceInrPerLitre ?? 95,
    freightRevenueInr: request.shipment.freightRevenueInr,
    confirmedCargoKg: request.shipment.confirmedCargoKg,
    deliveryAllowanceMinutes:
      request.constraints.hardConstraints.deliveryAllowanceMinutes,
    driverVariableCostInrPerHour:
      request.operationalCosts.driverVariableCostInrPerHour ?? 200,
    loadingAndHandlingInr: request.operationalCosts.loadingAndHandlingInr ?? 300,
    maxBudgetInr: request.constraints.preferences.maxBudgetInr,
    allowTollRoads: request.constraints.preferences.allowTollRoads,
    vehicleSelectionMode: request.constraints.hardConstraints.vehicleSelectionMode,
  };
}

export function useSimulation() {
  const currentRequest = useSimulationStore((s) => s.currentRequest);
  const previousResponse = useSimulationStore((s) => s.previousResponse);
  const currentResponse = useSimulationStore((s) => s.currentResponse);
  const inspectedStrategyId = useSimulationStore((s) => s.inspectedStrategyId);
  const status = useSimulationStore((s) => s.status);
  const error = useSimulationStore((s) => s.error);
  const routingStatus = useSimulationStore((s) => s.routingStatus);
  const routingResult = useSimulationStore((s) => s.routingResult);
  const selectedOsrmRouteId = useSimulationStore((s) => s.selectedOsrmRouteId);
  const isOutdated = useSimulationStore((s) => s.isOutdated);
  const revisions = useSimulationStore((s) => s.revisions);
  const fleetAllocationDemo = useSimulationStore((s) => s.fleetAllocationDemo);

  const runSimulation = useSimulationStore((s) => s.runSimulation);
  const loadRoadGeometry = useSimulationStore((s) => s.loadRoadGeometry);
  const setInspectedStrategyId = useSimulationStore((s) => s.selectInspectedStrategy);
  const selectOsrmRouteId = useSimulationStore((s) => s.selectOsrmRouteId);
  const markOutdated = useSimulationStore((s) => s.markOutdated);

  const [whatIfDraft, setWhatIfDraft] = useState<WhatIfValues | null>(
    currentRequest ? extractWhatIfValues(currentRequest) : null,
  );
  const [focusCounter, setFocusCounter] = useState(1);
  const currentRequestRef = useRef(currentRequest);

  useEffect(() => {
    currentRequestRef.current = currentRequest;
    if (currentRequest) {
      setWhatIfDraft(extractWhatIfValues(currentRequest));
    }
  }, [currentRequest]);

  const originLng = currentRequest?.shipment.originCoordinates.longitude ?? null;
  const originLat = currentRequest?.shipment.originCoordinates.latitude ?? null;
  const destLng = currentRequest?.shipment.destinationCoordinates.longitude ?? null;
  const destLat = currentRequest?.shipment.destinationCoordinates.latitude ?? null;

  // Fetch best-effort OSRM road geometry separately from synthetic financial metrics
  useEffect(() => {
    const req = currentRequestRef.current;
    if (
      !req ||
      originLng === null ||
      originLat === null ||
      destLng === null ||
      destLat === null
    ) {
      return;
    }
    const controller = new AbortController();
    void loadRoadGeometry(req, controller.signal);
    return () => controller.abort();
  }, [originLng, originLat, destLng, destLat, loadRoadGeometry]);

  const allStrategies = useMemo(
    () => selectAllStrategies(currentResponse),
    [currentResponse],
  );

  const inspectedStrategy = useMemo(
    () => selectInspectedStrategy(currentResponse, inspectedStrategyId),
    [currentResponse, inspectedStrategyId],
  );

  // Build GeoJSON RouteFeatureCollection strictly from verified provider routes (never straight lines)
  const routeGeoJson = useMemo<RouteFeatureCollection>(() => {
    if (!routingResult || routingResult.status !== 'available') {
      return { type: 'FeatureCollection', features: [] };
    }
    return {
      type: 'FeatureCollection',
      features: routingResult.routes.map((route, index) => ({
        type: 'Feature',
        geometry: route.geometry,
        properties: {
          id: route.routeId,
          label: route.label,
          routeKind: index === 0 ? 'outbound' : 'alternative',
          isRecommended: index === 0,
          isSelected: route.routeId === selectedOsrmRouteId,
          strokeColor:
            route.routeId === selectedOsrmRouteId || index === 0
              ? '#0d9488'
              : '#64748b',
          source: route.source,
        },
      })),
    };
  }, [routingResult, selectedOsrmRouteId]);

  // Highlight selected strategy's truck location on the map
  const vehicleGeoJson = useMemo<VehicleFeatureCollection>(() => {
    if (!currentRequest || !inspectedStrategy) {
      return { type: 'FeatureCollection', features: [] };
    }
    const candidate = currentRequest.vehicleCandidates.find(
      (c) => c.vehicleId === inspectedStrategy.vehicleId,
    );
    const coords = candidate ? toValidLngLat(candidate.coordinates) : null;
    if (!coords) {
      return { type: 'FeatureCollection', features: [] };
    }
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [coords[0], coords[1]] },
          properties: {
            id: candidate!.vehicleId,
            label: candidate!.vehicleId,
            ownershipType: candidate!.ownershipType,
            status: 'eligible',
            isSelected: true,
          },
        },
      ],
    };
  }, [currentRequest, inspectedStrategy]);

  // Auto-fit bounds to origin, destination, and returned road route points
  const focusTarget = useMemo<MapFocusTarget | null>(() => {
    if (!currentRequest) {
      return null;
    }
    const points = [];
    const o = toValidLngLat(currentRequest.shipment.originCoordinates);
    const d = toValidLngLat(currentRequest.shipment.destinationCoordinates);
    if (o) points.push(o);
    if (d) points.push(d);

    const activeRoute = routingResult?.routes.find(
      (r) => r.routeId === selectedOsrmRouteId,
    );
    if (activeRoute && activeRoute.geometry.type === 'LineString') {
      for (let i = 0; i < activeRoute.geometry.coordinates.length; i += 8) {
        const pt = activeRoute.geometry.coordinates[i];
        if (pt && typeof pt[0] === 'number' && typeof pt[1] === 'number') {
          points.push([pt[0], pt[1]] as const);
        }
      }
    }

    const bounds = computeBounds(points);
    if (!bounds) {
      return null;
    }
    return {
      kind: 'bounds',
      bounds,
      padding: 80,
      maxZoom: 12.2,
      requestId: focusCounter,
    };
  }, [currentRequest, routingResult, selectedOsrmRouteId, focusCounter]);

  const updateWhatIf = useCallback(
    (partial: Partial<WhatIfValues>) => {
      setWhatIfDraft((prev) => (prev ? { ...prev, ...partial } : prev));
      markOutdated();
    },
    [markOutdated],
  );

  const recalculateFromWhatIf = useCallback(async () => {
    if (!currentRequest || !whatIfDraft) {
      return;
    }
    const revised: PlanningRequest = {
      ...currentRequest,
      requestId: `REQ-${currentRequest.shipment.shipmentId}-${Date.now().toString(36).slice(-5).toUpperCase()}`,
      shipment: {
        ...currentRequest.shipment,
        freightRevenueInr: whatIfDraft.freightRevenueInr,
        confirmedCargoKg: whatIfDraft.confirmedCargoKg,
      },
      demand: {
        ...currentRequest.demand,
        confirmedCargoKg: whatIfDraft.confirmedCargoKg,
        unconfirmedForecastRemainderKg: Math.max(
          0,
          currentRequest.demand.forecastLaneDemandKg - whatIfDraft.confirmedCargoKg,
        ),
      },
      operationalCosts: {
        ...currentRequest.operationalCosts,
        dieselPriceInrPerLitre: whatIfDraft.dieselPriceInrPerLitre,
        driverVariableCostInrPerHour: whatIfDraft.driverVariableCostInrPerHour,
        loadingAndHandlingInr: whatIfDraft.loadingAndHandlingInr,
      },
      constraints: {
        hardConstraints: {
          ...currentRequest.constraints.hardConstraints,
          deliveryAllowanceMinutes: whatIfDraft.deliveryAllowanceMinutes,
          minPayloadKg: whatIfDraft.confirmedCargoKg,
          vehicleSelectionMode: whatIfDraft.vehicleSelectionMode,
        },
        preferences: {
          ...currentRequest.constraints.preferences,
          maxBudgetInr: whatIfDraft.maxBudgetInr,
          allowTollRoads: whatIfDraft.allowTollRoads,
        },
      },
    };
    await runSimulation(revised, {
      changeSource: 'manual',
      isReevaluation: true,
    });
    setFocusCounter((c) => c + 1);
  }, [currentRequest, whatIfDraft, runSimulation]);

  const resetToInitialScenario = useCallback(async () => {
    const oldest = revisions[revisions.length - 1];
    if (!oldest) {
      return;
    }
    await runSimulation(oldest.revisedRequest, {
      changeSource: 'manual',
      isReevaluation: true,
    });
    setFocusCounter((c) => c + 1);
  }, [revisions, runSimulation]);

  const retryRouting = useCallback(() => {
    if (currentRequest) {
      void loadRoadGeometry(currentRequest);
    }
  }, [currentRequest, loadRoadGeometry]);

  return {
    currentRequest,
    previousResponse,
    currentResponse,
    inspectedStrategy,
    inspectedStrategyId,
    allStrategies,
    status,
    error,
    routingStatus,
    routingResult,
    selectedOsrmRouteId,
    isOutdated,
    revisions,
    fleetAllocationDemo,
    whatIfDraft,
    routeGeoJson,
    vehicleGeoJson,
    focusTarget,
    selectInspectedStrategy: setInspectedStrategyId,
    selectOsrmRouteId,
    updateWhatIf,
    recalculateFromWhatIf,
    resetToInitialScenario,
    retryRouting,
    triggerFitBounds: () => setFocusCounter((c) => c + 1),
  };
}
