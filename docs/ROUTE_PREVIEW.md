# Truck route preview for Sonu

POST JSON to `/api/v1/optimization/routes/preview` (append `/optimization/routes/preview` to the application API base). This is an on-demand preview. See the [optimization API](OPTIMIZATION_API.md) for evaluation, reevaluation and batch allocation with verified fleet evidence. Never copy a partial subtotal into a strategy total.

## Request

Use the existing PlanningRequest from frontend/src/features/fleet-allocation/types/planning.types.ts. Only here, shipment.originCoordinates and shipment.destinationCoordinates may be omitted. Supply them whenever possible. Missing coordinates invoke TomTom geocoding in India. A 422 ambiguity requires choosing a precise point and resubmitting. Do not send null coordinates.

```ts
type PreviewRequest = {
  request: Omit<PlanningRequest,"shipment"> & {
    shipment: Omit<PlanningRequest["shipment"],"originCoordinates"|"destinationCoordinates"> & {
      originCoordinates?: Point
      destinationCoordinates?: Point
    }
  }
  vehicles: {
    vehicleId: string
    paidDutyMinutes?: number | null
    toll?: TollOptions
    truckProfile?: {
      heightMetres?: number
      widthMetres?: number
      lengthMetres?: number
      grossVehicleWeightKg?: number
      axleCount?: number
      axleWeightKg?: number
    }
  }[]
}
type Point = { latitude: number, longitude: number }
```

Select 1–20 distinct IDs from request.vehicleCandidates. Supply actual dimensions (0.01–100 metres), positive integer kilograms and positive integer axle count. Gross weight includes the loaded truck. Omit unavailable values. Paid duty applies to every alternative for that vehicle. Leave it absent if unknown or variable by route. The backend never assumes a payment policy. Never send credentials or quote authorizations. For tolls use only the vehicle-specific options below.

## HTTP 200 body

```ts
type LocationEvidence = {
  coordinates: Point
  source: "planning_request" | "tomtom"
  retrievedAtIso: string | null
}
type PreviewResponse = {
  requestId: string
  evaluatedAtIso: string
  locations: { origin: LocationEvidence, destination: LocationEvidence }
  candidates: Candidate[]
}
type TruckClass = "2AxlesTruck" | "3AxlesTruck" | "4AxlesTruck" |
  "5AxlesTruck" | "6AxlesTruck" | "7AxlesTruck" | "8AxlesTruck" | "9AxlesTruck"
type Payment = "FASTag" | "cash"
type TollOptions = {
  vehicleClass: TruckClass
  paymentMethod: Payment
  manual?: {
    routeId: string
    vehicleClass: TruckClass
    paymentMethod: Payment
    totalTollInr: number
    ownerConfirmed: true
    confirmedAtIso: string
    expiresAtIso: string
    evidence: string
  }[]
}
type TollCore = {
  routeId: string
  currency: "INR"
  source: "not_evaluated" | "dataset" | "nhai" | "owner_confirmed"
  status: "verified" | "estimated" | "unavailable" | "not_applicable"
  totalTollInr: number | null
  retrievedAtIso: string
}
type Toll = TollCore & {
  vehicleClass: TruckClass | null
  paymentMethod: Payment | null
  complete: boolean
  warnings: string[]
  latencyMs: number | null
  snapshotDate?: string
  potentialPlazas?: {
    plazaId: string
    plazaName: string
    distanceMetres: number
    bearingDegrees: number
  }[]
  plazas: {
    distanceMetres?: number
    bearingDegrees?: number
    plazaId: string
    plazaName: string
    amountInr: number
    validFromIso: string | null
    validUntilIso: string | null
    direction?: string
    sourceUrl?: string
    verifiedAtIso?: string | null
    vehicleClass?: TruckClass
    paymentMethod?: Payment
  }[]
  coverageSourceUrl?: string
  coverageVerifiedAtIso?: string
  confirmedAtIso?: string
  expiresAtIso?: string
  evidence?: string
}
type Candidate = {
  vehicleId: string
  routeId: string
  routeGeometry: GeoJSON.LineString
  tollSections: {type: "TOLL" | "TOLL_VIGNETTE", start?: number, end?: number}[]
  distanceKm: number
  travelDurationMinutes: number
  trafficDelayMinutes: number | null
  departureTimeIso: string
  estimatedArrivalTimeIso: string
  provider: "tomtom"
  retrievedAtIso: string
  latencyMs: number
  trafficDataStatus: "current_estimate" | "predicted" | "unknown" | "stale"
  trafficExpiresAtIso: string
  truckProfileCompleteness: "complete" | "incomplete"
  missingTruckFields: string[]
  routeWarnings: string[]
  tollResult: Toll
  financialCompleteness: "complete_modeled" | "partial_unknown_costs" | "unavailable"
  financialIssue: null | "UNVERIFIED_QUOTATION" | "UNSUPPORTED_TRUCK_SECTION" |
    "STALE_TRAFFIC" | "FINANCIAL_EVALUATION_FAILED"
  financialEvaluation: FinancialEvaluation | null
}
type FinancialEvaluation = {
  vehicleId: string
  routeId: string
  evaluatedAtIso: string
  tollResult: TollCore
  currency: "INR"
  quotationId: string | null
  linesPaise: Record<string,number | null | "not_applicable" | {coveredBy: string}>
  unknownCoverage: string[]
  unknownTerms: string[]
  isAllInclusiveSpotQuote: boolean
  fixedLeaseCost: PlanningRequest["operationalCosts"]["fixedLeaseCost"] | "not_applicable"
  knownSubtotalInr: number
  missingExpenses: string[]
  financialCompleteness: "complete_modeled" | "partial_unknown_costs"
  comparable: boolean
  totalIncrementalExpenditureInr: number | null
  estimatedContributionInr: number | null
  contributionMarginPercent: number | null
  costPerTonneInr: number | null
  capacityUtilizationPercent: number
  completionDurationMinutes: number
  deliveryCompletionIso: string
  deliveryTimeSlackMinutes: number
  violations: string[]
}
```

