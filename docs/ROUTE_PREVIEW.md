# Truck route preview for Sonu

POST JSON to `/api/v1/optimization/routes/preview` (append `/optimization/routes/preview` to the application API base). This is an on-demand preview. The existing evaluate and reevaluate paths still accept PlanningRequest and return SimulationResponse with insufficient_data. Never copy a partial subtotal into a strategy total.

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

Select 1–20 distinct IDs from request.vehicleCandidates. Supply actual dimensions (0.01–100 metres), positive integer kilograms and positive integer axle count. Gross weight includes the loaded truck. Omit unavailable values. Paid duty applies to every alternative for that vehicle. Leave it absent if unknown or variable by route. The backend never assumes a payment policy. Do not send keys, prices for tolls outside the planning request, or quote authorizations.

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
type Toll = {
  routeId: string
  currency: "INR"
  source: "not_evaluated"
  status: "unavailable"
  totalTollInr: null
  retrievedAtIso: string // route snapshot time only
}
type Candidate = {
  vehicleId: string
  routeId: string
  routeGeometry: GeoJSON.LineString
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
  tollResult: Toll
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

The later of earliest departure and pickup is used, or now for past times. Arrival is road arrival. Financial completion includes loading/unloading once. Travel duration already includes traffic. A null delay means unavailable. Future departures are predictions. The application treats evidence older than five minutes as stale. Refresh on demand after trafficExpiresAtIso. Complete dimensions, gross weight and axle count do not guarantee restriction coverage. Show warnings even when financial data is complete. A spot quote needs server-resolved scope. Phase 03 has no toll pricing.

## Operations

Configure TOMTOM_API_KEY on the backend only. TOMTOM_TIMEOUT_MS defaults to 8000 per upstream call (1–60000), TOMTOM_MAX_CONCURRENCY to 3 (1–16). Equivalent requests share in-flight work. No persistent provider cache. A provider failure rejects the entire batch. Financial issues are per candidate.

Errors use {status:"error",code,message} with optional validation issues. Handle 400 invalid input, 422 AMBIGUOUS_LOCATION / LOCATION_NOT_FOUND / NO_ROUTES, 429 TOMTOM_RATE_LIMIT (honor Retry-After seconds when present), 502 TOMTOM_NETWORK / TOMTOM_INVALID_RESPONSE / TOMTOM_REQUEST_FAILED, 503 TOMTOM_NOT_CONFIGURED / TOMTOM_ACCESS_DENIED / ROUTING_BUSY, 504 TOMTOM_TIMEOUT and 500 INTERNAL_ERROR. Never silently substitute demo data.

Provider references: [Calculate Route v1](https://docs.tomtom.com/routing-api/documentation/tomtom-maps/v1/calculate-route) and [Geocoding](https://docs.tomtom.com/geocoding-api/documentation/tomtom-maps/v1/geocode).
