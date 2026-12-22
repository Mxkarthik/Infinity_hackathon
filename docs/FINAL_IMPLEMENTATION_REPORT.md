# VahaniQ | Phase 09F acceptance

**Verdict.** Ready for a controlled hackathon with typed input. Physical speech requires an operator rehearsal. Production and dispatch are blocked. See [the runbook](HACKATHON_DEMO_RUNBOOK.md).

## Acceptance evidence

| Capability | Classification | Observed result |
|---|---|---|
| Dashboard and synthetic catalog | Controlled synthetic demonstration verified | Overview showed six synthetic listings. Corrected obsolete regional forecast wording. |
| Authenticated browser and text conversation | Live verified | Existing approved loopback session. Groq explained LT-001 without a write. Audio reply available. |
| Strategy and finance | Controlled synthetic demonstration verified | Browser strategy a2068e7a-3764-48a9-9ffc-85634e5d54d4 retained revision 1 at ₹3,050 cost and ₹1,450 contribution during the proposal. Confirmation changed ₹95/L to ₹98/L, yielding revision 2 at ₹3,110 and ₹1,390. Fleet Dispatch showed both entries. Synthetic evaluation clock is fixed at 2030-01-01T02:30:00Z. |
| Speech providers | Live verified | Groq classification and Sarvam synthesis succeeded. Prior Phase 09E used synthesized input through STT and multipart transport. |
| Physical mic, human transcription and audible playback | Pending manual verification | Permission, input device, human speech and speaker output require an operator. |
| Forecast and assignment | Controlled synthetic demonstration verified | Independent historical replay and isolated solver fixture below. |
| Truck route preview | Live verified | TomTom responded to synthetic truck parameters. No replay geometry was attached. |
| Operational eligibility and tariff certainty | Blocked by missing operational evidence | Private fleet array contained zero records. No real availability, route approval or official directional price established. |
| Failure and access controls | Automated tests passed | Fixture and direct checks below. |

## Forecast and assignment

General cargo, synthetic-demo-v1, 30 July 2025. Forward Anakapalli to Hyderabad measured 7,137.85 kg, reverse 3,837.93 kg and Anakapalli to Visakhapatnam 4,867.43 kg. The local reverse lane was unavailable. With 6,000 kg confirmed, 1,137.85 kg remained unconfirmed. Available leased capacity of 7,000 kg left a 137.85 kg shortage. The 500 kg secured spot scenario required zero additional kg. FR-001 remained 8 t. This scenario makes no booking or reservation.

| Hyderabad outbound model | Validation MAE kg | Test MAE kg | Test RMSE kg | Test WAPE |
|---|---:|---:|---:|---:|
| Seasonal naïve | 1823.46 | 1325.54 | 3386.07 | 15.07% |
| Moving average | 2525.78 | 2699.70 | 4041.01 | 30.69% |
| Ridge | 1240.08 | 1412.07 | 2898.18 | 16.05% |

Ridge won validation. Seasonal naïve had lower held-out MAE. Empirical ranges have no coverage guarantee.

The protected fixed-cost [replay](../backend/src/optimization/allocationReplay.js) calls solveAssignment. Shipment A used spotA at ₹12,000 and B used shared leased at ₹10,000. Greedy ₹26,000 versus exact ₹22,000 saved ₹4,000 (15.38%). Five explored nodes and two pruned. Completed, no unresolved evidence in this fixture, minimum proven for this pool only.

## Routing and timing

Live Anakapalli to Visakhapatnam preview at 2026-12-22T20:17:17.490Z used an illustrative 3-axle, 14,000 kg gross truck, 3 m high, 2 m wide and 8 m long, departure five minutes ahead and FASTag. All reported zero delay. The 24.697 km route took 41.53 min with 539 points. The dataset estimated ₹255 with DIRECTIONAL_TARIFF_NOT_VERIFIED. The 39.006 km and 53.604 km alternatives took 73.02 and 89.42 min with 811 and 1,043 points. Both had unknown tolls and partial costs. The first preview without a payment profile had null tolls throughout. The separate FR-001 simulation uses fictional 100 km and ₹250 toll with no geometry.

Single samples in milliseconds from Node performance.now around awaited calls on the existing local services. No browser rendering or throughput guarantees.

| Measurement | ms |
|---|---:|
| Loopback strategy POST including first connection | 22.28 |
| Loopback forecast POST | 12.52 |
| In-process allocation replay including mapping | 0.81 |
| Solver internal duration within that call | 0.136 |
| Groq interpreter alone, truck question | 1296.54 |
| Voice text proposal including Groq, no TTS | 1116.28 |
| Voice confirmation and re-evaluation, no TTS | 5.45 |
| Sarvam TTS alone, short English question | 1119.27 |
| Truck preview with FASTag profile | 1791.45 |

## Reliability and release checks

- Backend npm test passed 199/199. Frontend npm test passed 78 legacy checks plus 11 Node tests (89 total). Zero failures. npm run typecheck, npm run build and git diff --check passed. Vite warned about chunks exceeding 500 kB.
- Direct checks rejected empty text and returned CHECK_UNITS for ambiguous Diesel 98 with a fixture interpreter. A repeated live confirmation returned INVALID_OR_EXPIRED_CONFIRMATION. Automated fixtures cover cancellation, expiration, stale and simultaneous decisions, impossible deadlines, missing fleet records, unknown tolls, backend connectivity, Groq errors and Sarvam STT/TTS failures. TTS failure preserves revision and text. Browser showed missing geometry explicitly.
- Both local environment files ignored and untracked. No staged files. Scanned build files against the four configured credential values with no matches. Proxy limits paths and methods, validates loopback, Host, Origin, session and CSRF, and injects strategy authorization only on scoped routes. Synthetic evaluation and allocation have no dispatch action.
- Existing Phase 09E tracked and untracked files remain in the worktree. Include both new voice hook and helper when reviewing a commit. No Git publication performed. Single-owner local auth, volatile storage, synthetic data and absent operational clearance preclude production use.
