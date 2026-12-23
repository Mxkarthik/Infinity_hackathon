import type { DataSourceMode } from '@/types';
import type { SimulationStatus, StrategyFeasibilityStatus } from '@/types/optimization.types';

/**
 * Explicit turn-based voice conversation state machine.
 * Transitions are strictly validated so invalid states (e.g. simultaneous
 * listening and speaking) cannot occur.
 */
export type VoiceSessionState =
  | 'idle'
  | 'connecting'
  | 'ready'
  | 'requesting_permission'
  | 'listening'
  | 'transcribing'
  | 'processing'
  | 'speaking'
  | 'awaiting_confirmation'
  | 'recalculating'
  | 'error'
  | 'ended';

export const ALLOWED_VOICE_TRANSITIONS: Record<
  VoiceSessionState,
  readonly VoiceSessionState[]
> = {
  idle: ['connecting', 'ready', 'error', 'ended'],
  connecting: ['ready', 'error', 'ended'],
  ready: [
    'requesting_permission',
    'transcribing',
    'processing',
    'speaking',
    'awaiting_confirmation',
    'error',
    'ended',
  ],
  requesting_permission: ['listening', 'ready', 'error', 'ended'],
  listening: ['transcribing', 'processing', 'ready', 'error', 'ended'],
  transcribing: ['processing', 'ready', 'error', 'ended'],
  processing: ['speaking', 'ready', 'awaiting_confirmation', 'error', 'ended'],
  speaking: ['ready', 'awaiting_confirmation', 'error', 'ended'],
  awaiting_confirmation: [
    'recalculating',
    'ready',
    'requesting_permission',
    'transcribing',
    'processing',
    'error',
    'ended',
  ],
  recalculating: ['speaking', 'ready', 'error', 'ended'],
  error: ['connecting', 'ready', 'requesting_permission', 'transcribing', 'processing', 'ended'],
  ended: ['connecting', 'ready'],
};

export function canTransitionVoiceState(
  from: VoiceSessionState,
  to: VoiceSessionState,
): boolean {
  if (from === to) {
    return true;
  }
  return ALLOWED_VOICE_TRANSITIONS[from].includes(to);
}

/** Input language selector values supported by backend STT (`schemas.js`). */
export type VoiceLanguageOption = 'unknown' | 'en-IN' | 'te-IN' | 'hi-IN';

/** Output language codes supported by backend TTS (`schemas.js`). */
export type VoiceReplyLanguage = 'en-IN' | 'hi-IN' | 'te-IN';

export const VOICE_LANGUAGE_OPTIONS: ReadonlyArray<{
  value: VoiceLanguageOption;
  label: string;
  shortLabel: string;
}> = [
  { value: 'unknown', label: 'Auto-detect', shortLabel: 'Auto' },
  { value: 'en-IN', label: 'English (India)', shortLabel: 'EN' },
  { value: 'te-IN', label: 'Telugu', shortLabel: 'TE' },
  { value: 'hi-IN', label: 'Hindi', shortLabel: 'HI' },
];

export type VoiceBackendStatus =
  | 'unknown'
  | 'checking'
  | 'connected'
  | 'degraded'
  | 'offline';

export interface VoiceHealthProviders {
  sttConfigured: boolean;
  ttsConfigured: boolean;
  nluProvider: string;
  nluConfigured: boolean;
  routingEngineSource: string;
}

export interface VoiceHealthResponse {
  status: 'ok';
  module: string;
  providers: VoiceHealthProviders;
  activeSessions: number;
}

export interface VoiceSttResponse {
  status: 'ok';
  transcript: string;
  languageCode: string;
  requestId: string;
}

export interface VoiceAudioPayload {
  mimeType: string;
  codec: string;
  base64: string;
  dataUrl: string;
}

export interface VoiceTtsResponse {
  status: 'ok';
  text: string;
  languageCode: string;
  requestId: string;
  audio: VoiceAudioPayload;
}

export type VoiceApiErrorCode =
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'ABORTED'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNSUPPORTED_AUDIO_TYPE'
  | 'EMPTY_TRANSCRIPT'
  | 'RATE_LIMITED'
  | 'PROVIDER_UNAVAILABLE'
  | 'INVALID_RESPONSE'
  | 'BAD_REQUEST'
  | 'SERVER_ERROR';

export interface VoiceErrorState {
  code: string;
  message: string;
  recoverable: boolean;
}

export type VoiceMessageRole = 'owner' | 'advisor' | 'system';

export type VoiceMessageSource = 'speech' | 'text' | 'system';

export type VoiceTtsStatus = 'none' | 'loading' | 'ready' | 'failed' | 'skipped';

export interface VoiceComparisonSnapshot {
  revisionId: string | null;
  simulationStatus: SimulationStatus;
  previousStrategyId: string | null;
  revisedStrategyId: string | null;
  previousAllowanceMinutes: number | null;
  revisedAllowanceMinutes: number | null;
  previousDurationMinutes: number | null;
  revisedDurationMinutes: number | null;
  previousExpenditureInr: number | null;
  revisedExpenditureInr: number | null;
  previousContributionInr: number | null;
  revisedContributionInr: number | null;
  previousSlackMinutes: number | null;
  revisedSlackMinutes: number | null;
  durationDeltaMinutes: number | null;
  expenditureDeltaInr: number | null;
  contributionDeltaInr: number | null;
  returnRoundTripPreviousInr: number | null;
  returnRoundTripRevisedInr: number | null;
  returnExpenditurePreviousInr: number | null;
  returnExpenditureRevisedInr: number | null;
  isHypothetical: boolean;
  note?: string;
}

