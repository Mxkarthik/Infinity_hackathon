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
 * Dedicated Freight Demand exploration page with filters expanded by default.
 */
export function FreightDemand() {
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

  return (
    <div className="flex flex-col gap-3.5">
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

      <div className="grid grid-cols-1 gap-3.5 xl:h-[600px] xl:grid-cols-[minmax(0,1fr)_380px]">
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
          onSelectFreight={(id) => selectFreight(id, false)}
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
          onSelectFreight={(id) => selectFreight(id, true)}
          onUpdateFilters={updateFilters}
          onResetFilters={resetFilters}
          onRetryLoad={() => void loadFreightOpportunities()}
          onPlanShipment={handlePlanShipment}
          defaultFiltersOpen
          className="max-h-[640px] xl:h-full xl:max-h-none"
        />
      </div>
    </div>
  );
}
