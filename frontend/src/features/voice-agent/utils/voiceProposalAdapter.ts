import type {
  BackendTripParamsInput,
  VoicePlanningContextSnapshot,
  VoiceProposalFieldChange,
  VoiceProposalPreview,
} from '../types/voice.types';

const ALLOWED_BACKEND_FIELDS = new Set([
  'maxDurationHours',
  'dieselPriceInr',
  'mileageKmpl',
  'objective',
  'origin',
  'destination',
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
]);

/**
 * Read-only Phase 06C contract adapter that converts backend `TripParamsSchema`
 * fields into validated frontend planning-field previews.
 *
 * Strictly enforces:
 * - unit conversion (`maxDurationHours * 60` -> `deliveryAllowanceMinutes`)
 * - allowlisted fields only (rejects derived financial/routing values)
 * - numeric bounds & finite checks
 * - zero store mutation during Phase 06B
 */
export function adaptVoiceTripParamsToProposal(
  params: BackendTripParamsInput,
  context: VoicePlanningContextSnapshot,
): VoiceProposalPreview {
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
        reason: 'Derived routing/financial outputs cannot be proposed by voice.',
      });
      continue;
    }

    if (!ALLOWED_BACKEND_FIELDS.has(key)) {
      rejectedFields.push({
        field: key,
        reason: 'Unsupported planning field in Phase 06C preview allowlist.',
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
      const convertedMinutes = Math.round(rawValue * 60);
      changes.push({
        backendField: 'maxDurationHours',
        frontendField: 'deliveryAllowanceMinutes',
        label: 'Delivery allowance',
        previousValue: context.deliveryAllowanceMinutes,
        proposedValue: convertedMinutes,
        unit: 'minutes',
      });
      continue;
    }

    if (key === 'dieselPriceInr') {
      if (typeof rawValue !== 'number' || !Number.isFinite(rawValue) || rawValue < 20 || rawValue > 300) {
        rejectedFields.push({
          field: key,
          reason: 'dieselPriceInr must be a finite INR/litre value between 20 and 300.',
        });
        continue;
      }
      changes.push({
        backendField: 'dieselPriceInr',
        frontendField: 'dieselPriceInrPerLitre',
        label: 'Diesel price',
        previousValue: context.dieselPriceInrPerLitre,
        proposedValue: Math.round(rawValue * 100) / 100,
        unit: 'INR/litre',
      });
      continue;
    }

    if (key === 'mileageKmpl') {
      if (typeof rawValue !== 'number' || !Number.isFinite(rawValue) || rawValue < 0.5 || rawValue > 40) {
        rejectedFields.push({
          field: key,
          reason: 'mileageKmpl must be a finite number between 0.5 and 40 km/l.',
        });
        continue;
      }
      changes.push({
        backendField: 'mileageKmpl',
        frontendField: 'mileageOverrideKmPerLitre',
        label: 'Vehicle mileage override',
        previousValue: null,
        proposedValue: Math.round(rawValue * 100) / 100,
        unit: 'km/litre',
      });
      continue;
    }

    if (key === 'objective') {
      const allowed = new Set(['min_cost', 'min_time', 'max_profit', 'balanced']);
      if (typeof rawValue !== 'string' || !allowed.has(rawValue)) {
        rejectedFields.push({
          field: key,
          reason: 'Unsupported optimization objective.',
        });
        continue;
      }
      changes.push({
        backendField: 'objective',
        frontendField: 'objective',
        label: 'Optimization objective',
        previousValue: 'minimize_incremental_cost',
        proposedValue: rawValue,
        unit: 'mode',
      });
      continue;
    }

    if (key === 'origin' || key === 'destination') {
      if (typeof rawValue !== 'string' || !rawValue.trim() || rawValue.length > 120) {
        rejectedFields.push({
          field: key,
          reason: `${key} must be a non-empty hub string up to 120 characters.`,
        });
        continue;
      }
      changes.push({
        backendField: key,
        frontendField: key,
        label: key === 'origin' ? 'Origin hub' : 'Destination hub',
        previousValue: key === 'origin' ? context.origin : context.destination,
        proposedValue: rawValue.trim(),
        unit: 'hub',
      });
    }
  }

  if (!context.hasSimulation) {
    warnings.push(
      'No base simulation exists yet; applying changes will require running Fleet Planning simulation first.',
    );
  } else if (context.isSimulationOutdated) {
    warnings.push(
      'Base simulation is outdated; recalculate before confirming any voice proposal.',
    );
  }

  if (changes.length > 0) {
    warnings.push(
      'Read-only preview only. Voice-driven state confirmation and reoptimization connect in Phase 06C.',
    );
  }

  return {
    proposalId: `VPROP-${Date.now().toString(36).toUpperCase()}`,
    baseSimulationId: context.simulationId,
    status: 'preview_pending_phase_06c',
    changes,
    rejectedFields,
    warnings,
    createdAtIso: new Date().toISOString(),
  };
}
