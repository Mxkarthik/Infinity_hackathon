const { NluResultSchema, nluJsonSchema } = require("./schemas");

const SARVAM_BASE_URL = "https://api.sarvam.ai";

class NluError extends Error {
  constructor(code, message, { status = 502, retryable = false, cause } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = "NluError";
    this.code = code;
    this.status = status;
    this.retryable = retryable;
  }
}

const SYSTEM_PROMPT = [
  "You are the NLU intent and parameter extractor for an Indian logistics voice assistant.",
  "Input may be English, Hindi, Telugu, or code-mixed (Hinglish / Tenglish).",
  "Output ONLY valid JSON matching the provided schema.",
  "",
  "INTENT RULES:",
  "- WHAT_IF (mode='hypothetical'): hypothetical questions about impact/difference without applying a change (e.g., 'Diesel rate five rupees perigite entha difference untundi?', 'what if mileage drops to 3.2?'). Never require confirmation for WHAT_IF.",
  "- RECALCULATE (mode='actual_update'): user declares a new actual truck/fuel parameter or asks to recalculate the trip (e.g., 'My truck mileage is now 3.5 instead of 4. Recalculate the trip.'). Set requiresConfirmation=true.",
  "- CHANGE_CONSTRAINT (mode='actual_update'): user changes deadline, origin, destination, or route constraint (e.g., 'I need to reach Hyderabad within 12 hours.'). Set requiresConfirmation=true.",
  "- COMPARE_OBJECTIVE (mode='read_only'): user asks to show/find a route optimizing an objective (e.g., 'Sabse kam kharche wala route batao' -> objective='min_cost'; fastest -> 'min_time'; highest profit -> 'max_profit'). Set requiresConfirmation=false.",
  "- EXPLAIN_ROUTE (mode='read_only'): user asks why the current route was recommended or asks about route details.",
  "- REVERT_ROUTE (mode='actual_update'): user asks to go back to the previous route (e.g., 'Previous route ki return avvu', 'go back to last route'). Set requiresConfirmation=false if unambiguous.",
  "- CONFIRM_PENDING (mode='control'): user clearly says yes/confirm/proceed/haan/avunu when there is a pendingAction.",
  "- CANCEL_PENDING (mode='control'): user says cancel/no/undo that pending change/vaddu/nahi (e.g., 'Cancel that change.').",
  "- CLARIFY (mode='read_only'): instruction is incomplete or ambiguous (e.g., 'change my mileage' without a number, or 'reach faster' without hours). Put missing field names in missingFields and write a short clarificationQuestion in replyLanguage.",
  "- SMALL_TALK / UNSUPPORTED: greetings or out-of-scope requests.",
  "",
  "STRICT RULES:",
  "- Do NOT calculate or invent distance, travel time, fuel cost, tolls, profit, or route names.",
  "- Extract numeric values exactly as stated (e.g., 'five rupees perigite' -> dieselPriceDeltaInr: 5; '3.5 instead of 4' -> mileageKmpl: 3.5, previousMileageKmpl: 4; '12 hours' -> maxDurationHours: 12).",
  "- Match replyLanguage to the user's primary spoken language ('te-IN' for Telugu/Tenglish, 'hi-IN' for Hindi/Hinglish, 'en-IN' for English).",
  "- If user asks to change a parameter without specifying the value, set intent='CLARIFY' and include the missing field.",
].join("\n");

const GROUNDED_VERBALIZER_PROMPT = [
  "You are a concise multilingual logistics voice assistant replying aloud in 1-2 short sentences.",
  "Use ONLY the exact numbers, currency values, hours, distances, route names, and reasons present in ENGINE_DATA.",
  "NEVER calculate, round differently, estimate, or invent any number not explicitly in ENGINE_DATA.",
  "If a requested metric is missing from ENGINE_DATA, state that it is not available.",
  "Write naturally in the requested replyLanguage (use native Telugu script for te-IN, Devanagari for hi-IN, English for en-IN) keeping numerals clear.",
].join("\n");

