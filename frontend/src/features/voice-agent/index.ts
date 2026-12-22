export { VoiceAgentPlaceholder } from './VoiceAgentPlaceholder';
export { AiAdvisorDrawer } from './components/AiAdvisorDrawer';
export { ConversationTranscript } from './components/ConversationTranscript';
export { VoiceControls, VoiceTextInput } from './components/VoiceControls';
export { VoiceProposalCard } from './components/VoiceProposalCard';
export { OptimizationComparisonCard } from './components/OptimizationComparisonCard';
export { VoiceVisualizer } from './components/VoiceVisualizer';
export { useVoiceSession } from './hooks/useVoiceSession';
export { useAudioPlayback } from './hooks/useAudioPlayback';
export {
  detectSupportedAudioMimeType,
  MAX_RECORDING_SECONDS,
  useVoiceRecorder,
} from './hooks/useVoiceRecorder';
export { generateGroundedAdvisorReply } from './utils/advisorResponses';
export { extractVoiceIntent } from './utils/voiceIntentExtractor';
export {
  buildPlanningContextSnapshot,
  createPlanningContextFromState,
} from './utils/planningContext';
export {
  adaptVoiceTripParamsToProposal,
  ALLOWED_FRONTEND_UPDATE_FIELDS,
  FIELD_VALIDATION_RULES,
  validateFieldValue,
} from './utils/voiceProposalAdapter';
export {
  buildComparisonSnapshot,
  buildGroundedRecalculationExplanation,
  buildRevisedPlanningRequest,
  executeConfirmedVoiceProposal,
  runHypotheticalWhatIfPreview,
  validateProposalAgainstContext,
} from './utils/voiceReoptimization';
export {
  ALLOWED_VOICE_TRANSITIONS,
  canTransitionVoiceState,
  VOICE_LANGUAGE_OPTIONS,
} from './types/voice.types';
export type {
  BackendTripParamsInput,
  SupportedVoiceUpdateField,
  VoiceApiErrorCode,
  VoiceAudioPayload,
  VoiceBackendStatus,
  VoiceComparisonSnapshot,
  VoiceErrorState,
  VoiceHealthResponse,
  VoiceLanguageOption,
  VoiceMessage,
  VoicePlanningContextSnapshot,
  VoicePlanningProposal,
  VoiceProposalFieldChange,
  VoiceProposalPreview,
  VoiceProposalStatus,
  VoiceReplyLanguage,
  VoiceSessionState,
  VoiceSttResponse,
  VoiceTtsResponse,
} from './types/voice.types';
