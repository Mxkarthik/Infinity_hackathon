import { create } from 'zustand';
import type { Forecast, Lane, Metrics, ScenarioInputs } from '@/types/demand.types';
import { forecast, modelMetrics } from '@/services/api/demand.api';
import { reverseLane } from '@/features/fleet-planning/planningInsights';

interface DemandState {
  loading: boolean;
  error: unknown;
  report: { forward: Forecast; reverse: Forecast; metrics: Metrics } | null;
  clear: () => void;
  load: (lane: Lane, inputs: ScenarioInputs) => Promise<void>;
}

let generation = 0;
export const useDemandStore = create<DemandState>((set) => ({
  loading: false, error: null, report: null,
  clear() {
    generation++;
    set({loading:false, error:null, report:null});
  },
  async load(lane, inputs) {
    const run = ++generation;
    set({loading:true, report:null, error:null});
    try {
      // Establish the operator session before issuing concurrent reads.
      const forward = await forecast(lane, inputs);
      if (run !== generation) return;
      const [reverse, metrics] = await Promise.all([forecast(reverseLane(lane)), modelMetrics(lane)]);
      if (forward.selectedModel !== metrics.selectedModel || forward.status !== metrics.status ||
          forward.isSynthetic !== metrics.isSynthetic ||
          JSON.stringify(forward.provenance) !== JSON.stringify(metrics.provenance)) {
        throw new Error('History changed during evaluation. Run the forecast again.');
      }
      if (run === generation) set({loading:false, report:{forward, reverse, metrics}});
    } catch (error) {
      if (run === generation) set({loading:false, error});
    }
  },
}));
