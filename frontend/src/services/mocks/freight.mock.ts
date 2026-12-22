import type { CorridorHub, FreightOpportunity, GeoCoordinates } from '@/types';

/**
 * Deterministic synthetic freight dataset for Phase 02 demonstration.
 * No real vendor identities, phone numbers, or commercial listings are included.
 * All coordinates use WGS84 values offset slightly around regional hubs to avoid overlap.
 */
export const MOCK_DATA_SOURCE_LABEL = 'Synthetic Demo Dataset (local mock)';
export const DEMAND_FORECAST_DISCLAIMER =
  'Illustrative regional demand. See Fleet Planning for historical lane forecasts.';

export const DEMO_DATASET_TIMESTAMP = '2026-12-22T09:00:00+05:30';

export const REGIONAL_FORECAST_PLACEHOLDERS: ReadonlyArray<{
  region: CorridorHub;
  center: GeoCoordinates;
  forecastDemandKg: number;
}> = [
  {
    region: 'Anakapalli',
    center: { longitude: 83.0039, latitude: 17.6913 },
    forecastDemandKg: 25_000,
  },
  {
    region: 'Visakhapatnam',
    center: { longitude: 83.2185, latitude: 17.6868 },
    forecastDemandKg: 30_000,
  },
  {
    region: 'Hyderabad',
    center: { longitude: 78.4867, latitude: 17.385 },
    forecastDemandKg: 45_000,
  },
] as const;

/**
 * FR-001 is the primary hackathon demonstration shipment and MUST remain locked:
 * Anakapalli -> Visakhapatnam, Industrial goods, 8,000 kg, ₹4,500,
 * required vehicle capacity >= 8,000 kg, initial delivery allowance 120 minutes.
 */
