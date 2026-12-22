const { z } = require("zod");

const REPLY_LANGUAGES = ["en-IN", "hi-IN", "te-IN"];
const INPUT_LANGUAGE_CODES = ["en-IN", "hi-IN", "te-IN", "unknown"];
const DETECTED_LANGUAGES = ["en-IN", "hi-IN", "te-IN", "mixed"];

const INTENTS = [
  "WHAT_IF",
  "RECALCULATE",
  "CHANGE_CONSTRAINT",
  "EXPLAIN_ROUTE",
  "COMPARE_OBJECTIVE",
  "REVERT_ROUTE",
  "CONFIRM_PENDING",
  "CANCEL_PENDING",
  "CLARIFY",
  "SMALL_TALK",
  "UNSUPPORTED",
];

const MODES = ["hypothetical", "actual_update", "read_only", "control"];
const OBJECTIVES = ["min_cost", "min_time", "max_profit", "balanced"];

/**
 * Validated user-supplied trip/constraint parameters extracted from speech or text.
 * Deliberately excludes derived metrics (distance, fuel cost, tolls, ETA, profit)
 * so the LLM can never emit fabricated routing calculations.
 */
const TripParamsSchema = z
  .object({
    mileageKmpl: z.number().positive().finite().nullable().optional(),
    previousMileageKmpl: z.number().positive().finite().nullable().optional(),
    dieselPriceInr: z.number().positive().finite().nullable().optional(),
    dieselPriceDeltaInr: z.number().finite().nullable().optional(),
    maxDurationHours: z.number().positive().finite().nullable().optional(),
    origin: z.string().trim().min(1).max(120).nullable().optional(),
    destination: z.string().trim().min(1).max(120).nullable().optional(),
    objective: z.enum(OBJECTIVES).nullable().optional(),
  })
  .strict();

const NluResultSchema = z
  .object({
    intent: z.enum(INTENTS),
    mode: z.enum(MODES),
    detectedLanguage: z.enum(DETECTED_LANGUAGES),
    replyLanguage: z.enum(REPLY_LANGUAGES),
    parameters: TripParamsSchema,
    missingFields: z.array(z.string().trim().min(1)).max(10),
    ambiguityReason: z.string().trim().max(300).nullable(),
    requiresConfirmation: z.boolean(),
    clarificationQuestion: z.string().trim().max(400).nullable(),
    confidence: z.number().min(0).max(1),
  })
  .strict();

/**
 * Explicit JSON Schema sent to Gemini (responseJsonSchema) and Sarvam v2 chat
 * (response_format.json_schema). Kept in sync with NluResultSchema and free of
 * Zod-version-specific transforms.
 */
const nluJsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    intent: { type: "string", enum: INTENTS },
    mode: { type: "string", enum: MODES },
    detectedLanguage: { type: "string", enum: DETECTED_LANGUAGES },
    replyLanguage: { type: "string", enum: REPLY_LANGUAGES },
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        mileageKmpl: { type: ["number", "null"] },
        previousMileageKmpl: { type: ["number", "null"] },
        dieselPriceInr: { type: ["number", "null"] },
        dieselPriceDeltaInr: { type: ["number", "null"] },
        maxDurationHours: { type: ["number", "null"] },
        origin: { type: ["string", "null"] },
        destination: { type: ["string", "null"] },
        objective: { type: ["string", "null"], enum: [...OBJECTIVES, null] },
      },
      required: [
        "mileageKmpl",
        "previousMileageKmpl",
        "dieselPriceInr",
        "dieselPriceDeltaInr",
        "maxDurationHours",
        "origin",
        "destination",
        "objective",
      ],
    },
    missingFields: {
      type: "array",
      items: { type: "string" },
    },
    ambiguityReason: { type: ["string", "null"] },
    requiresConfirmation: { type: "boolean" },
    clarificationQuestion: { type: ["string", "null"] },
    confidence: { type: "number", minimum: 0, maximum: 1 },
  },
  required: [
    "intent",
    "mode",
    "detectedLanguage",
    "replyLanguage",
    "parameters",
    "missingFields",
    "ambiguityReason",
    "requiresConfirmation",
    "clarificationQuestion",
    "confidence",
  ],
};

function parseBooleanFlag(val, defaultValue = true) {
  if (val === undefined || val === null || val === "") return defaultValue;
  if (typeof val === "boolean") return val;
  if (val === "true" || val === "1") return true;
  if (val === "false" || val === "0") return false;
  return defaultValue;
}

const TextTurnRequestSchema = z
  .object({
    sessionId: z.string().trim().min(1).max(128),
    text: z.string().trim().min(1).max(2000),
    languageHint: z.enum(INPUT_LANGUAGE_CODES).optional().default("unknown"),
    tripId: z.string().trim().min(1).max(128).optional(),
    respondWithAudio: z.boolean().optional().default(true),
  })
  .strict();

const AudioTurnFieldsSchema = z.object({
  sessionId: z.string().trim().min(1).max(128),
  languageHint: z.enum(INPUT_LANGUAGE_CODES).optional().default("unknown"),
  tripId: z.string().trim().min(1).max(128).optional(),
  respondWithAudio: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => parseBooleanFlag(v, true)),
});

const ConfirmRequestSchema = z
  .object({
    sessionId: z.string().trim().min(1).max(128),
    confirmationId: z.string().trim().min(1).max(128),
    decision: z.enum(["confirm", "cancel"]),
    respondWithAudio: z.boolean().optional().default(true),
  })
  .strict();

/**
 * Strips null/undefined keys from extracted parameters so downstream adapters
 * receive only fields actually specified by the user.
 */
function compactParameters(params = {}) {
  const out = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== "") {
      out[key] = value;
    }
  }
  return out;
}

module.exports = {
  REPLY_LANGUAGES,
  INPUT_LANGUAGE_CODES,
  DETECTED_LANGUAGES,
  INTENTS,
  MODES,
  OBJECTIVES,
  TripParamsSchema,
  NluResultSchema,
  nluJsonSchema,
  TextTurnRequestSchema,
  AudioTurnFieldsSchema,
  ConfirmRequestSchema,
  compactParameters,
};
