# Versioned strategy API for frontend and voice integration

These endpoints store single-shipment decision snapshots. They never dispatch, reserve capacity or book shipments. The existing [optimization API](OPTIMIZATION_API.md) remains stateless.

## Controlled local demo only

The application has no account authentication. These four routes require a loopback socket, a server-configured STRATEGY_DEMO_TOKEN of at least 32 characters and a matching Authorization bearer header. Use a random private token for one operator. Empty configuration disables access. Keep the server isolated, do not forward it through a proxy and never bundle the token in frontend code or send it to a voice provider. For a controlled local test, supply credentials at runtime. This shared credential cannot identify individual users. A production deployment needs authenticated principals and tenant authorization.

Use JSON and base path `/api/v1/strategies`. Both POST operations require an `Idempotency-Key` with 1–128 ASCII letters, digits, periods, underscores, colons or hyphens. Generate a new UUID per logical write and retain it across retries.

| Method and relative path | Request | Success |
| --- | --- | --- |
| POST / | Direct [PlanningRequest](../backend/src/optimization/schemas.js), same as evaluate | 201 revision 1 |
| GET /:strategyId | No body | 200 latest revision, including failed evaluations |
| POST /:strategyId/reevaluate | Expected revision, changes and reason below | 200 new revision |
| GET /:strategyId/revisions | No body | 200 `{ "revisions": [...] }` in ascending order |

Example local shell using a validated planning request file and an already configured private environment variable:

```sh
base=http://127.0.0.1:4000/api/v1/strategies
curl -H "Authorization: Bearer $STRATEGY_DEMO_TOKEN" \
  -H "Idempotency-Key: $CREATE_KEY" -H "Content-Type: application/json" \
  --data-binary @planning.json "$base"
```

Use the returned strategyId for subsequent calls. A strategyId identifies a history. The nested result.simulationId identifies one evaluation and result.recommendedStrategy.strategyId identifies its selected candidate.

## Revised inputs

```json
{
  "expectedRevision": 1,
  "changes": { "dieselPriceInrPerLitre": 98 },
  "reason": "Updated fuel price provided by owner"
}
```

Use a positive integer revision, 1–500 character reason and at least one of the following fields. All objects reject additional fields. The server constructs a copy and validates the complete request again.

| Change | Meaning |
| --- | --- |
| dieselPriceInrPerLitre, petrolPriceInrPerLitre, freightRevenueInr | Nonnegative INR amounts up to 10 billion |
| deliveryDeadlineIso | Shipment deadline, ISO datetime with zone |
| latestDeliveryDeadlineIso | Independent hard deadline, ISO datetime with zone |
| deliveryAllowanceMinutes | Positive duration. The strictest applicable deadline wins |
| confirmedCargoKg | Positive kg up to 1 billion. Updates confirmed shipment and demand and recalculates forecast remainder. Independent minimum payload stays unchanged |
| vehicleSelectionMode | automatic, leased_only or spot_only |
| pinnedVehicleId | Existing candidate ID or null to release a pin |
| allowTollRoads | Boolean routing preference |
| ownerToll | One confirmation described below |
| refreshEvidence | Literal true for a refresh without changing planning fields |

Use both deadline fields when intentionally changing both limits. Forecast demand never creates a shipment. Availability, quotation, route geometry, eligibility and financial totals cannot be patched. For availability and quote changes update the trusted fleet source and submit refreshEvidence. Each write reloads FLEET_EVIDENCE_PATH or calls the injected resolveFleetEvidence(request), validates the snapshot and runs the existing candidate, routing, toll and financial pipeline for applicable vehicles. Provider calls remain subject to existing deduplication and evidence checks. Missing matching evidence can produce insufficient_data. A changed load needs evidence for the new weight.

### Owner toll

Use the exact previous candidate vehicleId and routeId, including from rejectedCandidates when uncovered tolls prevented a recommendation. The following field types describe the value of changes.ownerToll.

```ts
type OwnerToll = {
  vehicleId: string
  routeId: string
  vehicleClass: string // 2AxlesTruck through 9AxlesTruck
  paymentMethod: "FASTag" | "cash"
  totalTollInr: number // 0 through 10 billion
  confirmedAtIso: string
  expiresAtIso: string
  ownerConfirmed: true
  evidence: string // 1–200 characters
}
```

