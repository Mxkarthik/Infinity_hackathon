import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, PanelRightOpen, Radio, Sparkles } from 'lucide-react';
import {
  DEFAULT_OVERVIEW_CENTER,
  DEFAULT_OVERVIEW_ZOOM,
  MapView,
  REGION_DEFINITIONS,
} from '@/components/map';
import {
  PAN_INDIA_CENTER,
  PAN_INDIA_REGION_DEFINITIONS,
  PAN_INDIA_ZOOM,
} from '@/components/map/panIndiaRegions';
import type { MapRegionId } from '@/components/map/map.types';
import {
  FloatingFreightExplorer,
  FreightKpiStrip,
  RegionalDemandSummary,
  useFreightData,
} from '@/features/freight-demand';
import { VerifiedDemandPopup } from '@/features/freight-demand/components/VerifiedDemandPopup';
import {
  buildNationwideMacroSummaries,
  buildNationwideSimulationSummaries,
  nationwideDemandToGeoJson,
  type DemandMapMode,
} from '@/features/freight-demand/demandNationwide';
import {
  buildVerifiedDemandPipeline,
  verifiedDemandToGeoJson,
} from '@/features/freight-demand/demandPipeline';
import { formatPickupWindow } from '@/utils';
import type { FreightOpportunity } from '@/types';

/**
 * Dedicated Freight Demand exploration page with full-width map-first workspace
 * and Floating Freight Explorer (filters expanded by default).
 */