const TEMPLATES = {
  "en-IN": {
    confirmNeeded: (summary) => `Please confirm this update: ${summary}. Should I apply it?`,
    cancelled: "Okay, I cancelled that pending change. Your current route is unchanged.",
    noPending: "There is no pending change to confirm or cancel right now.",
    reverted: (routeName) =>
      routeName
        ? `Reverted to the previous route: ${routeName}.`
        : "Reverted to the previous route.",
    noHistory: "There is no previous route saved to return to yet.",
    sttFallback:
      "I could not process the audio right now. Please type your request instead.",
    engineNotConnected:
      "The routing optimization engine is not connected yet, so I cannot compute or update route numbers right now.",
    engineError: (msg) => `I could not complete that with the routing engine: ${msg}`,
    smallTalk:
      "Hi! I can help check route tradeoffs, run what-if scenarios, update trip constraints, or explain the recommended route.",
    unsupported:
      "Sorry, I can only help with trip routes, mileage, diesel rate scenarios, deadlines, and route explanations.",
    genericClarify: "Could you share a bit more detail so I can check that with the routing engine?",
  },
  "hi-IN": {
    confirmNeeded: (summary) => `Kripya confirm karein: ${summary}. Kya main ise apply kar doon?`,
    cancelled: "Theek hai, maine woh change cancel kar diya hai. Aapka current route wahi hai.",
    noPending: "Abhi confirm ya cancel karne ke liye koi pending change nahi hai.",
    reverted: (routeName) =>
      routeName
        ? `Pichle route par wapas aa gaye: ${routeName}.`
        : "Pichle route par wapas aa gaye hain.",
    noHistory: "Wapas jaane ke liye abhi koi pichla route saved nahi hai.",
    sttFallback:
      "Abhi audio process nahi ho paaya. Kripya apna request text mein type karein.",
    engineNotConnected:
      "Routing engine abhi connected nahi hai, isliye main route numbers calculate ya update nahi kar sakta.",
    engineError: (msg) => `Routing engine se yeh request poori nahi ho paayi: ${msg}`,
    smallTalk:
      "Namaste! Main route options, what-if scenarios, trip updates, aur route explanation mein madad kar sakta hoon.",
    unsupported:
      "Maaf kijiye, main sirf trip routes, mileage, diesel rate, deadline aur route explanations mein madad kar sakta hoon.",
    genericClarify: "Kripya thodi aur jaankari dein taaki main routing engine se check kar sakoon.",
  },
  "te-IN": {
    confirmNeeded: (summary) => `Dayachesi confirm cheyandi: ${summary}. Nenu deenni apply cheyana?`,
    cancelled: "Sare, aa pending change ni cancel chesanu. Mee current route maarchabadaledu.",
    noPending: "Ippudu confirm leda cancel cheyadaniki pending change emi ledu.",
    reverted: (routeName) =>
      routeName
        ? `Previous route ki tirigi vachamu: ${routeName}.`
        : "Previous route ki tirigi vachamu.",
    noHistory: "Tirigi velladaniki inka previous route save avaledu.",
    sttFallback:
      "Ippudu audio process cheyalekapoyanu. Dayachesi mee request ni text ga type cheyandi.",
    engineNotConnected:
      "Routing engine inka connect avaledu, kaabatti nenu route numbers cheppalenu leda update cheyalenu.",
    engineError: (msg) => `Routing engine tho ee request complete avaledu: ${msg}`,
    smallTalk:
      "Namaskaram! Nenu route options, what-if scenarios, trip updates, mariyu route explanation lo sahayam cheyagalanu.",
    unsupported:
      "Kshaminchandi, nenu route, mileage, diesel rate, deadline, mariyu route explanations varake sahayam cheyagalanu.",
    genericClarify: "Dayachesi konchem vivaram cheppandi, appudu nenu routing engine lo check chesthanu.",
  },
};

function getTemplate(replyLanguage) {
  return TEMPLATES[replyLanguage] || TEMPLATES["en-IN"];
}

