import type { PlanningRequest } from '@/features/fleet-allocation/types/planning.types';
import { evaluateSimulationMock } from '@/services/mocks/optimization.mock';
import { useDispatchStore } from '@/stores/dispatch.store';
import { useReturnJourneyStore } from '@/stores/returnJourney.store';
import { useSimulationStore } from '@/stores/simulation.store';
import type { SimulationResponse } from '@/types/optimization.types';
import type {
  SupportedVoiceUpdateField,
  VoiceComparisonSnapshot,
  VoicePlanningContextSnapshot,
  VoicePlanningProposal,
  VoiceProposalFieldChange,
} from '../types/voice.types';
import {
  ALLOWED_FRONTEND_UPDATE_FIELDS,
  validateFieldValue,
} from './voiceProposalAdapter';

/** Module-level idempotency set preventing duplicate applications of the same proposal. */
const applyingProposalIds = new Set<string>();

export interface ProposalValidationCheck {
  valid: boolean;
  isStale: boolean;
  hasActiveApprovedDispatch: boolean;
  errors: string[];
}

export function validateProposalAgainstContext(
  proposal: VoicePlanningProposal,
  ctx: VoicePlanningContextSnapshot,
): ProposalValidationCheck {
  const errors: string[] = [];
  let isStale = false;

  if (!ctx.hasSimulation || !ctx.simulationId) {
    errors.push('No active simulation exists. Run Simulate Transportation Plan first.');
  }

  if (proposal.baseSimulationId && ctx.simulationId !== proposal.baseSimulationId) {
    isStale = true;
    errors.push('The active simulation has changed since this proposal was created.');
  }

  if (ctx.planningRevision !== proposal.basePlanningRevision) {
    isStale = true;
    errors.push('Planning revision changed manually. Please generate a fresh proposal.');
  }

  if (proposal.shipmentId && ctx.shipmentId !== proposal.shipmentId) {
    isStale = true;
    errors.push(`Active shipment changed from ${proposal.shipmentId} to ${ctx.shipmentId ?? 'none'}.`);
  }

  if (ctx.isSimulationOutdated) {
    isStale = true;
    errors.push('Simulation inputs are currently outdated. Recalculate manually before confirming.');
  }

  if (proposal.changes.length === 0) {
    errors.push('Proposal contains no valid supported field changes.');
  }

  for (const ch of proposal.changes) {
    if (!ALLOWED_FRONTEND_UPDATE_FIELDS.has(ch.frontendField as SupportedVoiceUpdateField)) {
      errors.push(`Unsupported field "${ch.frontendField}".`);
      continue;
    }
    const check = validateFieldValue(ch.frontendField, ch.proposedValue);
    if (!check.valid) {
      errors.push(check.reason);
    }
  }

  const hasActiveApprovedDispatch = ctx.hasActiveDispatchForShipment;
  if (hasActiveApprovedDispatch) {
    errors.push(
      `Shipment ${ctx.shipmentId ?? ''} has an active approved dispatch assignment. Review or cancel it explicitly before applying voice revisions.`,
    );
  }

  return {
    valid: errors.length === 0,
    isStale,
    hasActiveApprovedDispatch,
    errors,
  };
}

/**
 * Pure builder applying validated voice proposal changes onto a cloned
 * `PlanningRequest`, matching `useSimulation.ts` conventions exactly.
 */
