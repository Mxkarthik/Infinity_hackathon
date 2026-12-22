import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapView } from '@/components/map';
import type { RouteFeatureCollection } from '@/components/map/map.types';
import {
  PAN_INDIA_CENTER,
  PAN_INDIA_REGION_BY_ID,
  PAN_INDIA_REGION_DEFINITIONS,
  PAN_INDIA_ZOOM,
} from '@/components/map/panIndiaRegions';
import {
  createEmptyRouteGeoJson,
  freightToGeoJson,
  selectedDestinationToGeoJson,
} from '@/components/map/utils/geojson';
import {
  fetchMarketPricingEstimate,
  inferVehicleClassFromLabel,
  type MarketPricingEstimate,
  type MarketPricingRoute,
  type VehicleClassId,
} from '@/services/api/pricing.api';
import { PAN_INDIA_SIMULATED_FREIGHTS } from '@/services/mocks/panIndiaFreight.mock';
import { selectFilteredFreightOpportunities } from '@/stores';
import { WorkflowPipelineBanner } from '@/components/ui';
import {
  FloatingFreightExplorer,
  FreightKpiStrip,
  RegionalDemandSummary,
  useFreightData,
} from '@/features/freight-demand';
import { formatPickupWindow } from '@/utils';
import type { FreightOpportunity } from '@/types';

/**
 * Map-first Overview / Logistics Control Tower:
 * - Full-width interactive MapLibre GL JS workspace
 * - Repositioned upper-left map controls (region, layers, light/dark, nav stack)
 * - Floating opaque-white Freight Explorer anchored upper-right (collapses to pill; bottom sheet on mobile)
 * - Panel-aware camera padding & popup offset keeping selected markers unobstructed
 */
