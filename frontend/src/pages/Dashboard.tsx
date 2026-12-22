import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  DEFAULT_OVERVIEW_CENTER,
  DEFAULT_OVERVIEW_ZOOM,
  MapView,
  REGION_DEFINITIONS,
} from '@/components/map';
import {
  FreightDemandPanel,
  FreightKpiStrip,
  RegionalDemandSummary,
  useFreightData,
} from '@/features/freight-demand';
import { formatPickupWindow } from '@/utils';
import type { FreightOpportunity } from '@/types';

/**
 * Map-first Overview / Dashboard control center:
 * - Compact 4-card KPI strip dynamically derived from the freight dataset
 * - Main workspace: ~72% interactive MapLibre GL JS map, ~28% freight explorer & details
 * - Compact regional demand summary strip below (synthetic placeholder disclaimer visible)
 */
export function Dashboard() {
  const navigate = useNavigate();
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

      {/* Primary map-first workspace (~70% map / ~30% freight explorer) */}
      <div className="grid grid-cols-1 gap-3.5 xl:h-[calc(100vh-248px)] xl:min-h-[500px] xl:grid-cols-[minmax(0,7fr)_minmax(340px,3fr)]">
        <MapView
          initialCenter={DEFAULT_OVERVIEW_CENTER}
          initialZoom={DEFAULT_OVERVIEW_ZOOM}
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
          className="h-[460px] xl:h-full"
        />

        <FreightDemandPanel
          opportunities={filteredOpportunities}
          totalCount={opportunities.length}
          selectedFreight={selectedFreight}
          selectedShipmentForPlanningId={selectedShipmentForPlanning?.id ?? null}
          filters={filters}
          filtersActive={filtersActive}
          cargoCategories={cargoCategories}
          status={status}
          error={error}
          dataMode={dataMode}
          dataSourceLabel={dataSourceLabel}
          onSelectFreight={handleSelectFreightFromList}
          onUpdateFilters={updateFilters}
          onResetFilters={resetFilters}
          onRetryLoad={() => void loadFreightOpportunities()}
          onPlanShipment={handlePlanShipment}
          className="max-h-[560px] xl:h-full xl:max-h-none"
        />
      </div>

      {/* Regional demand overview (synthetic forecast vs confirmed cargo kept separate) */}
      <RegionalDemandSummary
        records={regionalDemandRecords}
        onSelectRegion={setSelectedRegion}
      />
    </div>
  );
}
