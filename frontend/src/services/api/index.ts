import { envConfig } from '@/config';
import type { ApiResponse } from '@/types';
import { apiRequest } from './client';
import type { FreightPlatformService } from './contracts';
import { FREIGHT_API_ENDPOINT } from './freight.api';
import { createMockPlatformService } from '@/services/mocks';

function createHttpPlatformService(): FreightPlatformService {
  return {
    getFreightOpportunities: () => apiRequest(FREIGHT_API_ENDPOINT),
    getFleetVehicles: () => apiRequest('/fleet/vehicles'),
    getCargoDemand: () => apiRequest('/demand/lanes'),
    getRouteCandidates: (freightOpportunityId) =>
      apiRequest(`/routes?freightOpportunityId=${encodeURIComponent(freightOpportunityId)}`),
    getTransportationStrategies: () => apiRequest('/strategies'),
    getReturnLoadEstimates: (destinationHub) =>
      apiRequest(`/return-loads?destination=${encodeURIComponent(destinationHub)}`),
    getDecisionRevisions: () => apiRequest('/decision-revisions'),
  };
}

export function getPlatformService(): FreightPlatformService {
  return envConfig.dataMode === 'api'
    ? createHttpPlatformService()
    : createMockPlatformService();
}

export { apiRequest, normalizeApiError, type RequestOptions } from './client';
export {
  fetchFreightOpportunities,
  FREIGHT_API_ENDPOINT,
  type FreightFetchResult,
} from './freight.api';
export {
  DRIVERS_API_ENDPOINT,
  fetchFleetAndDrivers,
  FLEET_API_ENDPOINT,
  type FleetFetchResult,
} from './fleet.api';
export { fetchLaneDemand, LANE_DEMAND_API_ENDPOINT } from './demand.api';
export {
  getOptimizationEndpointUrl,
  OPTIMIZATION_EVALUATE_ENDPOINT,
  submitPlanningRequest,
} from './planning.api';
export {
  evaluateOptimization,
  OPTIMIZATION_EVALUATE_PATH,
  OPTIMIZATION_REEVALUATE_PATH,
} from './optimization.api';
export { clearRoutingCache, fetchRoadRoutes } from './routing.api';
export {
  assessReturnLoad,
  fetchReturnFreightOpportunities,
  RETURN_ASSESS_ENDPOINT,
  RETURN_OPPORTUNITIES_ENDPOINT,
  ROUND_TRIP_EVALUATE_ENDPOINT,
} from './returnLoad.api';
export {
  assignDispatchApi,
  DISPATCH_ASSIGN_ENDPOINT,
  DISPATCH_ASSIGNMENTS_ENDPOINT,
  fetchDispatchAssignments,
} from './dispatch.api';
export {
  fetchVoiceHealth,
  isVoiceApiClientError,
  synthesizeVoiceSpeech,
  transcribeVoiceAudio,
  validateVoiceHealthResponse,
  validateVoiceSttResponse,
  validateVoiceTtsResponse,
  VOICE_HEALTH_PATH,
  VOICE_STT_PATH,
  VOICE_TTS_PATH,
  VoiceApiClientError,
  type SynthesizeVoiceSpeechParams,
  type TranscribeVoiceAudioParams,
} from './voice.api';
export type { FreightPlatformService } from './contracts';
export type { ApiResponse };
