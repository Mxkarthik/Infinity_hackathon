import type {
  SupportedVoiceUpdateField,
  VoicePlanningContextSnapshot,
  VoiceProposalFieldChange,
} from '../types/voice.types';
import {
  FIELD_VALIDATION_RULES,
  getPreviousValueForField,
  validateFieldValue,
} from './voiceProposalAdapter';

export type VoiceIntentKind =
  | 'informational'
  | 'hypothetical_what_if'
  | 'operational_change'
  | 'confirmation_attempt'
  | 'rejection_attempt'
  | 'ambiguous'
  | 'unsupported';

export interface VoiceIntentExtractionResult {
  kind: VoiceIntentKind;
  interpretationSource: 'deterministic';
  transcript: string;
  changes: VoiceProposalFieldChange[];
  rejectedFields: Array<{ field: string; reason: string }>;
  clarificationMessage?: string;
}

const CONFIRM_PHRASES = [
  'yes',
  'yes please',
  'confirm',
  'confirm it',
  'proceed',
  'go ahead',
  'apply it',
  'apply change',
  'apply the change',
  'haan',
  'ha',
  'avunu',
  'ok apply',
  'okay apply',
];

const REJECT_PHRASES = [
  'no',
  'cancel',
  'cancel that',
  'cancel it',
  'reject',
  'reject it',
  "don't apply",
  'do not apply',
  'nahi',
  'vaddu',
];

const HYPOTHETICAL_PATTERNS = [
  /\bwhat\s+(?:happens?|would\s+happen)\s+if\b/i,
  /\bwhat\s+if\b/i,
  /\bsuppose\b/i,
  /\bhypothetic(?:al|ally)\b/i,
  /\bif\s+(?:the\s+)?(?:diesel|delivery|allowance|deadline|mileage|budget|cargo|revenue|driver|handling)\b/i,
];

const EXPLICIT_CHANGE_VERB =
  /\b(?:update|change|set|modify|adjust|reduce|increase|make|revise|switch|needs?|must|within|instead\s+of|kar\s+do|marchu|pettandi)\b/i;

function stripComparisonTail(text: string): string {
  // Remove "instead of 120 minutes" / "from 120 minutes" tail so we extract the TARGET value
  return text.replace(/\b(?:instead\s+of|rather\s+than|from)\s+\d+(?:\.\d+)?\s*(?:hours?|hrs?|hr|minutes?|mins?|min|rupees?|rs\.?|inr|km\/l|kmpl|tonnes?|tons?|kg)?/gi, ' ');
}

function makeChange(
  field: SupportedVoiceUpdateField,
  proposedValue: number,
  ctx: VoicePlanningContextSnapshot,
): VoiceProposalFieldChange {
  const rule = FIELD_VALIDATION_RULES[field];
  return {
    field,
    frontendField: field,
    label: rule.label,
    previousValue: getPreviousValueForField(field, ctx),
    proposedValue,
    unit: rule.unit,
  };
}

function extractDurationMinutes(text: string): {
  found: boolean;
  minutes?: number;
  error?: string;
} {
  const targetText = stripComparisonTail(text);

  // Check unsupported duration units explicitly (seconds / days)
  const unsupportedUnit = targetText.match(
    /(?:delivery|allowance|deadline|within|arrive|reach)[^\d-]{0,24}(-?\d+(?:\.\d+)?)\s*(seconds?|secs?|days?)\b/i,
  );
  if (unsupportedUnit) {
    return {
      found: true,
      error: `Unsupported duration unit "${unsupportedUnit[2]}". Specify delivery allowance in minutes or hours.`,
    };
  }

  // Composite: "1 hour 20 minutes" / "2 hrs 15 min"
  const composite = targetText.match(
    /(-?\d+(?:\.\d+)?)\s*(?:hours?|hrs?|hr)\s*(?:and\s+)?(-?\d+(?:\.\d+)?)\s*(?:minutes?|mins?|min|nimish\w*)\b/i,
  );
  if (composite) {
    const h = Number(composite[1]);
    const m = Number(composite[2]);
    if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || m < 0) {
      return { found: true, error: 'Delivery allowance duration must be positive.' };
    }
    return { found: true, minutes: Math.round(h * 60 + m) };
  }

  // Hours only: "1.5 hours" / "2 hrs"
  const hoursOnly = targetText.match(/(-?\d+(?:\.\d+)?)\s*(?:hours?|hrs?|hr)\b/i);
  if (hoursOnly) {
    const h = Number(hoursOnly[1]);
    if (!Number.isFinite(h) || h <= 0) {
      return { found: true, error: 'Delivery allowance in hours must be greater than zero.' };
    }
    return { found: true, minutes: Math.round(h * 60) };
  }

  // Minutes only (incl. Telugu transliterated "nimishallo" / "nimishalu")
  const minsOnly = targetText.match(
    /(-?\d+(?:\.\d+)?)\s*(?:minutes?|mins?|min|nimish\w*)\b/i,
  );
  if (minsOnly) {
    const m = Number(minsOnly[1]);
    if (!Number.isFinite(m) || m <= 0) {
      return { found: true, error: 'Delivery allowance in minutes must be greater than zero.' };
    }
    return { found: true, minutes: Math.round(m) };
  }

  return { found: false };
}

