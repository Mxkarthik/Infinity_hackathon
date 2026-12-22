import { useEffect } from 'react';
import {
  AlertCircle,
  Maximize2,
  Minus,
  Phone,
  RefreshCw,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui';
import { useDispatchStore } from '@/stores/dispatch.store';
import { useFreightStore } from '@/stores/freight.store';
import { usePlanningStore } from '@/stores/planning.store';
import { useReturnJourneyStore } from '@/stores/returnJourney.store';
import { useSimulationStore } from '@/stores/simulation.store';
import { cn } from '@/utils';
import { useVoiceSession } from '../hooks/useVoiceSession';
import { ConversationTranscript } from './ConversationTranscript';
import { VoiceControls } from './VoiceControls';
import { VoiceProposalCard } from './VoiceProposalCard';
import { VoiceVisualizer } from './VoiceVisualizer';

/**
 * Globally mounted right-side AI Advisor conversation drawer (mounted once in AppLayout).
 * Preserves conversation state across all routes without duplicating planning state.
 */
export function AiAdvisorDrawer() {
  const session = useVoiceSession();

  // Lightweight live read-only context chip selectors from existing stores
  const selectedFreightId = useFreightStore((s) => s.selectedFreightId);
  const planningShipmentId = usePlanningStore((s) => s.shipment.shipmentId);
  const simRequest = useSimulationStore((s) => s.currentRequest);
  const simResponse = useSimulationStore((s) => s.currentResponse);
  const isSimOutdated = useSimulationStore((s) => s.isOutdated);
  const selectedReturnId = useReturnJourneyStore((s) => s.selectedReturnFreightId);
  const roundTripSummary = useReturnJourneyStore((s) => s.roundTripSummary);
  const activeDispatchCount = useDispatchStore(
    (s) => s.assignments.filter((a) => a.assignmentStatus === 'assigned').length,
  );

  // Allow Escape key to minimize the open drawer without losing transcript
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

  // Compact minimized pill so owner can inspect map/simulation while keeping transcript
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
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] hover:text-[var(--color-teal-700)]"
          >
            <Phone className="h-3.5 w-3.5 text-[var(--color-teal-700)]" aria-hidden="true" />
            AI Advisor
            {session.messages.length > 0 && (
              <span className="rounded-full bg-[var(--color-teal-50)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-teal-700)]">
                {session.messages.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={session.restoreDrawer}
            aria-label="Restore AI Advisor drawer"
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

  const activeShipmentLabel =
    simRequest?.shipment.shipmentId || planningShipmentId || selectedFreightId || 'None';
  const activeStrategyLabel = simResponse?.recommendedStrategy
    ? `${simResponse.recommendedStrategy.strategyId} · ${simResponse.recommendedStrategy.vehicleId}`
    : 'Not simulated';

  const connectionBadge = (() => {
    switch (session.backendStatus) {
      case 'connected':
        return { variant: 'positive' as const, label: 'Sarvam Connected' };
      case 'degraded':
        return { variant: 'warning' as const, label: 'Partial Config' };
      case 'checking':
        return { variant: 'neutral' as const, label: 'Checking…' };
      default:
        return { variant: 'warning' as const, label: 'Backend Offline' };
    }
  })();

  const isLocalDemoRouting =
    !session.health || session.health.providers.routingEngineSource === 'unconfigured';

  const isBusy =
    session.status === 'processing' ||
    session.status === 'connecting' ||
    session.status === 'requesting_permission';

  return (
    <>
      {/* Subtle backdrop on mobile only so desktop stays interactive */}
      <div
        className="fixed inset-0 z-40 bg-slate-900/30 sm:hidden"
        onClick={session.handleMinimize}
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-modal="false"
        aria-label="VahaniQ AI Advisor voice assistant"
        className="fixed inset-0 z-50 flex flex-col border-l border-[var(--border-default)] bg-white shadow-2xl sm:left-auto sm:w-[440px] lg:w-[460px]"
      >
        {/* Drawer header */}
        <div className="shrink-0 border-b border-[var(--border-default)] bg-[var(--surface-header)] px-4 py-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-teal-700)] text-white">
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                    VahaniQ AI Advisor
                  </h2>
                  <p className="truncate text-[11px] text-[var(--text-muted)]">
                    Sarvam-powered turn-based voice assistant
                  </p>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => void session.checkHealth()}
                aria-label="Refresh voice backend status"
                title="Refresh backend connectivity"
                className="rounded-[var(--radius-sm)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]"
              >
                <RefreshCw
                  className={cn(
                    'h-3.5 w-3.5',
                    session.backendStatus === 'checking' && 'animate-spin',
                  )}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={session.handleMinimize}
                aria-label="Minimize AI Advisor drawer"
                title="Minimize (keeps transcript)"
                className="rounded-[var(--radius-sm)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]"
              >
                <Minus className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={session.handleCloseDrawer}
                aria-label="Close AI Advisor drawer"
                title="Close drawer"
                className="rounded-[var(--radius-sm)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <Badge variant={connectionBadge.variant} className="text-[10px]">
              {connectionBadge.label}
            </Badge>
            {isLocalDemoRouting && (
              <Badge variant="neutral" className="text-[10px]">
                Local Demo Context · Phase 06B
              </Badge>
            )}
            {session.health && (
              <span className="text-[10px] text-[var(--text-subtle)]">
                STT {session.health.providers.sttConfigured ? '✓' : '✕'} · TTS{' '}
                {session.health.providers.ttsConfigured ? '✓' : '✕'}
              </span>
            )}
          </div>
        </div>

        {/* Read-only active context readout from existing stores */}
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-[var(--border-subtle)] bg-white px-4 py-2 text-[10px] text-[var(--text-secondary)]">
          <span className="rounded bg-[var(--surface-muted)] px-1.5 py-0.5 font-medium">
            Shipment: <span className="text-[var(--text-primary)]">{activeShipmentLabel}</span>
          </span>
          <span className="rounded bg-[var(--surface-muted)] px-1.5 py-0.5 font-medium">
            Outbound: <span className="text-[var(--text-primary)]">{activeStrategyLabel}</span>
            {isSimOutdated ? ' (stale)' : ''}
          </span>
          {roundTripSummary && selectedReturnId && (
            <span className="rounded bg-[var(--color-teal-50)] px-1.5 py-0.5 font-medium text-[var(--color-teal-700)]">
              Return: {selectedReturnId}
            </span>
          )}
          {activeDispatchCount > 0 && (
            <span className="rounded bg-[var(--color-emerald-50)] px-1.5 py-0.5 font-medium text-[var(--color-emerald-700)]">
              {activeDispatchCount} assigned
            </span>
          )}
        </div>

        {/* Visualizer & state indicator */}
        <VoiceVisualizer
          status={session.status}
          isRecording={session.recorder.isRecording}
          recordingElapsedSeconds={session.recorder.elapsedSeconds}
          recordingMaxSeconds={session.recorder.maxSeconds}
          sessionStartedAtIso={session.sessionStartedAtIso}
          languagePreference={session.languagePreference}
          detectedLanguage={session.detectedLanguage}
          onLanguageChange={session.setLanguagePreference}
          disabled={isBusy}
        />

        {/* Error banner (non-fabricated honest errors) */}
        {session.error && (
          <div
            role="alert"
            className="mx-4 mt-3 flex items-start gap-2 rounded-[var(--radius-md)] border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-800"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Voice error ({session.error.code})</p>
              <p className="mt-0.5 leading-snug">{session.error.message}</p>
            </div>
          </div>
        )}

        {/* Scrollable transcript */}
        <ConversationTranscript
          messages={session.messages}
          playingMessageId={session.playingMessageId}
          autoplayBlockedMessageId={session.autoplayBlockedMessageId}
          onReplayMessage={session.handleReplayMessage}
          onQuickPrompt={session.handleSendText}
          isBusy={isBusy}
        />

        {/* Optional read-only Phase 06C proposal preview */}
        {session.pendingProposalPreview && (
          <VoiceProposalCard proposal={session.pendingProposalPreview} />
        )}

        {/* Bottom turn-based voice & text controls */}
        <VoiceControls
          status={session.status}
          isRecording={session.recorder.isRecording}
          isMuted={session.isMuted}
          isRecorderSupported={session.recorder.isSupported}
          canRetry={Boolean(session.error?.recoverable)}
          onStartRecording={() => void session.handleStartRecording()}
          onStopAndSend={() => void session.handleStopAndSend()}
          onSendText={(text) => void session.handleSendText(text)}
          onToggleMute={session.handleToggleMute}
          onEndSession={session.handleEndSession}
          onRetry={() => void session.handleRetry()}
        />
      </aside>
    </>
  );
}