export interface VoiceMessage {
  id: string;
  role: VoiceMessageRole;
  text: string;
  timestampIso: string;
  languageCode: string | null;
  source: VoiceMessageSource;
  audio: VoiceAudioPayload | null;
  ttsStatus: VoiceTtsStatus;
  ttsError?: string;
  sttRequestId?: string;
  ttsRequestId?: string;
  groundingSummary?: string;
  comparison?: VoiceComparisonSnapshot | null;
}

/**
 * Read-only planning context extracted from existing Zustand stores.
 * No business state is duplicated inside `voice.store.ts`.
 */
export interface VoicePlanningContextSnapshot {
  dataMode: DataSourceMode;
  hasSimulation: boolean;
  simulationId: string | null;
  planningRevision: number;
  latestRevisionId: string | null;
  simulationStatus: SimulationStatus | null;
  isSimulationOutdated: boolean;
  shipmentId: string | null;
  origin: string | null;
  destination: string | null;
  cargoCategory: string | null;
  confirmedCargoKg: number | null;
  forecastLaneDemandKg: number | null;
  freightRevenueInr: number | null;
  deliveryAllowanceMinutes: number | null;
  dieselPriceInrPerLitre: number | null;
  mileageOverrideKmPerLitre: number | null;
  driverVariableCostInrPerHour: number | null;
  loadingAndHandlingInr: number | null;
  maxBudgetInr: number | null;
  selectedVehicleId: string | null;
  selectedVehicleOwnership: 'leased' | 'spot' | null;
  selectedVehicleCapacityKg: number | null;
  selectedVehicleMileageKmPerLitre: number | null;
  recommendedStrategyId: string | null;
  recommendedStrategyLabel: string | null;
  recommendedFeasibility: StrategyFeasibilityStatus | null;
  distanceKm: number | null;
  travelDurationMinutes: number | null;
  deliveryTimeSlackMinutes: number | null;
  fuelInr: number | null;
  tollInr: number | null;
  driverInr: number | null;
  handlingInr: number | null;
  spotQuotationInr: number | null;
  isAllInclusiveSpotQuote: boolean;
  modeledExpenditureInr: number | null;
  estimatedContributionInr: number | null;
  contributionMarginPercent: number | null;
  capacityUtilizationPercent: number | null;
  alternatives: Array<{
    strategyId: string;
    label: string;
    vehicleId: string;
    ownershipType: 'leased' | 'spot';
    modeledExpenditureInr: number;
    travelDurationMinutes: number;
    feasibilityStatus: StrategyFeasibilityStatus;
    violationSummary: string | null;
  }>;
  rejectedCandidates: Array<{
    vehicleId: string;
    ownershipType: 'leased' | 'spot';
    reasons: string[];
  }>;
  decisionSummary: string | null;
  returnOpportunitiesCount: number;
  compatibleReturnCount: number;
  selectedReturnFreightId: string | null;
  selectedReturnCargo: string | null;
  selectedReturnWeightKg: number | null;
  selectedReturnRevenueInr: number | null;
  returnMatchProbabilityPercent: number | null;
  emptyReturnProbabilityPercent: number | null;
  returnProbabilitySource: string | null;
  expectedRoundTripContributionInr: number | null;
  loadedRoundTripContributionInr: number | null;
  emptyRoundTripContributionInr: number | null;
  activeAssignmentCount: number;
  hasActiveDispatchForShipment: boolean;
  latestAssignmentSummary: string | null;
}

/**
 * Mirrors `TripParamsSchema` in `backend/src/voice/schemas.js`.
 * Used strictly by the Phase 06C read-only proposal adapter.
 */
export interface BackendTripParamsInput {
  mileageKmpl?: number | null;
  previousMileageKmpl?: number | null;
  dieselPriceInr?: number | null;
  dieselPriceDeltaInr?: number | null;
  maxDurationHours?: number | null;
  origin?: string | null;
  destination?: string | null;
  objective?: 'min_cost' | 'min_time' | 'max_profit' | 'balanced' | null;
  [key: string]: unknown;
}

export type VoiceProposalStatus =
  | 'pending'
  | 'confirmed'
  | 'rejected'
  | 'applying'
  | 'applied'
  | 'failed'
  | 'stale';

export type SupportedVoiceUpdateField =
  | 'deliveryAllowanceMinutes'
  | 'dieselPriceInrPerLitre'
  | 'mileageOverrideKmPerLitre'
  | 'freightRevenueInr'
  | 'confirmedCargoKg'
  | 'driverVariableCostInrPerHour'
  | 'loadingAndHandlingInr'
  | 'maxBudgetInr';

export interface VoiceProposalFieldChange {
  backendField?: string;
  field: SupportedVoiceUpdateField | string;
  frontendField: SupportedVoiceUpdateField | string;
  label: string;
  previousValue: string | number | boolean | null;
  proposedValue: string | number | boolean | null;
  unit: string;
}

/**
 * Executable (yet unconfirmed) planning update proposal generated from voice/text
 * instructions. Never mutates stores until explicitly confirmed via UI action.
 */
export interface VoicePlanningProposal {
  proposalId: string;
  sessionId: string;
  source: 'voice' | 'text';
  transcript: string;
  baseSimulationId: string | null;
  basePlanningRevision: number;
  shipmentId: string | null;
  changes: VoiceProposalFieldChange[];
  rejectedFields: Array<{ field: string; reason: string }>;
  warnings: string[];
  interpretationSource: 'deterministic' | 'sarvam_nlu';
  status: VoiceProposalStatus;
  confirmationRequired: true;
  createdAt: string;
  errorMessage?: string;
  appliedRevisionId?: string;
  hasActiveApprovedDispatch?: boolean;
}

/** Backwards-compatible alias retained for Phase 06B imports. */
export type VoiceProposalPreview = VoicePlanningProposal;