export const MOCK_FREIGHT_OPPORTUNITIES: readonly FreightOpportunity[] = [
  {
    id: 'FR-001',
    origin: 'Anakapalli',
    originCoordinates: { longitude: 83.0012, latitude: 17.6952 },
    destination: 'Visakhapatnam',
    destinationCoordinates: { longitude: 83.3006938, latitude: 17.6939271 },
    cargoCategory: 'Industrial goods',
    weightKg: 8_000,
    quotedRevenueInr: 4_500,
    currency: 'INR',
    pickupWindowStart: '2026-12-22T10:00:00+05:30',
    pickupWindowEnd: '2026-12-22T11:30:00+05:30',
    deliveryDeadline: '2026-12-22T13:30:00+05:30',
    deliveryAllowanceMinutes: 120,
    requiredVehicleType: '10t HCV (min 8,000 kg capacity)',
    availabilityStatus: 'confirmed',
    verificationStatus: 'verified_demo',
    dataSource: MOCK_DATA_SOURCE_LABEL,
    timestamp: DEMO_DATASET_TIMESTAMP,
    isSynthetic: true,
    demoTag: 'Primary demo shipment',
  },
  {
    id: 'FR-002',
    origin: 'Anakapalli',
    originCoordinates: { longitude: 82.9965, latitude: 17.6845 },
    destination: 'Hyderabad',
    destinationCoordinates: { longitude: 78.4945, latitude: 17.3922 },
    cargoCategory: 'Agricultural produce',
    weightKg: 12_000,
    quotedRevenueInr: 24_000,
    currency: 'INR',
    pickupWindowStart: '2026-12-22T13:00:00+05:30',
    pickupWindowEnd: '2026-12-22T15:30:00+05:30',
    deliveryDeadline: '2026-12-23T08:00:00+05:30',
    deliveryAllowanceMinutes: 1_020,
    requiredVehicleType: '14t Multi-Axle Truck',
    availabilityStatus: 'available',
    verificationStatus: 'pending_verification',
    dataSource: MOCK_DATA_SOURCE_LABEL,
    timestamp: DEMO_DATASET_TIMESTAMP,
    isSynthetic: true,
  },
  {
    id: 'FR-003',
    origin: 'Visakhapatnam',
    originCoordinates: { longitude: 83.2268, latitude: 17.6955 },
    destination: 'Anakapalli',
    destinationCoordinates: { longitude: 83.011, latitude: 17.686 },
    cargoCategory: 'Packaging materials',
    weightKg: 6_000,
    quotedRevenueInr: 3_200,
    currency: 'INR',
    pickupWindowStart: '2026-12-22T14:00:00+05:30',
    pickupWindowEnd: '2026-12-22T16:00:00+05:30',
    deliveryDeadline: '2026-12-22T18:30:00+05:30',
    deliveryAllowanceMinutes: 150,
    requiredVehicleType: '7t LCV / ICV',
    availabilityStatus: 'unconfirmed',
    verificationStatus: 'unverified',
    dataSource: MOCK_DATA_SOURCE_LABEL,
    timestamp: DEMO_DATASET_TIMESTAMP,
    isSynthetic: true,
  },
  {
    id: 'FR-004',
    origin: 'Hyderabad',
    originCoordinates: { longitude: 78.4765, latitude: 17.394 },
    destination: 'Visakhapatnam',
    destinationCoordinates: { longitude: 83.2082, latitude: 17.6795 },
    cargoCategory: 'Consumer goods',
    weightKg: 15_000,
    quotedRevenueInr: 28_000,
    currency: 'INR',
    pickupWindowStart: '2026-12-22T18:00:00+05:30',
    pickupWindowEnd: '2026-12-22T20:30:00+05:30',
    deliveryDeadline: '2026-12-23T14:00:00+05:30',
    deliveryAllowanceMinutes: 1_080,
    requiredVehicleType: '16t Container Truck',
    availabilityStatus: 'available',
    verificationStatus: 'pending_verification',
    dataSource: MOCK_DATA_SOURCE_LABEL,
    timestamp: DEMO_DATASET_TIMESTAMP,
    isSynthetic: true,
  },
  {
    id: 'FR-005',
    origin: 'Hyderabad',
    originCoordinates: { longitude: 78.4988, latitude: 17.3762 },
    destination: 'Anakapalli',
    destinationCoordinates: { longitude: 82.9942, latitude: 17.698 },
    cargoCategory: 'Industrial supplies',
    weightKg: 10_000,
    quotedRevenueInr: 23_000,
    currency: 'INR',
    pickupWindowStart: '2026-12-22T16:30:00+05:30',
    pickupWindowEnd: '2026-12-22T18:30:00+05:30',
    deliveryDeadline: '2026-12-23T11:30:00+05:30',
    deliveryAllowanceMinutes: 1_020,
    requiredVehicleType: '12t Closed Body Truck',
    availabilityStatus: 'available',
    verificationStatus: 'pending_verification',
    dataSource: MOCK_DATA_SOURCE_LABEL,
    timestamp: DEMO_DATASET_TIMESTAMP,
    isSynthetic: true,
  },
  {
    id: 'FR-006',
    origin: 'Visakhapatnam',
    originCoordinates: { longitude: 83.2105, latitude: 17.6768 },
    destination: 'Hyderabad',
    destinationCoordinates: { longitude: 78.4748, latitude: 17.3775 },
    cargoCategory: 'Manufacturing goods',
    weightKg: 14_000,
    quotedRevenueInr: 27_000,
    currency: 'INR',
    pickupWindowStart: '2026-12-22T19:00:00+05:30',
    pickupWindowEnd: '2026-12-22T21:00:00+05:30',
    deliveryDeadline: '2026-12-23T16:00:00+05:30',
    deliveryAllowanceMinutes: 1_140,
    requiredVehicleType: '16t Open / Tarpaulin HCV',
    availabilityStatus: 'unconfirmed',
    verificationStatus: 'unverified',
    dataSource: MOCK_DATA_SOURCE_LABEL,
    timestamp: DEMO_DATASET_TIMESTAMP,
    isSynthetic: true,
  },
];
