import { useStrategyVoice } from '@/features/voice-agent/hooks/useStrategyVoice';
import { voiceBusy } from '@/features/voice-agent/utils/strategyVoice';
import { ServerProposalCard } from '@/features/voice-agent/components/VoiceProposalCard';
import type { StrategyRevision } from '@/types/strategy.types';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useVoiceSession } from '@/features/voice-agent/hooks/useVoiceSession';
import { VoiceProposalCard } from '@/features/voice-agent/components/VoiceProposalCard';
import type { SimulationResponse } from '@/types/optimization.types';
import { cn, formatCurrencyInr } from '@/utils';

const WAVE_HEIGHTS = [18, 30, 46, 66, 84, 96, 84, 66, 46, 30, 18] as const;

export interface PostSimulationAssistantProps {
  shipmentId: string;
  simulationResponse: SimulationResponse;
  isOutdated: boolean;
  onClose: () => void;
}

/**
 * Contextual post-simulation Fleet Assistant panel:
 * - Mounted STRICTLY inside /fleet-planning AFTER a valid successful simulation.
 * - Reuses the real `useVoiceSession()` hook (Sarvam STT/TTS, VoiceProposalCard,
 *   session lifecycle, route-change cleanup). Zero duplicate voice logic.
 * - Microphone NEVER activates automatically — explicit owner click required.
 * - Summary bullets strictly reflect actual evaluator output (never hardcoded values).
 */
export function PostSimulationAssistant(props: PostSimulationAssistantProps & {revision?: StrategyRevision}) {
  return props.revision ? <BackendAssistant {...props} revision={props.revision}/> : <LegacyAssistant {...props}/>;
}

function BackendAssistant(props: PostSimulationAssistantProps & {revision: StrategyRevision}) {
  const voice = useStrategyVoice(props.revision);
  return <AssistantView {...props} voice={voice}/>;
}

function LegacyAssistant(props: PostSimulationAssistantProps) {
  const voice = useVoiceSession();
  return <AssistantView {...props} voice={voice}/>;
}

