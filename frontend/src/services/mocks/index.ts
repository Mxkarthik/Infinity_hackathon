export { createMockPlatformService } from './mockClient';
export {
  DEMAND_FORECAST_DISCLAIMER,
  DEMO_DATASET_TIMESTAMP,
  MOCK_DATA_SOURCE_LABEL,
  MOCK_FREIGHT_OPPORTUNITIES,
  REGIONAL_FORECAST_PLACEHOLDERS,
} from './freight.mock';
export { FLEET_MOCK_DATA_SOURCE, MOCK_FLEET_VEHICLES } from './fleet.mock';
export { MOCK_DRIVER_RECORDS } from './drivers.mock';
export {
  LANE_DEMAND_DATA_SOURCE,
  LANE_DEMAND_DISCLAIMER,
  MOCK_LANE_DEMAND_RECORDS,
} from './demand.mock';
export {
  FR001_FIXTURE_LANE,
  FR001_STRATEGY_FIXTURES,
  MULTI_LANE_ALLOCATION_FIXTURE,
  type RouteFixtureCandidate,
} from './routeCandidates.mock';
export {
  calculateContributionInr,
  calculateContributionMarginPercent,
  calculateCostPerTonneInr,
  calculateDeliverySlackMinutes,
  calculateDriverCostInr,
  calculateFuelCostInr,
  calculateUtilizationPercent,
  evaluateFleetAllocationDemo,
  evaluateSimulationMock,
  SIMULATION_SCHEMA_VERSION,
} from './optimization.mock';
export {
  MOCK_RETURN_FREIGHT_OPPORTUNITIES,
  RETURN_LEG_CONTROLLED_FIXTURE,
  RETURN_MOCK_DATA_SOURCE,
} from './returnLoad.mock';
export {
  findReturnHistoryObservation,
  MOCK_RETURN_HISTORY,
  RETURN_PROBABILITY_DISCLAIMER,
} from './returnHistory.mock';
export {
  buildAssignmentIdempotencyKey,
  createMockDispatchAssignment,
} from './dispatch.mock';
