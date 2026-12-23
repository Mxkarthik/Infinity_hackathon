import { useEffect, useRef, useState } from 'react';
import { usePlanningStore } from '@/stores/planning.store';
import { useStrategyStore } from '@/stores/strategy.store';
import { getStrategy, StrategyTransportError } from '@/services/api/strategy.api';
import { strategyTurn } from '@/services/api/voice.api';
import type { StrategyRevision, StrategyTurn } from '@/types/strategy.types';
import { useVoiceRecorder } from './useVoiceRecorder';
import { useAudioPlayback } from './useAudioPlayback';
import { pendingDecision, voicePhase } from '../utils/strategyVoice';

export function useStrategyVoice(row: StrategyRevision) {
  const [session] = useState(()=>crypto.randomUUID());
  const [phase,setPhase] = useState('connecting');
  const [isMuted,mute] = useState(false);
  const [error,fail] = useState<Error|null>(null);
  const [messages,setMessages] = useState<{id:string;role:string;text:string}[]>([]);
  const [turn,setTurn] = useState<StrategyTurn|null>(null);
  const [pending,setPending] = useState<StrategyTurn['confirmation']|null>(null);
  const instruction = useRef('');
  const locked = useRef(false);
  const mounted = useRef(false);
  const playback = useAudioPlayback({muted:isMuted});
  useEffect(()=>{
    mounted.current=true;
    setPhase('ready');
    return ()=>{mounted.current=false;};
  },[]);
  useEffect(()=>{
    if (!pending?.expiresAtIso) return;
    const timer=setTimeout(()=>{
      setPending(null);
      fail(new Error('Proposal expired. Please repeat the instruction.'));
    },Math.max(0,Date.parse(pending.expiresAtIso)-Date.now()));
    return ()=>clearTimeout(timer);
  },[pending]);

  const current = () => useStrategyStore.getState().active === row &&
    usePlanningStore.getState().preparedRequest?.requestId === row.request.requestId;

  async function refresh(minimum:number, confirmed=false) {
    const latest = await getStrategy(row.strategyId);
    if (!current()) return false;
    if (latest.revision < minimum || latest.request.requestId !== row.request.requestId)
      throw Error('Revision mismatch. Check decision history.');
    if (latest.revision > row.revision) {
      const {shipment,operationalCosts,constraints,demand}=latest.request;
      usePlanningStore.setState({preparedRequest:latest.request,shipment,operationalCosts,constraints,
        forecastLaneDemandKg:demand.forecastLaneDemandKg});
      useStrategyStore.setState(state=>({
        active:latest,
        instructions:confirmed && latest.revision===minimum && instruction.current
          ? {...state.instructions,[minimum]:instruction.current} : state.instructions,
      }));
    }
    return latest.revision === minimum;
  }

  async function play(response:StrategyTurn) {
    const a=response.reply.audio;
    if (!a.available || !a.base64 || isMuted) return;
    await playback.playMessage(session,{base64:a.base64,codec:a.codec ?? '',mimeType:a.mimeType ?? 'audio/mpeg',dataUrl:''});
  }

  async function send(input:Parameters<typeof strategyTurn>[3]) {
    const decision = typeof input !== 'string' && !(input instanceof Blob);
    if (!current() || !mounted.current || locked.current || (decision && !pending)) return;
    locked.current=true;
    playback.stop();
    fail(null);
    const audioInput = input instanceof Blob;
    setPhase(decision?'recalculating':audioInput?'transcribing':'processing');
    setPending(null);
    setTurn(null);
    try {
      const reply = await strategyTurn(row.strategyId,session,!isMuted,input,pending?.confirmationId ?? undefined,
        audioInput?()=>setPhase('processing'):undefined);
      if (!current()) return;
      if (reply.strategyId!==row.strategyId || reply.sessionId!==session || reply.revision===null ||
          reply.revision<row.revision) throw Error('Select a current strategy or run simulation again.');
      if (reply.revision>row.revision && !await refresh(reply.revision,reply.confirmation.status==='confirmed'))
        throw Error('Strategy changed. Review the latest revision.');
      if (!mounted.current) return;
      setTurn(reply);
      const proposal = pendingDecision(reply,reply.revision);
      if (proposal && proposal.confirmationId!==pending?.confirmationId)
        instruction.current=reply.input.transcript ?? '';
      setPending(proposal);
      if (reply.confirmation.required && !proposal) fail(Error('Proposal expired. Please repeat the instruction.'));
      const text = reply.input.transcript ?? (decision ? input.decision : '');
      setMessages(old=>[...old,{id:crypto.randomUUID(),role:'owner',text},
        {id:crypto.randomUUID(),role:'assistant',text:[reply.reply.text,...reply.warnings].join(' ')}]);
      void play(reply).catch(()=>fail(Error('Audio unavailable. See text response.')));
    } catch (e) {
      if (!current()) return;
      let message = e instanceof Error ? e.message : 'Voice request failed.';
      if (pending || (e instanceof StrategyTransportError && e.status===409)) {
        try {
          const unchanged=await refresh(row.revision);
          message=unchanged?'Decision expired or unconfirmed. Review history before proposing again.':'Latest revision loaded. Review before continuing.';
        } catch { message='Outcome unknown. Check Decision History before retrying.'; }
      }
      fail(Error(message));
    } finally {
      locked.current=false;
      setPhase('ready');
    }
  }

  const recorder=useVoiceRecorder({onAutoStop:(audio,err)=>{
    if (audio) void send(audio.blob);
    else {setPhase('ready');fail(Error(err?.message ?? 'Please type the instruction.'));}
  }});
  return {
    recorder, isMuted, messages, error, pending, playAgain:turn?.reply.audio.available ? ()=>play(turn) : null,
    backendStatus:'online',
    status:voicePhase(phase,Boolean(pending),Boolean(error),playback.isPlaying),
    handleToggleMute(){playback.stop();mute(!isMuted);},
    handleEndSession(){playback.stop();recorder.cancelRecording();},
    async handleStartRecording(){
      playback.stop();fail(null);setPhase('requesting_permission');
      const result=await recorder.startRecording();
      if (!mounted.current) recorder.cancelRecording();
      if (!result.started) fail(Error(result.error?.message ?? 'Microphone unavailable. Use text.'));
      setPhase('ready');
    },
    async handleStopAndSend(){
      const audio=await recorder.stopRecording();
      if (audio) await send(audio.blob);
      else fail(Error('No audio. Please type the instruction.'));
    },
    handleSendText:send,
    decide:(decision:'confirm'|'cancel')=>send({decision}),
  };
}