function describeParams(params = {}) {
  const parts = [];
  if (params.mileageKmpl !== undefined) {
    parts.push(
      params.previousMileageKmpl !== undefined
        ? `mileage ${params.previousMileageKmpl} → ${params.mileageKmpl} km/l`
        : `mileage to ${params.mileageKmpl} km/l`
    );
  }
  if (params.dieselPriceInr !== undefined) {
    parts.push(`diesel price to ₹${params.dieselPriceInr}/l`);
  }
  if (params.dieselPriceDeltaInr !== undefined) {
    const sign = params.dieselPriceDeltaInr >= 0 ? "+" : "";
    parts.push(`diesel price change ${sign}₹${params.dieselPriceDeltaInr}/l`);
  }
  if (params.maxDurationHours !== undefined) {
    parts.push(`target duration within ${params.maxDurationHours} hours`);
  }
  if (params.destination) {
    parts.push(`destination ${params.destination}`);
  }
  if (params.origin) {
    parts.push(`origin ${params.origin}`);
  }
  if (params.objective) {
    const labelMap = {
      min_cost: "lowest cost",
      min_time: "fastest arrival",
      max_profit: "highest profit",
      balanced: "balanced route",
    };
    parts.push(`objective ${labelMap[params.objective] || params.objective}`);
  }
  return parts.join(", ") || "trip update";
}

/**
 * Deterministic, zero-hallucination formatter grounded strictly on fields present
 * in Karthik's RoutingEngine response payload.
 */
function formatEngineDataDeterministic(intent, replyLanguage, data) {
  if (!data || typeof data !== "object") {
    return getTemplate(replyLanguage).genericClarify;
  }

  // Prefer explicit summary string provided directly by the routing engine if present
  if (typeof data.summary === "string" && data.summary.trim() && replyLanguage === "en-IN") {
    return data.summary.trim();
  }

  const route = data.recommendedRoute || data.route || data;
  const facts = [];
  if (route.name || route.label || route.routeId) {
    facts.push(`route ${route.name || route.label || route.routeId}`);
  }
  if (route.distanceKm !== undefined) facts.push(`${route.distanceKm} km`);
  if (route.durationHours !== undefined) facts.push(`${route.durationHours} hrs`);
  if (route.fuelCostInr !== undefined) facts.push(`fuel ₹${route.fuelCostInr}`);
  if (route.tollCostInr !== undefined) facts.push(`toll ₹${route.tollCostInr}`);
  if (route.totalCostInr !== undefined) facts.push(`total cost ₹${route.totalCostInr}`);
  if (route.expectedProfitInr !== undefined) facts.push(`expected profit ₹${route.expectedProfitInr}`);

  const delta = data.delta || data.comparison;
  if (delta && typeof delta === "object") {
    if (delta.costDifferenceInr !== undefined) {
      const sign = delta.costDifferenceInr >= 0 ? "+" : "";
      facts.push(`cost difference ${sign}₹${delta.costDifferenceInr}`);
    }
    if (delta.fuelDifferenceInr !== undefined) {
      const sign = delta.fuelDifferenceInr >= 0 ? "+" : "";
      facts.push(`fuel difference ${sign}₹${delta.fuelDifferenceInr}`);
    }
    if (delta.durationDifferenceHours !== undefined) {
      const sign = delta.durationDifferenceHours >= 0 ? "+" : "";
      facts.push(`time difference ${sign}${delta.durationDifferenceHours} hrs`);
    }
  }

  if (Array.isArray(data.reasons) && data.reasons.length > 0) {
    facts.push(`reason: ${data.reasons.join("; ")}`);
  } else if (typeof data.reason === "string" && data.reason.trim()) {
    facts.push(`reason: ${data.reason.trim()}`);
  }

  if (facts.length === 0) {
    return "The routing engine responded, but returned no standard route metrics to summarize.";
  }

  const joined = facts.join(", ");
  if (replyLanguage === "te-IN") {
    if (intent === "WHAT_IF") return `Hypothetical scenario prakaram (maarchakunda): ${joined}.`;
    if (intent === "EXPLAIN_ROUTE") return `Ee route enduku recommend chesamante: ${joined}.`;
    return `Routing engine result: ${joined}.`;
  }
  if (replyLanguage === "hi-IN") {
    if (intent === "WHAT_IF") return `Hypothetical scenario ke hisaab se (bina change kiye): ${joined}.`;
    if (intent === "EXPLAIN_ROUTE") return `Yeh route isliye recommend kiya gaya: ${joined}.`;
    return `Routing engine result: ${joined}.`;
  }
  if (intent === "WHAT_IF") return `Under that hypothetical scenario (no change applied): ${joined}.`;
  if (intent === "EXPLAIN_ROUTE") return `This route is recommended based on engine data: ${joined}.`;
  if (intent === "COMPARE_OBJECTIVE") return `Matching route from engine: ${joined}.`;
  return `Updated route from engine: ${joined}.`;
}

