import type { Allocation } from '@/types/allocation.types';
import type { Lane, Forecast, Metrics } from '@/types/demand.types';

export const replayDate = '2025-07-30';
export const lanes = [
  ['Anakapalli','Hyderabad'], ['Hyderabad','Anakapalli'], ['Anakapalli','Visakhapatnam'],
] as const;

export function reverseLane(lane: Lane): Lane {
  return {...lane, originHub: lane.destinationHub, destinationHub: lane.originHub};
}

export function checkLane(lane: Lane, row: Forecast | Metrics) {
  if (!row || row.originHub !== lane.originHub || row.destinationHub !== lane.destinationHub ||
      row.cargoCategory !== lane.cargoCategory || row.predictionDate !== lane.predictionDate ||
      !Array.isArray(row.provenance?.sources) || !Array.isArray(row.warnings) ||
      !['success', 'insufficient_data'].includes(row.status) ||
      (row.status === 'success' && (typeof row.isSynthetic !== 'boolean' ||
        !row.selectedModel || !row.performance?.[row.selectedModel] || !row.partitions))) {
    throw new Error('Forecast evidence does not match the requested lane.');
  }
}

export function allocationDisplay(result: Allocation) {
  const s = result.search;
  const proven = result.status === 'success' && result.assignments.length > 0 &&
    s.completed && s.termination === 'completed' && s.optimalityEstablished && !s.unresolved &&
    !result.rejectedCandidates.some(row => row.status === 'unresolved');
  const {greedyPaise, savingsPaise} = result;
  return { proven, percent: greedyPaise && savingsPaise !== null
    ? (100 * savingsPaise / greedyPaise).toFixed(2) + '%' : null };
}

export function displayPaise(value: number | null) {
  if (value === null || !Number.isSafeInteger(value)) return 'Unavailable';
  return new Intl.NumberFormat('en-IN', {style:'currency', currency:'INR',
    minimumFractionDigits:0, maximumFractionDigits:2}).format(value / 100);
}
