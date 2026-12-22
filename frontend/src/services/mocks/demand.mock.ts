import type { LaneDemandRecord } from '@/features/fleet-allocation/types/planning.types';

export const LANE_DEMAND_DISCLAIMER =
  'Synthetic demand forecast — ML integration pending.';

export const LANE_DEMAND_DATA_SOURCE = 'Synthetic Lane Demand Dataset (local mock)';

/**
 * Lane-specific demand records (strictly separate from Phase 02 regional demand).
 * FR-001 forecast (10,000 kg) INCLUDES the 8,000 kg confirmed cargo.
 * The remaining 2,000 kg is unconfirmed forecast demand, NOT guaranteed cargo/revenue.
 */
export const MOCK_LANE_DEMAND_RECORDS: readonly LaneDemandRecord[] = [
  {
    shipmentId: 'FR-001',
    origin: 'Anakapalli',
    destination: 'Visakhapatnam',
    confirmedCargoKg: 8_000,
    forecastLaneDemandKg: 10_000,
    isSynthetic: true,
    dataSource: LANE_DEMAND_DATA_SOURCE,
    disclaimer: LANE_DEMAND_DISCLAIMER,
  },
  {
    shipmentId: 'FR-002',
    origin: 'Anakapalli',
    destination: 'Hyderabad',
    confirmedCargoKg: 0,
    forecastLaneDemandKg: 15_000,
    isSynthetic: true,
    dataSource: LANE_DEMAND_DATA_SOURCE,
    disclaimer: LANE_DEMAND_DISCLAIMER,
  },
  {
    shipmentId: 'FR-003',
    origin: 'Visakhapatnam',
    destination: 'Anakapalli',
    confirmedCargoKg: 0,
    forecastLaneDemandKg: 8_000,
    isSynthetic: true,
    dataSource: LANE_DEMAND_DATA_SOURCE,
    disclaimer: LANE_DEMAND_DISCLAIMER,
  },
  {
    shipmentId: 'FR-004',
    origin: 'Hyderabad',
    destination: 'Visakhapatnam',
    confirmedCargoKg: 0,
    forecastLaneDemandKg: 20_000,
    isSynthetic: true,
    dataSource: LANE_DEMAND_DATA_SOURCE,
    disclaimer: LANE_DEMAND_DISCLAIMER,
  },
  {
    shipmentId: 'FR-005',
    origin: 'Hyderabad',
    destination: 'Anakapalli',
    confirmedCargoKg: 0,
    forecastLaneDemandKg: 14_000,
    isSynthetic: true,
    dataSource: LANE_DEMAND_DATA_SOURCE,
    disclaimer: LANE_DEMAND_DISCLAIMER,
  },
  {
    shipmentId: 'FR-006',
    origin: 'Visakhapatnam',
    destination: 'Hyderabad',
    confirmedCargoKg: 0,
    forecastLaneDemandKg: 18_000,
    isSynthetic: true,
    dataSource: LANE_DEMAND_DATA_SOURCE,
    disclaimer: LANE_DEMAND_DISCLAIMER,
  },
];
