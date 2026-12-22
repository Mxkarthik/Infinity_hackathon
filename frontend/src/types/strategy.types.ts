import type { PlanningRequest } from '@/features/fleet-allocation/types/planning.types';
import type { SimulationResponse, SimulationStatus } from './optimization.types';

export interface StrategyRevision {
  strategyId: string;
  revision: number;
  parentRevision: number | null;
  request: PlanningRequest;
  result: SimulationResponse;
  evaluatedAtIso: string;
  status: SimulationStatus;
  constraintResults: SimulationResponse['constraintResults'];
  provenance: SimulationResponse['metadata'] & {
    fleetSnapshotAvailable: boolean;
    planningSource: PlanningRequest['metadata']['source'];
    requestLabel: string;
  };
  changes: Record<string, unknown>;
  reason: string | null;
  ownerToll: Record<string, unknown> | null;
  comparison: Record<string, unknown> | null;
}
