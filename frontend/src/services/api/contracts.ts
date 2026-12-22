import type {
  ApiResponse,
  CargoDemand,
  DecisionRevision,
  FleetVehicle,
  FreightOpportunity,
  ReturnLoadEstimate,
  RouteCandidate,
  TransportationStrategy,
} from '@/types';

/**
 * Shared service contract implemented by both real API and future mock adapters.
 * Guarantees the UI remains decoupled from transport and data-source details.
 */
export interface FreightPlatformService {
  getFreightOpportunities(): Promise<ApiResponse<FreightOpportunity[]>>;
  getFleetVehicles(): Promise<ApiResponse<FleetVehicle[]>>;
  getCargoDemand(): Promise<ApiResponse<CargoDemand[]>>;
  getRouteCandidates(freightOpportunityId: string): Promise<ApiResponse<RouteCandidate[]>>;
  getTransportationStrategies(): Promise<ApiResponse<TransportationStrategy[]>>;
  getReturnLoadEstimates(destinationHub: string): Promise<ApiResponse<ReturnLoadEstimate[]>>;
  getDecisionRevisions(): Promise<ApiResponse<DecisionRevision[]>>;
}
