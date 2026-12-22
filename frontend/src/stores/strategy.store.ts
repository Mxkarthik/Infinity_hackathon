import { create } from 'zustand';
import { createStrategy, newStrategyOperation, StrategyTransportError, type StrategyOperation } from '@/services/api/strategy.api';
import type { StrategyRevision } from '@/types/strategy.types';
import type { PlanningRequest } from '@/features/fleet-allocation/types/planning.types';

// One authoritative envelope. IDs, domain status, provenance and result come from this same revision.
interface StrategyState {
  instructions: Record<number,string>;
  active: StrategyRevision | null;
  loading: boolean;
  error: StrategyTransportError | null;
  pending: StrategyOperation | null;
  run: (request: PlanningRequest) => Promise<void>;
}

export const useStrategyStore = create<StrategyState>((set,get) => ({
  instructions:{}, active:null, loading:false, error:null, pending:null,
  async run(request) {
    if (get().loading) return;
    const retry = get().pending;
    const operation = retry?.request.requestId === request.requestId ? retry : newStrategyOperation(request);
    set({instructions:{},active:null, loading:true, error:null, pending:operation});
    try {
      const active = await createStrategy(operation);
      set({active, loading:false, pending:null});
    } catch (err) {
      set({loading:false, error:err instanceof StrategyTransportError ? err :
        new StrategyTransportError('Strategy creation failed. Check the server and retry.',0)});
    }
  },
}));
