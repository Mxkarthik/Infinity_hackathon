import { create } from 'zustand';
import {
  canTransitionVoiceState,
  type VoiceAudioPayload,
  type VoiceBackendStatus,
  type VoiceErrorState,
  type VoiceHealthResponse,
  type VoiceLanguageOption,
  type VoiceMessage,
  type VoicePlanningProposal,
  type VoiceProposalStatus,
  type VoiceSessionState,
  type VoiceTtsStatus,
} from '@/features/voice-agent/types/voice.types';

function createSessionId(): string {
  return `VS-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export interface VoiceStoreState {
  isOpen: boolean;
  isMinimized: boolean;
  isExpanded: boolean;
  sessionId: string | null;
  sessionStartedAtIso: string | null;
  /** Incremented whenever a session starts or ends so late async responses are ignored */
  sessionGeneration: number;
  status: VoiceSessionState;
  backendStatus: VoiceBackendStatus;
  health: VoiceHealthResponse | null;
  languagePreference: VoiceLanguageOption;
  detectedLanguage: string | null;
  messages: VoiceMessage[];
  isMuted: boolean;
  error: VoiceErrorState | null;
  pendingProposalPreview: VoicePlanningProposal | null;
  autoplayBlockedMessageId: string | null;
  playingMessageId: string | null;

  openDrawer: () => void;
  closeDrawer: () => void;
  minimizeDrawer: () => void;
  restoreDrawer: () => void;
  /** Route-change suspension: hides UI & invalidates in-flight calls without wiping transcript or approved state */
  suspendForRouteChange: () => void;
  toggleExpanded: () => void;
  setExpanded: (expanded: boolean) => void;
  startSession: () => string;
  endSession: () => void;
  transitionStatus: (next: VoiceSessionState) => boolean;
  setBackendStatus: (status: VoiceBackendStatus) => void;
  setHealth: (health: VoiceHealthResponse | null) => void;
  setLanguagePreference: (language: VoiceLanguageOption) => void;
  setDetectedLanguage: (language: string | null) => void;
  appendMessage: (
    message: Omit<VoiceMessage, 'id' | 'timestampIso'> & {
      id?: string;
      timestampIso?: string;
    },
  ) => VoiceMessage;
  updateMessageTts: (
    messageId: string,
    update: {
      ttsStatus: VoiceTtsStatus;
      audio?: VoiceAudioPayload | null;
      ttsRequestId?: string;
      ttsError?: string;
    },
  ) => void;
  setMuted: (muted: boolean) => void;
  setError: (error: VoiceErrorState | null) => void;
  clearError: () => void;
  setPendingProposalPreview: (preview: VoicePlanningProposal | null) => void;
  updateProposalStatus: (
    proposalId: string,
    status: VoiceProposalStatus,
    extra?: { errorMessage?: string; appliedRevisionId?: string; warnings?: string[] },
  ) => void;
  setAutoplayBlockedMessageId: (messageId: string | null) => void;
  setPlayingMessageId: (messageId: string | null) => void;
}

export const useVoiceStore = create<VoiceStoreState>((set, get) => ({
  isOpen: false,
  isMinimized: false,
  isExpanded: false,
  sessionId: null,
  sessionStartedAtIso: null,
  sessionGeneration: 0,
  status: 'idle',
  backendStatus: 'unknown',
  health: null,
  languagePreference: 'unknown',
  detectedLanguage: null,
  messages: [],
  isMuted: false,
  error: null,
  pendingProposalPreview: null,
  autoplayBlockedMessageId: null,
  playingMessageId: null,

  openDrawer: () =>
    set({
      isOpen: true,
      isMinimized: false,
    }),

  closeDrawer: () =>
    set({
      isOpen: false,
      isMinimized: false,
      isExpanded: false,
    }),

  minimizeDrawer: () =>
    set({
      isOpen: false,
      isMinimized: true,
    }),

  restoreDrawer: () =>
    set({
      isOpen: true,
      isMinimized: false,
    }),

  suspendForRouteChange: () =>
    set((state) => ({
      isOpen: false,
      isMinimized: false,
      isExpanded: false,
      // Invalidate any in-flight STT/TTS/recalc promises so late responses cannot reopen UI
      sessionGeneration: state.sessionGeneration + 1,
      playingMessageId: null,
      autoplayBlockedMessageId: null,
      // Drop unconfirmed pending proposals so leaving Fleet Planning never applies them
      pendingProposalPreview:
        state.pendingProposalPreview?.status === 'pending'
          ? null
          : state.pendingProposalPreview,
      status:
        state.status === 'listening' ||
        state.status === 'requesting_permission' ||
        state.status === 'processing' ||
        state.status === 'recalculating' ||
        state.status === 'speaking' ||
        state.status === 'connecting'
          ? state.sessionId
            ? 'ready'
            : 'idle'
          : state.status,
    })),

  toggleExpanded: () =>
    set((state) => ({
      isExpanded: !state.isExpanded,
    })),

  setExpanded: (isExpanded) => set({ isExpanded }),

  startSession: () => {
    const existing = get().sessionId;
    if (existing && get().status !== 'ended' && get().status !== 'idle') {
      return existing;
    }
    const sessionId = createSessionId();
    set((state) => ({
      sessionId,
      sessionStartedAtIso: new Date().toISOString(),
      sessionGeneration: state.sessionGeneration + 1,
      status: 'connecting',
      error: null,
      detectedLanguage: null,
      pendingProposalPreview: null,
      autoplayBlockedMessageId: null,
      playingMessageId: null,
      messages: state.status === 'ended' ? [] : state.messages,
    }));
    return sessionId;
  },

  endSession: () =>
    set((state) => ({
      sessionGeneration: state.sessionGeneration + 1,
      status: 'ended',
      error: null,
      // Discard unconfirmed proposals; applied revisions live immutably in simulation/dispatch stores
      pendingProposalPreview: null,
      autoplayBlockedMessageId: null,
      playingMessageId: null,
      sessionId: null,
      sessionStartedAtIso: null,
      detectedLanguage: null,
      isMinimized: false,
    })),

  transitionStatus: (next) => {
    const current = get().status;
    if (!canTransitionVoiceState(current, next)) {
      return false;
    }
    set({ status: next });
    return true;
  },

  setBackendStatus: (backendStatus) => set({ backendStatus }),

  setHealth: (health) => {
    if (!health) {
      set({ health: null });
      return;
    }
    const { sttConfigured, ttsConfigured } = health.providers;
    set({
      health,
      backendStatus: sttConfigured && ttsConfigured ? 'connected' : 'degraded',
    });
  },

  setLanguagePreference: (languagePreference) => set({ languagePreference }),

  setDetectedLanguage: (detectedLanguage) => set({ detectedLanguage }),

  appendMessage: (message) => {
    const created: VoiceMessage = {
      ...message,
      id:
        message.id ??
        `VM-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      timestampIso: message.timestampIso ?? new Date().toISOString(),
    };
    set((state) => ({
      messages: [...state.messages, created],
    }));
    return created;
  },

  updateMessageTts: (messageId, update) =>
    set((state) => ({
      messages: state.messages.map((msg) =>
        msg.id === messageId
          ? {
              ...msg,
              ttsStatus: update.ttsStatus,
              audio: update.audio !== undefined ? update.audio : msg.audio,
              ttsRequestId: update.ttsRequestId ?? msg.ttsRequestId,
              ttsError: update.ttsError,
            }
          : msg,
      ),
    })),

  setMuted: (isMuted) => set({ isMuted }),

  setError: (error) => set({ error }),

  clearError: () => set({ error: null }),

  setPendingProposalPreview: (pendingProposalPreview) =>
    set({ pendingProposalPreview }),

  updateProposalStatus: (proposalId, status, extra) =>
    set((state) => {
      if (
        !state.pendingProposalPreview ||
        state.pendingProposalPreview.proposalId !== proposalId
      ) {
        return {};
      }
      return {
        pendingProposalPreview: {
          ...state.pendingProposalPreview,
          status,
          errorMessage: extra?.errorMessage ?? state.pendingProposalPreview.errorMessage,
          appliedRevisionId:
            extra?.appliedRevisionId ?? state.pendingProposalPreview.appliedRevisionId,
          warnings: extra?.warnings ?? state.pendingProposalPreview.warnings,
        },
      };
    }),

  setAutoplayBlockedMessageId: (autoplayBlockedMessageId) =>
    set({ autoplayBlockedMessageId }),

  setPlayingMessageId: (playingMessageId) => set({ playingMessageId }),
}));
