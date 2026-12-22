import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  DEFAULT_OVERVIEW_CENTER,
  DEFAULT_OVERVIEW_ZOOM,
  MapView,
  REGION_DEFINITIONS,
} from '@/components/map';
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
    freightGeoJson,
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
  } = useFreightData();

  const handlePlanShipment = useCallback(
    (freight: FreightOpportunity) => {
      saveShipmentForPlanning(freight);
      navigate('/fleet-planning');
    },
    [saveShipmentForPlanning, navigate],
  );

  const handleSelectFreightFromMap = useCallback(
    (freightId: string | null) => {
      selectFreight(freightId, false);
    },
    [selectFreight],
  );

  const handleSelectFreightFromList = useCallback(
    (freightId: string | null) => {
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
          initialCenter={DEFAULT_OVERVIEW_CENTER}
          initialZoom={DEFAULT_OVERVIEW_ZOOM}
          cameraPadding={
            isExplorerOpen && explorerWidthPx > 0
              ? { top: 44, right: rightInsetPx, bottom: 96, left: 48 }
              : { top: 44, right: 24, bottom: 96, left: 48 }
          }
          rightOverlayOffsetPx={rightInsetPx}
          rightDockOffsetPx={rightInsetPx}
          freightGeoJson={freightGeoJson}
          demandGeoJson={demandGeoJson}
          selectedDestinationGeoJson={selectedDestinationGeoJson}
          selectedFreightId={selectedFreightId}
          selectedFreightDetails={
            selectedFreight
              ? {
                  id: selectedFreight.id,
                  origin: selectedFreight.origin,
                  destination: selectedFreight.destination,
                  cargoCategory: selectedFreight.cargoCategory,
                  weightKg: selectedFreight.weightKg,
                  quotedRevenueInr: selectedFreight.quotedRevenueInr,
                  availabilityStatus: selectedFreight.availabilityStatus,
                  pickupWindowLabel: formatPickupWindow(
                    selectedFreight.pickupWindowStart,
                    selectedFreight.pickupWindowEnd,
                  ),
                  dataSourceLabel: selectedFreight.dataSource,
                  isSynthetic: selectedFreight.isSynthetic,
                }
              : null
          }
          onPlanSelectedFreight={(id) => {
            const target = opportunities.find((f) => f.id === id);
            if (target) {
              handlePlanShipment(target);
            }
          }}
          layerVisibility={layerVisibility}
          focusTarget={focusTarget}
          regions={REGION_DEFINITIONS}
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
