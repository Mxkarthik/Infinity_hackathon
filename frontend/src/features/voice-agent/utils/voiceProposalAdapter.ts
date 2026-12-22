import type {
  BackendTripParamsInput,
  SupportedVoiceUpdateField,
  VoicePlanningContextSnapshot,
  VoicePlanningProposal,
  VoiceProposalFieldChange,
} from '../types/voice.types';

export const ALLOWED_FRONTEND_UPDATE_FIELDS: ReadonlySet<SupportedVoiceUpdateField> =
  new Set<SupportedVoiceUpdateField>([
    'deliveryAllowanceMinutes',
    'dieselPriceInrPerLitre',
    'mileageOverrideKmPerLitre',
    'freightRevenueInr',
    'confirmedCargoKg',
    'driverVariableCostInrPerHour',
    'loadingAndHandlingInr',
    'maxBudgetInr',
  ]);

const ALLOWED_BACKEND_FIELDS = new Set([
  'maxDurationHours',
  'dieselPriceInr',
  'mileageKmpl',
]);

const DERIVED_OR_FORBIDDEN_FIELDS = new Set([
  'fuelCost',
  'fuelInr',
  'tollCost',
  'tollInr',
  'driverInr',
  'handlingInr',
  'totalExpenditure',
  'modeledExpenditureInr',
  'profit',
  'estimatedContributionInr',
  'distanceKm',
  'travelDurationMinutes',
  'routeGeometry',
  'recommendedStrategy',
  'recommendedStrategyId',
  'contributionMarginPercent',
]);

const UNSUPPORTED_MUTATION_FIELDS = new Set([
  'origin',
  'destination',
  'objective',
  'dieselPriceDeltaInr',
  'previousMileageKmpl',
]);

export interface FieldValidationRule {
  label: string;
  unit: string;
  min: number;
  max: number;
  allowZero?: boolean;
}

export const FIELD_VALIDATION_RULES: Record<
  SupportedVoiceUpdateField,
  FieldValidationRule
> = {
  deliveryAllowanceMinutes: {
    label: 'Delivery allowance',
    unit: 'minutes',
    min: 1,
    max: 4320,
  },
  dieselPriceInrPerLitre: {
    label: 'Diesel price',
    unit: 'INR/litre',
    min: 20,
    max: 300,
  },
  mileageOverrideKmPerLitre: {
    label: 'Vehicle mileage',
    unit: 'km/litre',
    min: 0.5,
    max: 40,
  },
  freightRevenueInr: {
    label: 'Freight revenue',
    unit: 'INR',
    min: 0,
    max: 10_000_000,
    allowZero: true,
  },
  confirmedCargoKg: {
    label: 'Confirmed cargo weight',
    unit: 'kg',
    min: 1,
    max: 100_000,
  },
  driverVariableCostInrPerHour: {
    label: 'Driver variable cost',
    unit: 'INR/hour',
    min: 0,
    max: 50_000,
    allowZero: true,
  },
  loadingAndHandlingInr: {
    label: 'Handling expenditure',
    unit: 'INR',
    min: 0,
    max: 1_000_000,
    allowZero: true,
  },
  maxBudgetInr: {
    label: 'Maximum budget',
    unit: 'INR',
    min: 1,
    max: 10_000_000,
  },
};

export function getPreviousValueForField(
  field: SupportedVoiceUpdateField,
  ctx: VoicePlanningContextSnapshot,
): number | null {
  switch (field) {
    case 'deliveryAllowanceMinutes':
      return ctx.deliveryAllowanceMinutes;
    case 'dieselPriceInrPerLitre':
      return ctx.dieselPriceInrPerLitre;
    case 'mileageOverrideKmPerLitre':
      return ctx.mileageOverrideKmPerLitre ?? ctx.selectedVehicleMileageKmPerLitre;
    case 'freightRevenueInr':
      return ctx.freightRevenueInr;
    case 'confirmedCargoKg':
      return ctx.confirmedCargoKg;
    case 'driverVariableCostInrPerHour':
      return ctx.driverVariableCostInrPerHour;
    case 'loadingAndHandlingInr':
      return ctx.loadingAndHandlingInr;
    case 'maxBudgetInr':
      return ctx.maxBudgetInr;
  }
}

export function validateFieldValue(
  field: string,
  value: unknown,
): { valid: true; normalized: number } | { valid: false; reason: string } {
  if (!ALLOWED_FRONTEND_UPDATE_FIELDS.has(field as SupportedVoiceUpdateField)) {
    return { valid: false, reason: `Field "${field}" is not supported for updates.` };
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return { valid: false, reason: `${field} must be a finite numeric value.` };
  }
  const rule = FIELD_VALIDATION_RULES[field as SupportedVoiceUpdateField];
  if (!rule.allowZero && value <= 0) {
    return { valid: false, reason: `${rule.label} must be greater than zero.` };
  }
  if (value < rule.min || value > rule.max) {
    return {
      valid: false,
      reason: `${rule.label} must be between ${rule.min} and ${rule.max} ${rule.unit}.`,
    };
  }
  const normalized =
    field === 'deliveryAllowanceMinutes' || field === 'confirmedCargoKg'
      ? Math.round(value)
      : Math.round(value * 100) / 100;
  return { valid: true, normalized };
}