function AssistantView({
  voice,
  shipmentId,
  simulationResponse,
  isOutdated,
  onClose,
}: PostSimulationAssistantProps & {voice: ReturnType<typeof useVoiceSession> | ReturnType<typeof useStrategyVoice>}) {
  const [textDraft, setTextDraft] = useState('');

  const rec = simulationResponse.recommendedStrategy;
  const ecoRoute = [rec, ...simulationResponse.alternatives]
    .filter((strategy) => strategy?.tripEstimate && strategy.estimatedCo2Kg != null)
    .sort((a, b) => (a?.estimatedCo2Kg ?? Infinity) - (b?.estimatedCo2Kg ?? Infinity))[0];
  const isBusy = voiceBusy(voice.status);
  const isRecording = voice.recorder.isRecording;
  const isSpeaking = voice.status === 'speaking';
  const isOffline = voice.backendStatus === 'offline';
  const suggestions = [
    rec && {id:'route',text:'Recommend the best route.'},
    rec && {id:'profit',text:'Explain my trip profit.'},
    simulationResponse.alternatives.length > 0 && {id:'compare',text:'Compare all routes.'},
    rec?.trafficDelayMinutes != null && {id:'traffic',text:'Show traffic impact.'},
    rec?.tripEstimate && {id:'emissions',text:'Calculate CO₂ emissions.'},
    rec?.vehicleCapacityKg && {id:'fleet',text:'Optimize my fleet.'},
  ].filter((item): item is {id:string;text:string} => Boolean(item));

  const statusLabel = (() => {
    if (isRecording) return 'Listening…';
    if (isSpeaking) return 'Speaking…';
    if (voice.status === 'connecting') return 'Connecting…';
    if (voice.status === 'transcribing') return 'Transcribing…';
    if (voice.status === 'processing') return 'Processing…';
    if (voice.status === 'recalculating') return 'Recalculating…';
    if (voice.status === 'awaiting_confirmation') return 'Awaiting confirmation';
    if (voice.status === 'error') return 'Error';
    if (voice.status === 'ended') return 'Call ended';
    if (isOutdated) return 'Plan outdated';
    return rec?.tripEstimate?'Estimated plan · not dispatch-ready':'Simulation Ready';
  })();

  const handleMicToggle = () => {
    if (isRecording) {
      void voice.handleStopAndSend();
    } else if (!isBusy) {
      void voice.handleStartRecording();
    }
  };

  const handleTextSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = textDraft.trim();
    if (!cleaned || isBusy) return;
    setTextDraft('');
    void voice.handleSendText(cleaned);
  };

  const handleEndAndClose = () => {
    voice.handleEndSession();
    onClose();
  };

  const transcript = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  },[voice.messages]);
  const recentMessages = voice.messages.slice(-3);

  return (
    <aside
      aria-label="Fleet Assistant"
      className="fleet-planning-assistant-glass fp-assistant-enter flex h-full max-h-full flex-col overflow-hidden"
    >
      {/* Top close action */}
      <div className="flex items-center justify-end px-3 pt-2.5">
        <button
          type="button"
          onClick={onClose}
          aria-label="Minimize Fleet Assistant"
          title="Minimize assistant"
          className="flex h-7 w-7 items-center justify-center rounded-full text-[#334155] hover:bg-white/60"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Central waveform orb (responds ONLY to real recording/speaking states) */}
      <div className="flex flex-col items-center px-4 pb-2">
        <div
          aria-hidden="true"
          className="relative flex h-[112px] w-[112px] items-center justify-center rounded-full border-2 border-white/85 bg-gradient-to-br from-[#2dd4bf]/35 via-[#0d9488]/65 to-[#087568]/85 shadow-[0_10px_28px_-6px_rgba(8,117,104,0.45)]"
        >
          <svg viewBox="0 0 120 80" className="h-14 w-20">
            {WAVE_HEIGHTS.map((baseH, idx) => {
              const liveScale = isRecording
                ? Math.max(0.32, 0.42 + voice.recorder.audioLevel * 0.9)
                : isSpeaking
                  ? 0.85
                  : 0.52;
              const h = Math.max(10, Math.min(72, baseH * liveScale * 0.72));
              const x = 11 + idx * 9;
              const y = 40 - h / 2;
              return (
                <rect
                  key={`fp-bar-${idx}`}
                  x={x}
                  y={y}
                  width={4.6}
                  height={h}
                  rx={2.3}
                  fill="#FFFFFF"
                  className={cn(
                    isSpeaking && 'ai-bar-speak',
                    isBusy && 'ai-bar-process',
                    isRecording && 'transition-[y,height] duration-75',
                  )}
                  style={{
                    transformBox: 'fill-box',
                    transformOrigin: 'center',
                  }}
                />
              );
            })}
          </svg>
        </div>

        <h2 className="font-display mt-2.5 text-lg font-bold tracking-tight text-[#10242d]">
          Fleet Assistant
        </h2>

        <span
          className={cn(
            'mt-1 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold',
            voice.status === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : isOutdated
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-[#087568]/20 bg-white/75 text-[#087568]',
          )}
        >
          {isBusy ? (
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
          )}
          {statusLabel}
        </span>
      </div>

      {/* Grounded Simulation Summary Card + Live Transcript / Proposals */}
      <div ref={transcript} className="flex-1 space-y-2.5 overflow-y-auto px-3.5 py-2 text-xs">
        <div className="rounded-[14px] border border-white/80 bg-white/70 p-3 shadow-[0_4px_14px_rgba(15,49,58,0.05)]">
          <p className="text-[11px] font-semibold text-[#10242d]">
            Fleet plan analyzed for <span className="font-mono">{shipmentId}</span>.
          </p>

          {rec ? (
            <ul className="mt-2 space-y-1.5 text-[11px] text-[#334155]">
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
                <span>
                  {rec.routeProvider === 'synthetic_replay' ? 'Synthetic route' : 'Route'}: <strong>{rec.label.split(' — ')[0]}</strong> ({rec.distanceKm} km,{' '}
                  {rec.travelDurationMinutes} min)
                </span>
              </li>
              {rec.tripEstimate && <li className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>
                  Estimated direct CO₂: <strong>{rec.tripEstimate.estimatedOutboundCo2Kg.toFixed(1)} kg</strong>
                  {ecoRoute && <> · Lowest-emission option: <strong>{ecoRoute.vehicleId}</strong> ({ecoRoute.tripEstimate?.estimatedOutboundCo2Kg.toFixed(1)} kg)</>}
                </span>
              </li>}
              {rec.tripEstimate && rec.trafficDelayMinutes != null && <li className="text-[10px] text-slate-500">
                TomTom delay {rec.trafficDelayMinutes.toFixed(0)} min · modeled traffic fuel {rec.tripEstimate.trafficFuelLitres?.toFixed(2) ?? 'unavailable'} L.
              </li>}
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
                <span>
                  Vehicle: <strong className="font-mono">{rec.vehicleId}</strong> (
                  {rec.ownershipType})
                </span>
              </li>
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
                <span>
                  Modeled Cost: <strong>{formatCurrencyInr(rec.modeledExpenditureInr)}</strong>
                </span>
              </li>
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
                <span>
                  Est. Contrib.:{' '}
                  <strong className="text-[#087568]">
                    {formatCurrencyInr(rec.estimatedContributionInr)}
                  </strong>{' '}
                  ({rec.contributionMarginPercent}%)
                </span>
              </li>
            </ul>
          ) : (
            <p className="mt-1.5 text-[11px] text-[#b45309]">
              {simulationResponse.statusMessage ?? 'No recommendation available.'}
            </p>
          )}
          {rec?.tripEstimate && <div className="mt-2 text-[11px] text-slate-700">
            <strong>Why this route?</strong>
            <p>{simulationResponse.decisionExplanation?.summary}</p>
            {simulationResponse.decisionExplanation?.supportingInsights.map(t=><p key={t}>{t}</p>)}
            {rec.estimatedContributionInr<0 && <p className="text-red-700 font-semibold">Loss-making estimate. Review freight price, return load or hire costs before proceeding.</p>}
          </div>}
        </div>

        {/* Inline voice backend notice (never fakes live STT/TTS!) */}
        {isOffline ? (
          <p className="rounded-[10px] border border-amber-200 bg-amber-50/85 px-2.5 py-1.5 text-[10px] text-amber-800">
            Voice service is offline. Text commands still work through the deterministic evaluator.
          </p>
        ) : null}

        {voice.error ? (
          <p
            role="alert"
            className="rounded-[10px] border border-red-200 bg-red-50/90 px-2.5 py-1.5 text-[10px] text-red-700"
          >
            {voice.error.message}
          </p>
        ) : null}

        {/* Compact recent transcript */}
        {recentMessages.length > 0 ? (
          <div className="space-y-1.5">
            {recentMessages.map((msg) => (
              <div
                key={msg.id}
                className={cn(
                  'rounded-[10px] px-2.5 py-1.5 text-[10.5px] leading-snug',
                  msg.role === 'owner'
                    ? 'ml-4 bg-[#087568]/12 text-[#10242d]'
                    : 'mr-2 border border-white/80 bg-white/75 text-[#334155]',
                )}
              >
                <span className="mr-1 font-semibold">
                  {msg.role === 'owner' ? 'You:' : 'Assistant:'}
                </span>
                {msg.text}
              </div>
            ))}
          </div>
        ) : null}
        {/* Human-in-the-loop planning update card */}
        { 'pending' in voice ? <>
          {voice.pending?.summary && <ServerProposalCard summary={voice.pending.summary} busy={isBusy || isRecording} decide={voice.decide}/>}
          {voice.playAgain && !voice.isMuted && <button disabled={isBusy || isRecording} onClick={voice.playAgain} className="underline">Replay reply</button>}
        </> : voice.pendingProposalPreview ? (
          <VoiceProposalCard
            proposal={voice.pendingProposalPreview}
            isBusy={isBusy}
            onConfirm={(p) => void voice.handleConfirmProposal(p)}
            onReject={(p) => voice.handleRejectProposal(p)}
            onDismiss={voice.handleDismissProposal}
          />
        ) : null}

      </div>

      {/* Compact inline text fallback */}
      <form
        onSubmit={handleTextSubmit}
        className="flex items-center gap-1.5 px-3.5 pb-2"
      >
        <input
          type="text"
          value={textDraft}
          onChange={(e) => setTextDraft(e.target.value)}
          disabled={isBusy || isRecording}
          placeholder="Ask or change constraint…"
          aria-label="Send message to Fleet Assistant"
          className="h-8 min-w-0 flex-1 rounded-full border border-white/85 bg-white/78 px-3 text-[11px] text-[#10242d] placeholder:text-[#647780] focus:border-[#087568] focus:bg-white focus:outline-none"
        />
        <button
          type="submit"
          disabled={!textDraft.trim() || isBusy || isRecording}
          aria-label="Send text instruction"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#087568] text-white disabled:opacity-45"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </form>
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1 px-3.5 pb-2" aria-label="Suggested questions">
          {suggestions.map((suggestion) => (
            <button
              key={suggestion.id}
              type="button"
              disabled={isBusy || isRecording}
              onClick={() => void voice.handleSendText(suggestion.text)}
              className="rounded-full border border-white/85 bg-white/70 px-2.5 py-1 text-[9.5px] font-medium text-[#087568] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {suggestion.text}
            </button>
          ))}
        </div>
      )}

      {/* Bottom circular calling controls (Speaker Mute | Primary Mic | End Call) */}
      <div className="flex items-center justify-center gap-4 border-t border-white/55 px-4 py-3">
        <button
          type="button"
          onClick={voice.handleToggleMute}
          aria-label={voice.isMuted ? 'Unmute assistant audio' : 'Mute assistant audio'}
          title={voice.isMuted ? 'Unmute audio' : 'Mute audio'}
          className={cn(
            'flex h-11 w-11 items-center justify-center rounded-full border border-white/85 bg-white/80 text-[#10242d] shadow-sm transition-colors hover:bg-white',
            voice.isMuted && 'border-amber-200 bg-amber-50 text-amber-800',
          )}
        >
          {voice.isMuted ? (
            <VolumeX className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={handleMicToggle}
          aria-label={isRecording ? 'Stop recording and send' : 'Start voice input'}
          title={isRecording ? 'Stop & send' : 'Speak to Fleet Assistant'}
          className={cn(
            'flex h-14 w-14 items-center justify-center rounded-full text-white shadow-[0_10px_24px_-4px_rgba(8,117,104,0.5)] transition-transform hover:scale-[1.03] disabled:opacity-60',
            isRecording
              ? 'bg-[#dc2626] ring-4 ring-red-200/75'
              : 'bg-gradient-to-br from-[#0d9488] to-[#087568]',
          )}
        >
          {isRecording ? (
            <MicOff className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Mic className="h-5 w-5" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={handleEndAndClose}
          aria-label="End voice session and close assistant"
          title="End session"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[#dc2626] text-white shadow-[0_8px_18px_-4px_rgba(220,38,38,0.45)] transition-transform hover:scale-[1.03]"
        >
          <PhoneOff className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