function extractNumberAfterKeyword(
  text: string,
  pattern: RegExp,
): { found: boolean; raw?: number } {
  const match = stripComparisonTail(text).match(pattern);
  if (!match || match[1] === undefined) {
    return { found: false };
  }
  const num = Number(match[1]);
  if (!Number.isFinite(num)) {
    return { found: false };
  }
  return { found: true, raw: num };
}

/**
 * Deterministic local demo intent extractor (`interpretationSource: "deterministic"`).
 * Does NOT claim LLM-powered Sarvam NLU understanding; handles explicitly defined
 * English instructions (plus minimal tested transliterated Hinglish/Tenglish tokens)
 * and asks for clarification on ambiguous or unsupported requests.
 */
export function extractVoiceIntent(
  rawTranscript: string,
  ctx: VoicePlanningContextSnapshot,
): VoiceIntentExtractionResult {
  const transcript = rawTranscript.trim();
  const lower = transcript.toLowerCase().replace(/[.?!,]+$/g, '').trim();

  if (!lower) {
    return {
      kind: 'ambiguous',
      interpretationSource: 'deterministic',
      transcript,
      changes: [],
      rejectedFields: [],
      clarificationMessage:
        'Please repeat your question or specify an operational change with an exact value and unit.',
    };
  }

  // 1. Spoken confirmation / rejection control words (never bypass UI button confirmation!)
  if (CONFIRM_PHRASES.includes(lower)) {
    return {
      kind: 'confirmation_attempt',
      interpretationSource: 'deterministic',
      transcript,
      changes: [],
      rejectedFields: [],
    };
  }
  if (REJECT_PHRASES.includes(lower)) {
    return {
      kind: 'rejection_attempt',
      interpretationSource: 'deterministic',
      transcript,
      changes: [],
      rejectedFields: [],
    };
  }

  // 2. Informational questions (route rationale, cost inquiry, etc.) without update verbs
  const isHypothetical = HYPOTHETICAL_PATTERNS.some((re) => re.test(transcript));
  const isQuestionPhrase =
    /\b(?:why|how\s+(?:much|long)|what\s+is|what's|which|tell\s+me|show\s+me|explain|status|is\s+there|are\s+there)\b/i.test(
      transcript,
    );

  // 3. Reject unsupported operational mutations explicitly
  const rejectedFields: Array<{ field: string; reason: string }> = [];

  if (
    /\b(?:change|update|set|move|switch|reroute)\b.{0,24}\b(?:origin|destination|pickup\s+city|drop\s+city|route\s+to)\b/i.test(
      transcript,
    )
  ) {
    return {
      kind: 'unsupported',
      interpretationSource: 'deterministic',
      transcript,
      changes: [],
      rejectedFields: [
        {
          field: 'origin/destination',
          reason:
            'Changing shipment origin or destination requires full lane, freight, and return-journey validation outside Phase 06C MVP.',
        },
      ],
      clarificationMessage:
        'Changing origin or destination is not supported via voice in Phase 06C. Update the shipment inside Fleet Planning instead.',
    };
  }

  if (
    /\b(?:set|change|update|override|make|switch)\b.{0,24}\b(?:fuel\s+cost|toll\s+cost|toll\s+expenditure|total\s+cost|expenditure|profit|contribution|distance|strategy\s+[abc]|recommended\s+strategy|objective)\b/i.test(
      transcript,
    )
  ) {
    return {
      kind: 'unsupported',
      interpretationSource: 'deterministic',
      transcript,
      changes: [],
      rejectedFields: [
        {
          field: 'derived_or_strategy_field',
          reason:
            'Derived financial outputs, distances, and strategy recommendations must be computed by the deterministic evaluator — they cannot be overwritten directly.',
        },
      ],
      clarificationMessage:
        'I cannot directly edit calculated costs, profit, distance, or recommended strategies. You can propose changes to inputs like delivery allowance, diesel price, or vehicle mileage.',
    };
  }

  if (
    /\b(?:book|confirm\s+booking|dispatch|assign\s+(?:the\s+)?(?:truck|driver|vehicle))\b/i.test(
      transcript,
    ) &&
    !isQuestionPhrase
  ) {
    return {
      kind: 'unsupported',
      interpretationSource: 'deterministic',
      transcript,
      changes: [],
      rejectedFields: [
        {
          field: 'dispatch_assignment',
          reason:
            'Voice cannot automatically book commercial freight or approve truck/driver dispatch.',
        },
      ],
      clarificationMessage:
        'Truck and driver dispatch assignments require explicit manual review and approval inside the Return Journey workspace.',
    };
  }

  // 4. Short-circuit pure informational queries (not hypothetical and no change verb)
  if (!isHypothetical && isQuestionPhrase && !/\b(?:instead\s+of|update|change|set|revise)\b/i.test(transcript)) {
    return {
      kind: 'informational',
      interpretationSource: 'deterministic',
      transcript,
      changes: [],
      rejectedFields: [],
    };
  }

  // 5. Parameter extraction (only triggered by hypothetical OR explicit operational change phrasing)
  const hasChangeSignal =
    isHypothetical ||
    EXPLICIT_CHANGE_VERB.test(transcript) ||
    /\b(?:delivery\s+allowance|deadline|diesel\s+(?:price|rate)|mileage)\b/i.test(lower);

  if (!hasChangeSignal) {
    return {
      kind: 'informational',
      interpretationSource: 'deterministic',
      transcript,
      changes: [],
      rejectedFields: [],
    };
  }

  const changes: VoiceProposalFieldChange[] = [];

  // 5a. Delivery allowance / deadline
  const mentionsDelivery =
    /\b(?:delivery|allowance|deadline|arrive|reach|window|nimish\w*|hours?|hrs?|minutes?|mins?|min)\b/i.test(
      transcript,
    );
  if (mentionsDelivery) {
    const dur = extractDurationMinutes(transcript);
    if (dur.found) {
      if (dur.error || dur.minutes === undefined) {
        rejectedFields.push({
          field: 'deliveryAllowanceMinutes',
          reason: dur.error ?? 'Invalid delivery allowance.',
        });
      } else {
        const check = validateFieldValue('deliveryAllowanceMinutes', dur.minutes);
        if (check.valid) {
          changes.push(makeChange('deliveryAllowanceMinutes', check.normalized, ctx));
        } else {
          rejectedFields.push({
            field: 'deliveryAllowanceMinutes',
            reason: check.reason,
          });
        }
      }
    }
  }

  // 5b. Diesel price (INR/litre)
  if (/\bdiesel\b/i.test(transcript)) {
    const diesel = extractNumberAfterKeyword(
      transcript,
      /\bdiesel(?:\s+(?:price|rate|cost))?[^\d-]{0,20}(-?\d+(?:\.\d+)?)\s*(?:rupees?|rs\.?|inr|₹|rupayalu)?/i,
    );
    if (diesel.found && diesel.raw !== undefined) {
      const check = validateFieldValue('dieselPriceInrPerLitre', diesel.raw);
      if (check.valid) {
        changes.push(makeChange('dieselPriceInrPerLitre', check.normalized, ctx));
      } else {
        rejectedFields.push({
          field: 'dieselPriceInrPerLitre',
          reason: check.reason,
        });
      }
    }
  }

  // 5c. Vehicle mileage (km/litre)
  if (/\bmileage\b/i.test(transcript)) {
    const mileage = extractNumberAfterKeyword(
      transcript,
      /\bmileage(?:\s+(?:is|to|at|becomes?|drops?\s+to|override))?[^\d-]{0,20}(-?\d+(?:\.\d+)?)\s*(?:km\/l|kmpl|km\s*per\s*(?:l|litre|liter))?/i,
    );
    if (mileage.found && mileage.raw !== undefined) {
      const check = validateFieldValue('mileageOverrideKmPerLitre', mileage.raw);
      if (check.valid) {
        changes.push(makeChange('mileageOverrideKmPerLitre', check.normalized, ctx));
      } else {
        rejectedFields.push({
          field: 'mileageOverrideKmPerLitre',
          reason: check.reason,
        });
      }
    }
  }

  // 5d. Freight revenue (INR)
  if (/\b(?:freight\s+)?revenue\b/i.test(transcript)) {
    const rev = extractNumberAfterKeyword(
      transcript,
      /\brevenue[^\d-]{0,20}(-?\d+(?:\.\d+)?)\s*(?:rupees?|rs\.?|inr|₹)?/i,
    );
    if (rev.found && rev.raw !== undefined) {
      const check = validateFieldValue('freightRevenueInr', rev.raw);
      if (check.valid) {
        changes.push(makeChange('freightRevenueInr', check.normalized, ctx));
      } else {
        rejectedFields.push({ field: 'freightRevenueInr', reason: check.reason });
      }
    }
  }

  // 5e. Confirmed cargo weight (kg or tonnes)
  if (/\bcargo\b/i.test(transcript)) {
    const cargoMatch = stripComparisonTail(transcript).match(
      /\bcargo(?:\s+weight)?[^\d-]{0,20}(-?\d+(?:\.\d+)?)\s*(tonnes?|tons?|t|kg|kilograms?)?\b/i,
    );
    if (cargoMatch && cargoMatch[1] !== undefined) {
      const raw = Number(cargoMatch[1]);
      const unitToken = (cargoMatch[2] ?? '').toLowerCase();
      if (!unitToken) {
        rejectedFields.push({
          field: 'confirmedCargoKg',
          reason: 'Please specify cargo weight unit (kg or tonnes).',
        });
      } else {
        const kg = unitToken.startsWith('t') ? Math.round(raw * 1000) : Math.round(raw);
        const check = validateFieldValue('confirmedCargoKg', kg);
        if (check.valid) {
          changes.push(makeChange('confirmedCargoKg', check.normalized, ctx));
        } else {
          rejectedFields.push({ field: 'confirmedCargoKg', reason: check.reason });
        }
      }
    }
  }

  // 5f. Driver variable cost (INR/hour)
  if (/\bdriver\s+(?:cost|rate|wage|expense)\b/i.test(transcript)) {
    const drv = extractNumberAfterKeyword(
      transcript,
      /\bdriver\s+(?:cost|rate|wage|expense)[^\d-]{0,20}(-?\d+(?:\.\d+)?)/i,
    );
    if (drv.found && drv.raw !== undefined) {
      const check = validateFieldValue('driverVariableCostInrPerHour', drv.raw);
      if (check.valid) {
        changes.push(makeChange('driverVariableCostInrPerHour', check.normalized, ctx));
      } else {
        rejectedFields.push({
          field: 'driverVariableCostInrPerHour',
          reason: check.reason,
        });
      }
    }
  }

  // 5g. Handling expenditure (INR)
  if (/\bhandling(?:\s+(?:cost|charge|expense))?\b/i.test(transcript)) {
    const hnd = extractNumberAfterKeyword(
      transcript,
      /\bhandling(?:\s+(?:cost|charge|expense))?[^\d-]{0,20}(-?\d+(?:\.\d+)?)/i,
    );
    if (hnd.found && hnd.raw !== undefined) {
      const check = validateFieldValue('loadingAndHandlingInr', hnd.raw);
      if (check.valid) {
        changes.push(makeChange('loadingAndHandlingInr', check.normalized, ctx));
      } else {
        rejectedFields.push({
          field: 'loadingAndHandlingInr',
          reason: check.reason,
        });
      }
    }
  }

  // 5h. Maximum budget (INR)
  if (/\bbudget\b/i.test(transcript)) {
    const bud = extractNumberAfterKeyword(
      transcript,
      /\bbudget[^\d-]{0,20}(-?\d+(?:\.\d+)?)/i,
    );
    if (bud.found && bud.raw !== undefined) {
      const check = validateFieldValue('maxBudgetInr', bud.raw);
      if (check.valid) {
        changes.push(makeChange('maxBudgetInr', check.normalized, ctx));
      } else {
        rejectedFields.push({ field: 'maxBudgetInr', reason: check.reason });
      }
    }
  }

  // If rejected fields occurred with no valid changes, surface validation clarification
  if (changes.length === 0 && rejectedFields.length > 0) {
    return {
      kind: 'ambiguous',
      interpretationSource: 'deterministic',
      transcript,
      changes: [],
      rejectedFields,
      clarificationMessage: rejectedFields.map((r) => r.reason).join(' '),
    };
  }

  // Ambiguous operational command mentioning a mutable field with no extractable number
  if (
    changes.length === 0 &&
    EXPLICIT_CHANGE_VERB.test(transcript) &&
    /\b(?:delivery|allowance|deadline|diesel|mileage|revenue|cargo|driver|handling|budget|faster|slower|cheaper)\b/i.test(
      transcript,
    )
  ) {
    return {
      kind: 'ambiguous',
      interpretationSource: 'deterministic',
      transcript,
      changes: [],
      rejectedFields: [],
      clarificationMessage:
        'Please specify the exact target value and unit — for example, "Set delivery allowance to 80 minutes", "Update diesel price to 100 rupees per litre", or "Set mileage to 4.5 km/l".',
    };
  }

  if (changes.length === 0) {
    return {
      kind: 'informational',
      interpretationSource: 'deterministic',
      transcript,
      changes: [],
      rejectedFields: [],
    };
  }

  return {
    kind: isHypothetical ? 'hypothetical_what_if' : 'operational_change',
    interpretationSource: 'deterministic',
    transcript,
    changes,
    rejectedFields,
  };
}