export function FreightDemand() {
  const navigate = useNavigate();
  const [explorerWidthPx, setExplorerWidthPx] = useState(0);
  const [isRegionalPanelOpen, setIsRegionalPanelOpen] = useState(true);
  const [demandMapMode, setDemandMapMode] = useState<DemandMapMode>('simulation');
  const [demandPopupDismissedRegion, setDemandPopupDismissedRegion] = useState<string | null>(
    null,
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
    freightGeoJson,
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
  } = useFreightData(demandMapMode === 'simulation' ? 'india' : 'pilot');

  const demandAudit = useMemo(
    () => buildVerifiedDemandPipeline(filteredOpportunities),
    [filteredOpportunities],
  );

  const verifiedDemandGeoJson = useMemo(
    () => verifiedDemandToGeoJson(demandAudit.regions),
    [demandAudit.regions],
  );

  const nationwideGeoJson = useMemo(() => nationwideDemandToGeoJson(), []);
  const nationwideCitySummaries = useMemo(() => buildNationwideSimulationSummaries(), []);
  const nationwideMacroSummaries = useMemo(() => buildNationwideMacroSummaries(), []);

  const activeDemandGeoJson =
    demandMapMode === 'simulation' ? nationwideGeoJson : verifiedDemandGeoJson;

  const activeDemandPopupRegion = useMemo(() => {
    if (selectedFreight || selectedRegion === 'all') return null;
    if (demandPopupDismissedRegion === selectedRegion) return null;
    if (demandMapMode === 'simulation') {
      return (
        nationwideCitySummaries.find((r) => r.regionName === selectedRegion) ??
        nationwideMacroSummaries.find((r) => r.regionName === selectedRegion) ??
        null
      );
    }
    return (
      demandAudit.regions.find(
        (r) => r.regionName === selectedRegion && r.eligibleActiveTonnes > 0,
      ) ?? null
    );
  }, [
    selectedFreight,
    selectedRegion,
    demandPopupDismissedRegion,
    demandMapMode,
    nationwideCitySummaries,
    nationwideMacroSummaries,
    demandAudit.regions,
  ]);

  const handlePlanShipment = useCallback(
    (freight: FreightOpportunity) => {
      saveShipmentForPlanning(freight);
      navigate('/fleet-planning');
    },
    [saveShipmentForPlanning, navigate],
  );

  const handleSelectDemandRegion = useCallback(
    (region: string) => {
      setDemandPopupDismissedRegion(null);
      selectFreight(null, false);
      setSelectedRegion(region as MapRegionId);
    },
    [selectFreight, setSelectedRegion],
  );

  const rightInsetPx = isExplorerOpen && explorerWidthPx > 0 ? explorerWidthPx + 28 : 16;

  return (
    <div className="flex flex-col gap-3.5">
      <FreightKpiStrip
        summary={kpiSummary}
        filteredSummary={filteredKpiSummary}
        filtersActive={filtersActive}
        isLoading={status === 'loading'}
        hasError={status === 'error'}
      />

      {/* Responsive 75:25 Map-First Bento Workspace */}
      <div
        className={
          isRegionalPanelOpen
            ? 'grid grid-cols-1 gap-4 transition-[grid-template-columns] duration-250 lg:grid-cols-[minmax(0,1fr)_348px]'
            : 'grid grid-cols-1 gap-4'
        }
      >
        <div className="relative h-[560px] w-full overflow-hidden rounded-[22px] lg:h-[calc(100vh-250px)] lg:min-h-[580px] lg:max-h-[650px]">
          <MapView
            initialCenter={demandMapMode === 'simulation' ? PAN_INDIA_CENTER : DEFAULT_OVERVIEW_CENTER}
            initialZoom={demandMapMode === 'simulation' ? PAN_INDIA_ZOOM : DEFAULT_OVERVIEW_ZOOM}
            cameraPadding={
              isExplorerOpen && explorerWidthPx > 0
                ? { top: 44, right: rightInsetPx, bottom: 96, left: 48 }
                : { top: 44, right: 24, bottom: 96, left: 48 }
            }
            rightOverlayOffsetPx={rightInsetPx}
            rightDockOffsetPx={rightInsetPx}
            freightGeoJson={freightGeoJson}
            demandGeoJson={activeDemandGeoJson}
            demandVariant={demandMapMode === 'simulation' ? 'nationwide' : 'verified'}
            searchableRegions={demandMapMode === 'simulation'}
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
            regions={demandMapMode === 'simulation' ? PAN_INDIA_REGION_DEFINITIONS : REGION_DEFINITIONS}
            selectedRegion={selectedRegion}
            onSelectFreight={(id) => selectFreight(id, false)}
            onSelectDemandRegion={handleSelectDemandRegion}
            onRegionChange={setSelectedRegion}
            onToggleLayer={toggleLayerVisibility}
            onResetViewport={requestResetViewport}
            className="h-full min-h-0 rounded-[22px]"
          />

          {/* Data Mode Switcher: Live Demand vs Simulation & Forecast */}
          <div
            role="group"
            aria-label="Demand map data mode"
            className="absolute top-3 left-3 z-20 inline-flex items-center gap-1 rounded-full border border-white/85 bg-white/85 p-1 shadow-[0_8px_22px_rgba(15,49,58,0.12)] backdrop-blur-md"
          >
            <button
              type="button"
              onClick={() => {
                setDemandMapMode('live');
                setDemandPopupDismissedRegion(null);
              }}
              aria-pressed={demandMapMode === 'live'}
              className={
                demandMapMode === 'live'
                  ? 'inline-flex items-center gap-1.5 rounded-full bg-[#087E74] px-3 py-1 text-[11px] font-semibold text-white shadow-xs'
                  : 'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium text-[#16343A] hover:bg-white/80'
              }
            >
              <Radio className="h-3 w-3" aria-hidden="true" />
              Live Demand
            </button>
            <button
              type="button"
              onClick={() => {
                setDemandMapMode('simulation');
                setDemandPopupDismissedRegion(null);
                requestResetViewport();
              }}
              aria-pressed={demandMapMode === 'simulation'}
              className={
                demandMapMode === 'simulation'
                  ? 'inline-flex items-center gap-1.5 rounded-full bg-[#087E74] px-3 py-1 text-[11px] font-semibold text-white shadow-xs'
                  : 'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium text-[#16343A] hover:bg-white/80'
              }
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Simulation &amp; Forecast
            </button>
          </div>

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
            defaultFiltersOpen={false}
            onSetOpen={setExplorerOpen}
            onSelectFreight={(id) => selectFreight(id, true)}
            onUpdateFilters={updateFilters}
            onResetFilters={resetFilters}
            onRetryLoad={() => void loadFreightOpportunities()}
            onPlanShipment={handlePlanShipment}
            onMeasuredWidthChange={setExplorerWidthPx}
          />

          {/* Clickable Verified Demand Intelligence popup */}
          {activeDemandPopupRegion ? (
            <VerifiedDemandPopup
              region={activeDemandPopupRegion}
              onClose={() => setDemandPopupDismissedRegion(activeDemandPopupRegion.regionName)}
              onFilterByRegion={(regionName) => {
                updateFilters({ origin: regionName });
                setExplorerOpen(true);
              }}
            />
          ) : null}

          {/* Compact floating restore pill when Regional Demand panel is collapsed */}
          {!isRegionalPanelOpen ? (
            <button
              type="button"
              onClick={() => setIsRegionalPanelOpen(true)}
              aria-label="Open Regional Demand panel"
              style={{ top: '12px', right: `${rightInsetPx}px` }}
              className="absolute z-20 inline-flex items-center gap-2 rounded-full border border-white/85 bg-white/85 px-3.5 py-2 text-xs font-semibold text-[#16343A] shadow-[0_8px_22px_rgba(15,49,58,0.12)] backdrop-blur-md transition-all hover:bg-white hover:text-[#087E74] focus-visible:outline-2 focus-visible:outline-[#087E74]"
            >
              <Activity className="h-3.5 w-3.5 text-[#087E74]" aria-hidden="true" />
              <span>Regional Demand · {regionalDemandRecords.length}</span>
              <PanelRightOpen className="h-3.5 w-3.5 text-[#627478]" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {isRegionalPanelOpen ? (
          <div className="lg:h-[calc(100vh-250px)] lg:min-h-[580px] lg:max-h-[650px]">
            <RegionalDemandSummary
              variant="panel"
              records={regionalDemandRecords}
              selectedRegion={selectedRegion}
              onSelectRegion={handleSelectDemandRegion}
              onResetView={requestResetViewport}
              onCollapse={() => setIsRegionalPanelOpen(false)}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