Confirmation must have occurred by evaluation time and remain valid through estimated arrival. Do not combine it with a weight change. One active owner confirmation is carried forward until replaced, expired or invalidated by a load change. It never updates the shared fleet. The provider checks geometry, truck class, payment and expiry. A different route does not inherit the charge. A newer trusted confirmation takes precedence. Existing official and dataset evidence retain priority over owner fallback. Inspect the actual candidate tollResult and financialEvaluation to see whether the confirmation applied. A quote covering tolls still prevents double counting.

## Returned revision

Each record contains strategyId, revision, parentRevision (null on creation), request, changes, reason, ownerToll, evaluatedAtIso, provenance, status, constraintResults, result and comparison. Revision 1 preserves the original validated request. Each later request is a complete revised snapshot. The result is the existing SimulationResponse with candidate evidence, warnings and rejections. Provenance includes the simulation metadata, planning source and fleet snapshot availability. A loaded fleet does not imply matching vehicle evidence.

Status is success, no_feasible_plan or insufficient_data. All three append a revision. Earlier recommendations remain historical. Never use an older recommendation as an automatic fallback. On creation comparison is null. Subsequent comparisons use the immediately preceding revision, including if it failed.

Example comparison excerpt from the synthetic fuel test, with travel time also increasing by five minutes:

```json
{
  "before": { "costInr": 3050, "contributionInr": 1450 },
  "after": { "costInr": 3110, "contributionInr": 1390 },
  "costSavingInr": -60,
  "costSavingPercent": -1.97,
  "contributionImprovementInr": -60,
  "completionChangeMinutes": 5,
  "slackChangeMinutes": -5
}
```

Both snapshots also expose status, vehicleId, driverId, routeId, marginPercent, distanceKm, completionMinutes, slackMinutes, utilizationPercent, violations (candidate findings with status and reasons) and violatedConstraints (IDs). Distinguish unresolved findings from proven violations. Additional differences include marginChangePoints, distanceChangeKm and utilizationChangePoints. Changes are after minus before except savings, which are before minus after. Savings percentage uses previous cost and is null for zero prior cost. Missing operands yield null. Monetary differences use integer paise. Contribution excludes committed lease expenditure.

Use comparison.trace for deterministic explanations. proposedFields lists requested inputs. changedEvidence compares observable selected candidate fields when both recommendations exist, including provider timestamps, tolls and traffic duration. Timestamp differences alone do not prove that a price changed. The comparison is observational and cannot isolate causal effects. Preserve synthetic labels and warnings. Sonu can render snapshots side by side. Aditya can propose allowlisted fields, obtain explicit confirmation in the client and submit one write per confirmed action. The server does not infer identity, interpret speech or implement a separate confirmation queue.

## Concurrency, errors and retention

Only the latest revision can be extended. The repository rechecks expectedRevision at append after asynchronous evaluation. Same owner, operation scope (creation or specific strategy), key and validated body replay the original response even after newer revisions. Concurrent identical calls share work. Failed writes release their key. After a conflict fetch the latest snapshot and review proposed changes before submitting a new key.

| HTTP | Meaning |
| --- | --- |
| 400 | Invalid request or key, invalid pin, toll time, vehicle class or route |
| 401 / 403 | Invalid credential or disabled/nonlocal demo |
| 404 | Missing or inaccessible strategy |
| 409 | REVISION_CONFLICT or IDEMPOTENCY_KEY_REUSED |
| 503 | STRATEGY_BUSY or STRATEGY_CAPACITY |
| 500 | Unexpected strategy error |

The injectable repository keeps defensive copies in a single Node process. Limits are 32 strategies, 16 revisions each, eight pending writes and 32 MiB of serialized records. Full storage rejects new writes without discarding history. Restarting loses all records and replay keys. These limits do not bound total process memory. This repository is unsuitable for distributed production deployment. A persistent replacement must atomically enforce ownership, revision checks, history retention and idempotency.
