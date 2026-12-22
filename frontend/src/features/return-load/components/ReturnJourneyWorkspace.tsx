import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ArrowRight, Repeat2 } from 'lucide-react';
import {
  DEFAULT_OVERVIEW_CENTER,
  DEFAULT_OVERVIEW_ZOOM,
  MapView,
  type MapLayerVisibility,
} from '@/components/map';
import type {
  DestinationFeatureCollection,
  FreightFeatureCollection,
  MapFocusTarget,
  RouteFeatureCollection,
  VehicleFeatureCollection,
} from '@/components/map/map.types';
import { computeBounds, demandToGeoJson, toValidLngLat } from '@/components/map/utils/geojson';
import { Badge, Button, Card, EmptyState, WorkflowPipelineBanner } from '@/components/ui';
import {
  AssignmentConfirmation,
  AssignmentReviewModal,
  TruckDriverAssignment,
} from '@/features/dispatch';
import {
  evaluateReturnFreightCompatibility,
  ReturnFreightPanel,
  ReturnLoadAssessment,
  ReturnProbabilityPanel,
} from '@/features/return-load';
import {
  buildReturnJourneyRisks,
  ProbabilitySensitivity,
  ReturnScenarioComparison,
  RoundTripFinancialOverview,
} from '@/features/round-trip-analysis';
import {
  selectRegionalDemandRecords,
  useDispatchStore,
  useFreightStore,
  usePlanningStore,
  useReturnJourneyStore,
  useSimulationStore,
} from '@/stores';

function addMinutesIso(startIso: string, minutes: number): string {
  const startMs = Date.parse(startIso);
  if (Number.isNaN(startMs)) {
    return startIso;
  }
  return new Date(startMs + minutes * 60_000).toISOString();
}