export function buildRevisedPlanningRequest(
  baseRequest: PlanningRequest,
  changes: readonly VoiceProposalFieldChange[],
): PlanningRequest {
  let nextShipment = { ...baseRequest.shipment };
  let nextDemand = { ...baseRequest.demand };
  let nextOperationalCosts = { ...baseRequest.operationalCosts };
  let nextHardConstraints = { ...baseRequest.constraints.hardConstraints };
  let nextPreferences = { ...baseRequest.constraints.preferences };
  let nextCandidates = baseRequest.vehicleCandidates.map((c) => ({ ...c }));

  for (const ch of changes) {
    const field = ch.frontendField as SupportedVoiceUpdateField;
    const check = validateFieldValue(field, ch.proposedValue);
    if (!check.valid) {
      throw new Error(check.reason);
    }
    const value = check.normalized;

    switch (field) {
      case 'deliveryAllowanceMinutes':
        nextHardConstraints = {
          ...nextHardConstraints,
          deliveryAllowanceMinutes: value,
        };
        break;
      case 'dieselPriceInrPerLitre':
        nextOperationalCosts = {
          ...nextOperationalCosts,
          dieselPriceInrPerLitre: value,
        };
        break;
      case 'mileageOverrideKmPerLitre':
        nextOperationalCosts = {
          ...nextOperationalCosts,
          mileageOverrideKmPerLitre: value,
        };
        // Propagate mileage override to leased candidates so the existing evaluator uses it
        nextCandidates = nextCandidates.map((c) =>
          c.ownershipType === 'leased'
            ? { ...c, effectiveMileageKmPerLitre: value }
            : c,
        );
        break;
      case 'freightRevenueInr':
        nextShipment = {
          ...nextShipment,
          freightRevenueInr: value,
        };
        break;
      case 'confirmedCargoKg':
        nextShipment = {
          ...nextShipment,
          confirmedCargoKg: value,
        };
        nextDemand = {
          ...nextDemand,
          confirmedCargoKg: value,
          unconfirmedForecastRemainderKg: Math.max(
            0,
            nextDemand.forecastLaneDemandKg - value,
          ),
        };
        nextHardConstraints = {
          ...nextHardConstraints,
          minPayloadKg: value,
        };
        break;
      case 'driverVariableCostInrPerHour':
        nextOperationalCosts = {
          ...nextOperationalCosts,
          driverVariableCostInrPerHour: value,
        };
        break;
      case 'loadingAndHandlingInr':
        nextOperationalCosts = {
          ...nextOperationalCosts,
          loadingAndHandlingInr: value,
        };
        break;
      case 'maxBudgetInr':
        nextPreferences = {
          ...nextPreferences,
          maxBudgetInr: value,
        };
        break;
    }
  }

  return {
    ...baseRequest,
    requestId: `REQ-${baseRequest.shipment.shipmentId}-${Date.now().toString(36).slice(-5).toUpperCase()}`,
    shipment: nextShipment,
    demand: nextDemand,
    vehicleCandidates: nextCandidates,
    operationalCosts: nextOperationalCosts,
    constraints: {
      hardConstraints: nextHardConstraints,
      preferences: nextPreferences,
    },
  };
}

export function buildComparisonSnapshot(params: {
  revisionId: string | null;
  previousRequest: PlanningRequest;
  revisedRequest: PlanningRequest;
  previousResponse: SimulationResponse;
  revisedResponse: SimulationResponse;
  returnPreviousContributionInr?: number | null;
  returnRevisedContributionInr?: number | null;
  returnPreviousExpenditureInr?: number | null;
  returnRevisedExpenditureInr?: number | null;
  isHypothetical: boolean;
  note?: string;
}): VoiceComparisonSnapshot {
  const prevRec = params.previousResponse.recommendedStrategy;
  const revRec = params.revisedResponse.recommendedStrategy;

  const durationDelta =
    prevRec && revRec
      ? revRec.travelDurationMinutes - prevRec.travelDurationMinutes
      : null;
  const expenditureDelta =
    prevRec && revRec
      ? Math.round((revRec.modeledExpenditureInr - prevRec.modeledExpenditureInr) * 100) / 100
      : null;
  const contributionDelta =
    prevRec && revRec
      ? Math.round((revRec.estimatedContributionInr - prevRec.estimatedContributionInr) * 100) / 100
      : null;

  return {
    revisionId: params.revisionId,
    simulationStatus: params.revisedResponse.status,
    previousStrategyId: prevRec?.strategyId ?? null,
    revisedStrategyId: revRec?.strategyId ?? null,
    previousAllowanceMinutes:
      params.previousRequest.constraints.hardConstraints.deliveryAllowanceMinutes,
    revisedAllowanceMinutes:
      params.revisedRequest.constraints.hardConstraints.deliveryAllowanceMinutes,
    previousDurationMinutes: prevRec?.travelDurationMinutes ?? null,
    revisedDurationMinutes: revRec?.travelDurationMinutes ?? null,
    previousExpenditureInr: prevRec?.modeledExpenditureInr ?? null,
    revisedExpenditureInr: revRec?.modeledExpenditureInr ?? null,
    previousContributionInr: prevRec?.estimatedContributionInr ?? null,
    revisedContributionInr: revRec?.estimatedContributionInr ?? null,
    previousSlackMinutes: prevRec?.deliveryTimeSlackMinutes ?? null,
    revisedSlackMinutes: revRec?.deliveryTimeSlackMinutes ?? null,
    durationDeltaMinutes: durationDelta,
    expenditureDeltaInr: expenditureDelta,
    contributionDeltaInr: contributionDelta,
    returnRoundTripPreviousInr: params.returnPreviousContributionInr ?? null,
    returnRoundTripRevisedInr: params.returnRevisedContributionInr ?? null,
    returnExpenditurePreviousInr: params.returnPreviousExpenditureInr ?? null,
    returnExpenditureRevisedInr: params.returnRevisedExpenditureInr ?? null,
    isHypothetical: params.isHypothetical,
    note: params.note,
  };
}

