import { fetchTomTomRoutes, refreshTomTomTraffic } from '@/services/api/routing.api';
import { MOCK_FLEET_VEHICLES } from '@/services/mocks/fleet.mock';
import type { RoutingFetchResult } from '@/types/optimization.types';
import { ServerComparisonCard } from '@/features/voice-agent/components/OptimizationComparisonCard';
import { PlanningInsights } from '@/features/fleet-planning/components/PlanningInsights';
import { candidateRoute, expenseRows, rankedRoutes, strategyView } from '@/features/fleet-planning/strategyView';
import { estimateDemoRoutes } from '@/features/fleet-planning/planningPreview';
import { FinancialOverview } from '@/features/financial-analysis/components/FinancialOverview';
import { FinancialComparison } from '@/features/financial-analysis/components/FinancialComparison';
import { CostBreakdownChart } from '@/features/financial-analysis/components/CostBreakdownChart';
import { DecisionExplanationPanel } from '@/features/route-simulation/components/DecisionExplanationPanel';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { envConfig } from '@/config';
import { useStrategyStore } from '@/stores/strategy.store';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { freightToGeoJson, toValidLngLat } from '@/components/map/utils/geojson';
import type {
  LngLatTuple,
  MapFocusTarget,
  MapLayerVisibility,
} from '@/components/map/map.types';
import { Button, Card } from '@/components/ui';
import {
  AllocationStrategySelector,
  assessAllVehicles,
  FleetAvailabilityOverview,
  HybridAllocationWorkspace,
  PlanningSummary,
  shipmentToFreightMarkerGeoJson,
  VehicleCandidateWorkspace,
  type AllocationCardMode,
} from '@/features/fleet-allocation';
import {
  FleetUtilizationPanel,
  FloatingPlanningPanel,
  isAssistantVisibleForSimulation,
  PlanningMapWorkspace,
  PlanningSummaryPanel,
  PostSimulationAssistant,
  renderTruckPreviewDataUrl,
  RouteComparisonPanel,
  shouldBlockDuplicateSimulation,
  SimulationNotification,
} from '@/features/fleet-planning';
import {
  selectAllStrategies,
  selectInspectedStrategy as pickInspectedStrategy,
  useDispatchStore,
  useFreightStore,
  usePlanningStore,
  useSimulationStore,
} from '@/stores';
import type { FreightOpportunity } from '@/types';
import { cn } from '@/utils';

/**
 * Premium Map-First Fleet Planning Workspace (/fleet-planning only):
 * - Left glassmorphic Planning Workspace panel (progressive disclosure; all Phase 03 inputs preserved)
 * - Central genuine MapLibre + OpenFreeMap map with stationary 3D Fleet AI trucks,
 *   genuine port gantry crane / depot, and layered emerald OSRM route geometry
 * - Right contextual Fleet Assistant panel appearing STRICTLY AFTER a valid successful simulation
 *   (no empty column reserved pre-simulation; wired to real useVoiceSession() Sarvam STT/TTS)
 * - Bottom glass row: Route Comparison | Fleet Utilization (w/ 3D truck preview) | Planning Summary
 * - Lower collapsible section preserving full Phase 03 Hybrid Allocation & Candidate Table studios
 */
