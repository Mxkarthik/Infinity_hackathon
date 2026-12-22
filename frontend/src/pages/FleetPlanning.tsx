import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import {
  DEFAULT_OVERVIEW_CENTER,
  DEFAULT_OVERVIEW_ZOOM,
  freightToGeoJson,
  MapView,
  REGION_BY_ID,
  REGION_DEFINITIONS,
  toValidLngLat,
  type LngLatTuple,
  type MapFocusTarget,
  type MapLayerVisibility,
  type MapRegionId,
} from '@/components/map';
import { Button, Card } from '@/components/ui';
import {
  assessAllVehicles,
  assessmentsToVehicleGeoJson,
  FleetPlanningForm,
  PlanningKpiStrip,
  PlanningSummary,
  shipmentToDestinationGeoJson,
  shipmentToFreightMarkerGeoJson,
} from '@/features/fleet-allocation';
import { useFreightStore, usePlanningStore, useSimulationStore } from '@/stores';
import type { FreightOpportunity } from '@/types';

/**
 * Phase 03 Fleet Planning Workspace:
 * - Compact 5-card KPI strip (confirmed cargo, forecast demand, eligible vehicles,
 *   candidate-specific utilization, freight revenue)
 * - Left planning panel (~34% width): collapsible workflow sections + Simulate button
 * - Central MapLibre GL JS workspace (~66% width): shipment origin/destination +
 *   all fleet vehicle locations with eligibility markers (NO fabricated road routes)
 */