function shortStrategyName(label: string | null | undefined, fallback: string): string {
  if (!label) return fallback;
  return label.split(' — ')[0] ?? fallback;
}

export function buildGroundedRecalculationExplanation(params: {
  previousResponse: SimulationResponse;
  revisedResponse: SimulationResponse;
  revisedRequest: PlanningRequest;
  comparison: VoiceComparisonSnapshot;
  isHypothetical: boolean;
}): string {
  const { previousResponse, revisedResponse, revisedRequest, comparison, isHypothetical } = params;
  const prefix = isHypothetical
    ? 'Hypothetical preview (no changes applied): '
    : 'The transportation plan has been recalculated. ';

  const prevShort = shortStrategyName(
    previousResponse.recommendedStrategy?.label,
    previousResponse.recommendedStrategy?.strategyId ?? 'previous strategy',
  );
  const revShort = shortStrategyName(
    revisedResponse.recommendedStrategy?.label,
    revisedResponse.recommendedStrategy?.strategyId ?? 'none',
  );

  if (revisedResponse.status === 'no_feasible_plan' || !revisedResponse.recommendedStrategy) {
    const allowance = revisedRequest.constraints.hardConstraints.deliveryAllowanceMinutes;
    const violated = revisedResponse.rejectedCandidates
      .slice(0, 2)
      .map((r) => `${r.id}: ${r.reasons[0] ?? 'infeasible'}`)
      .join('; ');
    return `${prefix}No feasible strategy satisfies the updated constraints (delivery allowance ${allowance} min). ${violated || revisedResponse.statusMessage || ''} Dispatch approval is disabled until constraints are adjusted.`;
  }

  const parts: string[] = [];
  if (prevShort !== revShort && previousResponse.recommendedStrategy) {
    const prevAltInRevised = revisedResponse.alternatives.find(
      (a) => a.strategyId === previousResponse.recommendedStrategy?.strategyId,
    );
    const reason =
      prevAltInRevised?.constraintViolations[0]?.message ??
      'no longer satisfies the updated constraints';
    parts.push(`${prevShort} ${reason.toLowerCase()}. ${revShort} is now the lowest-cost feasible alternative.`);
  } else {
    parts.push(`${revShort} remains the lowest-cost feasible strategy.`);
  }

  if (comparison.durationDeltaMinutes !== null && comparison.durationDeltaMinutes !== 0) {
    parts.push(
      comparison.durationDeltaMinutes < 0
        ? `It reduces modeled travel time by ${Math.abs(comparison.durationDeltaMinutes)} minutes`
        : `Modeled travel time increases by ${comparison.durationDeltaMinutes} minutes`,
    );
  }
  if (comparison.expenditureDeltaInr !== null && comparison.expenditureDeltaInr !== 0) {
    const amt = Math.abs(Math.round(comparison.expenditureDeltaInr));
    parts.push(
      comparison.expenditureDeltaInr > 0
        ? `with an additional modeled expenditure of ₹${amt.toLocaleString('en-IN')}.`
        : `with modeled expenditure reduced by ₹${amt.toLocaleString('en-IN')}.`,
    );
  } else if (parts.length > 1) {
    parts[parts.length - 1] = `${parts[parts.length - 1]}.`;
  }

  if (
    comparison.returnRoundTripRevisedInr !== null &&
    comparison.returnRoundTripPreviousInr !== null
  ) {
    parts.push(
      `Expected round-trip contribution updated from ₹${Math.round(comparison.returnRoundTripPreviousInr).toLocaleString('en-IN')} to ₹${Math.round(comparison.returnRoundTripRevisedInr).toLocaleString('en-IN')} (synthetic return-load estimate).`,
    );
  }

  return `${prefix}${parts.join(' ').replace(/\s+\./g, '.')}`;
}

