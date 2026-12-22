import { useEffect } from 'react';
import {
  AlertCircle,
  AudioLines,
  Maximize2,
  Minimize2,
  Minus,
  Phone,
  X,
} from 'lucide-react';
import { appConfig } from '@/config';
import { useFreightStore } from '@/stores/freight.store';
import { usePlanningStore } from '@/stores/planning.store';
import { useSimulationStore } from '@/stores/simulation.store';
import { cn } from '@/utils';
import { useVoiceSession } from '../hooks/useVoiceSession';
import { ConversationTranscript } from './ConversationTranscript';
import { VoiceControls, VoiceTextInput } from './VoiceControls';
import { VoiceVisualizer } from './VoiceVisualizer';

/**
 * Globally mounted FleetAI AI Advisor voice-calling experience.
 * Supports right-side drawer (500-520px), expanded centered modal (720px),
 * minimized floating pill, and full-screen mobile layout without recreating sessions.
 */
export function AiAdvisorDrawer() {
  const session = useVoiceSession();

  // Lightweight live read-only context selectors from existing stores
  const selectedFreightId = useFreightStore((s) => s.selectedFreightId);
  const planningShipment = usePlanningStore((s) => s.shipment);
  const simRequest = useSimulationStore((s) => s.currentRequest);
  const simResponse = useSimulationStore((s) => s.currentResponse);
  const isSimOutdated = useSimulationStore((s) => s.isOutdated);

  const { isOpen, handleMinimize } = session;
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleMinimize();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleMinimize]);

  // Compact minimized pill preserving transcript & session
  if (session.isMinimized && !session.isOpen) {
    return (
      <div className="fixed right-4 bottom-4 z-50">
        <div className="flex items-center gap-2 rounded-full border border-[var(--border-default)] bg-white py-1.5 pr-1.5 pl-3 shadow-[var(--shadow-elevated)]">
          <span
            className={cn(
              'h-2 w-2 rounded-full',
              session.backendStatus === 'connected'
                ? 'bg-[var(--color-emerald-600)]'
                : session.backendStatus === 'degraded' || session.backendStatus === 'checking'
                  ? 'bg-amber-500'
                  : 'bg-slate-400',
            )}
            aria-hidden="true"
          />
          <button
            type="button"
            onClick={session.restoreDrawer}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] hover:text-[#087F7C]"
          >
            <Phone className="h-3.5 w-3.5 text-[#087F7C]" aria-hidden="true" />
            AI Advisor
            {session.messages.length > 0 && (
              <span className="rounded-full bg-[var(--color-teal-50)] px-1.5 py-0.5 text-[10px] font-medium text-[#087F7C]">
                {session.messages.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={session.restoreDrawer}
            aria-label="Restore AI Advisor"
            className="rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={session.handleCloseDrawer}
            aria-label="Close AI Advisor"
            className="rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  if (!session.isOpen) {
    return null;
  }

  // Real active shipment context — never hardcoded
  const activeShipment = simRequest?.shipment ?? (planningShipment.shipmentId ? planningShipment : null);
  const contextLine = activeShipment
    ? `${activeShipment.shipmentId} · ${activeShipment.origin} → ${activeShipment.destination}`
    : selectedFreightId
      ? selectedFreightId
      : null;
  const contextMeta = activeShipment
    ? `${Math.round((activeShipment.confirmedCargoKg / 1000) * 100) / 100} tonnes · ${
        simResponse
          ? isSimOutdated
            ? 'Simulation outdated'
            : 'Active simulation'
          : 'Not simulated yet'
      }`
    : null;

  const statusDotClass =
    session.backendStatus === 'connected'
      ? 'bg-[var(--color-emerald-600)]'
      : session.backendStatus === 'degraded' || session.backendStatus === 'checking'
        ? 'bg-amber-500'
        : 'bg-slate-400';

  const statusText =
    session.backendStatus === 'connected'
      ? 'Connected'
      : session.backendStatus === 'degraded'
        ? 'Partial config'
        : session.backendStatus === 'checking'
          ? 'Checking'
          : 'Offline';

  const isBusy =
    session.status === 'processing' ||
    session.status === 'recalculating' ||
    session.status === 'connecting' ||
    session.status === 'requesting_permission';

  return (
    <>
      {/* Backdrop: dimmed modal overlay in expanded mode or on mobile */}
      <div
        className={cn(
          'fixed inset-0 z-40 transition-opacity',
          session.isExpanded
            ? 'bg-slate-900/40 backdrop-blur-[2px]'
            : 'bg-slate-900/30 sm:hidden',
        )}
        onClick={session.handleMinimize}
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-modal={session.isExpanded ? 'true' : 'false'}
        aria-label={`${appConfig.name} AI Advisor voice assistant`}
        className={cn(
          'fixed z-50 flex flex-col overflow-hidden bg-white shadow-2xl transition-all duration-200',
          session.isExpanded
            ? 'inset-0 sm:inset-auto sm:top-1/2 sm:left-1/2 sm:h-[min(860px,90vh)] sm:w-[min(720px,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border sm:border-[var(--border-default)]'
            : 'inset-0 sm:left-auto sm:w-[500px] sm:rounded-l-2xl sm:border-l sm:border-[var(--border-default)] lg:w-[520px]',
        )}
      >
        {/* 1. Compact Header */}
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-white px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#087F7C] text-white shadow-xs">
              <AudioLines className="h-[18px] w-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                {appConfig.name} AI Advisor
              </h2>
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <span className="truncate">Powered by Sarvam AI</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <span className={cn('h-1.5 w-1.5 rounded-full', statusDotClass)} aria-hidden="true" />
                  <span>{statusText}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={session.handleMinimize}
              aria-label="Minimize AI Advisor"
              title="Minimize (preserves conversation)"
              className="rounded-[var(--radius-sm)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[#087F7C]"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={session.toggleExpanded}
              aria-label={session.isExpanded ? 'Restore side panel' : 'Expand calling interface'}
              title={session.isExpanded ? 'Restore right drawer' : 'Expand centered view'}
              className="hidden rounded-[var(--radius-sm)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[#087F7C] sm:inline-flex"
            >
              {session.isExpanded ? (
                <Minimize2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={session.handleCloseDrawer}
              aria-label="Close AI Advisor"
              title="Close"
              className="rounded-[var(--radius-sm)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[#087F7C]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Scrollable body keeping controls reachable without nested scroll boxes */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {/* 2. Large Central Voice Visualization + Heading + State + Language */}
          <VoiceVisualizer
            status={session.status}
            isRecording={session.recorder.isRecording}
            audioLevel={session.recorder.audioLevel}
            recordingElapsedSeconds={session.recorder.elapsedSeconds}
            recordingMaxSeconds={session.recorder.maxSeconds}
            sessionStartedAtIso={session.sessionStartedAtIso}
            languagePreference={session.languagePreference}
            detectedLanguage={session.detectedLanguage}
            onLanguageChange={session.setLanguagePreference}
            isExpanded={session.isExpanded}
            disabled={isBusy}
          />

          {/* 3. Centered Horizontal Voice Call Controls */}
          <VoiceControls
            status={session.status}
            isRecording={session.recorder.isRecording}
            isMuted={session.isMuted}
            isRecorderSupported={session.recorder.isSupported}
            canRetry={Boolean(session.error?.recoverable)}
            onStartRecording={() => void session.handleStartRecording()}
            onStopAndSend={() => void session.handleStopAndSend()}
            onToggleMute={session.handleToggleMute}
            onEndSession={session.handleEndSession}
            onRetry={() => void session.handleRetry()}
          />

          {/* Concise error banner when action needed */}
          {session.error && (
            <div
              role="alert"
              className="mx-5 mb-3 flex items-start gap-2 rounded-[10px] border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-800"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
              <p className="leading-snug">{session.error.message}</p>
            </div>
          )}

          {/* Compact active shipment context indicator directly above conversation */}
          <div className="border-y border-[var(--border-subtle)] bg-[var(--surface-subtle)]/70 px-5 py-2 text-[11px]">
            {contextLine ? (
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="font-medium text-[var(--text-primary)]">
                  {contextLine}
                </span>
                {contextMeta && (
                  <span className="text-[10px] text-[var(--text-muted)]">
                    {contextMeta}
                  </span>
                )}
              </div>
            ) : (
              <span className="text-[var(--text-muted)]">
                No active shipment selected
              </span>
            )}
          </div>

          {/* 4. Clean Conversation Transcript & Integrated Planning Proposals */}
          <ConversationTranscript
            messages={session.messages}
            pendingProposal={session.pendingProposalPreview}
            playingMessageId={session.playingMessageId}
            autoplayBlockedMessageId={session.autoplayBlockedMessageId}
            onReplayMessage={session.handleReplayMessage}
            onQuickPrompt={(text) => void session.handleSendText(text)}
            onConfirmProposal={(p) => void session.handleConfirmProposal(p)}
            onRejectProposal={session.handleRejectProposal}
            onDismissProposal={session.handleDismissProposal}
            isBusy={isBusy}
          />
        </div>

        {/* 5. Minimal Bottom Text Input Fallback */}
        <VoiceTextInput
          status={session.status}
          isMuted={session.isMuted}
          onSendText={(text) => void session.handleSendText(text)}
        />
      </aside>
    </>
  );
}