/**
 * Converts backend `TripParamsSchema` fields into validated Phase 06C proposals.
 * Explicitly rejects derived metrics AND out-of-scope mutations (origin, destination, objective).
 */
export function adaptVoiceTripParamsToProposal(
  params: BackendTripParamsInput,
  context: VoicePlanningContextSnapshot,
  meta?: {
    sessionId?: string;
    source?: 'voice' | 'text';
    transcript?: string;
    interpretationSource?: 'deterministic' | 'sarvam_nlu';
  },
): VoicePlanningProposal {
  const changes: VoiceProposalFieldChange[] = [];
  const rejectedFields: Array<{ field: string; reason: string }> = [];
  const warnings: string[] = [];

  for (const [key, rawValue] of Object.entries(params)) {
    if (rawValue === null || rawValue === undefined || rawValue === '') {
      continue;
    }

    if (DERIVED_OR_FORBIDDEN_FIELDS.has(key)) {
      rejectedFields.push({
        field: key,
        reason: 'Derived routing/financial outputs cannot be modified directly by voice.',
      });
      continue;
    }

    if (UNSUPPORTED_MUTATION_FIELDS.has(key)) {
      rejectedFields.push({
        field: key,
        reason: `"${key}" changes require extra route/freight validation outside Phase 06C MVP.`,
      });
      continue;
    }

    if (!ALLOWED_BACKEND_FIELDS.has(key)) {
      rejectedFields.push({
        field: key,
        reason: 'Unsupported planning field in Phase 06C allowlist.',
      });
      continue;
    }

    if (key === 'maxDurationHours') {
      if (typeof rawValue !== 'number' || !Number.isFinite(rawValue) || rawValue <= 0 || rawValue > 72) {
        rejectedFields.push({
          field: key,
          reason: 'maxDurationHours must be a finite number between 0 and 72 hours.',
        });
        continue;
      }
      const minutes = Math.round(rawValue * 60);
      changes.push({
        backendField: 'maxDurationHours',
        field: 'deliveryAllowanceMinutes',
        frontendField: 'deliveryAllowanceMinutes',
        label: FIELD_VALIDATION_RULES.deliveryAllowanceMinutes.label,
        previousValue: getPreviousValueForField('deliveryAllowanceMinutes', context),
        proposedValue: minutes,
        unit: 'minutes',
      });
      continue;
    }

    if (key === 'dieselPriceInr') {
      const check = validateFieldValue('dieselPriceInrPerLitre', rawValue);
      if (!check.valid) {
        rejectedFields.push({ field: key, reason: check.reason });
        continue;
      }
      changes.push({
        backendField: 'dieselPriceInr',
        field: 'dieselPriceInrPerLitre',
        frontendField: 'dieselPriceInrPerLitre',
        label: FIELD_VALIDATION_RULES.dieselPriceInrPerLitre.label,
        previousValue: getPreviousValueForField('dieselPriceInrPerLitre', context),
        proposedValue: check.normalized,
        unit: 'INR/litre',
      });
      continue;
    }

    if (key === 'mileageKmpl') {
      const check = validateFieldValue('mileageOverrideKmPerLitre', rawValue);
      if (!check.valid) {
        rejectedFields.push({ field: key, reason: check.reason });
        continue;
      }
      changes.push({
        backendField: 'mileageKmpl',
        field: 'mileageOverrideKmPerLitre',
        frontendField: 'mileageOverrideKmPerLitre',
        label: FIELD_VALIDATION_RULES.mileageOverrideKmPerLitre.label,
        previousValue: getPreviousValueForField('mileageOverrideKmPerLitre', context),
        proposedValue: check.normalized,
        unit: 'km/litre',
      });
    }
  }

  if (!context.hasSimulation) {
    warnings.push(
      'No active simulation exists yet. Run Simulate Transportation Plan in Fleet Planning before confirming updates.',
    );
  } else if (context.isSimulationOutdated) {
    warnings.push(
      'Current simulation is outdated; recalculate manually before confirming a voice proposal.',
    );
  }

  if (context.hasActiveDispatchForShipment) {
    warnings.push(
      `Shipment ${context.shipmentId ?? ''} already has an approved dispatch assignment. Approved truck/driver records are immutable and cannot be replaced via voice.`,
    );
  }

  return {
    proposalId: `VPROP-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
    sessionId: meta?.sessionId ?? 'local',
    source: meta?.source ?? 'text',
    transcript: meta?.transcript ?? '',
    baseSimulationId: context.simulationId,
    basePlanningRevision: context.planningRevision,
    shipmentId: context.shipmentId,
    changes,
    rejectedFields,
    warnings,
    interpretationSource: meta?.interpretationSource ?? 'deterministic',
    status: 'pending',
    confirmationRequired: true,
    createdAt: new Date().toISOString(),
    hasActiveApprovedDispatch: context.hasActiveDispatchForShipment,
  };
}
