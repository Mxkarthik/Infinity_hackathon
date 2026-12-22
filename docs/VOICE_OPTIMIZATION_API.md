# Strategy voice API

Use the [strategy API](STRATEGY_API.md) to create or select a strategy first. Existing /api/voice routes continue to use the legacy conversation flow. These endpoints reuse its upload filter, Sarvam client, session lifecycle and speech response formatter. A separate session namespace keeps authenticated proposals isolated. Financial and routing state lives only in the strategy service.

## Server setup and access

Only a trusted local backend caller may supply the Phase 07 bearer credential. Use an authenticated server-side intermediary for browser integration. Never put STRATEGY_DEMO_TOKEN, GROQ_API_KEY or SARVAM_API_KEY in browser code, client storage, prompts, speech or logs. No browser authentication bridge is included. The same local demo restrictions, owner and repository apply to all strategy routes. Without a valid strategy, prompt the user to create or select one.

Configure the backend with SARVAM_API_KEY for speech and GROQ_API_KEY for intent parsing. Optional GROQ_MODEL defaults to openai/gpt-oss-20b and GROQ_TIMEOUT_MS to 8000 (maximum 30000). Only the interpretation instructions and transcript go to Groq. Sarvam receives submitted audio for transcription and, if enabled, response text for speech. Use authorized demo inputs. The legacy NLU_PROVIDER setting is unchanged. No model receives backend authorization headers as prompt content or controls confirmation.

## Requests

All routes are POST under `/api/v1/strategies/:strategyId/voice`. Use a fresh random sessionId per conversation and the selected history ID in the path. The candidate ID inside recommendedStrategy is a different identifier.

| Path | Content type | Body |
| --- | --- | --- |
| /text | application/json | sessionId and text (1–2000 characters) |
| /turn | multipart/form-data | sessionId and one audio file named audio, subject to MAX_AUDIO_BYTES |
| /confirm | application/json | sessionId, confirmationId and decision (confirm or cancel) |

All accept respondWithAudio (default true, use string true/false in multipart). Text and turn accept languageHint (unknown, en-IN, te-IN or hi-IN), confirmationId for an explicit reply and predictionDate (YYYY-MM-DD) for demand. No request accepts client-calculated totals, owner IDs or raw model output.

Example /text:

```json
{"sessionId":"demo-1","text":"Diesel is now ₹98 per litre. Recalculate.","respondWithAudio":false}
```

Render the server summary and obtain an explicit decision. Example /confirm with the ID copied from the response:

```json
{"sessionId":"demo-1","confirmationId":"<returned confirmationId>","decision":"confirm"}
```

For conversational confirmation send /turn or /text with the same confirmationId and an exact affirmative or cancellation phrase such as Yes, Confirm, అవును, Cancel the proposed change or వద్దు. The model cannot authorize a write. Use /confirm for unambiguous button actions. A proposal expires after five minutes, is superseded by a new proposal, and is cleared on switching strategy in the same session. A pending ID is single use, scoped to owner, conversation, strategy, expected revision and exact changes. The server generates the operation key. Expired, stale, duplicate, mismatched or concurrent confirmations cannot append another revision. On HTTP 409 reload the latest revision before asking for another change. For an uncertain network outcome read history first. Session and revision storage are process local.

## Intents and boundaries

- recommendation, why_selected and why_rejected use the actual selected candidate, available alternatives and recorded reasons. Ask for a specific vehicle using its identifier.
- expenses, contribution, compare, route, alternatives and uncertainty read the stored evaluation. Contribution excludes committed costs. Comparison is against the immediate parent and can include refreshed evidence.
- check_duration compares the stored selected completion time with the requested duration. This is a read-only check of one plan. To evaluate all candidates under a stricter allowance, explicitly request the change and confirm.
- forward_demand and return_demand use shipment hubs and category in the appropriate direction. Set predictionDate explicitly for historical replay. The default is the current UTC day. For the bundled synthetic dataset use 2025-07-30, cargo category general and a [supported lane](DEMAND_FORECASTING.md). Forecasts never become bookings or booking probabilities.
- propose_strategy_change permits one field per proposal. Supported fields are dieselPriceInrPerLitre, petrolPriceInrPerLitre, freightRevenueInr, confirmedCargoKg, deliveryDeadlineIso, deliveryAllowanceMinutes, vehicleSelectionMode, allowTollRoads and refreshEvidence. Use explicit numeric INR per litre, INR, kg or durations in minutes/hours. Absolute shipment deadlines require an exact ISO datetime with timezone. Independent hard limits and pins still apply. Leased and spot requests use leased_only and spot_only. Automatic restores automatic mode. Fleet availability and quotations require server-side evidence. No booking or dispatch actions exist.
- clarify and unsupported do not write. Numeric transcription support is deliberately conservative. Use explicit digits, one quantity and units. Spoken input may be English, Telugu or mixed. Deterministic strategy replies are in English. Verify the transcript and proposal before confirming.

## Response for Sonu

Use structured fields for UI values. Never extract amounts, candidate identities or geometry from speech. Shared types are documented in [optimization](OPTIMIZATION_API.md), [strategy](STRATEGY_API.md) and [demand](DEMAND_FORECASTING.md).

```ts
type VoiceStrategyResponse = {
  sessionId: string
  strategyId: string
  revision: number | null
  status: "success" | "insufficient_data" | "no_feasible_plan" | "select_strategy"
    | "confirmation_required" | "cancelled" | "stt_fallback" | "clarify" | "unsupported"
  strategyStatus: "success" | "insufficient_data" | "no_feasible_plan" | null
  input: {modality:"text"|"audio"|"confirm", transcript:string|null, detectedLanguage:string}
  intent: string
  understanding: {intent:string}
  confirmation: {
    required:boolean, status:"none"|"pending"|"confirmed"|"cancelled",
    confirmationId:string|null, summary:string|null, changes:Record<string,unknown>|null,
    expectedRevision:number|null, expiresAtIso:string|null
  }
  reply: {
    text:string, language:"en-IN",
    audio:{available:boolean, mimeType:string|null, base64:string|null, codec:string|null}
  }
  routingResult: null
  recommendedStrategy: SimulatedStrategy | null
  routeGeometry: GeoJSON.LineString | GeoJSON.MultiLineString | null
  alternatives: SimulatedStrategy[]
  rejectedCandidates: RejectedCandidate[]
  constraintResults: ConstraintResult[]
  comparison: StrategyRevision["comparison"]
  evidenceWarnings: SimulationWarning[]
  forecast: DemandForecastResponse | null
  warnings: string[]
}
```

Status describes this turn. strategyStatus describes the stored evaluation. A confirmed operation may return no_feasible_plan or insufficient_data. Do not reuse old geometry when the revised selection is null. Display synthetic indicators, evidenceWarnings, candidate routeWarnings and forecast.warnings. The comparison, when present, belongs to the returned revision even during a proposal. Ignore out-of-order responses for earlier revisions.

## Failure handling

HTTP 400 covers invalid inputs or uploads, 413 oversized audio, 401/403 access failures, 409 conflicts and 503 capacity limits. An unknown strategy returns select_strategy. Speech transcription failure returns stt_fallback. Invalid model output, rate limiting, timeout, missing configuration and ambiguous units produce clarification with a sanitized warning. If speech synthesis fails, warnings includes TTS_UNAVAILABLE and reply.audio.available is false. Keep the text, revision and structured result. Never retry a successful revision merely to regenerate speech.