export function Dashboard() {
  const navigate = useNavigate();
  const [explorerWidthPx, setExplorerWidthPx] = useState(0);
  const [selectedNationalFreightId, setSelectedNationalFreightId] = useState<string | null>(
    null,
  );
  const [overrideDestination, setOverrideDestination] = useState<string | null>(null);
  const [overrideVehicleClassId, setOverrideVehicleClassId] = useState<VehicleClassId | null>(
    null,
  );
  const [pricingRetryNonce, setPricingRetryNonce] = useState(0);
  const [marketPricingState, setMarketPricingState] = useState<{
    status: 'idle' | 'loading' | 'ready' | 'unavailable';
    route: MarketPricingRoute | null;
    estimate: MarketPricingEstimate | null;
    errorMessage: string | null;
  }>({
    status: 'idle',
    route: null,
    estimate: null,
    errorMessage: null,
  });

  const availableDestinationCities = useMemo(
    () =>
      PAN_INDIA_REGION_DEFINITIONS.filter(
        (r) => r.id !== 'all' && !String(r.id).endsWith('-india'),
      ).map((r) => r.label),
    [],
  );

  const {
    opportunities,
    filteredOpportunities,
    selectedFreight,
    selectedFreightId,
    selectedShipmentForPlanning,
    selectedRegion,
    filters,
    filtersActive,
    cargoCategories,
    layerVisibility,
    status,
    error,
    dataMode,
    dataSourceLabel,
    kpiSummary,
    filteredKpiSummary,
    regionalDemandRecords,
    demandGeoJson,
    selectedDestinationGeoJson,
    focusTarget,
    isExplorerOpen,
    setExplorerOpen,
    loadFreightOpportunities,
    selectFreight,
    setSelectedRegion,
    requestResetViewport,
    updateFilters,
    resetFilters,
    toggleLayerVisibility,
    saveShipmentForPlanning,
  } = useFreightData('india');

  // Filter nationwide simulated freight markers without affecting pilot KPI totals
  const filteredNationalFreights = useMemo(
    () => selectFilteredFreightOpportunities(PAN_INDIA_SIMULATED_FREIGHTS, filters),
    [filters],
  );

  const overviewFreightGeoJson = useMemo(
    () => freightToGeoJson([...filteredOpportunities, ...filteredNationalFreights]),
    [filteredOpportunities, filteredNationalFreights],
  );

  const selectedNationalFreight = useMemo(
    () =>
      selectedNationalFreightId
        ? PAN_INDIA_SIMULATED_FREIGHTS.find((item) => item.id === selectedNationalFreightId) ?? null
        : null,
    [selectedNationalFreightId],
  );

  const activeMapFreight = selectedNationalFreight ?? selectedFreight;
  const activeMapFreightId = selectedNationalFreight?.id ?? selectedFreightId;
  const activeDestinationCity = overrideDestination ?? activeMapFreight?.destination ?? '';
  const activeVehicleClassId: VehicleClassId =
    overrideVehicleClassId ??
    inferVehicleClassFromLabel(activeMapFreight?.requiredVehicleType);

  // Reset overrides when the selected freight marker changes
  useEffect(() => {
    setOverrideDestination(null);
    setOverrideVehicleClassId(null);
  }, [activeMapFreightId]);

  // Fetch source-backed road route & market-linked pricing from backend whenever active marker/destination/truck changes
  useEffect(() => {
    if (!activeMapFreight || !activeDestinationCity || activeDestinationCity === activeMapFreight.origin) {
      setMarketPricingState({
        status: 'idle',
        route: null,
        estimate: null,
        errorMessage: null,
      });
      return;
    }

    const destRegion = PAN_INDIA_REGION_BY_ID[activeDestinationCity];
    const destinationCoords =
      overrideDestination && destRegion
        ? { longitude: destRegion.center[0], latitude: destRegion.center[1] }
        : activeMapFreight.destinationCoordinates;

    const controller = new AbortController();
    setMarketPricingState((prev) => ({
      status: 'loading',
      route: prev.route,
      estimate: null,
      errorMessage: null,
    }));

    void fetchMarketPricingEstimate(
      {
        origin: activeMapFreight.origin,
        destination: activeDestinationCity,
        originCoords: activeMapFreight.originCoordinates,
        destinationCoords,
        vehicleClassId: activeVehicleClassId,
        cargoWeightKg: activeMapFreight.weightKg,
        gstMode: 'rcm_5',
      },
      controller.signal,
    ).then((result) => {
      if (controller.signal.aborted) return;
      if (result.status === 'ready') {
        setMarketPricingState({
          status: 'ready',
          route: result.route,
          estimate: result.pricing,
          errorMessage: null,
        });
      } else {
        setMarketPricingState({
          status: 'unavailable',
          route: null,
          estimate: null,
          errorMessage: result.message,
        });
      }
    });

    return () => controller.abort();
  }, [
    activeMapFreight,
    activeDestinationCity,
    activeVehicleClassId,
    overrideDestination,
    pricingRetryNonce,
  ]);

  const overviewRouteGeoJson = useMemo<RouteFeatureCollection>(() => {
    if (marketPricingState.status !== 'ready' || !marketPricingState.route || !activeMapFreight) {
      return createEmptyRouteGeoJson();
    }
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: marketPricingState.route.geometry,
          properties: {
            id: `overview-${activeMapFreight.id}`,
            label: `${activeMapFreight.origin} → ${activeDestinationCity} (${marketPricingState.route.distanceKm} km)`,
            isRecommended: true,
            isSelected: true,
            routeKind: 'outbound' as const,
            source: 'OSRM Road Route',
          },
        },
      ],
    };
  }, [marketPricingState, activeMapFreight, activeDestinationCity]);

  const activeDestinationGeoJson = useMemo(() => {
    if (!activeMapFreight) {
      return selectedDestinationGeoJson;
    }
    if (overrideDestination) {
      const destRegion = PAN_INDIA_REGION_BY_ID[overrideDestination];
      if (destRegion) {
        return selectedDestinationToGeoJson({
          ...activeMapFreight,
          destination: overrideDestination,
          destinationCoordinates: {
            longitude: destRegion.center[0],
            latitude: destRegion.center[1],
          },
        });
      }
    }
    return selectedNationalFreight
      ? selectedDestinationToGeoJson(selectedNationalFreight)
      : selectedDestinationGeoJson;
  }, [
    activeMapFreight,
    overrideDestination,
    selectedNationalFreight,
    selectedDestinationGeoJson,
  ]);

  const handlePlanShipment = useCallback(
    (freight: FreightOpportunity) => {
      saveShipmentForPlanning(freight);
      navigate('/fleet-planning');
    },
    [saveShipmentForPlanning, navigate],
  );

  const handleSelectFreightFromMap = useCallback(
    (freightId: string | null) => {
      if (
        freightId &&
        PAN_INDIA_SIMULATED_FREIGHTS.some((item) => item.id === freightId)
      ) {
        setSelectedNationalFreightId(freightId);
        selectFreight(null, false);
        return;
      }
      setSelectedNationalFreightId(null);
      selectFreight(freightId, false);
    },
    [selectFreight],
  );

  const handleSelectFreightFromList = useCallback(
    (freightId: string | null) => {
      setSelectedNationalFreightId(null);
      selectFreight(freightId, true);
    },
    [selectFreight],
  );

  const rightInsetPx = isExplorerOpen && explorerWidthPx > 0 ? explorerWidthPx + 28 : 16;

  return (
    <div className="flex flex-col gap-3.5">
      {/* Compact KPI summary strip */}
      <FreightKpiStrip
        summary={kpiSummary}
        filteredSummary={filteredKpiSummary}
        filtersActive={filtersActive}
        isLoading={status === 'loading'}
        hasError={status === 'error'}
      />

      {/* Full-width Map-First Workspace with Floating Freight Explorer + Bottom-Right Control Dock */}
      <div className="relative h-[580px] w-full md:h-[calc(100vh-238px)] md:min-h-[500px] md:max-h-[760px]">
        <MapView
          initialCenter={PAN_INDIA_CENTER}
          initialZoom={PAN_INDIA_ZOOM}
          cameraPadding={
            isExplorerOpen && explorerWidthPx > 0
              ? { top: 44, right: rightInsetPx, bottom: 96, left: 48 }
              : { top: 44, right: 24, bottom: 96, left: 48 }
          }
          rightOverlayOffsetPx={rightInsetPx}
          rightDockOffsetPx={rightInsetPx}
          freightMarkerVariant="truck3d"
          searchableRegions
          freightGeoJson={overviewFreightGeoJson}
          demandGeoJson={demandGeoJson}
          routeGeoJson={overviewRouteGeoJson}
          selectedDestinationGeoJson={activeDestinationGeoJson}
          selectedFreightId={activeMapFreightId}
          selectedFreightDetails={
            activeMapFreight
              ? {
                  id: activeMapFreight.id,
                  origin: activeMapFreight.origin,
                  destination: activeDestinationCity,
                  cargoCategory: activeMapFreight.cargoCategory,
                  weightKg: activeMapFreight.weightKg,
                  quotedRevenueInr:
                    marketPricingState.estimate?.oneWay.totalMarketPriceInr ??
                    activeMapFreight.quotedRevenueInr,
                  availabilityStatus: activeMapFreight.availabilityStatus,
                  pickupWindowLabel: formatPickupWindow(
                    activeMapFreight.pickupWindowStart,
                    activeMapFreight.pickupWindowEnd,
                  ),
                  dataSourceLabel:
                    marketPricingState.estimate?.pricingSourceLabel ??
                    activeMapFreight.dataSource,
                  verificationStatus: 'Unverified live booking',
                  isSynthetic: activeMapFreight.isSynthetic,
                  marketPricing: {
                    status: marketPricingState.status,
                    estimate: marketPricingState.estimate,
                    errorMessage: marketPricingState.errorMessage,
                    selectedDestination: activeDestinationCity,
                    selectedVehicleClassId: activeVehicleClassId,
                    availableDestinations: availableDestinationCities,
                    onChangeDestination: setOverrideDestination,
                    onChangeVehicleClass: setOverrideVehicleClassId,
                    onRetry: () => setPricingRetryNonce((n) => n + 1),
                  },
                }
              : null
          }
          onPlanSelectedFreight={(id) => {
            const target =
              opportunities.find((f) => f.id === id) ??
              PAN_INDIA_SIMULATED_FREIGHTS.find((f) => f.id === id);
            if (target) {
              handlePlanShipment(target);
            }
          }}
          layerVisibility={layerVisibility}
          focusTarget={focusTarget}
          regions={PAN_INDIA_REGION_DEFINITIONS}
          selectedRegion={selectedRegion}
          onSelectFreight={handleSelectFreightFromMap}
          onRegionChange={setSelectedRegion}
          onToggleLayer={toggleLayerVisibility}
          onResetViewport={requestResetViewport}
          className="h-full min-h-0"
        />

        <FloatingFreightExplorer
          allOpportunities={opportunities}
          opportunities={filteredOpportunities}
          selectedFreight={selectedFreight}
          selectedShipmentForPlanningId={selectedShipmentForPlanning?.id ?? null}
          filters={filters}
          filtersActive={filtersActive}
          cargoCategories={cargoCategories}
          status={status}
          error={error}
          dataMode={dataMode}
          dataSourceLabel={dataSourceLabel}
          isOpen={isExplorerOpen}
          onSetOpen={setExplorerOpen}
          onSelectFreight={handleSelectFreightFromList}
          onUpdateFilters={updateFilters}
          onResetFilters={resetFilters}
          onRetryLoad={() => void loadFreightOpportunities()}
          onPlanShipment={handlePlanShipment}
          onMeasuredWidthChange={setExplorerWidthPx}
        />
      </div>

      {/* Transportation workflow below the map (matching reference hierarchy) */}
      <WorkflowPipelineBanner activeStep="demand" />

      {/* Regional demand overview (synthetic forecast vs confirmed cargo kept separate) */}
      <RegionalDemandSummary
        records={regionalDemandRecords}
        onSelectRegion={setSelectedRegion}
      />
    </div>
  );
}
