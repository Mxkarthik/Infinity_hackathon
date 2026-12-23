import type { StrategyTurn } from '@/types/strategy.types';

export function pendingDecision(turn: StrategyTurn, revision: number, now = Date.now()) {
  const c = turn.confirmation;
  return c.required && c.expectedRevision === revision && c.confirmationId && c.summary &&
    c.expiresAtIso && Date.parse(c.expiresAtIso) > now ? c : null;
}

export function voiceBusy(status: string) {
  return ['connecting','transcribing','processing','recalculating','requesting_permission'].includes(status);
}

// A finished server proposal takes precedence over connection and audio events.
export function voicePhase(phase:string, pending:boolean, error:boolean, speaking:boolean) {
  if (pending && (phase==='ready' || phase==='connecting')) return 'awaiting_confirmation';
  if (phase!=='ready') return phase;
  return error ? 'error' : speaking ? 'speaking' : 'ready';
}
