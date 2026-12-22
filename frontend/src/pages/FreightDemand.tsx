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
 * Dedicated Freight Demand exploration page with full-width map-first workspace
 * and Floating Freight Explorer (filters expanded by default).
 */
export function FreightDemand() {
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

  const rightInsetPx = isExplorerOpen && explorerWidthPx > 0 ? explorerWidthPx + 28 : 16;

  return (
    <div className="flex flex-col gap-3.5">
      <WorkflowPipelineBanner activeStep="demand" />

      <FreightKpiStrip
        summary={kpiSummary}
        filteredSummary={filteredKpiSummary}
        filtersActive={filtersActive}
        isLoading={status === 'loading'}
        hasError={status === 'error'}
      />

      <RegionalDemandSummary
        records={regionalDemandRecords}
        onSelectRegion={setSelectedRegion}
      />

      <div className="relative h-[700px] w-full">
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
          onSelectFreight={(id) => selectFreight(id, false)}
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
          defaultFiltersOpen
          onSetOpen={setExplorerOpen}
          onSelectFreight={(id) => selectFreight(id, true)}
          onUpdateFilters={updateFilters}
          onResetFilters={resetFilters}
          onRetryLoad={() => void loadFreightOpportunities()}
          onPlanShipment={handlePlanShipment}
          onMeasuredWidthChange={setExplorerWidthPx}
        />
      </div>
    </div>
  );
}