/**
 * Executes a non-mutating hypothetical preview using the exact same
 * deterministic evaluator (`evaluateSimulationMock`). Never writes to any store.
 */
export function runHypotheticalWhatIfPreview(
  baseRequest: PlanningRequest,
  baseResponse: SimulationResponse,
  changes: readonly VoiceProposalFieldChange[],
): {
  revisedRequest: PlanningRequest;
  previewResponse: SimulationResponse;
  comparison: VoiceComparisonSnapshot;
  explanation: string;
} {
  const revisedRequest = buildRevisedPlanningRequest(baseRequest, changes);
  const previewResponse = evaluateSimulationMock(revisedRequest);
  const comparison = buildComparisonSnapshot({
    revisionId: null,
    previousRequest: baseRequest,
    revisedRequest,
    previousResponse: baseResponse,
    revisedResponse: previewResponse,
    isHypothetical: true,
    note: 'Preview only — active planning state and decision history are unchanged.',
  });
  const explanation = buildGroundedRecalculationExplanation({
    previousResponse: baseResponse,
    revisedResponse: previewResponse,
    revisedRequest,
    comparison,
    isHypothetical: true,
  });
  return { revisedRequest, previewResponse, comparison, explanation };
}

export interface ConfirmProposalExecutionResult {
  ok: boolean;
  status: 'applied' | 'stale' | 'failed';
  error?: string;
  revisionId?: string;
  revisedResponse?: SimulationResponse;
  comparison?: VoiceComparisonSnapshot;
  explanation?: string;
}

/**
 * Executes an explicitly owner-confirmed voice proposal through the existing
 * shared `useSimulationStore` update pipeline (`receivePlanningUpdate` ->
 * `confirmPlanningUpdate` -> `runSimulation` -> `evaluateOptimization`).
 * Synchronizes return-journey results when present and logs an audit event.
 */