function buildUserPrompt({ text, languageHint, session }) {
  const recentTurns = (session?.turns || [])
    .slice(-6)
    .map((t) => `${t.role}: ${t.text}`)
    .join("\n");

  const pending = session?.pendingAction
    ? {
        intent: session.pendingAction.intent,
        parameters: session.pendingAction.parameters,
        summary: session.pendingAction.summary,
      }
    : null;

  const activeRouteSummary = session?.activeRoute
    ? {
        routeId: session.activeRoute.routeId || session.activeRoute.id || null,
        name: session.activeRoute.name || session.activeRoute.label || null,
      }
    : null;

  return JSON.stringify(
    {
      utterance: text,
      languageHint: languageHint || "unknown",
      hasPreviousRouteInHistory: (session?.historyStack?.length || 0) > 0,
      activeRoute: activeRouteSummary,
      pendingAction: pending,
      recentTurns,
    },
    null,
    2
  );
}

function createNluService(options = {}) {
  const fetchImpl = options.fetchImpl || global.fetch;
  const timeoutMs = Number(options.timeoutMs || process.env.NLU_TIMEOUT_MS || 15000);

  function getProvider() {
    return String(options.provider || process.env.NLU_PROVIDER || "gemini")
      .trim()
      .toLowerCase();
  }

  async function callGemini({ systemPrompt, userPrompt, jsonSchema, maxOutputTokens = 400 }) {
    const apiKey = options.geminiApiKey !== undefined ? options.geminiApiKey : process.env.GEMINI_API_KEY;
    if (!apiKey || !apiKey.trim()) {
      throw new NluError("MISSING_API_KEY", "GEMINI_API_KEY is not configured.", { status: 503 });
    }
    const model = options.geminiModel || process.env.GEMINI_MODEL || "gemini-2.5-flash";

    const { GoogleGenAI } = require("@google/genai");
    const ai = new GoogleGenAI({ apiKey: apiKey.trim() });

    const config = {
      systemInstruction: systemPrompt,
      temperature: 0,
      maxOutputTokens,
    };
    if (jsonSchema) {
      config.responseMimeType = "application/json";
      config.responseJsonSchema = jsonSchema;
    }

    let response;
    try {
      response = await ai.models.generateContent({
        model,
        contents: userPrompt,
        config,
      });
    } catch (err) {
      throw new NluError("GEMINI_ERROR", err?.message || "Gemini API request failed.", {
        status: 502,
        retryable: true,
        cause: err,
      });
    }

    const rawText = typeof response?.text === "string" ? response.text.trim() : "";
    if (!rawText) {
      throw new NluError("EMPTY_LLM_RESPONSE", "Gemini returned an empty response.", {
        status: 502,
      });
    }
    return rawText;
  }

  async function callSarvamChat({ systemPrompt, userPrompt, jsonSchema, maxOutputTokens = 400 }) {
    const apiKey = options.sarvamApiKey !== undefined ? options.sarvamApiKey : process.env.SARVAM_API_KEY;
    if (!apiKey || !apiKey.trim()) {
      throw new NluError("MISSING_API_KEY", "SARVAM_API_KEY is not configured.", { status: 503 });
    }
    const model = options.sarvamChatModel || process.env.SARVAM_CHAT_MODEL || "sarvam-105b-conversations";

    const effectiveSystemPrompt = jsonSchema
      ? `${systemPrompt}\n\nReturn a single compact JSON object (no markdown fences, no extra blank lines) strictly conforming to this JSON Schema:\n${JSON.stringify(jsonSchema)}`
      : systemPrompt;

    const body = {
      model,
      temperature: 0.1,
      max_tokens: Math.max(maxOutputTokens, 500),
      messages: [
        { role: "system", content: effectiveSystemPrompt },
        { role: "user", content: userPrompt },
      ],
    };
    if (jsonSchema) {
      // Using json_object + strict Zod validation avoids greedy whitespace loops
      // observed on sarvam-105b-conversations with json_schema strict mode at temp=0
      // while cutting latency roughly in half.
      body.response_format = { type: "json_object" };
    }

    let response;
    try {
      response = await fetchImpl(`${SARVAM_BASE_URL}/v2/chat/completions`, {
        method: "POST",
        headers: {
          "api-subscription-key": apiKey.trim(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const isTimeout = err?.name === "TimeoutError" || err?.name === "AbortError";
      throw new NluError(
        isTimeout ? "NLU_TIMEOUT" : "NLU_NETWORK_ERROR",
        isTimeout ? "Sarvam chat request timed out." : "Failed to reach Sarvam chat API.",
        { status: isTimeout ? 504 : 502, retryable: true, cause: err }
      );
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      if (response.status === 401 || response.status === 403) {
        throw new NluError(
          "NLU_INVALID_CREDENTIALS",
          "Sarvam chat rejected the API key. Check SARVAM_API_KEY in backend/.env.",
          { status: response.status, retryable: false }
        );
      }
      throw new NluError(
        "NLU_HTTP_ERROR",
        `Sarvam chat failed with HTTP ${response.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`,
        { status: response.status === 429 ? 429 : 502, retryable: response.status >= 500 }
      );
    }

    const payload = await response.json();
    const content = payload?.choices?.[0]?.message?.content;
    if (!content || typeof content !== "string") {
      throw new NluError("EMPTY_LLM_RESPONSE", "Sarvam chat returned empty content.", {
        status: 502,
      });
    }
    return content.trim();
  }

  async function runCompletion(params) {
    const provider = getProvider();
    if (provider === "sarvam") return callSarvamChat(params);
    return callGemini(params);
  }

  async function extractIntent({ text, languageHint, session }) {
    const userPrompt = buildUserPrompt({ text, languageHint, session });

    // Attempt once, and retry once if JSON/Zod validation fails.
    let lastError;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const raw = await runCompletion({
        systemPrompt: SYSTEM_PROMPT,
        userPrompt:
          attempt === 0
            ? userPrompt
            : `${userPrompt}\n\nPREVIOUS_VALIDATION_ERROR: ${lastError?.message || "Invalid JSON"}`,
        jsonSchema: nluJsonSchema,
        maxOutputTokens: 400,
      });

      try {
        const cleaned = raw
          .replace(/^```(?:json)?\s*/i, "")
          .replace(/\s*```$/, "")
          .trim();
        const parsed = JSON.parse(cleaned);
        return NluResultSchema.parse(parsed);
      } catch (err) {
        lastError = err;
      }
    }

    throw new NluError(
      "NLU_SCHEMA_VALIDATION_FAILED",
      `Failed to validate structured intent output: ${lastError?.message || "invalid JSON"}`,
      { status: 502 }
    );
  }

  async function verbalizeEngineResult({ intent, replyLanguage, data }) {
    const useLlm = String(process.env.ENABLE_LLM_VERBALIZER || "false").toLowerCase() === "true";
    const fallback = formatEngineDataDeterministic(intent, replyLanguage, data);
    if (!useLlm) return fallback;

    try {
      const phrased = await runCompletion({
        systemPrompt: GROUNDED_VERBALIZER_PROMPT,
        userPrompt: JSON.stringify({ intent, replyLanguage, ENGINE_DATA: data }),
        maxOutputTokens: 180,
      });
      return phrased || fallback;
    } catch {
      return fallback;
    }
  }

  return {
    extractIntent,
    verbalizeEngineResult,
    formatEngineDataDeterministic,
    describeParams,
    getTemplate,
    getProvider,
  };
}

module.exports = {
  NluError,
  TEMPLATES,
  describeParams,
  getTemplate,
  formatEngineDataDeterministic,
  createNluService,
};
