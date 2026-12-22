export interface Allocation {
  status: 'success' | 'insufficient_data' | 'no_feasible_plan';
  assignments: {
    shipmentId: string; vehicleId: string; ownershipType: 'leased' | 'spot';
    driverId: string; costPaise: number; isSyntheticMetrics: boolean;
  }[];
  rejectedCandidates: {
    id: string; shipmentId: string; vehicleId: string | null; status: 'infeasible' | 'unresolved'; reasons: string[];
  }[];
  greedyPaise: number | null;
  bestFeasiblePaise: number | null;
  savingsPaise: number | null;
  search: {
    completed: boolean; termination: 'completed' | 'time_limit' | 'node_limit';
    exploredNodes: number; prunedNodes: number; optimalityEstablished: boolean;
    unresolved: boolean; durationMs: number;
  };
  scope: string;
  warnings: string[];
}
