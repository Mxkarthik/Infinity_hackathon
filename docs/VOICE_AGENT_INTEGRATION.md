# Voice Agent Integration Guide

Branch: `feature/voice-agent` · Backend: Node.js `v22` / Express `5` (CommonJS) · Isolated Test UI: `voice-tester/`

This document clearly distinguishes **Implemented Behaviour** (already built and verified) from the **Proposed Routing Engine Contract** (what Karthik's engine should expose or accept when connected).

---

## 1. Architecture *(Implemented)*

```text
Main Frontend / voice-tester/ (http://localhost:5173)
   │  REST (multipart audio or JSON + sessionId)
   ▼
Express Server (backend/src/server.js, http://localhost:4000)
   └─► /api/voice (voiceRouter.js)
         ├─► Sarvam STT REST (saaras:v4, mode="codemix")      [sarvamClient.js]
         ├─► NLU + Zod v4 validation (sarvam-105b-conversations / optional Gemini) [nluService.js, schemas.js]
         ├─► Dialog Policy & Confirmation Gate                 [orchestrator.js]
         ├─► In-Memory TTL Session Store                       [sessionStore.js]
         ├─► Injectable RoutingEngine Adapter                  [routingAdapter.js]
         └─► Sarvam TTS REST (bulbul:v4-flash, mp3/base64)     [sarvamClient.js]
```

**Core design invariant:** The voice agent **never** computes, estimates, or fabricates route distance, travel duration, fuel cost, toll charges, expected profit, or route rankings. Derived metric fields are excluded from the NLU Zod schema (`.strict()`).

---

## 2. Installation & Run Commands *(Implemented)*

Requires Node.js `>= 22.9` (verified on `v22.21.0`).

```bash
# Install backend dependencies (express, cors, multer, zod, @google/genai)
npm --prefix backend install

# Create local environment file and configure keys
cp backend/.env.example backend/.env

# Run automated test suite (no API keys required)
npm --prefix backend test

# Start backend API (loads backend/.env automatically via --env-file-if-exists)
npm --prefix backend start          # or: npm --prefix backend dev

# Optional: start standalone browser mic testbench (zero dependencies)
node voice-tester/serve.js
```

---

## 3. Required Environment Variable Names *(No Secrets)*

| Variable | Required | Default | Purpose |
| :--- | :--- | :--- | :--- |
| `PORT` | No | `4000` | Express server port |
| `ALLOWED_ORIGINS` | No | permissive (`*`) | Comma-separated frontend origins for CORS |
| `MAX_AUDIO_BYTES` | No | `10485760` (10 MB) | Max uploaded audio file size |
| `SARVAM_API_KEY` | Yes (STT/TTS & Sarvam NLU) | — | Sarvam `api-subscription-key` header |
| `SARVAM_STT_MODEL` | No | `saaras:v4` | Sarvam STT model |
| `SARVAM_TTS_MODEL` | No | `bulbul:v4-flash` | Sarvam TTS model |
| `SARVAM_TTS_CODEC` | No | `mp3` | Output codec (`mp3`, `wav`, `aac`, `flac`, `opus`, `linear16`, `mulaw`, `alaw`) |
| `SARVAM_TTS_SAMPLE_RATE` | No | `24000` | Output sample rate (Hz) |
| `SARVAM_TTS_SPEAKER_EN` / `_HI` / `_TE` | No | omitted (v4 default) | Optional `bulbul:v4-flash` persona IDs |
| `NLU_PROVIDER` | No | `gemini` (set to `sarvam` in local `backend/.env`) | `sarvam` or `gemini` |
| `SARVAM_CHAT_MODEL` | No | `sarvam-105b-conversations` | Sarvam NLU model when `NLU_PROVIDER=sarvam` |
| `GEMINI_API_KEY` | Only if `NLU_PROVIDER=gemini` | — | Google AI Studio API key |
| `GEMINI_MODEL` | No | `gemini-2.5-flash` | Active Gemini Flash/Flash-Lite model |
| `ENABLE_LLM_VERBALIZER` | No | `false` | Optional extra LLM phrasing pass over grounded engine output |
| `ROUTING_ENGINE_URL` | For HTTP engine integration | — | Base URL of Karthik's routing service |
| `ROUTING_ENGINE_API_KEY` | No | — | Optional Bearer token for Karthik's service |
| `ROUTING_ENGINE_TIMEOUT_MS` | No | `10000` | Routing engine HTTP timeout (ms) |
| `IDEMPOTENCY_TTL_MS` | No | `900000` (15 min) | Completed idempotency record expiry |
| `IDEMPOTENCY_MAX_ENTRIES` | No | `500` | Bounded in-memory idempotency cache limit |

---

## 4. API Endpoints *(Implemented)*

| Method | Path | Content-Type | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | — | Server liveness |
| `GET` | `/api/voice/health` | — | Provider config flags (no secrets), engine source, active session count |
| `POST` | `/api/voice/turn` | `multipart/form-data` | Audio input → STT → NLU → policy/engine → optional TTS |
| `POST` | `/api/voice/text` | `application/json` | Text input (fallback / direct testing) → NLU → policy/engine → optional TTS |
| `POST` | `/api/voice/confirm` | `application/json` | Confirm or cancel a pending route update by `confirmationId` |

### Exact Request Contracts *(Implemented — Zod `.strict()`)*

**`POST /api/voice/turn`** (`multipart/form-data`):
- `audio` *(file, required)*: `audio/*`, `video/webm`, `video/mp4`, or `application/octet-stream` (≤10 MB; ≤30s recommended for sync Sarvam STT)
- `sessionId` *(string, required, 1–128 chars)*
- `tripId` *(string, optional, 1–128 chars)* — omit on follow-ups to keep the session's current `tripId`
- `languageHint` *(optional, default `"unknown"`)*: `"en-IN" | "hi-IN" | "te-IN" | "unknown"`
- `respondWithAudio` *(optional boolean/string, default `true`)*

**`POST /api/voice/text`** (`application/json`):
```json
{
  "sessionId": "demo-1",
  "tripId": "TRIP-42",
  "text": "Diesel rate five rupees perigite em avuthundi?",
  "languageHint": "unknown",
  "respondWithAudio": true
}
```

**`POST /api/voice/confirm`** (`application/json`):
```json
{
  "sessionId": "demo-1",
  "confirmationId": "550e8400-e29b-41d4-a716-446655440000",
  "decision": "confirm",
  "respondWithAudio": true
}
```
`decision` is `"confirm"` or `"cancel"`. Returns HTTP `404` (`CONFIRMATION_NOT_FOUND`) if missing, mismatched, already consumed, or expired (5-minute TTL).

### Exact Response Contract *(Implemented)*

```json
{
  "sessionId": "demo-1",
  "status": "ok | needs_confirmation | needs_clarification | stt_fallback | error",
  "input": {
    "modality": "audio | text | control",
    "transcript": "My truck mileage is 3.5 kilometres per litre.",
    "detectedLanguage": "en-IN | hi-IN | te-IN | mixed | unknown"
  },
  "understanding": {
    "intent": "RECALCULATE",
    "mode": "actual_update",
    "parameters": { "mileageKmpl": 3.5 },
    "confidence": 0.95
  },
  "confirmation": {
    "required": true,
    "confirmationId": "550e8400-e29b-41d4-a716-446655440000",
    "summary": "mileage to 3.5 km/l"
  },
  "routingResult": {
    "source": "engine",
    "isPreview": true,
    "data": {}
  },
  "reply": {
    "text": "Please confirm this update: mileage to 3.5 km/l. Should I apply it?",
    "language": "en-IN",
    "audio": {
      "available": true,
      "mimeType": "audio/mpeg",
      "base64": "<base64-encoded-audio>",
      "codec": "mp3"
    }
  },
  "warnings": []
}
```
*(When `routingResult` is absent or an error occurs, `routingResult` is `null`. `isPreview: true` appears only on simulation previews attached to `needs_confirmation` responses. `missingFields` is included inside `understanding` when `status === "needs_clarification"`.)*

---

## 5. Implemented Intents, Modes & Extracted Parameters *(Implemented)*

**Intents (`11`):**
| Intent | Default Mode | Calls Routing Engine | Requires Confirmation |
| :--- | :--- | :--- | :--- |
| `WHAT_IF` | `hypothetical` | `simulateScenario` | **No** (never mutates trip) |
| `COMPARE_OBJECTIVE` | `read_only` | `simulateScenario` | **No** (never mutates trip) |
| `EXPLAIN_ROUTE` | `read_only` | `getCurrentRoute` | **No** |
| `RECALCULATE` | `actual_update` | Preview via `simulateScenario`; apply via `recalculateRoute` on confirm | **Yes** |
| `CHANGE_CONSTRAINT` | `actual_update` | Preview via `simulateScenario`; apply via `recalculateRoute` on confirm | **Yes** |
| `REVERT_ROUTE` | `actual_update` | `revertToRoute` (pops `historyStack`) | No |
| `CONFIRM_PENDING` | `control` | `recalculateRoute` (if pending exists) | Consumes pending action |
| `CANCEL_PENDING` | `control` | None | Clears pending action |
| `CLARIFY` | `read_only` | None | No |
| `SMALL_TALK` | `read_only` | None | No |
| `UNSUPPORTED` | `read_only` | None | No |

**Modes (`4`):** `hypothetical`, `actual_update`, `read_only`, `control`

**Objectives (`4`):** `min_cost`, `min_time`, `max_profit`, `balanced`

**Extracted Parameters (`TripParamsSchema`, nulls stripped before calling engine):**
- `mileageKmpl` (positive finite number)
- `previousMileageKmpl` (positive finite number)
- `dieselPriceInr` (positive finite number)
- `dieselPriceDeltaInr` (signed finite number, e.g. `5` or `-2`)
- `maxDurationHours` (positive finite number)
- `origin` (trimmed string, 1–120 chars)
- `destination` (trimmed string, 1–120 chars)
- `objective` (`min_cost | min_time | max_profit | balanced`)

---

## 6. Supported Languages *(Implemented & Live-Verified with Sarvam)*

- Input (`languageHint`): `en-IN`, `hi-IN`, `te-IN`, `unknown` (auto-detect, recommended for code-mixed speech)
- Detected (`detectedLanguage`): `en-IN`, `hi-IN`, `te-IN`, `mixed`
- Reply (`replyLanguage`): `en-IN`, `hi-IN`, `te-IN`
- Code-mixed Telugu/English (Tenglish) and Hindi/English (Hinglish) verified live with `saaras:v4` (`mode="codemix"`), `sarvam-105b-conversations`, and `bulbul:v4-flash`.

---

## 7. Routing Engine Integration *(Proposed Contract — Engine Not Yet Connected)*

Karthik owns all mathematical route calculations. Two integration modes are already wired in [routingAdapter.js](file:///c:/Users/P.NagaAditya/Desktop/Infinity_hackathon/backend/src/voice/routingAdapter.js):

### Option A: HTTP Service (Zero Code Change)
Set `ROUTING_ENGINE_URL=http://<host>:<port>` (and optional `ROUTING_ENGINE_API_KEY`) in `backend/.env` and restart the backend.

**Proposed endpoints expected by `createHttpRoutingEngine`:**
| Method | Path | Request Body | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/routes/:tripId/current` | — | Read-only active route + reasons |
| `POST` | `/routes/:tripId/simulate` | `{ "params": { ... } }` | **Must be side-effect free** (used for `WHAT_IF`, `COMPARE_OBJECTIVE`, and confirmation previews) |
| `POST` | `/routes/:tripId/recalculate` | `{ "params": { ... }, "operationId": "<uuid>" }` | Commits updated parameters; **must enforce idempotency** via `Idempotency-Key` header / `operationId` |
| `POST` | `/routes/:tripId/revert` | `{ "targetRouteId": "...", "operationId": "<uuid>" }` | Restores specified previous route; **must enforce idempotency** via `Idempotency-Key` header / `operationId` |

> **Required for end-to-end duplicate protection:** The voice agent generates a stable `operationId` (UUID) for each confirmed mutation and revert, preserves it across retries, and forwards it in **both** the `Idempotency-Key` HTTP header and the JSON request body. **Karthik's routing engine must persist and deduplicate mutation calls by `Idempotency-Key` / `operationId`** so network timeouts or server restarts cannot apply the same route mutation twice.

### Option B: Direct JS Module Injection (Same Process)
Pass an object implementing these 4 async methods into `createApp({ routingEngine })` in [server.js](file:///c:/Users/P.NagaAditya/Desktop/Infinity_hackathon/backend/src/server.js):
```js
const routingEngine = {
  source: "engine",
  async getCurrentRoute({ tripId, session }) {},
  async simulateScenario({ tripId, params, session }) {},
  async recalculateRoute({ tripId, params, session }) {},
  async revertToRoute({ tripId, targetRouteId, previousRoute, session }) {},
};
```

### Proposed Response Fields (Summarized Automatically Without Invented Math)
Extra fields are passed through untouched to the frontend. Deterministic summaries read these optional fields if present:
```json
{
  "summary": "Optional engine-written English sentence",
  "recommendedRoute": {
    "routeId": "R-200",
    "name": "NH-44",
    "distanceKm": 560,
    "durationHours": 11.5,
    "fuelCostInr": 12600,
    "tollCostInr": 1450,
    "totalCostInr": 14050,
    "expectedProfitInr": 8200
  },
  "delta": {
    "costDifferenceInr": 700,
    "fuelDifferenceInr": 700,
    "durationDifferenceHours": 0.5
  },
  "reasons": ["Lowest combined fuel and toll cost"]
}
```
**Infeasible constraint error (proposed):** return HTTP `422` with `{ "code": "INFEASIBLE_CONSTRAINT", "message": "..." }`. `HttpRoutingEngine` maps `422` to `INFEASIBLE_CONSTRAINT` automatically.

---

## 8. Main Frontend Integration Instructions *(Implemented API)*

1. Poll `GET /api/voice/health` on load to display STT/TTS/NLU/engine availability.
2. Record user audio with `MediaRecorder` (`audio/webm;codecs=opus` preferred, ≤25s turns) and `POST /api/voice/turn` as `FormData` with `sessionId`, optional `tripId`, `languageHint`, `respondWithAudio`, and `audio`.
3. Provide a text input calling `POST /api/voice/text` for fallback whenever `status === "stt_fallback"` or mic permission is denied.
4. When `confirmation.required === true`, render Confirm/Cancel buttons calling `POST /api/voice/confirm` with `{ sessionId, confirmationId, decision }`.
5. Play `reply.audio.base64` via `new Audio("data:" + mimeType + ";base64," + base64)` and handle autoplay rejection with a Replay button.
6. Render `routingResult.data` for maps/charts/cards; never re-compute route numbers in the frontend.
7. Include `http://localhost:<frontend-port>` in `ALLOWED_ORIGINS` in `backend/.env`.

Reference implementation: [voice-tester/app.js](file:///c:/Users/P.NagaAditya/Desktop/Infinity_hackathon/voice-tester/app.js).

---

## 9. Session Safety, Failure Preservation & Retry Behaviour *(Verified in Code)*

- **Session scoping:** In-memory `Map` keyed by `sessionId` (2h session TTL, 8 recent turns, 10 route snapshots in `historyStack`). Omitting `tripId` on follow-up requests preserves the session's existing `tripId`; explicitly passing a different `tripId` resets `activeRoute` and `pendingAction`.
- **Confirmation handling:** Consequential intents (`RECALCULATE`, `CHANGE_CONSTRAINT`) generate a UUID `confirmationId` with 5-minute TTL and never call `recalculateRoute` until confirmed by button (`POST /api/voice/confirm`) or voice (`CONFIRM_PENDING`).
- **Failed operations preserve previous state:**
  - `executeApplyUpdate` awaits `recalculateRoute()` **before** pushing history or overwriting `activeRoute`.
  - `executeRevert` re-pushes `previous` onto `historyStack` in `catch` if `revertToRoute()` throws.
  - `CONFIRM_PENDING` and `handleConfirm` restore `pendingAction` (if unexpired) on `ROUTING_ENGINE_NOT_CONNECTED`, `ENGINE_TIMEOUT`, or `ENGINE_UNREACHABLE`.
- **Hypothetical isolation:** `WHAT_IF` and `COMPARE_OBJECTIVE` call only `simulateScenario()`, never touch `activeRoute`, never push `historyStack`, and never create `pendingAction`.
- **Duplicate execution / network retries (`Idempotency-Key`):**
  - `POST /api/voice/text`, `POST /api/voice/turn`, and `POST /api/voice/confirm` all accept an optional `Idempotency-Key` header (1–128 chars; omitted = unchanged legacy behaviour).
  - Keys are scoped by `endpoint`, optional `x-user-id` header (default `"anon"`), and `sessionId`.
  - Storage is bounded in-memory (`IDEMPOTENCY_MAX_ENTRIES=500`, `IDEMPOTENCY_TTL_MS=15m`) and stores only SHA-256 request fingerprints + JSON responses (**never** raw microphone audio bytes).
  - Identical concurrent retries await the single in-flight execution; completed retries replay the cached response with header `X-Idempotency-Replayed: true`.
  - Reusing the same key with a different payload returns HTTP `409` (`IDEMPOTENCY_KEY_REUSED`).
  - `POST /api/voice/confirm` and voice `CONFIRM_PENDING` consume `pendingAction` synchronously before calling `recalculateRoute()`, and forward a stable `operationId` in both header and body to the routing engine.
  - On uncertain mutation failures (`ENGINE_TIMEOUT` or `ENGINE_UNREACHABLE`), `pendingAction` is marked `state: "uncertain"` (preserving the same `operationId`) and responses include `ENGINE_OUTCOME_UNCERTAIN` — preventing blind duplicate retries until the current route is checked.

---

## 10. Error Handling *(Implemented)*

| Error / Warning Code | Cause | Behaviour |
| :--- | :--- | :--- |
| `INVALID_JSON` (`400`) / `PAYLOAD_TOO_LARGE` (`413`) | Malformed or >1 MB JSON body | Structured JSON error (never HTML stack trace) |
| `INVALID_REQUEST` (`400`) | Zod validation failure | Structured JSON with `issues[]` |
| `MISSING_AUDIO_FILE` (`400`) / `UNSUPPORTED_AUDIO_TYPE` (`400`) / `LIMIT_FILE_SIZE` (`413`) | Invalid multipart upload | Structured JSON error |
| `INVALID_IDEMPOTENCY_KEY` (`400`) | Empty or >128 char `Idempotency-Key` header | Structured JSON error |
| `IDEMPOTENCY_KEY_REUSED` (`409`) | Same `Idempotency-Key` reused with a different payload/audio | Structured JSON error |
| `ENGINE_OUTCOME_UNCERTAIN` | Mutation hit `ENGINE_TIMEOUT` / `ENGINE_UNREACHABLE` | Blocks blind retry; preserves `operationId` for reconciliation |
| `CONFIRMATION_NOT_FOUND` (`404`) | Unknown, consumed, or expired `confirmationId` | Structured JSON error |
| `STT_TIMEOUT` / `STT_HTTP_ERROR` / `STT_INVALID_CREDENTIALS` / `EMPTY_TRANSCRIPT` | Sarvam STT failure or silence | Returns `200`, `status: "stt_fallback"`, text-entry prompt |
| `TTS_UNAVAILABLE` | Sarvam TTS failure | Returns `200` with full `reply.text`, `audio.available: false`, warning |
| `MISSING_API_KEY` / `NLU_INVALID_CREDENTIALS` | Missing or rejected key | Returns `status: "error"`, skips redundant TTS when key is missing |
| `NLU_SCHEMA_VALIDATION_FAILED` | Malformed LLM JSON after 1 retry | Returns `status: "error"`, asks user to rephrase |
| `ROUTING_ENGINE_NOT_CONNECTED` / `ENGINE_TIMEOUT` / `ENGINE_UNREACHABLE` / `INFEASIBLE_CONSTRAINT` | Engine unavailable or constraint impossible | Honest error reply in user's language, **no fabricated numbers** |

---

## 11. Known Limitations

1. **In-memory session & idempotency stores:** Sessions, undo history, pending confirmations, and idempotency records clear on backend restart (single-instance MVP; Karthik's routing engine must enforce durable idempotency for end-to-end protection).
2. **Sync Sarvam STT cap:** Keep recordings under 30 seconds (`voice-tester/` caps at 25s).
3. **Routing engine disconnected:** Live route calculations, previews, and explanations require Karthik's engine (`ROUTING_ENGINE_URL` or JS injection).
4. **Deterministic non-LLM verbalizer by default:** `ENABLE_LLM_VERBALIZER=false` maximizes speed and guarantees zero hallucinated numbers; replies use concise multilingual templates grounded on engine fields.
5. **Optional voice personas:** `SARVAM_TTS_SPEAKER_EN` / `_HI` / `_TE` are unset, so `bulbul:v4-flash` uses its default persona (`shubh_enhi_ads`).

---

## 12. Quick Hackathon Demo Instructions

1. Ensure `backend/.env` has `SARVAM_API_KEY` and `NLU_PROVIDER=sarvam` (plus `ROUTING_ENGINE_URL` once Karthik's server is live).
2. Start backend: `npm --prefix backend start` (`http://localhost:4000`).
3. Start voice testbench: `node voice-tester/serve.js` (`http://localhost:5173`).
4. Open **http://localhost:5173**, confirm **Backend / STT / TTS / NLU** pills are green (and **Engine** once connected).
5. Demo sequence:
   - `"Diesel rate five rupees perigite em avuthundi?"` → Telugu hypothetical `WHAT_IF` (no mutation).
   - `"My truck mileage is 3.5 kilometres per litre."` → `RECALCULATE` confirmation gate → click **Confirm** or say `"Yes, confirm."`
   - `"I need to reach Hyderabad within 12 hours."` → `CHANGE_CONSTRAINT` → click **Cancel** or say `"No, cancel that change."`
   - `"Naku takkuva kharchu ayye route kavali."` / `"Sabse sasta route batao."` → Telugu/Hindi `min_cost` queries.
   - `"Why did you recommend this route?"` → Engine-grounded explanation.
   - Toggle **Developer JSON** to show live structured JSON and round-trip latency (ms).
