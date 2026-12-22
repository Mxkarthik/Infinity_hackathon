export interface RouteFixtureCandidate {
  strategyId: string;
  label: string;
  vehicleId: string;
  ownershipType: 'leased' | 'spot';
  routeId: string;
  distanceKm: number;
  travelDurationMinutes: number;
  tollInr: number;
  /** Used for spot all-inclusive quotation fallback (does not double-count fuel/toll/driver/handling) */
  allInclusiveSpotQuoteInr: number | null;
  provenanceNote: string;
}

export const FR001_FIXTURE_LANE = {
  shipmentId: 'FR-001',
  origin: 'Anakapalli',
  destination: 'Visakhapatnam',
} as const;

/**
 * Controlled synthetic route-strategy fixtures for the FR-001 hackathon demonstration.
 * Distances, durations, and tolls are deterministic fixtures — NOT live road measurements.
 */
export const FR001_STRATEGY_FIXTURES: readonly RouteFixtureCandidate[] = [
  {
    strategyId: 'STRAT-A',
    label: 'Strategy A — Economical leased route',
    vehicleId: 'LT-001',
    ownershipType: 'leased',
    routeId: 'RT-DEMO-A',
    distanceKm: 40,
    travelDurationMinutes: 90,
    tollInr: 0,
    allInclusiveSpotQuoteInr: null,
    provenanceNote:
      'Synthetic controlled demo fixture (not derived from live routing geometry).',
  },
  {
    strategyId: 'STRAT-B',
    label: 'Strategy B — Faster leased route',
    vehicleId: 'LT-001',
    ownershipType: 'leased',
    routeId: 'RT-DEMO-B',
    distanceKm: 45,
    travelDurationMinutes: 75,
    tollInr: 100,
    allInclusiveSpotQuoteInr: null,
    provenanceNote:
      'Synthetic controlled demo fixture (not derived from live routing geometry).',
  },
  {
    strategyId: 'STRAT-C',
    label: 'Strategy C — Spot vehicle alternative',
    vehicleId: 'ST-001',
    ownershipType: 'spot',
    routeId: 'RT-DEMO-C',
    distanceKm: 40,
    travelDurationMinutes: 95,
    tollInr: 0,
    allInclusiveSpotQuoteInr: 1_750,
    provenanceNote:
      'Synthetic controlled demo fixture; all-inclusive spot quote (no double counting).',
  },
] as const;

/**
 * Synthetic multi-lane Fleet Allocation Intelligence matrix (Section 22).
 * Each vehicle can serve at most one shipment during the planning window.
 */
export const MULTI_LANE_ALLOCATION_FIXTURE = {
  routeARequiredKg: 10_000,
  routeBRequiredKg: 10_000,
  routeARevenueInr: 20_000,
  routeBRevenueInr: 25_000,
  leasedCostRouteAInr: 8_000,
  leasedCostRouteBInr: 10_000,
  spotQuoteRouteAInr: 12_000,
  spotQuoteRouteBInr: 18_000,
  leasedTruckCapacityKg: 10_000,
  spotTruckCapacityKg: 10_000,
  availableLeasedTrucks: 1,
  disclaimer:
    'Synthetic demonstration only — not verified industry savings or production solver output.',
} as const;