Render routeGeometry directly in a GeoJSON Feature using [longitude, latitude]. Use (vehicleId, routeId) as the selection key. The same geometry can have different financial results across vehicles. Keep the selected candidate's metrics and geometry together. Do not overlay unrelated OSRM driving routes or label a preview as a recommendation. Discard superseded responses. The array is unranked.

The later of earliest departure and pickup is used, or now for past times. Arrival is road arrival. Financial completion includes loading/unloading once. Travel duration already includes traffic. A null delay means unavailable. Future departures are predictions. The application treats evidence older than five minutes as stale. Refresh on demand after trafficExpiresAtIso. Complete dimensions, gross weight and axle count do not guarantee restriction coverage. Show warnings even when financial data is complete. A spot quote needs server-resolved scope. Toll pricing is opt-in per vehicle. Use the candidate tollResult for full provenance.

## Operations

Configure TOMTOM_API_KEY on the backend only. TOMTOM_TIMEOUT_MS defaults to 8000 per upstream call (1–60000), TOMTOM_MAX_CONCURRENCY to 3 (1–16). Equivalent requests share in-flight work. No persistent provider cache. A provider failure rejects the entire batch. Financial issues are per candidate.

Errors use {status:"error",code,message} with optional validation issues. Handle 400 invalid input, 422 AMBIGUOUS_LOCATION / LOCATION_NOT_FOUND / NO_ROUTES, 429 TOMTOM_RATE_LIMIT (honor Retry-After seconds when present), 502 TOMTOM_NETWORK / TOMTOM_INVALID_RESPONSE / TOMTOM_REQUEST_FAILED, 503 TOMTOM_NOT_CONFIGURED / TOMTOM_ACCESS_DENIED / ROUTING_BUSY, 504 TOMTOM_TIMEOUT and 500 INTERNAL_ERROR. Never silently substitute demo data.

