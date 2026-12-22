# Phase 05 optimization API

Send JSON under `/api/v1/optimization`. These endpoints provide decisions only. They do not reserve resources, dispatch vehicles or persist revisions.

| POST path | Body | HTTP 200 response |
| --- | --- | --- |
| /evaluate | One [PlanningRequest](../backend/src/optimization/schemas.js) | Direct [SimulationResponse](../frontend/src/types/optimization.types.ts) |
| /reevaluate | Full replacement PlanningRequest | Same response, recomputed from scratch |
| /allocate | Strict object `{ requests: PlanningRequest[] }` | Allocation below |
| /routes/preview | [Existing preview request](ROUTE_PREVIEW.md) | Unchanged |

Send 1–5 requests per batch, unique shipment IDs, at most 10 distinct vehicle IDs per request. Use the same physical vehicle and driver IDs across shipments. Only confirmed cargo enters allocation. The forecast remainder cannot create a load. Invalid payloads return HTTP 400 with `{status:"error",code:"INVALID_REQUEST",message,issues:[{path,code,message}]}`. Domain decisions use HTTP 200.

## Server evidence

Set FLEET_EVIDENCE_PATH to an absolute private JSON file outside source control and restart the backend, or inject the same array as createApp({fleetEvidence}). The server validates the entire array at startup. Missing or invalid file evidence leaves optimization unresolved. Preview remains available to obtain route IDs for review. Do not accept this array from HTTP clients.

[Exact FleetRecord validation](../backend/src/optimization/candidateBuilder.js) reuses the planning vehicle and [preview truck and toll schemas](../backend/src/routing/schemas.js). Each array element has this shape in TypeScript notation.

```ts
type FleetRecord = {
  shipmentId: string
  origin: string
  destination: string
  confirmedCargoKg: number
  vehicle: PlanningRequest["vehicleCandidates"][number]
  source: string
  verifiedAtIso: string
  validUntilIso: string
  isSynthetic: boolean
  availabilityStatus?: "available" | "unconfirmed" | "maintenance" | "in_transit" | "unavailable"
  compatibleCategories?: string[]
  approvedRouteIds?: string[]
  prohibitedRouteIds?: string[]
  truckProfile?: {
    heightMetres?: number, widthMetres?: number, lengthMetres?: number,
    grossVehicleWeightKg?: number, axleCount?: number, axleWeightKg?: number
  }
  paidDutyMinutes?: number | null
  toll?: TollOptions // same vehicleClass, paymentMethod and optional manual[] as preview
  quotationScope?: {
    quotationId: string, vehicleId: string, shipmentId: string,
    origin: string, destination: string, currency: "INR"
  }
}
```

Use ISO 8601 timestamps with timezone. Supply exactly one matching record per shipment ID, lane names, confirmed kg and vehicle ID. The snapshot supplies actual vehicle, driver, quote and paid duty. Request vehicle IDs select the pool. Client eligibility, supplied quotes and shipment toll assumptions cannot establish feasibility or override server quotes. Request operational rates, mileage override and revenue remain scenario inputs. All expenditure is recalculated. Flag illustrative records as synthetic.

Provide availability, full truck dimensions, loaded gross kg, axle count and verified route clearances for that truck and load. TomTom alone cannot establish all truck permissions. Use approvedRouteIds only after checking the exact directed preview route including any low emission restrictions. Prohibitions win. Changed geometry requires renewed approval. Supply a matching quotationScope for spot vehicles. Validity must extend beyond departure. Missing repositioning evidence, ambiguous records, unknown traffic, unsupported sections or uncovered unknown charges leave the candidate unresolved. Driver duty must cover the larger of completion and explicit paid minutes. The two loading duration fields must agree. Availability and duty checks always apply. Specify pins via hardConstraints.pinnedVehicleId and ownership via vehicleSelectionMode. Budget is a preference. Toll avoidance is sent to routing.

## Decisions

Single success ranks complete feasible routes by incremental paise, completion minutes then lexicographic JSON ID of [shipmentId,vehicleId,routeId]. Alternatives follow the same order. Additional financialComparison entries contain strategyId and additionalCostInr relative to the winner. Rejected candidates carry status and reasons. Unresolved rows limit the recommendation to evaluated eligible choices. No eligible choice with outstanding evidence gives insufficient_data. Established infeasibility gives no_feasible_plan. Zero revenue has an undefined margin, so single evaluation returns insufficient_data under the numeric frontend margin contract. Batch cost minimization can still operate.

Allocation has this direct shape. Monetary totals are integer paise, including savings against the greedy assignment in request order. Null indicates no corresponding complete assignment or baseline.

```ts
type Evidence = {
  shipmentId: string, vehicleId: string | null, driverId: string | null, routeId: string | null,
  ownershipType: "leased" | "spot" | null, evaluatedAtIso: string,
  fleetSource: string | null, fleetVerifiedAtIso: string | null, fleetValidUntilIso: string | null,
  routeProvider: string | null, routeRetrievedAtIso: string | null, departureTimeIso: string | null,
  trafficExpiresAtIso: string | null, trafficDataStatus: string | null, routeWarnings: string[],
  tollResult: PreviewTollResult | null, financialEvaluation: PreviewFinancialEvaluation | null,
  isSyntheticMetrics: boolean
}
type Allocation = {
  status: "success" | "insufficient_data" | "no_feasible_plan"
  assignments: (Evidence & { candidateId: string, costPaise: number })[]
  rejectedCandidates: (Evidence & { id: string, label: string, status: "infeasible" | "unresolved", reasons: string[] })[]
  bestFeasiblePaise: number | null
  greedyPaise: number | null
  savingsPaise: number | null
  search: {
    exploredNodes: number, prunedNodes: number, completed: boolean,
    termination: "completed" | "node_limit" | "time_limit",
    optimalityEstablished: boolean, unresolved: boolean, durationMs: number
  }
  scope: string
  warnings: string[]
}
```

The solver minimizes the sum of selected incremental costs. Exactly one option per shipment, at most one use per driver and vehicle. Each option must fit within floor(MAX_SAFE_INTEGER / shipment count) paise. The search visits smallest option sets first. At each node it sums the cheapest available option per remaining shipment while relaxing mutual conflicts. This lower bound safely prunes branches that cannot improve the incumbent. Pruning counts include skipped conflicts. With n loads and k options per load, worst-case search visits O(k^n) nodes with O(nk) bound work per node and O(nk) storage excluding route data.

Up to three routes per vehicle. Search budgets are 100,000 visited nodes and 250 ms of solver time, excluding provider calls. A cutoff may return a complete incumbent with success. Check search.optimalityEstablished before claiming a minimum within the supplied pool. It requires completed search, an assignment and no unresolved rows. A cutoff without an incumbent returns insufficient_data. A completed search without an assignment or unknown rows returns no_feasible_plan. Assignments are keyed by shipmentId, independent of response order.

[Executable synthetic examples](../backend/test/optimization.test.js) exercise HTTP requests, provider fixtures, timeouts and independent exhaustive verification.