export async function executeConfirmedVoiceProposal(
  proposal: VoicePlanningProposal,
  liveContext: VoicePlanningContextSnapshot,
): Promise<ConfirmProposalExecutionResult> {
  if (proposal.status !== 'pending') {
    return {
      ok: false,
      status: proposal.status === 'stale' ? 'stale' : 'failed',
      error: `Proposal ${proposal.proposalId} is no longer pending (status: ${proposal.status}).`,
    };
  }

  // Idempotency lock against double-clicks
  if (applyingProposalIds.has(proposal.proposalId)) {
    return {
      ok: false,
      status: 'failed',
      error: 'Confirmation is already in progress for this proposal.',
    };
  }

  const validation = validateProposalAgainstContext(proposal, liveContext);
  if (!validation.valid) {
    return {
      ok: false,
      status: validation.isStale ? 'stale' : 'failed',
      error: validation.errors.join(' '),
    };
  }

  const simStore = useSimulationStore.getState();
  const baseRequest = simStore.currentRequest;
  const baseResponse = simStore.currentResponse;
  if (!baseRequest || !baseResponse) {
    return {
      ok: false,
      status: 'stale',
      error: 'No active simulation found to reoptimize.',
    };
  }

  applyingProposalIds.add(proposal.proposalId);
  try {
    const revisedRequest = buildRevisedPlanningRequest(baseRequest, proposal.changes);

    const planningUpdate = simStore.receivePlanningUpdate({
      source: 'voice',
      baseSimulationId: baseResponse.simulationId,
      changes: proposal.changes.map((ch) => ({
        field: ch.frontendField,
        label: ch.label,
        previousValue: ch.previousValue,
        proposedValue: ch.proposedValue,
      })),
      confirmationRequired: true,
      rationale: `${proposal.interpretationSource} ${proposal.source} instruction: "${proposal.transcript}"`,
    });

    const revisedResponse = await useSimulationStore
      .getState()
      .confirmPlanningUpdate(planningUpdate.updateId, revisedRequest, {
        ownerInstruction: proposal.transcript,
        inputModality: proposal.source,
        interpretationSource: proposal.interpretationSource,
      });

    if (!revisedResponse) {
      return {
        ok: false,
        status: 'failed',
        error: 'Simulation reevaluation failed or was rejected as stale.',
      };
    }

    const latestRevision = useSimulationStore.getState().revisions[0] ?? null;

    // Synchronize return-journey state if an assessment or round-trip summary exists
    const returnStore = useReturnJourneyStore.getState();
    let returnPrevContrib: number | null = null;
    let returnRevContrib: number | null = null;
    let returnPrevExp: number | null = null;
    let returnRevExp: number | null = null;

    const hadReturnState =
      returnStore.roundTripSummary !== null || returnStore.assessment !== null;

    if (hadReturnState) {
      returnPrevContrib =
        returnStore.roundTripSummary?.expectedRoundTripContributionInr ?? null;
      returnPrevExp =
        returnStore.roundTripSummary?.totalRoundTripExpenditureExpectedInr ?? null;
      returnStore.markOutdated();

      if (
        revisedResponse.status === 'success' &&
        revisedResponse.recommendedStrategy
      ) {
        const recStrategy = revisedResponse.recommendedStrategy;
        const candidate = revisedRequest.vehicleCandidates.find(
          (c) => c.vehicleId === recStrategy.vehicleId,
        );
        const updatedReturn = await useReturnJourneyStore
          .getState()
          .evaluateForOutbound({
            simulation: revisedResponse,
            strategy: recStrategy,
            dieselPriceInrPerLitre:
              revisedRequest.operationalCosts.dieselPriceInrPerLitre,
            mileageKmPerLitre:
              candidate?.effectiveMileageKmPerLitre ??
              revisedRequest.operationalCosts.mileageOverrideKmPerLitre ??
              null,
            driverHourlyCostInr:
              revisedRequest.operationalCosts.driverVariableCostInrPerHour,
          });
        if (updatedReturn) {
          returnRevContrib = updatedReturn.expectedRoundTripContributionInr;
          returnRevExp = updatedReturn.totalRoundTripExpenditureExpectedInr;
        }
      }
    }

    const comparison = buildComparisonSnapshot({
      revisionId: latestRevision?.revisionId ?? null,
      previousRequest: baseRequest,
      revisedRequest,
      previousResponse: baseResponse,
      revisedResponse,
      returnPreviousContributionInr: returnPrevContrib,
      returnRevisedContributionInr: returnRevContrib,
      returnPreviousExpenditureInr: returnPrevExp,
      returnRevisedExpenditureInr: returnRevExp,
      isHypothetical: false,
    });

    const explanation = buildGroundedRecalculationExplanation({
      previousResponse: baseResponse,
      revisedResponse,
      revisedRequest,
      comparison,
      isHypothetical: false,
    });

    // Record audit event in Decision History without storing raw microphone audio
    useDispatchStore.getState().recordAuditEvent({
      eventType: 'voice_proposal_logged',
      source: 'voice_confirmed',
      dataMode: revisedResponse.dataMode,
      simulationId: revisedResponse.simulationId,
      summary: `Confirmed ${proposal.source} update (${latestRevision?.revisionId ?? revisedResponse.simulationId}): "${proposal.transcript}"`,
      details: [
        `Interpretation: ${proposal.interpretationSource}`,
        `Changes: ${proposal.changes.map((c) => `${c.label} ${c.previousValue ?? '—'} → ${c.proposedValue} ${c.unit}`).join(', ')}`,
        `Strategy: ${comparison.previousStrategyId ?? 'None'} → ${comparison.revisedStrategyId ?? 'None'}`,
        `Previous simulation: ${baseResponse.simulationId}`,
      ],
      financialDeltaInr: comparison.expenditureDeltaInr,
    });

    return {
      ok: true,
      status: 'applied',
      revisionId: latestRevision?.revisionId,
      revisedResponse,
      comparison,
      explanation,
    };
  } catch (error) {
    return {
      ok: false,
      status: 'failed',
      error:
        error instanceof Error
          ? error.message
          : 'Unexpected error while recalculating transportation plan.',
    };
  } finally {
    applyingProposalIds.delete(proposal.proposalId);
  }
}