Provider references: [Calculate Route v1](https://docs.tomtom.com/routing-api/documentation/tomtom-maps/v1/calculate-route) and [Geocoding](https://docs.tomtom.com/geocoding-api/documentation/tomtom-maps/v1/geocode).

## Phase 04 offline toll estimates

Use the same preview endpoint. For a standard three-axle truck supply `truckProfile.axleCount: 3` and `toll: { vehicleClass: "3AxlesTruck", paymentMethod: "FASTag" }` in the same vehicle entry. Supply real dimensions and loaded weight when known. Omitting toll options keeps the preview available with an unresolved toll. Never send a general shipment estimate as a route charge.

1. An optional independently reviewed exact-route inventory can yield `verified`. It requires matching route ID (directed geometry), gross weight, direction, axle class, payment and validity for every crossing.
2. Local estimation uses the [ForceGT dataset](https://github.com/ForceGT/india-toll-plazas) and reviewed [NHAI plaza cards](https://rajmargyatra.nhai.gov.in/ataglance). Only FASTag standard single journeys are modeled. The backend projects plaza points onto ordered road segments in metres. Within 100 m it reports potentialPlazas. A price requires a match within 35 m for each ordered TomTom TOLL section, with equal counts and no overlapping or ambiguous sections. Consecutive nearby segments count once. Leaving the radius and returning creates another crossing at the single-journey rate. No return discount is assumed. Bearing clockwise from north describes travel at the nearest segment. It cannot establish a direction-specific exemption. Show the DIRECTIONAL_TARIFF_NOT_VERIFIED warning. Even when all plaza prices were officially checked, inferred route totals remain estimated.
3. If pricing is incomplete, resubmit with up to three manual entries per vehicle after explicit owner confirmation. Use each candidate's exact routeId, class and payment. Include a non-sensitive evidence reference (1–200 characters), confirmedAtIso no later than evaluation and expiresAtIso after both evaluation and road arrival. A reroute requires fresh evidence. Owner assertions are estimates, never official verification. Explicit owner-confirmed zero is supported.
4. Display unavailable as unknown, including NO_PLAZA_MATCH, AMBIGUOUS_COVERAGE, TARIFF_UNAVAILABLE and SNAPSHOT_UNAVAILABLE. Never total potentialPlazas. Cash needs reviewed evidence or owner confirmation. Non-truck sections and stale previews suppress pricing. Keep incomplete totals and contribution null; spot quotes may independently cover tolls. No paid toll service, telemetry or runtime toll network request is used. New route generation still requires TomTom.

### Snapshot provenance and installation

The [July 7, 2026 source](https://github.com/ForceGT/india-toll-plazas/tree/4c65db5c43094237d8c272ac5a3aaf8d231739b5) has 1,674 unique IDs. Two missing positions and one out-of-region position are excluded. The local version omits contact details. Upstream gives attribution guidance but no standard license. The local extract is Git-ignored. Review redistribution rights before sharing the dataset. To reproduce on another machine, run from backend:

```sh
curl -fsSL https://raw.githubusercontent.com/ForceGT/india-toll-plazas/4c65db5c43094237d8c272ac5a3aaf8d231739b5/data/latest.json -o /tmp/forcegt-2026-07-07.json
node scripts/importTolls.js /tmp/forcegt-2026-07-07.json
```

The importer checks the pinned upstream SHA-256. Startup checks the minimized snapshot hash. To refresh, review schema, licensing, new dates and conflicts first, then update both hashes and filenames. No automatic downloads. The [schema](https://github.com/ForceGT/india-toll-plazas/blob/main/SCHEMA.md) stores single tariffs as nullable strings. Use axle_4_6_single for 4–6 and axle_7_plus_single for 7–9. Unreviewed bus_single and multiaxle_single labels alone cannot justify 2- or 3-axle pricing. Require complete active national records, positive rates, effective dates through road arrival and at most 180 days of snapshot age for unreviewed tariffs. Reject incomplete state coverage.

Reviewed cards in backend/data/tolls/nhai-corridors.json match by code and name and supersede older snapshot rates. The NHAI Toll Info portal was checked on 22 December 2026. Columns are Bus/Truck (standard two-axle), Upto 3 Axle Vehicle (three-axle), 4 to 6 Axle and 7 or more Axle. The portal revision date is an exclusive cutoff at midnight India time. Keesara's displayed revision was already due 30 June 2026. Kovvuru and Madugulapally are partial state entries. They remain unresolved.

Optional NHAI_TARIFF_DATA_PATH points to a local JSON file loaded at startup. This optional file is separate from the reviewed plaza cards. Obtain and review evidence from [NHAI](https://rajmargyatra.nhai.gov.in/) before enabling. The loader validates structure and official HTTPS domains, not the content of the linked documents. Human review of each URL and complete traversal evidence is required. Use ISO timestamps with offsets and an exclusive validUntilIso. Do not enter estimates in this file.

```ts
type Reviewed = {
  vehicleClass: TruckClass
  paymentMethod: Payment
  direction: string
  validFromIso: string
  validUntilIso: string
  sourceUrl: string
  verifiedAtIso: string
}
type NhaiFile = {
  tariffs: (Reviewed & { plazaId: string, plazaName: string, amountInr: number })[]
  coverage: (Reviewed & {
    routeId: string, grossVehicleWeightKg: number, complete: true, plazaIds: string[]
  })[]
}
```