export function FleetPlanning() {
  const navigate = useNavigate();

  const opportunities = useFreightStore((s) => s.opportunities);
  const freightStatus = useFreightStore((s) => s.status);
  const loadFreightOpportunities = useFreightStore((s) => s.loadFreightOpportunities);
  const selectedShipmentFromMap = useFreightStore((s) => s.selectedShipmentForPlanning);
  const saveShipmentForPlanning = useFreightStore((s) => s.saveShipmentForPlanning);

  const shipmentInputMode = usePlanningStore((s) => s.shipmentInputMode);
  const shipment = usePlanningStore((s) => s.shipment);
  const forecastLaneDemandKg = usePlanningStore((s) => s.forecastLaneDemandKg);
  const fleetVehicles = usePlanningStore((s) => s.fleetVehicles);
  const drivers = usePlanningStore((s) => s.drivers);
  const focusedVehicleId = usePlanningStore((s) => s.focusedVehicleId);
  const operationalCosts = usePlanningStore((s) => s.operationalCosts);
  const constraints = usePlanningStore((s) => s.constraints);
  const pendingProposals = usePlanningStore((s) => s.pendingProposals);
  const lastValidation = usePlanningStore((s) => s.lastValidation);
  const preparedRequest = usePlanningStore((s) => s.preparedRequest);
  const planningReadyStatus = usePlanningStore((s) => s.planningReadyStatus);
  const fleetStatus = usePlanningStore((s) => s.fleetStatus);
  const fleetError = usePlanningStore((s) => s.fleetError);
  const fleetDataSourceLabel = usePlanningStore((s) => s.fleetDataSourceLabel);

  const loadPlanningResources = usePlanningStore((s) => s.loadPlanningResources);
  const hydrateFromFreight = usePlanningStore((s) => s.hydrateFromFreight);
  const setShipmentInputMode = usePlanningStore((s) => s.setShipmentInputMode);
  const updateShipment = usePlanningStore((s) => s.updateShipment);
  const setForecastLaneDemandKg = usePlanningStore((s) => s.setForecastLaneDemandKg);
  const setVehicleSelectionMode = usePlanningStore((s) => s.setVehicleSelectionMode);
  const setPinnedVehicleId = usePlanningStore((s) => s.setPinnedVehicleId);
  const setFocusedVehicleId = usePlanningStore((s) => s.setFocusedVehicleId);
  const updateOperationalCosts = usePlanningStore((s) => s.updateOperationalCosts);
  const updateHardConstraints = usePlanningStore((s) => s.updateHardConstraints);
  const updatePreferences = usePlanningStore((s) => s.updatePreferences);
  const confirmProposal = usePlanningStore((s) => s.confirmProposal);
  const rejectProposal = usePlanningStore((s) => s.rejectProposal);
  const prepareSimulationPlan = usePlanningStore((s) => s.prepareSimulationPlan);

  const backend = envConfig.strategyExecution === 'backend';
  const strategy = useStrategyStore();
  const replay = usePlanningStore(s => s.replay);
  const [inspection, setInspection] = useState<{ simulationId: string; id: string }>();
  const { active, ranked, candidate, outdated } = useMemo(()=>strategyView(
    backend ? strategy.active : null, preparedRequest?.requestId,
    inspection?.simulationId === strategy.active?.result.simulationId ? inspection?.id : undefined,
  ),[backend,strategy.active,preparedRequest?.requestId,inspection]);
  const [previewAttempt,setPreviewAttempt] = useState(0);
  const [livePreview,setLivePreview] = useState<{key:string; status:'loading'|'ready'|'error'; result:RoutingFetchResult|null}>();
  const o = shipment.originCoordinates, d = shipment.destinationCoordinates;
  const previewKey = `${o.latitude},${o.longitude}:${d.latitude},${d.longitude}`;
  const preview = livePreview?.key === previewKey ? livePreview : undefined;
  const [previewSelection,setPreviewSelection]=useState<{key:string;id:string}>();

  useEffect(()=>{
    if (!backend || replay || !shipment.origin.trim() || !shipment.destination.trim() || !toValidLngLat(o) || !toValidLngLat(d) ||
        (o.latitude === d.latitude && o.longitude === d.longitude)) return;
    let cancelled=false;
    setLivePreview({key:previewKey,status:'loading',result:null});
    let refreshTimer: number | undefined;
    const refresh=async()=>{
      const result=await fetchTomTomRoutes(o,d);
      if(cancelled)return;
      setLivePreview(previous=>({key:previewKey,status:result.status==='available'?'ready':'error',
        result:result.status==='available' || previous?.key!==previewKey || previous.result?.status!=='available' ? result :
          {...previous.result,message:result.message,routes:previous.result.routes.map(road=>({...road,trafficSegments:[],trafficExpiresAtIso:null,trafficDelayMinutes:null,estimatedArrivalTimeIso:undefined}))}}));
      refreshTimer=window.setTimeout(()=>void refresh(),90000);
    };
    const timer=window.setTimeout(()=>void refresh(),350);
    return ()=>{cancelled=true;window.clearTimeout(timer);window.clearTimeout(refreshTimer);};
  },[backend,replay,previewAttempt,previewKey,shipment.origin,shipment.destination,o.latitude,o.longitude,d.latitude,d.longitude]);
  const route = useMemo(() => candidateRoute(candidate), [candidate]);
  const [refreshedTraffic,setRefreshedTraffic]=useState<Awaited<ReturnType<typeof refreshTomTomTraffic>>>();
  const displayedRouting = useMemo(()=>{
    if(!backend)return null;
    const optimized=rankedRoutes(ranked,candidate);
    if(!optimized){
      const result=!replay?preview?.result:null;
      if(result&&refreshedTraffic?.routeId)return {...result,routes:result.routes.map(r=>r.routeId===refreshedTraffic.routeId&&refreshedTraffic.trafficExpiresAtIso&&
        Date.parse(refreshedTraffic.trafficExpiresAtIso)>(Date.parse(r.trafficExpiresAtIso??'')||0)?{...r,...refreshedTraffic}:r)};
      return result??null;
    }
    // Refresh traffic only for identical provider geometry, never overwrite ranked cost/ETA.
    return {...optimized,routes:optimized.routes.map(road=>{
      const current=preview?.result?.routes.find(r=>r.routeId===road.routeId && r.trafficExpiresAtIso &&
        Date.parse(r.trafficExpiresAtIso)>(Date.parse(road.trafficExpiresAtIso??'')||0));
      if(refreshedTraffic?.routeId===road.routeId && refreshedTraffic.trafficExpiresAtIso &&
          Date.parse(refreshedTraffic.trafficExpiresAtIso)>(Date.parse(road.trafficExpiresAtIso??'')||0))return {...road,...refreshedTraffic};
      return current ? {...road,trafficSegments:current.trafficSegments,flowStatus:current.flowStatus,trafficExpiresAtIso:current.trafficExpiresAtIso} : road;
    })};
  },[backend,ranked,candidate,replay,preview?.result,refreshedTraffic]);
  const selectedLiveRouteId = candidate && displayedRouting?.routes.some(r=>r.routeId===candidate.routeId) ? candidate.routeId :
    previewSelection?.key===previewKey && displayedRouting?.routes.some(r=>r.routeId===previewSelection.id) ? previewSelection.id : displayedRouting?.routes[0]?.routeId ?? null;
  useEffect(()=>{
    if(!backend||replay||!selectedLiveRouteId)return;
    let cancelled=false;let timer:number;
    const refresh=async()=>{const data=await refreshTomTomTraffic(selectedLiveRouteId);if(!cancelled){setRefreshedTraffic(data);timer=window.setTimeout(refresh,90000);}};
    const selected=displayedRouting?.routes.find(r=>r.routeId===selectedLiveRouteId);
    timer=window.setTimeout(refresh,selected?.flowStatus?90000:350);
    return ()=>{cancelled=true;window.clearTimeout(timer);};
  },[backend,replay,selectedLiveRouteId]);
  const handleSelectLiveRoute=useCallback((id:string)=>{
    if(active) {
      const match=ranked.find(r=>r.routeId===id);
      if(match) {setInspection({simulationId:active.result.simulationId,id:match.strategyId});return;}
    }
    setPreviewSelection({key:previewKey,id});
  },[active,ranked,previewKey]);
  const inspecting = candidate && candidate !== ranked[0];
  const routeLabel = candidate ? [
    candidate.routeProvider === 'synthetic_replay' ? 'Synthetic replay' : candidate.routeProvider,
    candidate.routeProvider !== 'synthetic_replay' && candidate.isSyntheticMetrics ? 'Synthetic inputs' : null,
    inspecting ? 'Alternative preview' : 'Recommended',
  ].filter(Boolean).join(' · ') : undefined;
  const retry = strategy.pending?.request.requestId === preparedRequest?.requestId && preparedRequest;
  const simStatus = useSimulationStore((s) => s.status);
  const simError = useSimulationStore((s) => s.error);
  const currentResponse = useSimulationStore((s) => backend ? null : s.currentResponse);
  const inspectedStrategyId = useSimulationStore((s) => s.inspectedStrategyId);
  const routingStatus = useSimulationStore((s) => s.routingStatus);
  const routingResult = useSimulationStore((s) => backend ? null : s.routingResult);
  const selectedOsrmRouteId = useSimulationStore((s) => s.selectedOsrmRouteId);
  const isOutdated = useSimulationStore((s) => backend ? outdated : s.isOutdated);
  const runSimulation = useSimulationStore((s) => s.runSimulation);
  const loadRoadGeometry = useSimulationStore((s) => s.loadRoadGeometry);
  const selectInspectedStrategy = useSimulationStore((s) => s.selectInspectedStrategy);
  const selectOsrmRouteId = useSimulationStore((s) => s.selectOsrmRouteId);

  const assignments = useDispatchStore((s) => s.assignments);
  const latestApprovedStrategyId = useMemo(() => {
    const match = assignments.find(
      (a) => a.assignmentStatus === 'assigned' && a.shipmentId === shipment.shipmentId,
    );
    return match?.strategyId ?? null;
  }, [assignments, shipment.shipmentId]);

  const [layerVisibility, setLayerVisibility] = useState<MapLayerVisibility>({
    freight: false,
    demand: false,
    vehicles: true,
    routes: true,
  });
  const [focusTarget, setFocusTarget] = useState<MapFocusTarget | null>(null);
  const [pickingTarget, setPickingTarget] = useState<'origin' | 'destination' | null>(null);
  const [manualModeActive, setManualModeActive] = useState(false);
  const [toastVisible, setToastVisible] = useState(false);
  const [assistantDismissed, setAssistantDismissed] = useState(false);
  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const [truckPreviewUrl, setTruckPreviewUrl] = useState<string | null>(null);
  const [hoveredStrategyId, setHoveredStrategyId] = useState<string | null>(null);

  const distinctRouteCount =
    routingResult?.status === 'available' ? routingResult.routes.length : 0;

  const mapStrategyToOsrmRouteId = useCallback(
    (strategyId: string | null): string | null => {
      if (!strategyId || routingResult?.status !== 'available' || routingResult.routes.length === 0) {
        return null;
      }
      const routes = routingResult.routes;
      if (strategyId === 'Strategy B') {
        return routes.find((r) => r.routeId === 'OSRM-ALT-NH16')?.routeId ?? routes[1]?.routeId ?? routes[0]!.routeId;
      }
      if (strategyId === 'Strategy C') {
        return routes.find((r) => r.routeId === 'OSRM-ALT-COASTAL')?.routeId ?? routes[2]?.routeId ?? routes[0]!.routeId;
      }
      return routes[0]!.routeId;
    },
    [routingResult],
  );

  const highlightedOsrmRouteId = useMemo(
    () => mapStrategyToOsrmRouteId(hoveredStrategyId),
    [hoveredStrategyId, mapStrategyToOsrmRouteId],
  );

  const hydratedShipmentIdRef = useRef<string | null>(null);
  const focusCounterRef = useRef(1);
  const simRunningRef = useRef(false);

  // One-shot Three.js offscreen snapshot for Fleet Utilization preview
  useEffect(() => {
    setTruckPreviewUrl(renderTruckPreviewDataUrl());
  }, []);

  // Ensure freight dataset & fleet/driver/demand data are loaded
  useEffect(() => {
    if (freightStatus === 'idle') {
      void loadFreightOpportunities();
    }
    if (fleetStatus === 'idle') {
      void loadPlanningResources();
    }
  }, [freightStatus, fleetStatus, loadFreightOpportunities, loadPlanningResources]);

  const fitCorridorBounds = useCallback(
    (origin: { longitude: number; latitude: number }, destination: { longitude: number; latitude: number }) => {
      const o = toValidLngLat(origin);
      const d = toValidLngLat(destination);
      if (o && d) {
        setFocusTarget({
          kind: 'bounds',
          bounds: [
            [Math.min(o[0] - 0.024, d[0]), Math.min(o[1], d[1])],
            [Math.max(o[0], d[0] + 0.044), Math.max(o[1], d[1] + 0.028)],
          ],
          padding: 124,
          maxZoom: 11.2,
          requestId: focusCounterRef.current++,
        });
      }
    },
    [],
  );

  // Auto-populate from Phase 02 "Plan This Shipment" selection (or default FR-001)
  useEffect(() => {
    const preferred =
      selectedShipmentFromMap ??
      opportunities.find((f) => f.id === 'FR-001') ??
      null;

    if (!preferred) {
      return;
    }

    if (hydratedShipmentIdRef.current !== preferred.id) {
      hydratedShipmentIdRef.current = preferred.id;
      if (!backend || !usePlanningStore.getState().preparedRequest || preferred.id !== usePlanningStore.getState().shipment.shipmentId) hydrateFromFreight(preferred);
      fitCorridorBounds(preferred.originCoordinates, preferred.destinationCoordinates);
    }
  }, [selectedShipmentFromMap, opportunities, hydrateFromFreight, fitCorridorBounds]);

  const assessments = useMemo(
    () =>
      assessAllVehicles(
        fleetVehicles,
        drivers,
        shipment,
        forecastLaneDemandKg,
        constraints,
      ),
    [fleetVehicles, drivers, shipment, forecastLaneDemandKg, constraints],
  );

  const eligibleLeasedCount = useMemo(
    () =>
      assessments.filter(
        (a) => a.status === 'eligible' && a.vehicle.ownershipType === 'leased',
      ).length,
    [assessments],
  );
  const eligibleSpotCount = useMemo(
    () =>
      assessments.filter(
        (a) => a.status === 'eligible' && a.vehicle.ownershipType === 'spot',
      ).length,
    [assessments],
  );

  const activeVehicleAssessment = useMemo(() => {
    const targetId =
      constraints.hardConstraints.pinnedVehicleId ?? focusedVehicleId;
    if (!targetId) {
      return null;
    }
    return assessments.find((a) => a.vehicle.id === targetId) ?? null;
  }, [assessments, constraints.hardConstraints.pinnedVehicleId, focusedVehicleId]);
  const fleetStrategyLabel: 'Hybrid' | 'Leased' | 'Spot' =
    constraints.hardConstraints.vehicleSelectionMode === 'automatic'
      ? 'Hybrid'
      : constraints.hardConstraints.vehicleSelectionMode === 'leased_only' ? 'Leased' : 'Spot';

  const mockStrategies = useMemo(
    () => selectAllStrategies(currentResponse),
    [currentResponse],
  );
  const mockStrategy = useMemo(
    () => pickInspectedStrategy(currentResponse, inspectedStrategyId),
    [currentResponse, inspectedStrategyId],
  );
  const allStrategies = backend ? ranked : mockStrategies;
  const activeStrategy = backend ? candidate : mockStrategy;
  const recommendedStrategy = backend ? ranked[0] ?? null : currentResponse?.recommendedStrategy ?? null;

  const hasValidSimulation =
    simStatus === 'success' && currentResponse?.status === 'success';
  const demoRouteEstimates = useMemo(() => {
    if (!backend || replay || allStrategies.length > 0 ||
        displayedRouting?.status !== 'available') return [];
    return estimateDemoRoutes({
      routes: displayedRouting.routes,
      vehicles: MOCK_FLEET_VEHICLES,
      shipment,
      vehicleSelectionMode: constraints.hardConstraints.vehicleSelectionMode,
      operationalCosts,
      deliveryAllowanceMinutes: constraints.hardConstraints.deliveryAllowanceMinutes,
      allowTollRoads: constraints.preferences.allowTollRoads,
      assumptions: {
        ...envConfig.planningPreviewAssumptions,
        co2KgPerLitre: envConfig.co2KgPerLitre,
      },
    });
  }, [
    backend, replay, allStrategies.length, displayedRouting, shipment,
    constraints.hardConstraints.vehicleSelectionMode,
    constraints.hardConstraints.deliveryAllowanceMinutes,
    constraints.preferences.allowTollRoads, operationalCosts,
  ]);
  const selectedDemoEstimate = demoRouteEstimates.find(
    (estimate) => estimate.routeId === selectedLiveRouteId,
  ) ?? null;
  const routingWithDemoEstimates = useMemo(() => {
    if (!displayedRouting || demoRouteEstimates.length === 0) return displayedRouting;
    return {
      ...displayedRouting,
      routes: displayedRouting.routes.map((road) => {
        const estimate = demoRouteEstimates.find((item) => item.routeId === road.routeId);
        return estimate ? {
          ...road,
          isRecommended: estimate.isRecommended,
          estimatedCostInr: estimate.expenditureInr,
          estimatedFuelLitres: estimate.fuelLitres,
          estimatedCo2Kg: estimate.co2Kg,
          estimatedTrafficFuelLitres: estimate.trafficFuelLitres,
          estimatedTrafficCo2Kg: estimate.trafficCo2Kg,
        } : road;
      }),
    };
  }, [displayedRouting, demoRouteEstimates]);
  const showAssistant = backend ? Boolean(active && !assistantDismissed) : isAssistantVisibleForSimulation({
    simulationStatus: simStatus,
    responseStatus: currentResponse?.status ?? null,
    isDismissed: assistantDismissed,
  });

  // Preview estimates are synthetic-only and never enter the dispatch pipeline.
  const utilizationItem = useMemo(() => {
    if (activeStrategy) {
      return {
        utilizationPercent: activeStrategy.capacityUtilizationPercent,
        vehicleId: activeStrategy.vehicleId,
        ownershipType: activeStrategy.ownershipType,
        strategyLabel: fleetStrategyLabel,
        assignedCargoKg: shipment.confirmedCargoKg,
        payloadCapacityKg: activeStrategy.vehicleCapacityKg,
        mileageKmPerLitre: Number(activeStrategy.tripEstimate?.assumptions.effectiveMileageKmPerLitre) || null,
        estimatedFuelLitres: activeStrategy.tripEstimate?.outboundFuelLitres ?? null,
        estimatedTripCostInr: activeStrategy.modeledExpenditureInr,
        estimatedTripProfitInr: activeStrategy.estimatedContributionInr,
        estimatedTripCosts: expenseRows(activeStrategy).map((row) => ({
          name: row.name,
          valueInr: row.value,
          note: row.note,
        })),
        eligibilityLabel:
          activeStrategy.feasibilityStatus === 'feasible'
            ? `${activeStrategy.tripEstimate ? 'Synthetic estimate · ' : ''}${activeStrategy.capacityUtilizationPercent}% utilized`
            : 'Infeasible assignment',
      };
    }
    if (backend) {
      if (!selectedDemoEstimate) return null;
      return {
        utilizationPercent: selectedDemoEstimate.utilizationPercent,
        vehicleId: selectedDemoEstimate.vehicleId,
        ownershipType: selectedDemoEstimate.ownershipType,
        strategyLabel: fleetStrategyLabel,
        assignedCargoKg: selectedDemoEstimate.assignedCargoKg,
        payloadCapacityKg: selectedDemoEstimate.payloadCapacityKg,
        mileageKmPerLitre: selectedDemoEstimate.mileageKmPerLitre,
        estimatedFuelLitres: selectedDemoEstimate.fuelLitres,
        estimatedTripCostInr: selectedDemoEstimate.expenditureInr,
        estimatedTripProfitInr: selectedDemoEstimate.profitInr,
        estimatedTripCosts: selectedDemoEstimate.costs,
        eligibilityLabel: `${selectedDemoEstimate.utilizationPercent}% utilized · synthetic preview`,
      };
    }
    if (activeVehicleAssessment) {
      return {
        vehicleId: activeVehicleAssessment.vehicle.id,
        ownershipType: activeVehicleAssessment.vehicle.ownershipType,
        assignedCargoKg: shipment.confirmedCargoKg,
        payloadCapacityKg: activeVehicleAssessment.vehicle.payloadCapacityKg,
        mileageKmPerLitre: activeVehicleAssessment.vehicle.mileageKmPerLitre,
        eligibilityLabel:
          activeVehicleAssessment.status === 'eligible'
            ? 'Eligible candidate'
            : activeVehicleAssessment.status.replace('_', ' '),
      };
    }
    return null;
  }, [
    backend, activeStrategy, activeVehicleAssessment, selectedDemoEstimate,
    shipment.confirmedCargoKg, fleetStrategyLabel,
  ]);

  const freightGeoJson = useMemo(
    () =>
      shipmentInputMode === 'existing_freight' && opportunities.length > 0
        ? freightToGeoJson(opportunities)
        : shipmentToFreightMarkerGeoJson(shipment),
    [shipmentInputMode, opportunities, shipment],
  );

  const handleSelectExistingFreight = useCallback(
    (freight: FreightOpportunity) => {
      hydratedShipmentIdRef.current = freight.id;
      saveShipmentForPlanning(freight);
      hydrateFromFreight(freight);
      fitCorridorBounds(freight.originCoordinates, freight.destinationCoordinates);
    },
    [saveShipmentForPlanning, hydrateFromFreight, fitCorridorBounds],
  );

  const activeAllocationCardMode: AllocationCardMode = useMemo(() => {
    const mode = constraints.hardConstraints.vehicleSelectionMode;
    if (mode === 'leased_only' || mode === 'spot_only') {
      return mode;
    }
    if (manualModeActive || constraints.hardConstraints.pinnedVehicleId !== null) {
      return 'manual';
    }
    return 'automatic';
  }, [
    constraints.hardConstraints.vehicleSelectionMode,
    constraints.hardConstraints.pinnedVehicleId,
    manualModeActive,
  ]);

  const handleSelectAllocationCard = useCallback(
    (cardMode: AllocationCardMode) => {
      if (cardMode === 'manual') {
        setManualModeActive(true);
        setVehicleSelectionMode('automatic');
        return;
      }
      setManualModeActive(false);
      setVehicleSelectionMode(cardMode);
      if (constraints.hardConstraints.pinnedVehicleId) {
        setPinnedVehicleId(null);
      }
    },
    [
      constraints.hardConstraints.pinnedVehicleId,
      setPinnedVehicleId,
      setVehicleSelectionMode,
    ],
  );

  const handleTogglePin = useCallback(
    (vehicleId: string) => {
      const current = constraints.hardConstraints.pinnedVehicleId;
      const next = current === vehicleId ? null : vehicleId;
      setPinnedVehicleId(next);
      if (next !== null) {
        setManualModeActive(true);
      }
    },
    [constraints.hardConstraints.pinnedVehicleId, setPinnedVehicleId],
  );

  const handleFocusVehicle = useCallback(
    (vehicleId: string) => {
      setFocusedVehicleId(vehicleId);
      const found = fleetVehicles.find((v) => v.id === vehicleId);
      const coords = found ? toValidLngLat(found.coordinates) : null;
      if (coords) {
        setFocusTarget({
          kind: 'point',
          center: coords,
          zoom: 12,
          requestId: focusCounterRef.current++,
        });
      }
    },
    [fleetVehicles, setFocusedVehicleId],
  );

  const handleToggleLayer = useCallback((layerKey: keyof MapLayerVisibility) => {
    setLayerVisibility((prev) => ({
      ...prev,
      [layerKey]: !prev[layerKey],
    }));
  }, []);

  const handleMapClickCoordinates = useCallback(
    (coords: LngLatTuple) => {
      if (!pickingTarget) return;
      if (pickingTarget === 'origin') {
        updateShipment({
          originCoordinates: { longitude: coords[0], latitude: coords[1] },
        });
      } else {
        updateShipment({
          destinationCoordinates: { longitude: coords[0], latitude: coords[1] },
        });
      }
      setPickingTarget(null);
    },
    [pickingTarget, updateShipment],
  );

  const handleRunSimulation = useCallback(async () => {
    if (simRunningRef.current || shouldBlockDuplicateSimulation(simStatus)) {
      return;
    }

    const request = (backend && retry) || prepareSimulationPlan();
    if (!request) {
      setToastVisible(false);
      return;
    }

    simRunningRef.current = true;
    try {
      if (backend) {
        useSimulationStore.getState().clearSimulation();
        setAssistantDismissed(false);
        await strategy.run(request);
        return;
      }
      const previousResponse = useSimulationStore.getState().currentResponse;
      const [response] = await Promise.all([
        runSimulation(request, {
          changeSource: previousResponse ? 'manual' : 'initial',
          isReevaluation: Boolean(previousResponse),
        }),
        loadRoadGeometry(request),
      ]);

      if (response && response.status === 'success') {
        setToastVisible(true);
        setAssistantDismissed(false);
        setLayerVisibility((prev) => ({ ...prev, routes: true }));
        fitCorridorBounds(
          request.shipment.originCoordinates,
          request.shipment.destinationCoordinates,
        );
      } else {
        setToastVisible(false);
      }
    } finally {
      simRunningRef.current = false;
    }
  }, [
    backend, retry, strategy,
    simStatus,
    prepareSimulationPlan,
    runSimulation,
    loadRoadGeometry,
    fitCorridorBounds,
  ]);

  const handleFitRoute = useCallback(() => {
    if (route.bounds) {
      setFocusTarget({kind: 'bounds', bounds: route.bounds, padding: 72, maxZoom: 14,
        requestId: focusCounterRef.current++});
      return;
    }
    fitCorridorBounds(shipment.originCoordinates, shipment.destinationCoordinates);
  }, [route, shipment.originCoordinates, shipment.destinationCoordinates, fitCorridorBounds]);

  useEffect(() => {
    if (route.bounds) handleFitRoute();
  }, [route, handleFitRoute]);

  const summaryUtilPercent = activeStrategy
    ? activeStrategy.capacityUtilizationPercent
    : selectedDemoEstimate
      ? selectedDemoEstimate.utilizationPercent
    : !backend && activeVehicleAssessment && activeVehicleAssessment.vehicle.payloadCapacityKg > 0
      ? Math.round(
          (shipment.confirmedCargoKg /
            activeVehicleAssessment.vehicle.payloadCapacityKg) *
            100,
        )
      : null;
  const summaryCostRows = activeStrategy
    ? expenseRows(activeStrategy)
    : selectedDemoEstimate?.costs.map((cost) => ({
        name: cost.name,
        value: cost.valueInr,
        note: 'Demo assumption',
      })) ?? [];

  return (
    <div className="flex flex-col gap-3.5">
      {backend && (
        <section className="flex flex-wrap items-center gap-3 rounded-xl border border-teal-200 bg-white px-4 py-3 text-sm">
          <strong>{replay ? 'Synthetic replay · No dispatch' : (shipment.isSynthetic && shipment.sourceMode==='existing_freight' ? 'Estimated planning · Live TomTom · Synthetic fleet' : 'Live TomTom planning · Operational verification required')}</strong>
          {shipment.shipmentId === 'FR-001' && (
            <Button variant="outline" size="sm" disabled={strategy.loading}
              onClick={() => {
                const freight = opportunities.find(item => item.id === 'FR-001');
                if (freight) hydrateFromFreight(freight, !replay);
              }}>
              {replay ? 'Exit synthetic replay' : 'Load FR-001 synthetic replay'}
            </Button>
          )}
          {!replay && preview?.status==='error' && <Button variant="outline" size="sm" onClick={()=>setPreviewAttempt(i=>i+1)}>Retry live route</Button>}
          {replay && <span>Test clock · 1 Jan 2030 · LT-001 · Synthetic route and costs · No dispatch</span>}
          <span role="status" className="break-all">
            {strategy.loading ? 'Creating strategy…' : outdated ? 'Outdated · Planning inputs changed. Run Simulation again.' : active &&
              <>Strategy {active.strategyId} · Revision {active.revision} · {active.status}
                {' — '}{active.result.statusMessage}</>}
          </span>
          {!active && !strategy.loading && <span>Run Simulation to use Fleet Assistant.</span>}
          {active && assistantDismissed && <Button size="sm" onClick={()=>setAssistantDismissed(false)}>Open Fleet Assistant</Button>}
          {active && <div className="w-full space-y-1 text-xs text-slate-700">
            {!active.provenance.fleetSnapshotAvailable && active.result.metadata.evaluationMode!== "estimated_planning" && <p>Trusted fleet evidence unavailable. Live recommendations require verified vehicle, driver, route and cost records. Synthetic replay is available separately.</p>}
            {!candidate && <p>No current recommendation. Expenditure and contribution unavailable.</p>}
            {active.result.warnings.map(w => <p key={w.id}>{w.message}</p>)}
            {!!active.result.rejectedCandidates.length && <details open={!candidate}>
              <summary className="cursor-pointer font-semibold">Excluded and unresolved candidates</summary>
              {active.result.rejectedCandidates.map(item => <p key={item.id}>
                {item.vehicleId} · {item.status} · {item.reasons.join(', ').replaceAll('_', ' ')}
                {item.financialEvaluation?.missingExpenses.map(name => <span key={name}> · {name} unavailable</span>)}
              </p>)}
            </details>}
          </div>}
          {retry && strategy.error && <div role="alert" className="w-full text-red-800">
            {strategy.error.message}
            <button type="button" className="underline" onClick={() => void handleRunSimulation()}>Retry strategy creation</button>
          </div>}
        </section>
      )}
      {/* Error banners (fleet load or simulation failure — never faked!) */}
      {fleetStatus === 'error' ? (
        <Card className="flex flex-wrap items-center justify-between gap-2 border-red-200 bg-red-50/90 px-4 py-2 text-xs text-red-700">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Failed to load fleet resources: {fleetError?.message ?? 'Unknown error'}
            </span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadPlanningResources()}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </Button>
        </Card>
      ) : null}

      {simStatus === 'error' && simError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-red-200 bg-red-50/95 px-4 py-2.5 text-xs text-red-800 shadow-xs"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            Simulation failed: {simError.message}. Inputs preserved — adjust constraints and retry.
          </span>
        </div>
      ) : null}

      {/* Main Glassmorphic Map-First Workspace */}
      <div
        className={cn(
          'grid grid-cols-1 gap-3.5 transition-[grid-template-columns] duration-300',
          showAssistant
            ? 'xl:h-[526px] xl:grid-cols-[306px_minmax(0,1fr)_320px]'
            : 'xl:h-[526px] xl:grid-cols-[316px_minmax(0,1fr)]',
        )}
      >
        <FloatingPlanningPanel
          shipmentInputMode={shipmentInputMode}
          shipment={shipment}
          availableFreights={opportunities}
          forecastLaneDemandKg={forecastLaneDemandKg}
          assessments={assessments}
          drivers={drivers}
          selectedAssessmentForUtil={activeVehicleAssessment}
          focusedVehicleId={focusedVehicleId}
          operationalCosts={operationalCosts}
          constraints={constraints}
          pendingProposals={pendingProposals}
          pickingTarget={pickingTarget}
          validation={lastValidation}
          isSimulating={strategy.loading || simStatus === 'loading'}
          fleetStatus={fleetStatus}
          onModeChange={setShipmentInputMode}
          onSelectExistingFreight={handleSelectExistingFreight}
          onUpdateShipment={updateShipment}
          onToggleMapPicker={setPickingTarget}
          onForecastChange={setForecastLaneDemandKg}
          onChangeSelectionMode={setVehicleSelectionMode}
          onTogglePinVehicle={handleTogglePin}
          onFocusVehicle={handleFocusVehicle}
          onUpdateOperationalCosts={updateOperationalCosts}
          onUpdateHardConstraints={updateHardConstraints}
          onUpdatePreferences={updatePreferences}
          onConfirmProposal={confirmProposal}
          onRejectProposal={rejectProposal}
          onRunSimulation={() => void handleRunSimulation()}
        />

        <PlanningMapWorkspace
          shipment={shipment}
          freightGeoJson={freightGeoJson}
          deliveryAllowanceMinutes={constraints.hardConstraints.deliveryAllowanceMinutes}
          dieselPriceInrPerLitre={operationalCosts.dieselPriceInrPerLitre}
          mileageKmPerLitre={
            selectedDemoEstimate?.mileageKmPerLitre ??
            activeVehicleAssessment?.vehicle.mileageKmPerLitre ??
            operationalCosts.mileageOverrideKmPerLitre
          }
          routingStatus={backend ? (replay ? 'idle' : preview?.status ?? 'idle') : routingStatus}
          liveTraffic={backend && !replay}
          candidateLabel={backend ? routeLabel ?? (replay ? 'Synthetic replay' : 'TomTom route preview') : undefined}
          routingResult={backend ? routingWithDemoEstimates : routingResult}
          selectedOsrmRouteId={backend ? selectedLiveRouteId : selectedOsrmRouteId}
          highlightedOsrmRouteId={backend ? null : highlightedOsrmRouteId}
          recommendedStrategy={backend ? candidate : recommendedStrategy}
          inspectedStrategy={activeStrategy}
          layerVisibility={layerVisibility}
          focusTarget={focusTarget}
          pickingTarget={pickingTarget}
          hasSimulation={backend ? Boolean(candidate) : hasValidSimulation}
          isAssistantVisible={showAssistant}
          onToggleLayer={handleToggleLayer}
          onSelectOsrmRouteId={backend ? handleSelectLiveRoute : selectOsrmRouteId}
          onSelectFreight={(id) => {
            if (!id) return;
            const match = opportunities.find((f) => f.id === id);
            if (match) handleSelectExistingFreight(match);
          }}
          onSelectVehicle={(id) => {
            if (id) handleFocusVehicle(id);
          }}
          onMapClickCoordinates={handleMapClickCoordinates}
          onCancelPicking={() => setPickingTarget(null)}
          onFitRoute={handleFitRoute}
        />

        {showAssistant && active ? <PostSimulationAssistant key={active.strategyId} revision={active}
          shipmentId={shipment.shipmentId} simulationResponse={active.result} isOutdated={false}
          onClose={()=>setAssistantDismissed(true)}/> : showAssistant && currentResponse ? (
          <PostSimulationAssistant
            shipmentId={shipment.shipmentId}
            simulationResponse={currentResponse}
            isOutdated={isOutdated}
            onClose={() => setAssistantDismissed(true)}
          />
        ) : null}
      </div>

      {active?.comparison && <ServerComparisonCard comparison={active.comparison}/>}
      {/* Bottom 3-Column Glass Decision Row */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.92fr)_minmax(0,1.12fr)]">
        <RouteComparisonPanel
          strategies={allStrategies}
          demoEstimates={demoRouteEstimates}
          selectedDemoRouteId={selectedLiveRouteId}
          recommendedStrategyId={recommendedStrategy?.strategyId ?? null}
          selectedPreviewId={activeStrategy?.strategyId ?? null}
          approvedStrategyId={backend ? null : latestApprovedStrategyId}
          emptyMessage={active?.result.statusMessage}
          distinctRouteCount={backend ? (displayedRouting?.routes.length ?? 0) : distinctRouteCount}
          isOutdated={isOutdated}
          onSelectPreview={
            active
              ? (id) => setInspection({ simulationId: active.result.simulationId, id })
              : (id) => {
                  selectInspectedStrategy(id);
                  const mappedRoute = mapStrategyToOsrmRouteId(id);
                  if (mappedRoute) {
                    selectOsrmRouteId(mappedRoute);
                  }
                }
          }
          onSelectDemoRoute={(id) => setPreviewSelection({ key: previewKey, id })}
          onHoverStrategy={backend ? undefined : setHoveredStrategyId}
        />

        <FleetUtilizationPanel
          activeVehicle={utilizationItem}
          previewImageUrl={truckPreviewUrl}
          isSimulated={Boolean(activeStrategy)}
          isEstimated={Boolean(activeStrategy?.tripEstimate || selectedDemoEstimate)}
          isPreview={Boolean(selectedDemoEstimate && !activeStrategy)}
        />

        <PlanningSummaryPanel
          confirmedCargoKg={shipment.confirmedCargoKg}
          allocatedFleetCount={activeStrategy || selectedDemoEstimate ? 1 : null}
          utilizationPercent={summaryUtilPercent}
          estimatedRevenueInr={activeStrategy?.freightRevenueInr ?? shipment.freightRevenueInr}
          modeledExpenditureInr={activeStrategy?.modeledExpenditureInr ?? selectedDemoEstimate?.expenditureInr ?? null}
          estimatedContributionInr={activeStrategy?.estimatedContributionInr ?? selectedDemoEstimate?.profitInr ?? null}
          isSimulated={Boolean(activeStrategy)}
          isEstimated={Boolean(activeStrategy?.tripEstimate || selectedDemoEstimate)}
          isPreview={Boolean(selectedDemoEstimate && !activeStrategy)}
          selectedVehicleLabel={activeStrategy
            ? `${activeStrategy.vehicleId} · ${activeStrategy.ownershipType}`
            : selectedDemoEstimate ? `${selectedDemoEstimate.vehicleId} · ${selectedDemoEstimate.ownershipType}` : null}
          selectedRouteLabel={activeStrategy?.routeId ?? selectedDemoEstimate?.routeName ?? null}
          contributionMarginPercent={activeStrategy?.contributionMarginPercent ?? selectedDemoEstimate?.marginPercent ?? null}
          estimatedCo2Kg={activeStrategy?.tripEstimate
            ? activeStrategy.tripEstimate.estimatedOutboundCo2Kg + (activeStrategy.tripEstimate.estimatedTrafficCo2Kg ?? 0)
            : selectedDemoEstimate
              ? selectedDemoEstimate.co2Kg + (selectedDemoEstimate.trafficCo2Kg ?? 0)
              : null}
          costRows={summaryCostRows}
        />
      </div>

      {active && candidate && <section className="space-y-3" aria-label="Backend financial evaluation">
        <div className="fleet-planning-glass px-4 py-3 text-xs text-slate-700">
          {candidate.tripEstimate && <p className="font-semibold text-amber-700">Estimated planning · synthetic fleet and cost assumptions · not dispatch-ready</p>}
          <strong>{routeLabel} · {candidate.vehicleId} · {candidate.ownershipType}</strong>
          <p className="break-all">Route {candidate.routeId} · {candidate.routeRetrievedAtIso} · {candidate.travelDurationMinutes} min travel · {candidate.completionDurationMinutes} min total</p>
          <p>Toll · {candidate.tollResult?.source.replaceAll('_', ' ')} · {candidate.tollResult?.status}</p>
          {inspecting && <p>Inspection only. The recommendation remains {recommendedStrategy?.label}.</p>}
        </div>
        <FinancialOverview strategy={candidate} />
        {candidate.tripEstimate && <div className="fleet-planning-glass px-4 py-3 text-xs text-slate-700 space-y-2">
          <h3 className="font-semibold">Estimated round-trip economics</h3>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {[
              ['Outbound freight revenue', '₹'+candidate.tripEstimate.outboundRevenueInr.toLocaleString('en-IN')],
              ['Expected return revenue', '₹'+candidate.tripEstimate.expectedReturnRevenueInr.toLocaleString('en-IN')],
              ['Return match rate', candidate.tripEstimate.returnMatchProbability===null?'Unknown · conservative zero':(candidate.tripEstimate.returnMatchProbability*100)+'% synthetic history'],
              ['Outbound fuel', candidate.tripEstimate.outboundFuelLitres+' L'],
              ['Incremental traffic fuel', candidate.tripEstimate.trafficFuelLitres===null?'Unavailable':candidate.tripEstimate.trafficFuelLitres+' L'],
              ['Empty return if unmatched', '₹'+candidate.tripEstimate.emptyReturnIfUnmatchedInr.toLocaleString('en-IN')],
              ['Expected profit / round-trip km', '₹'+candidate.tripEstimate.estimatedProfitPerKmInr.toLocaleString('en-IN')],
              ['Estimated round-trip distance', candidate.tripEstimate.estimatedRoundTripKm+' km'],
              ...(candidate.tripEstimate.repositionKm ? [['Inbound mobilization',candidate.tripEstimate.repositionKm+' km · '+candidate.tripEstimate.repositionMinutes+' min']] : []),
            ].map(([label,value])=><div key={label}><p className="text-slate-500">{label}</p><strong>{value}</strong></div>)}
          </div>
          <details><summary className="cursor-pointer font-semibold">Input provenance and cost assumptions</summary>
            <ul className="list-disc pl-4">{active.result.financialSummary?.disclosures.map(t=><li key={t}>{t}</li>)}</ul>
          </details>
        </div>}
        <div className="grid gap-3 lg:grid-cols-2">
          <CostBreakdownChart strategy={candidate} />
          <div className="space-y-3">
            {active.result.decisionExplanation && <DecisionExplanationPanel explanation={active.result.decisionExplanation} />}
            <FinancialComparison result={active.result} candidates={ranked.slice(1)} selectedId={candidate.strategyId} />
          </div>
        </div>
      </section>}

      {/* Post-simulation quick workflow actions */}
      {hasValidSimulation ? (
        <div className="fleet-planning-glass flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
          <p className="text-[#334155]">
            <strong className="text-[#087568]">Simulation active:</strong> Review full
            sensitivity analysis, evaluate Visakhapatnam return loads, or reopen the
            Fleet Assistant.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {assistantDismissed ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setAssistantDismissed(false)}
              >
                <Sparkles className="h-3.5 w-3.5 text-[#087568]" aria-hidden="true" />
                Open Fleet Assistant
              </Button>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/simulation')}
            >
              Full Simulation Details
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => navigate('/return-journey')}
            >
              Evaluate Return Journey
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      ) : null}

      {backend && <PlanningInsights />}

      {/* Collapsible Full Phase 03 / Hybrid Allocation Studios (zero regressions!) */}
      <section className="fleet-planning-glass overflow-hidden">
        <button
          type="button"
          onClick={() => setDetailsExpanded((prev) => !prev)}
          aria-expanded={detailsExpanded}
          className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-xs font-semibold text-[#10242d] hover:bg-white/45"
        >
          <span>
            Detailed Fleet Allocation, Candidate Comparison &amp; Validation Request
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#647780]">
            {detailsExpanded ? 'Collapse' : 'Expand studios'}
            {detailsExpanded ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </span>
        </button>

        {detailsExpanded ? (
          <div className="space-y-4 border-t border-white/60 p-4">
            <AllocationStrategySelector
              activeMode={activeAllocationCardMode}
              pinnedVehicleId={constraints.hardConstraints.pinnedVehicleId}
              eligibleLeasedCount={eligibleLeasedCount}
              eligibleSpotCount={eligibleSpotCount}
              onSelectMode={handleSelectAllocationCard}
            />

            <FleetAvailabilityOverview
              assessments={assessments}
              confirmedCargoKg={shipment.confirmedCargoKg}
            />

            <VehicleCandidateWorkspace
              assessments={assessments}
              focusedVehicleId={focusedVehicleId}
              onFocusVehicle={handleFocusVehicle}
              onTogglePinVehicle={handleTogglePin}
            />

            {!backend && <HybridAllocationWorkspace
              shipment={shipment}
              forecastLaneDemandKg={forecastLaneDemandKg}
              assessments={assessments}
              operationalCosts={operationalCosts}
              constraints={constraints}
              dataSourceLabel={fleetDataSourceLabel}
              hasActiveSimulation={currentResponse !== null}
            />}

            <PlanningSummary
              validation={lastValidation}
              preparedRequest={preparedRequest}
              readyStatus={planningReadyStatus}
            />
          </div>
        ) : null}
      </section>

      {/* Success-only auto-dismissing frosted notification */}
      <SimulationNotification
        visible={toastVisible}
        strategyLabel={recommendedStrategy?.label}
        expenditureInr={recommendedStrategy?.modeledExpenditureInr}
        contributionInr={recommendedStrategy?.estimatedContributionInr}
        onDismiss={() => setToastVisible(false)}
      />
    </div>
  );
}