export function ReturnJourneyWorkspace() {
  const navigate = useNavigate();

  const currentRequest = useSimulationStore((s) => s.currentRequest);
  const currentResponse = useSimulationStore((s) => s.currentResponse);
  const isOutboundOutdated = useSimulationStore((s) => s.isOutdated);
  const outboundRoutingResult = useSimulationStore((s) => s.routingResult);
  const loadOutboundRoadGeometry = useSimulationStore((s) => s.loadRoadGeometry);

  const fleetVehicles = usePlanningStore((s) => s.fleetVehicles);
  const drivers = usePlanningStore((s) => s.drivers);
  const loadPlanningResources = usePlanningStore((s) => s.loadPlanningResources);

  const freightOpportunities = useFreightStore((s) => s.opportunities);

  const opportunities = useReturnJourneyStore((s) => s.opportunities);
  const selectedReturnFreightId = useReturnJourneyStore((s) => s.selectedReturnFreightId);
  const whatIfProbabilityOverride = useReturnJourneyStore(
    (s) => s.whatIfProbabilityOverride,
  );
  const assessment = useReturnJourneyStore((s) => s.assessment);
  const roundTripSummary = useReturnJourneyStore((s) => s.roundTripSummary);
  const previousRoundTripSummary = useReturnJourneyStore(
    (s) => s.previousRoundTripSummary,
  );
  const filters = useReturnJourneyStore((s) => s.filters);
  const returnRouteGeometry = useReturnJourneyStore((s) => s.returnRouteGeometry);
  const returnStatus = useReturnJourneyStore((s) => s.status);

  const loadReturnOpportunities = useReturnJourneyStore((s) => s.loadReturnOpportunities);
  const selectReturnFreight = useReturnJourneyStore((s) => s.selectReturnFreight);
  const setWhatIfProbabilityOverride = useReturnJourneyStore(
    (s) => s.setWhatIfProbabilityOverride,
  );
  const updateFilters = useReturnJourneyStore((s) => s.updateFilters);
  const resetFilters = useReturnJourneyStore((s) => s.resetFilters);
  const evaluateForOutbound = useReturnJourneyStore((s) => s.evaluateForOutbound);
  const loadReturnRouteGeometry = useReturnJourneyStore((s) => s.loadReturnRouteGeometry);

  const selectedDriverId = useDispatchStore((s) => s.selectedDriverId);
  const setSelectedDriverId = useDispatchStore((s) => s.setSelectedDriverId);
  const latestAssignment = useDispatchStore((s) => s.latestAssignment);
  const dispatchStatus = useDispatchStore((s) => s.status);
  const confirmAssignment = useDispatchStore((s) => s.confirmAssignment);
  const cancelAssignment = useDispatchStore((s) => s.cancelAssignment);
  const isVehicleAssigned = useDispatchStore((s) => s.isVehicleAssigned);
  const isDriverAssigned = useDispatchStore((s) => s.isDriverAssigned);
  const recordAuditEvent = useDispatchStore((s) => s.recordAuditEvent);

  const [showReviewModal, setShowReviewModal] = useState(false);
  const [assignmentErrors, setAssignmentErrors] = useState<string[]>([]);
  const [showOutboundRoute, setShowOutboundRoute] = useState(true);
  const [showReturnRoute, setShowReturnRoute] = useState(true);
  const [layerVisibility, setLayerVisibility] = useState<MapLayerVisibility>({
    freight: true,
    demand: false,
    vehicles: true,
    routes: true,
  });

  const outboundStrategy = currentResponse?.recommendedStrategy ?? null;

  useEffect(() => {
    if (returnStatus === 'idle') {
      void loadReturnOpportunities();
    }
    if (fleetVehicles.length === 0) {
      void loadPlanningResources();
    }
  }, [returnStatus, fleetVehicles.length, loadReturnOpportunities, loadPlanningResources]);

  // Pre-select the driver linked to the outbound vehicle (e.g., DR-001 for LT-001)
  useEffect(() => {
    if (!outboundStrategy || selectedDriverId || drivers.length === 0) {
      return;
    }
    const linked = drivers.find((d) => d.vehicleId === outboundStrategy.vehicleId);
    if (linked) {
      setSelectedDriverId(linked.driverId);
    }
  }, [outboundStrategy, selectedDriverId, drivers, setSelectedDriverId]);

  const plannedDepartureIso =
    currentRequest?.constraints.hardConstraints.earliestDepartureIso ?? '';
  const estimatedOutboundArrivalIso = useMemo(
    () =>
      outboundStrategy && plannedDepartureIso
        ? addMinutesIso(plannedDepartureIso, outboundStrategy.travelDurationMinutes)
        : '',
    [outboundStrategy, plannedDepartureIso],
  );

  // Re-evaluate return journey whenever outbound strategy, selected return load, or what-if override changes
  useEffect(() => {
    if (!currentRequest || !currentResponse || !outboundStrategy) {
      return;
    }
    const candidate = currentRequest.vehicleCandidates.find(
      (c) => c.vehicleId === outboundStrategy.vehicleId,
    );
    void evaluateForOutbound({
      simulation: currentResponse,
      strategy: outboundStrategy,
      dieselPriceInrPerLitre: currentRequest.operationalCosts.dieselPriceInrPerLitre,
      mileageKmPerLitre: candidate?.effectiveMileageKmPerLitre ?? null,
      driverHourlyCostInr:
        currentRequest.operationalCosts.driverVariableCostInrPerHour,
    });
  }, [
    currentRequest,
    currentResponse,
    outboundStrategy,
    selectedReturnFreightId,
    whatIfProbabilityOverride,
    opportunities.length,
    evaluateForOutbound,
  ]);

  // Fetch OSRM reference geometry for outbound & selected return load separately
  useEffect(() => {
    if (!currentRequest) {
      return;
    }
    if (!outboundRoutingResult) {
      const controller = new AbortController();
      void loadOutboundRoadGeometry(currentRequest, controller.signal);
      return () => controller.abort();
    }
    return undefined;
  }, [currentRequest, outboundRoutingResult, loadOutboundRoadGeometry]);

  const selectedReturnFreight = useMemo(
    () =>
      selectedReturnFreightId
        ? opportunities.find((f) => f.id === selectedReturnFreightId) ?? null
        : null,
    [opportunities, selectedReturnFreightId],
  );

  useEffect(() => {
    if (!selectedReturnFreight) {
      return;
    }
    const controller = new AbortController();
    void loadReturnRouteGeometry(selectedReturnFreight, controller.signal);
    return () => controller.abort();
  }, [selectedReturnFreight, loadReturnRouteGeometry]);

  const selectedVehicle = useMemo(
    () =>
      outboundStrategy
        ? fleetVehicles.find((v) => v.id === outboundStrategy.vehicleId) ?? null
        : null,
    [fleetVehicles, outboundStrategy],
  );

  const selectedDriver = useMemo(
    () => drivers.find((d) => d.driverId === selectedDriverId) ?? null,
    [drivers, selectedDriverId],
  );

  const compatibilityResults = useMemo(() => {
    if (!currentRequest || !outboundStrategy) {
      return [];
    }
    return opportunities.map((freight) =>
      evaluateReturnFreightCompatibility({
        freight,
        truckCapacityKg: outboundStrategy.vehicleCapacityKg,
        expectedOutboundOrigin: currentRequest.shipment.origin,
        estimatedOutboundArrivalIso: estimatedOutboundArrivalIso || null,
        driverAvailable:
          !selectedDriver ||
          selectedDriver.availabilityStatus === 'available' ||
          selectedDriver.availabilityStatus === 'standby',
      }),
    );
  }, [
    opportunities,
    currentRequest,
    outboundStrategy,
    estimatedOutboundArrivalIso,
    selectedDriver,
  ]);

  const filteredResults = useMemo(() => {
    return compatibilityResults.filter((r) => {
      if (filters.destination !== 'all' && r.freight.destination !== filters.destination) {
        return false;
      }
      if (
        filters.cargoCategory !== 'all' &&
        r.freight.cargoCategory !== filters.cargoCategory
      ) {
        return false;
      }
      if (
        filters.availabilityStatus !== 'all' &&
        r.freight.availabilityStatus !== filters.availabilityStatus
      ) {
        return false;
      }
      if (
        filters.maxWeightTonnes !== null &&
        r.freight.weightKg / 1000 > filters.maxWeightTonnes
      ) {
        return false;
      }
      if (filters.compatibleOnly && !r.isCompatible) {
        return false;
      }
      return true;
    });
  }, [compatibilityResults, filters]);

  const destinations = useMemo(
    () => Array.from(new Set(opportunities.map((o) => o.destination))).sort(),
    [opportunities],
  );
  const cargoCategories = useMemo(
    () => Array.from(new Set(opportunities.map((o) => o.cargoCategory))).sort(),
    [opportunities],
  );

  // Map GeoJSON payloads
  const freightGeoJson = useMemo<FreightFeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: filteredResults.map((r) => ({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [
            r.freight.originCoordinates.longitude,
            r.freight.originCoordinates.latitude,
          ],
        },
        properties: {
          id: r.freight.id,
          origin: r.freight.origin,
          destination: r.freight.destination,
          cargoCategory: r.freight.cargoCategory,
          weightKg: r.freight.weightKg,
          quotedRevenueInr: r.freight.quotedRevenueInr,
          availabilityStatus: r.isCompatible ? 'unconfirmed' : 'unavailable',
          verificationStatus: r.freight.verificationStatus,
          isSynthetic: true,
        },
      })),
    }),
    [filteredResults],
  );

  const destinationGeoJson = useMemo<DestinationFeatureCollection>(() => {
    if (!selectedReturnFreight) {
      return { type: 'FeatureCollection', features: [] };
    }
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'Point',
            coordinates: [
              selectedReturnFreight.destinationCoordinates.longitude,
              selectedReturnFreight.destinationCoordinates.latitude,
            ],
          },
          properties: {
            freightId: selectedReturnFreight.id,
            destination: selectedReturnFreight.destination,
            origin: selectedReturnFreight.origin,
            availabilityStatus: selectedReturnFreight.availabilityStatus,
          },
        },
      ],
    };
  }, [selectedReturnFreight]);

  const vehicleGeoJson = useMemo<VehicleFeatureCollection>(() => {
    if (!selectedVehicle) {
      return { type: 'FeatureCollection', features: [] };
    }
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'Point',
            coordinates: [
              selectedVehicle.coordinates.longitude,
              selectedVehicle.coordinates.latitude,
            ],
          },
          properties: {
            id: selectedVehicle.id,
            label: selectedVehicle.id,
            ownershipType: selectedVehicle.ownershipType,
            status: 'eligible',
            isSelected: true,
          },
        },
      ],
    };
  }, [selectedVehicle]);

  const routeGeoJson = useMemo<RouteFeatureCollection>(() => {
    const features: RouteFeatureCollection['features'] = [];
    const outboundLine = outboundRoutingResult?.routes[0];
    if (showOutboundRoute && outboundLine) {
      features.push({
        type: 'Feature',
        geometry: outboundLine.geometry,
        properties: {
          id: 'OUTBOUND-REF',
          label: 'Outbound reference route (OSRM)',
          routeKind: 'outbound',
          isRecommended: true,
          isSelected: true,
          strokeColor: '#0d9488',
          source: 'OSRM driving',
        },
      });
    }
    if (showReturnRoute && returnRouteGeometry?.status === 'available' && returnRouteGeometry.geometry) {
      features.push({
        type: 'Feature',
        geometry: returnRouteGeometry.geometry,
        properties: {
          id: 'RETURN-REF',
          label: 'Return reference route (OSRM)',
          routeKind: 'return',
          isRecommended: false,
          isSelected: false,
          strokeColor: '#8b5cf6',
          source: 'OSRM driving',
        },
      });
    }
    return { type: 'FeatureCollection', features };
  }, [showOutboundRoute, showReturnRoute, outboundRoutingResult, returnRouteGeometry]);

  const demandGeoJson = useMemo(
    () => demandToGeoJson(selectRegionalDemandRecords(freightOpportunities)),
    [freightOpportunities],
  );

  const focusTarget = useMemo<MapFocusTarget | null>(() => {
    const pts = [];
    if (currentRequest) {
      const o = toValidLngLat(currentRequest.shipment.originCoordinates);
      const d = toValidLngLat(currentRequest.shipment.destinationCoordinates);
      if (o) pts.push(o);
      if (d) pts.push(d);
    }
    if (selectedReturnFreight) {
      const r = toValidLngLat(selectedReturnFreight.originCoordinates);
      if (r) pts.push(r);
    }
    const bounds = computeBounds(pts);
    return bounds
      ? { kind: 'bounds', bounds, padding: 80, maxZoom: 11.8, requestId: 1 }
      : null;
  }, [currentRequest, selectedReturnFreight]);

  const risks = useMemo(() => {
    if (!roundTripSummary) {
      return [];
    }
    return buildReturnJourneyRisks({
      returnFreight: selectedReturnFreight,
      financials: roundTripSummary,
      driverAvailable:
        !selectedDriver ||
        selectedDriver.availabilityStatus === 'available' ||
        selectedDriver.availabilityStatus === 'standby',
      vehicleAvailable:
        !selectedVehicle || selectedVehicle.availabilityStatus === 'available',
    });
  }, [roundTripSummary, selectedReturnFreight, selectedDriver, selectedVehicle]);

  const selectedReturnCompat = useMemo(
    () =>
      selectedReturnFreightId
        ? compatibilityResults.find((r) => r.freight.id === selectedReturnFreightId) ?? null
        : null,
    [compatibilityResults, selectedReturnFreightId],
  );

  const isSelectedReturnCompatible =
    !selectedReturnFreight || (selectedReturnCompat?.isCompatible ?? false);

  const isSelectedDriverEligible =
    Boolean(selectedDriver) &&
    (selectedDriver!.availabilityStatus === 'available' ||
      selectedDriver!.availabilityStatus === 'standby') &&
    !isDriverAssigned(selectedDriver!.driverId);

  const handleEvaluateFreight = useCallback(
    (freightId: string) => {
      selectReturnFreight(freightId);
      if (currentResponse && outboundStrategy) {
        recordAuditEvent({
          eventType: 'return_evaluation',
          source: 'manual',
          dataMode: currentResponse.dataMode,
          simulationId: currentResponse.simulationId,
          summary: `Evaluated conditional return load ${freightId}`,
          details: [
            `Outbound strategy: ${outboundStrategy.strategyId}`,
            `Probability source: ${assessment?.probabilitySource ?? 'pending'}`,
            'Booking status remains unconfirmed.',
          ],
        });
      }
    },
    [selectReturnFreight, currentResponse, outboundStrategy, assessment, recordAuditEvent],
  );

  const handleConfirmAssignment = useCallback(async () => {
    if (
      !currentRequest ||
      !currentResponse ||
      !outboundStrategy ||
      !roundTripSummary ||
      !selectedDriver
    ) {
      return;
    }

    const res = await confirmAssignment({
      shipmentId: currentRequest.shipment.shipmentId,
      simulationId: currentResponse.simulationId,
      strategyId: outboundStrategy.strategyId,
      vehicleId: outboundStrategy.vehicleId,
      driverId: selectedDriver.driverId,
      vehicleAvailable:
        (!selectedVehicle || selectedVehicle.availabilityStatus === 'available') &&
        !isVehicleAssigned(outboundStrategy.vehicleId),
      driverAvailable:
        (selectedDriver.availabilityStatus === 'available' ||
          selectedDriver.availabilityStatus === 'standby') &&
        !isDriverAssigned(selectedDriver.driverId),
      cargoFitsVehicle:
        currentRequest.shipment.confirmedCargoKg <= outboundStrategy.vehicleCapacityKg,
      isSimulationCurrent: !isOutboundOutdated,
      isOutboundFeasible: outboundStrategy.feasibilityStatus === 'feasible',
      ownerApproved: true,
      returnFreightId: selectedReturnFreight?.id ?? null,
      returnBookingStatus: selectedReturnFreight ? 'unconfirmed' : 'not_selected',
      plannedDepartureIso,
      estimatedOutboundArrivalIso,
      estimatedReturnPickupIso: selectedReturnFreight?.pickupWindowStartIso ?? null,
      estimatedReturnArrivalIso: selectedReturnFreight?.deliveryDeadlineIso ?? null,
      financialSnapshot: roundTripSummary,
      assumptions: roundTripSummary.disclosures,
      warnings: risks.map((r) => r.explanation),
    });

    if (res.assignment) {
      setAssignmentErrors([]);
      setShowReviewModal(false);
    } else {
      setAssignmentErrors(res.errors);
    }
  }, [
    currentRequest,
    currentResponse,
    outboundStrategy,
    roundTripSummary,
    selectedDriver,
    selectedVehicle,
    isVehicleAssigned,
    isDriverAssigned,
    isOutboundOutdated,
    selectedReturnFreight,
    plannedDepartureIso,
    estimatedOutboundArrivalIso,
    risks,
    confirmAssignment,
  ]);

  if (!currentRequest || !currentResponse || !outboundStrategy) {
    return (
      <Card className="p-8">
        <EmptyState
          icon={Repeat2}
          title="No outbound simulation available"
          description="Run an outbound transportation simulation first to evaluate return freight opportunities and round-trip contribution."
        />
        <div className="mt-4 flex justify-center">
          <Link to="/simulation">
            <Button variant="primary" size="sm">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Simulation
            </Button>
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-3.5">
      <WorkflowPipelineBanner activeStep="simulate" />

      {/* Header */}
      <Card className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
              Return Journey Intelligence
            </h2>
            <Badge variant="brand" className="font-mono text-[10px]">
              {currentRequest.shipment.shipmentId}
            </Badge>
            <Badge variant="positive">
              {outboundStrategy.label.split(' — ')[0]} · {outboundStrategy.vehicleId}
            </Badge>
            <Badge variant={currentResponse.dataMode === 'api' ? 'positive' : 'warning'}>
              {currentResponse.dataMode === 'api' ? 'API Mode' : 'Demo Mode'}
            </Badge>
          </div>
          <p className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
              {currentRequest.shipment.origin}
              <ArrowRight className="h-3 w-3 text-[var(--text-subtle)]" aria-hidden="true" />
              {currentRequest.shipment.destination}
              <ArrowRight className="h-3 w-3 text-[var(--text-subtle)]" aria-hidden="true" />
              {selectedReturnFreight?.destination ?? currentRequest.shipment.origin}
            </span>
            <span>· Outbound cost: ₹{outboundStrategy.modeledExpenditureInr.toLocaleString('en-IN')}</span>
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={() => navigate('/simulation')}>
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Outbound Simulation
        </Button>
      </Card>

      {/* Spot vehicle unresolved notice */}
      {roundTripSummary?.status === 'spot_unresolved' ? (
        <Card className="border-[var(--color-orange-200)] bg-[var(--color-orange-50)] px-4 py-3 text-xs text-[var(--color-orange-700)]">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Spot vehicle return quotation required</p>
              <p className="mt-0.5 text-[var(--text-secondary)]">
                {roundTripSummary.statusMessage}
              </p>
            </div>
          </div>
        </Card>
      ) : null}

      {/* KPI Row */}
      {roundTripSummary ? (
        <RoundTripFinancialOverview
          summary={roundTripSummary}
          truckCapacityKg={outboundStrategy.vehicleCapacityKg}
        />
      ) : null}

      {/* Central workspace: ~65% Map / ~35% Return Freight Panel */}
      <div className="grid grid-cols-1 gap-3.5 xl:h-[520px] xl:grid-cols-[minmax(0,1fr)_390px]">
        <div className="flex h-[460px] flex-col gap-2 xl:h-full">
          <MapView
            initialCenter={DEFAULT_OVERVIEW_CENTER}
            initialZoom={DEFAULT_OVERVIEW_ZOOM}
            freightGeoJson={freightGeoJson}
            selectedDestinationGeoJson={destinationGeoJson}
            selectedFreightId={selectedReturnFreightId}
            vehicleGeoJson={vehicleGeoJson}
            routeGeoJson={routeGeoJson}
            demandGeoJson={demandGeoJson}
            layerVisibility={layerVisibility}
            focusTarget={focusTarget}
            onSelectFreight={(id) => {
              if (id) selectReturnFreight(id);
            }}
            onToggleLayer={(key) =>
              setLayerVisibility((prev) => ({ ...prev, [key]: !prev[key] }))
            }
            className="flex-1"
          />

          <Card className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showOutboundRoute}
                  onChange={(e) => setShowOutboundRoute(e.target.checked)}
                />
                <span className="h-1 w-3 rounded bg-[#0f6b6b]" />
                Outbound route
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showReturnRoute}
                  onChange={(e) => setShowReturnRoute(e.target.checked)}
                />
                <span className="h-0.5 w-3 border-t-2 border-dashed border-[#d97706]" />
                Return route
              </label>
            </div>
            <Badge variant="warning" className="text-[10px]">
              OSRM driving geometry · Financial metrics use synthetic fixtures
            </Badge>
          </Card>
        </div>

        <ReturnFreightPanel
          results={filteredResults}
          totalCount={compatibilityResults.length}
          selectedFreightId={selectedReturnFreightId}
          filters={filters}
          destinations={destinations}
          cargoCategories={cargoCategories}
          onSelect={(id) => selectReturnFreight(id)}
          onEvaluate={handleEvaluateFreight}
          onEvaluateEmptyReturn={() => selectReturnFreight(null)}
          onUpdateFilters={updateFilters}
          onResetFilters={resetFilters}
        />
      </div>

      {/* Lower Financial, Probability, Sensitivity & Risk Workspace */}
      {roundTripSummary ? (
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
            <ReturnProbabilityPanel
              assessment={assessment}
              financials={roundTripSummary}
            />
            <ProbabilitySensitivity
              currentProbability={
                whatIfProbabilityOverride ?? assessment?.matchRateProbability ?? null
              }
              isOverrideActive={whatIfProbabilityOverride !== null}
              summary={roundTripSummary}
              onChangeProbability={setWhatIfProbabilityOverride}
              onResetBaseline={() => setWhatIfProbabilityOverride(null)}
            />
          </div>

          <ReturnScenarioComparison
            summary={roundTripSummary}
            previousSummary={previousRoundTripSummary}
          />

          <ReturnLoadAssessment risks={risks} />

          {/* Assignment confirmation or Truck & Driver selector */}
          {latestAssignment &&
          latestAssignment.simulationId === currentResponse.simulationId &&
          latestAssignment.strategyId === outboundStrategy.strategyId ? (
            <AssignmentConfirmation
              assignment={latestAssignment}
              onCancelAssignment={cancelAssignment}
            />
          ) : (
            <TruckDriverAssignment
              vehicle={selectedVehicle}
              drivers={drivers}
              selectedDriverId={selectedDriverId}
              outboundCargoKg={currentRequest.shipment.confirmedCargoKg}
              returnCargoKg={selectedReturnFreight?.weightKg ?? 0}
              plannedDepartureIso={plannedDepartureIso}
              estimatedOutboundArrivalIso={estimatedOutboundArrivalIso}
              estimatedReturnPickupIso={selectedReturnFreight?.pickupWindowStartIso ?? null}
              estimatedReturnArrivalIso={selectedReturnFreight?.deliveryDeadlineIso ?? null}
              isVehicleAlreadyAssigned={isVehicleAssigned(outboundStrategy.vehicleId)}
              canOpenReview={
                Boolean(selectedDriverId) &&
                isSelectedDriverEligible &&
                isSelectedReturnCompatible &&
                !isOutboundOutdated &&
                outboundStrategy.feasibilityStatus === 'feasible' &&
                !isVehicleAssigned(outboundStrategy.vehicleId)
              }
              blockedReason={
                isOutboundOutdated
                  ? 'Outbound simulation is outdated. Recalculate before assigning.'
                  : !selectedDriverId
                    ? 'Select an eligible driver reference to continue.'
                    : !isSelectedDriverEligible
                      ? `Selected driver ${selectedDriverId} is unavailable or already assigned.`
                      : !isSelectedReturnCompatible
                        ? `Selected return freight ${selectedReturnFreightId} is incompatible. Choose a compatible return load or evaluate empty return.`
                        : isVehicleAssigned(outboundStrategy.vehicleId)
                          ? `Vehicle ${outboundStrategy.vehicleId} already has an active demo assignment.`
                          : null
              }
              onSelectDriver={setSelectedDriverId}
              onReviewAndAssign={() => {
                setAssignmentErrors([]);
                setShowReviewModal(true);
              }}
            />
          )}
        </div>
      ) : null}

      {showReviewModal && roundTripSummary && selectedDriverId ? (
        <AssignmentReviewModal
          shipmentId={currentRequest.shipment.shipmentId}
          strategyLabel={outboundStrategy.label}
          vehicleId={outboundStrategy.vehicleId}
          driverId={selectedDriverId}
          outboundCargoKg={currentRequest.shipment.confirmedCargoKg}
          outboundSummaryText={`${currentRequest.shipment.origin} → ${currentRequest.shipment.destination} (${outboundStrategy.travelDurationMinutes} min)`}
          returnFreightId={selectedReturnFreight?.id ?? null}
          summary={roundTripSummary}
          validationErrors={assignmentErrors}
          isSubmitting={dispatchStatus === 'submitting'}
          onCancel={() => setShowReviewModal(false)}
          onEditPlan={() => {
            setShowReviewModal(false);
            navigate('/fleet-planning');
          }}
          onConfirm={() => void handleConfirmAssignment()}
        />
      ) : null}
    </div>
  );
}