export function FleetPlanning() {
  const navigate = useNavigate();
  const opportunities = useFreightStore((s) => s.opportunities);
  const freightStatus = useFreightStore((s) => s.status);
  const loadFreightOpportunities = useFreightStore((s) => s.loadFreightOpportunities);
  const selectedShipmentFromMap = useFreightStore(
    (s) => s.selectedShipmentForPlanning,
  );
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
  const runSimulation = useSimulationStore((s) => s.runSimulation);

  const [selectedRegion, setSelectedRegion] = useState<MapRegionId>('all');
  const [layerVisibility, setLayerVisibility] = useState<MapLayerVisibility>({
    freight: true,
    demand: false,
    vehicles: true,
    routes: false,
  });
  const [focusTarget, setFocusTarget] = useState<MapFocusTarget | null>(null);
  const [pickingTarget, setPickingTarget] = useState<'origin' | 'destination' | null>(
    null,
  );
  const hydratedShipmentIdRef = useRef<string | null>(null);
  const focusCounterRef = useRef(1);

  // Ensure Phase 02 freight dataset & Phase 03 fleet/driver/demand data are loaded
  useEffect(() => {
    if (freightStatus === 'idle') {
      void loadFreightOpportunities();
    }
    if (fleetStatus === 'idle') {
      void loadPlanningResources();
    }
  }, [freightStatus, fleetStatus, loadFreightOpportunities, loadPlanningResources]);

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
      hydrateFromFreight(preferred);

      const o = toValidLngLat(preferred.originCoordinates);
      const d = toValidLngLat(preferred.destinationCoordinates);
      if (o && d) {
        setFocusTarget({
          kind: 'bounds',
          bounds: [
            [Math.min(o[0], d[0]), Math.min(o[1], d[1])],
            [Math.max(o[0], d[0]), Math.max(o[1], d[1])],
          ],
          padding: 96,
          maxZoom: 11.4,
          requestId: focusCounterRef.current++,
        });
      }
    }
  }, [selectedShipmentFromMap, opportunities, hydrateFromFreight]);

  // Pure derived eligibility assessments for all 8 fleet vehicles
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

  const eligibleCount = useMemo(
    () => assessments.filter((a) => a.status === 'eligible').length,
    [assessments],
  );
  const pendingCount = useMemo(
    () => assessments.filter((a) => a.status === 'pending_verification').length,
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

  // GeoJSON payloads for the shared MapView (no fabricated road routes)
  const freightGeoJson = useMemo(
    () =>
      shipmentInputMode === 'existing_freight' && opportunities.length > 0
        ? freightToGeoJson(opportunities)
        : shipmentToFreightMarkerGeoJson(shipment),
    [shipmentInputMode, opportunities, shipment],
  );
  const destinationGeoJson = useMemo(
    () => shipmentToDestinationGeoJson(shipment),
    [shipment],
  );
  const vehicleGeoJson = useMemo(
    () => assessmentsToVehicleGeoJson(assessments, focusedVehicleId),
    [assessments, focusedVehicleId],
  );

  const handleSelectExistingFreight = useCallback(
    (freight: FreightOpportunity) => {
      hydratedShipmentIdRef.current = freight.id;
      saveShipmentForPlanning(freight);
      hydrateFromFreight(freight);
    },
    [saveShipmentForPlanning, hydrateFromFreight],
  );

  const handleTogglePin = useCallback(
    (vehicleId: string) => {
      const current = constraints.hardConstraints.pinnedVehicleId;
      setPinnedVehicleId(current === vehicleId ? null : vehicleId);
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
          zoom: 12.2,
          requestId: focusCounterRef.current++,
        });
      }
    },
    [fleetVehicles, setFocusedVehicleId],
  );

  const handleRegionChange = useCallback((region: MapRegionId) => {
    setSelectedRegion(region);
    const def = REGION_BY_ID[region];
    setFocusTarget({
      kind: 'point',
      center: def.center,
      zoom: def.zoom,
      requestId: focusCounterRef.current++,
    });
  }, []);

  const handleToggleLayer = useCallback((layerKey: keyof MapLayerVisibility) => {
    setLayerVisibility((prev) => ({
      ...prev,
      [layerKey]: !prev[layerKey],
    }));
  }, []);

  const handleMapClickCoordinates = useCallback(
    (coords: LngLatTuple) => {
      if (!pickingTarget) {
        return;
      }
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

  const handleSimulatePlan = useCallback(async () => {
    const request = prepareSimulationPlan();
    if (!request) {
      return;
    }
    const previousResponse = useSimulationStore.getState().currentResponse;
    await runSimulation(request, {
      changeSource: previousResponse ? 'manual' : 'initial',
      isReevaluation: Boolean(previousResponse),
    });
    navigate('/simulation');
  }, [prepareSimulationPlan, runSimulation, navigate]);

  const handleResetViewport = useCallback(() => {
    const o = toValidLngLat(shipment.originCoordinates);
    const d = toValidLngLat(shipment.destinationCoordinates);
    if (o && d) {
      setFocusTarget({
        kind: 'bounds',
        bounds: [
          [Math.min(o[0], d[0]), Math.min(o[1], d[1])],
          [Math.max(o[0], d[0]), Math.max(o[1], d[1])],
        ],
        padding: 96,
        maxZoom: 11.4,
        requestId: focusCounterRef.current++,
      });
    } else {
      handleRegionChange('all');
    }
  }, [shipment.originCoordinates, shipment.destinationCoordinates, handleRegionChange]);

  return (
    <div className="flex flex-col gap-3.5">
      {/* Error banner if live API fleet load fails */}
      {fleetStatus === 'error' ? (
        <Card className="flex flex-wrap items-center justify-between gap-2 border-[var(--color-orange-200)] bg-[var(--color-orange-50)] px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-[var(--color-orange-700)]">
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

      {/* Compact 5-card KPI strip */}
      <PlanningKpiStrip
        confirmedCargoKg={shipment.confirmedCargoKg}
        forecastLaneDemandKg={forecastLaneDemandKg}
        freightRevenueInr={shipment.freightRevenueInr}
        eligibleCount={eligibleCount}
        pendingCount={pendingCount}
        selectedAssessment={activeVehicleAssessment}
      />

      {/* Map-first planning workspace (~34% left form / ~66% central map) */}
      <div className="grid grid-cols-1 gap-3.5 xl:h-[calc(100vh-248px)] xl:min-h-[580px] xl:grid-cols-[410px_minmax(0,1fr)]">
        <FleetPlanningForm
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
          eligibleCount={eligibleCount}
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
          onSimulatePlan={() => void handleSimulatePlan()}
        />

        <div className="flex h-full min-h-[460px] flex-col gap-2">
          {pickingTarget ? (
            <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--color-teal-100)] bg-[var(--color-teal-50)] px-3 py-1.5 text-xs text-[var(--color-teal-800)]">
              <span>
                Click anywhere on the map to set the{' '}
                <strong>{pickingTarget}</strong> coordinates.
              </span>
              <button
                type="button"
                onClick={() => setPickingTarget(null)}
                className="font-semibold underline"
              >
                Cancel
              </button>
            </div>
          ) : null}

          <MapView
            initialCenter={DEFAULT_OVERVIEW_CENTER}
            initialZoom={DEFAULT_OVERVIEW_ZOOM}
            freightGeoJson={freightGeoJson}
            selectedDestinationGeoJson={destinationGeoJson}
            selectedFreightId={shipment.shipmentId}
            vehicleGeoJson={vehicleGeoJson}
            layerVisibility={layerVisibility}
            focusTarget={focusTarget}
            regions={REGION_DEFINITIONS}
            selectedRegion={selectedRegion}
            isPickingCoordinates={pickingTarget !== null}
            onMapClickCoordinates={handleMapClickCoordinates}
            onSelectFreight={(id) => {
              if (!id) return;
              const match = opportunities.find((f) => f.id === id);
              if (match) {
                handleSelectExistingFreight(match);
              }
            }}
            onSelectVehicle={(id) => {
              if (id) handleFocusVehicle(id);
            }}
            onRegionChange={handleRegionChange}
            onToggleLayer={handleToggleLayer}
            onResetViewport={handleResetViewport}
            className="h-[460px] flex-1 xl:h-full"
          />
        </div>
      </div>

      {/* Validation summary & prepared PlanningRequest output */}
      <PlanningSummary
        validation={lastValidation}
        preparedRequest={preparedRequest}
        readyStatus={planningReadyStatus}
      />
    </div>
  );
}
