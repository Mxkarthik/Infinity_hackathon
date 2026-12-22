import { useEffect, useMemo } from 'react';
import { REGION_BY_ID } from '@/components/map/map.config';
import {
  PAN_INDIA_BOUNDS,
  PAN_INDIA_REGION_BY_ID,
} from '@/components/map/panIndiaRegions';
import type { MapFocusTarget } from '@/components/map/map.types';
import {
  computeFreightBounds,
  demandToGeoJson,
  freightToGeoJson,
  selectedDestinationToGeoJson,
  toValidLngLat,
} from '@/components/map/utils/geojson';
import {
  hasActiveFilters,
  selectCargoCategories,
  selectFilteredFreightOpportunities,
  selectFreightKpiSummary,
  selectRegionalDemandRecords,
  useFreightStore,
} from '@/stores';

/**
 * Coordinates freight dataset loading, pure selector derivations, GeoJSON
 * conversions, and map viewport focus commands outside MapView.
 */
export function useFreightData(viewportMode: 'pilot' | 'india' = 'pilot') {
  const opportunities = useFreightStore((s) => s.opportunities);
  const selectedFreightId = useFreightStore((s) => s.selectedFreightId);
  const selectedShipmentForPlanning = useFreightStore(
    (s) => s.selectedShipmentForPlanning,
  );
  const selectedRegion = useFreightStore((s) => s.selectedRegion);
  const filters = useFreightStore((s) => s.filters);
  const layerVisibility = useFreightStore((s) => s.layerVisibility);
  const status = useFreightStore((s) => s.status);
  const error = useFreightStore((s) => s.error);
  const dataMode = useFreightStore((s) => s.dataMode);
  const dataSourceLabel = useFreightStore((s) => s.dataSourceLabel);
  const focusRequestId = useFreightStore((s) => s.focusRequestId);
  const focusKind = useFreightStore((s) => s.focusKind);
  const isExplorerOpen = useFreightStore((s) => s.isExplorerOpen);

  const loadFreightOpportunities = useFreightStore((s) => s.loadFreightOpportunities);
  const selectFreight = useFreightStore((s) => s.selectFreight);
  const setSelectedRegion = useFreightStore((s) => s.setSelectedRegion);
  const requestResetViewport = useFreightStore((s) => s.requestResetViewport);
  const updateFilters = useFreightStore((s) => s.updateFilters);
  const resetFilters = useFreightStore((s) => s.resetFilters);
  const toggleLayerVisibility = useFreightStore((s) => s.toggleLayerVisibility);
  const saveShipmentForPlanning = useFreightStore((s) => s.saveShipmentForPlanning);
  const setExplorerOpen = useFreightStore((s) => s.setExplorerOpen);
  const toggleExplorerOpen = useFreightStore((s) => s.toggleExplorerOpen);

  // Load dataset once when idle
  useEffect(() => {
    if (status === 'idle') {
      void loadFreightOpportunities();
    }
  }, [status, loadFreightOpportunities]);

  const filtersActive = useMemo(() => hasActiveFilters(filters), [filters]);

  const filteredOpportunities = useMemo(
    () => selectFilteredFreightOpportunities(opportunities, filters),
    [opportunities, filters],
  );

  const cargoCategories = useMemo(
    () => selectCargoCategories(opportunities),
    [opportunities],
  );

  const kpiSummary = useMemo(
    () => selectFreightKpiSummary(opportunities),
    [opportunities],
  );

  const filteredKpiSummary = useMemo(
    () => selectFreightKpiSummary(filteredOpportunities),
    [filteredOpportunities],
  );

  const regionalDemandRecords = useMemo(
    () => selectRegionalDemandRecords(opportunities),
    [opportunities],
  );

  const selectedFreight = useMemo(
    () => opportunities.find((item) => item.id === selectedFreightId) ?? null,
    [opportunities, selectedFreightId],
  );

  const freightGeoJson = useMemo(
    () => freightToGeoJson(filteredOpportunities),
    [filteredOpportunities],
  );

  const demandGeoJson = useMemo(
    () => demandToGeoJson(regionalDemandRecords),
    [regionalDemandRecords],
  );

  const selectedDestinationGeoJson = useMemo(
    () => selectedDestinationToGeoJson(selectedFreight),
    [selectedFreight],
  );

  // Translate store focus commands into declarative MapView focusTarget objects
  const focusTarget = useMemo<MapFocusTarget | null>(() => {
    if (focusRequestId === 0 || !focusKind) {
      return null;
    }

    if (focusKind === 'freight' && selectedFreight) {
      const coords = toValidLngLat(selectedFreight.originCoordinates);
      if (coords) {
        return {
          kind: 'point',
          center: coords,
          zoom: 11.4,
          requestId: focusRequestId,
        };
      }
    }

    if (focusKind === 'reset' || (focusKind === 'region' && selectedRegion === 'all')) {
      if (viewportMode === 'india') {
        return {
          kind: 'bounds',
          bounds: PAN_INDIA_BOUNDS,
          padding: 48,
          maxZoom: 4.8,
          requestId: focusRequestId,
        };
      }
      const bounds = computeFreightBounds(
        filteredOpportunities.length > 0 ? filteredOpportunities : opportunities,
      );
      if (bounds) {
        return {
          kind: 'bounds',
          bounds,
          padding: 72,
          maxZoom: 11.5,
          requestId: focusRequestId,
        };
      }
      const overview = REGION_BY_ID.all;
      return {
        kind: 'point',
        center: overview.center,
        zoom: overview.zoom,
        requestId: focusRequestId,
      };
    }

    if (focusKind === 'region') {
      const regionalFreights = filteredOpportunities.filter(
        (item) => item.origin === selectedRegion,
      );
      if (regionalFreights.length >= 2) {
        const bounds = computeFreightBounds(regionalFreights);
        if (bounds) {
          return {
            kind: 'bounds',
            bounds,
            padding: 90,
            maxZoom: 12.2,
            requestId: focusRequestId,
          };
        }
      }
      const regionDef =
        (viewportMode === 'india'
          ? PAN_INDIA_REGION_BY_ID[selectedRegion]
          : undefined) ??
        REGION_BY_ID[selectedRegion] ??
        REGION_BY_ID.all;
      return {
        kind: 'point',
        center: regionDef.center,
        zoom: regionDef.zoom,
        requestId: focusRequestId,
      };
    }

    return null;
  }, [
    viewportMode,
    focusRequestId,
    focusKind,
    selectedFreight,
    selectedRegion,
    filteredOpportunities,
    opportunities,
  ]);

  return {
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
    isExplorerOpen,
    setExplorerOpen,
    toggleExplorerOpen,
  };
}
