import type { ReturnFreightOpportunity } from '@/types/returnJourney.types';
import { MOCK_FREIGHT_OPPORTUNITIES } from './freight.mock';

export const RETURN_MOCK_DATA_SOURCE = 'Synthetic Return Freight Dataset (local mock)';

/**
 * Reuses FR-003 directly from Phase 02 freight.mock.ts to avoid duplicating
 * freight records across phases.
 */
function buildReusedFR003(): ReturnFreightOpportunity {
  const fr003 = MOCK_FREIGHT_OPPORTUNITIES.find((f) => f.id === 'FR-003');
  if (!fr003) {
    throw new Error('Required Phase 02 freight record FR-003 is missing.');
  }

  return {
    id: fr003.id,
    origin: fr003.origin,
    originCoordinates: { ...fr003.originCoordinates },
    destination: fr003.destination,
    destinationCoordinates: { ...fr003.destinationCoordinates },
    cargoCategory: fr003.cargoCategory,
    weightKg: fr003.weightKg,
    quotedRevenueInr: fr003.quotedRevenueInr,
    currency: 'INR',
    pickupWindowStartIso: fr003.pickupWindowStart,
    pickupWindowEndIso: fr003.pickupWindowEnd,
    deliveryDeadlineIso: fr003.deliveryDeadline,
    requiredVehicleCategory: fr003.requiredVehicleType,
    availabilityStatus: fr003.availabilityStatus,
    verificationStatus: fr003.verificationStatus,
    estimatedRepositioningKm: 1.8,
    reusedFromPhase02: true,
    dataSource: `${fr003.dataSource} (reused FR-003)`,
    isSynthetic: true,
  };
}

/**
 * Deterministic synthetic return freight dataset near Visakhapatnam.
 * Availability does NOT mean a commercial booking has been confirmed.
 */
export const MOCK_RETURN_FREIGHT_OPPORTUNITIES: readonly ReturnFreightOpportunity[] = [
  buildReusedFR003(),
  {
    id: 'RL-002',
    origin: 'Visakhapatnam',
    originCoordinates: { longitude: 83.2192, latitude: 17.6815 },
    destination: 'Anakapalli',
    destinationCoordinates: { longitude: 83.0045, latitude: 17.6908 },
    cargoCategory: 'Industrial components',
    weightKg: 8_000,
    quotedRevenueInr: 3_600,
    currency: 'INR',
    pickupWindowStartIso: '2026-12-22T14:30:00+05:30',
    pickupWindowEndIso: '2026-12-22T16:30:00+05:30',
    deliveryDeadlineIso: '2026-12-22T19:00:00+05:30',
    requiredVehicleCategory: '10t HCV',
    availabilityStatus: 'unconfirmed',
    verificationStatus: 'unverified',
    estimatedRepositioningKm: 2.4,
    reusedFromPhase02: false,
    dataSource: RETURN_MOCK_DATA_SOURCE,
    isSynthetic: true,
  },
  {
    id: 'RL-003',
    origin: 'Visakhapatnam',
    originCoordinates: { longitude: 83.2118, latitude: 17.6928 },
    destination: 'Anakapalli',
    destinationCoordinates: { longitude: 83.0022, latitude: 17.6935 },
    cargoCategory: 'Consumer goods',
    weightKg: 4_000,
    quotedRevenueInr: 2_400,
    currency: 'INR',
    pickupWindowStartIso: '2026-12-22T13:30:00+05:30',
    pickupWindowEndIso: '2026-12-22T15:30:00+05:30',
    deliveryDeadlineIso: '2026-12-22T18:00:00+05:30',
    requiredVehicleCategory: '7t LCV / 10t HCV',
    availabilityStatus: 'available',
    verificationStatus: 'pending_verification',
    estimatedRepositioningKm: 1.2,
    reusedFromPhase02: false,
    dataSource: RETURN_MOCK_DATA_SOURCE,
    isSynthetic: true,
  },
  {
    id: 'RL-004',
    origin: 'Visakhapatnam',
    originCoordinates: { longitude: 83.231, latitude: 17.6882 },
    destination: 'Hyderabad',
    destinationCoordinates: { longitude: 78.4867, latitude: 17.385 },
    cargoCategory: 'Manufacturing goods',
    weightKg: 12_000,
    quotedRevenueInr: 25_000,
    currency: 'INR',
    pickupWindowStartIso: '2026-12-22T16:00:00+05:30',
    pickupWindowEndIso: '2026-12-22T19:00:00+05:30',
    deliveryDeadlineIso: '2026-12-23T14:00:00+05:30',
    requiredVehicleCategory: '14t Multi-Axle Truck',
    availabilityStatus: 'available',
    verificationStatus: 'pending_verification',
    estimatedRepositioningKm: 3.1,
    reusedFromPhase02: false,
    dataSource: RETURN_MOCK_DATA_SOURCE,
    isSynthetic: true,
  },
  {
    id: 'RL-005',
    origin: 'Visakhapatnam',
    originCoordinates: { longitude: 83.2045, latitude: 17.6745 },
    destination: 'Anakapalli',
    destinationCoordinates: { longitude: 83.0055, latitude: 17.689 },
    cargoCategory: 'Construction materials',
    weightKg: 11_000,
    quotedRevenueInr: 4_200,
    currency: 'INR',
    pickupWindowStartIso: '2026-12-22T14:00:00+05:30',
    pickupWindowEndIso: '2026-12-22T17:00:00+05:30',
    deliveryDeadlineIso: '2026-12-22T20:00:00+05:30',
    requiredVehicleCategory: '12t HCV',
    availabilityStatus: 'available',
    verificationStatus: 'pending_verification',
    estimatedRepositioningKm: 2.9,
    reusedFromPhase02: false,
    dataSource: RETURN_MOCK_DATA_SOURCE,
    isSynthetic: true,
  },
];

/**
 * Controlled synthetic return journey fixture (Visakhapatnam -> Anakapalli).
 * Simplifying assumption: loaded and empty scenarios share the same distance/cost
 * in this controlled demo; stored in separate structures for backend flexibility.
 */
export const RETURN_LEG_CONTROLLED_FIXTURE = {
  origin: 'Visakhapatnam',
  destination: 'Anakapalli',
  distanceKm: 40,
  durationMinutes: 90,
  tollInr: 0,
  baseReturnOperationalInr: 100,
} as const;
