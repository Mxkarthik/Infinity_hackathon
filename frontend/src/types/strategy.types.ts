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
  comparison: RevisionComparison | null;
}

interface Snapshot {
  vehicleId: string | null;
  routeId: string | null;
  costInr: number | null;
  contributionInr: number | null;
  completionMinutes: number | null;
  slackMinutes: number | null;
}
export interface RevisionComparison {
  before: Snapshot;
  after: Snapshot;
  costSavingInr: number | null;
  contributionImprovementInr: number | null;
  completionChangeMinutes: number | null;
  slackChangeMinutes: number | null;
  changedEvidence: string[];
  trace: string[];
}
export interface StrategyTurn {
  strategyId: string;
  revision: number | null;
  sessionId: string;
  status: string;
  input: { transcript: string | null };
  confirmation: {
    status: string; required: boolean; confirmationId: string | null; summary: string | null;
    expectedRevision: number | null; expiresAtIso: string | null;
    changes: Record<string,unknown> | null;
  };
  reply: { text: string; audio: { available:boolean; base64:string|null; mimeType:string|null; codec:string|null } };
  warnings: string[];
}
