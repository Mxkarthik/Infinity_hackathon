import type {
  VoicePlanningContextSnapshot,
  VoiceReplyLanguage,
} from '../types/voice.types';

export interface GroundedAdvisorReply {
  intent:
    | 'route_rationale'
    | 'expenditure'
    | 'contribution'
    | 'duration'
    | 'vehicle'
    | 'return_load'
    | 'round_trip'
    | 'spot_rejection'
    | 'delivery_allowance_what_if'
    | 'assignment_status'
    | 'missing_context'
    | 'clarification';
  text: string;
  /** Always `en-IN` for deterministic English templates so TTS pronounces clearly. */
  replyLanguage: VoiceReplyLanguage;
  groundingSummary: string;
}

function formatInr(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return 'unavailable';
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

function formatTonnes(kg: number | null): string {
  if (kg === null || !Number.isFinite(kg)) return 'unknown';
  const t = Math.round((kg / 1000) * 100) / 100;
  return `${t} tonnes`;
}

function staleSuffix(ctx: VoicePlanningContextSnapshot): string {
  return ctx.isSimulationOutdated
    ? ' Note: planning inputs changed after the last simulation, so please recalculate before acting on these numbers.'
    : '';
}

function matchesAny(text: string, terms: readonly string[]): boolean {
  return terms.some((term) => text.includes(term));
}

/**
 * Deterministic, read-only local advisor responder used while the backend
 * mathematical routing engine remains unconfigured (`routingEngineSource: "unconfigured"`).
 * Every numeric value is strictly read from the supplied `VoicePlanningContextSnapshot`.
 *
 * Intent matching handles English keywords plus common transliterated Hinglish/Tenglish
 * logistics terms; full multilingual NLU replies require Phase 06C backend orchestration.
 */
export function generateGroundedAdvisorReply(
  rawQuery: string,
  ctx: VoicePlanningContextSnapshot,
): GroundedAdvisorReply {
  const query = rawQuery.trim().toLowerCase();
  const modeTag = ctx.dataMode === 'mock' ? 'Synthetic demo data' : 'API data';

  if (!query) {
    return {
      intent: 'clarification',
      replyLanguage: 'en-IN',
      groundingSummary: 'Prompt clarification',
      text: 'I did not receive a question. You can ask about the recommended route, modeled expenditure, trip contribution, travel duration, vehicle selection, return loads, or expected round-trip contribution.',
    };
  }

  // Dispatch status can be answered even if user asks before/after simulation
  if (matchesAny(query, ['assign', 'dispatch', 'driver', 'approved'])) {
    if (ctx.activeAssignmentCount > 0 && ctx.latestAssignmentSummary) {
      return {
        intent: 'assignment_status',
        replyLanguage: 'en-IN',
        groundingSummary: `${modeTag} · ${ctx.activeAssignmentCount} active assignment(s)`,
        text: `There ${ctx.activeAssignmentCount === 1 ? 'is' : 'are'} ${ctx.activeAssignmentCount} active synthetic dispatch assignment${ctx.activeAssignmentCount === 1 ? '' : 's'}. Latest record: ${ctx.latestAssignmentSummary}. Changes cannot be dispatched through voice in Phase 06B.`,
      };
    }
    return {
      intent: 'assignment_status',
      replyLanguage: 'en-IN',
      groundingSummary: `${modeTag} · No active assignment`,
      text: 'No truck and driver dispatch assignment is currently active. After reviewing the return journey, you can approve an assignment explicitly from the Return Journey workspace.',
    };
  }

  // What-if delivery allowance question
  if (
    matchesAny(query, [
      'what if',
      'allowance',
      'change delivery',
      'tighter deadline',
      'reduce time',
      '80 min',
      'deadline change',
      'samay',
    ])
  ) {
    if (!ctx.hasSimulation) {
      return {
        intent: 'missing_context',
        replyLanguage: 'en-IN',
        groundingSummary: 'No active simulation',
        text: `No simulation has been run yet${ctx.deliveryAllowanceMinutes !== null ? `, though your current planning delivery allowance is ${ctx.deliveryAllowanceMinutes} minutes` : ''}. Please click Simulate Transportation Plan in Fleet Planning first so I can evaluate how a deadline change affects feasible strategies.`,
      };
    }

    const allowanceText =
      ctx.deliveryAllowanceMinutes !== null
        ? `${ctx.deliveryAllowanceMinutes} minutes`
        : 'not specified';
    const currentText =
      ctx.recommendedStrategyId && ctx.travelDurationMinutes !== null
        ? `Currently ${ctx.recommendedStrategyId} (${ctx.selectedVehicleId ?? 'assigned vehicle'}) takes ${ctx.travelDurationMinutes} minutes against a ${allowanceText} allowance (${ctx.deliveryTimeSlackMinutes ?? 0} minutes slack).`
        : `Current delivery allowance is ${allowanceText}, with no feasible recommended strategy.`;

    const fasterAlt = ctx.alternatives
      .filter(
        (alt) =>
          ctx.travelDurationMinutes !== null &&
          alt.travelDurationMinutes < ctx.travelDurationMinutes,
      )
      .sort((a, b) => a.travelDurationMinutes - b.travelDurationMinutes)[0];

    const altNote = fasterAlt
      ? ` A faster alternative in the current evaluation is ${fasterAlt.strategyId} (${fasterAlt.vehicleId}, ${fasterAlt.travelDurationMinutes} min, ${formatInr(fasterAlt.modeledExpenditureInr)}).`
      : ' No faster alternative is listed in the current simulation.';

    return {
      intent: 'delivery_allowance_what_if',
      replyLanguage: 'en-IN',
      groundingSummary: `${modeTag} · ${ctx.simulationId ?? 'Simulation'} · Advisory only`,
      text: `${currentText}${altNote} Automated voice-triggered reoptimization is pending Phase 06C, so please adjust the delivery allowance in the Simulation What-If Controls to confirm and recalculate.${staleSuffix(ctx)}`,
    };
  }

  // Return-load opportunities
  if (
    matchesAny(query, [
      'return load',
      'return freight',
      'backhaul',
      'return cargo',
      'return available',
    ])
  ) {
    if (ctx.returnOpportunitiesCount === 0 && !ctx.selectedReturnFreightId) {
      return {
        intent: 'return_load',
        replyLanguage: 'en-IN',
        groundingSummary: 'Return opportunities not loaded',
        text: 'Return freight opportunities have not been loaded yet. Open Evaluate Return Journey from the Simulation workspace to inspect compatible return shipments near the destination.',
      };
    }

    const selectedText = ctx.selectedReturnFreightId
      ? ` Currently selected candidate: ${ctx.selectedReturnFreightId} (${ctx.selectedReturnCargo ?? 'cargo'}, ${formatTonnes(ctx.selectedReturnWeightKg)}, ${formatInr(ctx.selectedReturnRevenueInr)} quoted, unconfirmed).`
      : ' No specific return shipment is currently selected.';

    const probText =
      ctx.returnMatchProbabilityPercent !== null
        ? ` Illustrative historical match rate is ${ctx.returnMatchProbabilityPercent}% (${ctx.emptyReturnProbabilityPercent ?? Math.round((100 - ctx.returnMatchProbabilityPercent) * 100) / 100}% empty-return exposure).`
        : '';

    return {
      intent: 'return_load',
      replyLanguage: 'en-IN',
      groundingSummary: `${modeTag} · ${ctx.compatibleReturnCount}/${ctx.returnOpportunitiesCount} compatible`,
      text: `There are ${ctx.returnOpportunitiesCount} synthetic return freight opportunities loaded, with ${ctx.compatibleReturnCount} compatible with the current truck capacity.${selectedText}${probText} Return loads remain unconfirmed until booked.`,
    };
  }

  // Expected round-trip contribution
  if (
    matchesAny(query, [
      'round trip',
      'round-trip',
      'expected contribution',
      'empty return',
      'both legs',
    ])
  ) {
    if (ctx.expectedRoundTripContributionInr === null) {
      return {
        intent: 'round_trip',
        replyLanguage: 'en-IN',
        groundingSummary: 'Round-trip evaluation missing',
        text: 'Expected round-trip contribution is not calculated yet. Open Evaluate Return Journey from the Simulation workspace so the round-trip math engine can compute loaded, empty, and expected outcomes.',
      };
    }

    const probLabel =
      ctx.returnMatchProbabilityPercent !== null
        ? ` at a ${ctx.returnMatchProbabilityPercent}% illustrative match rate`
        : '';
    return {
      intent: 'round_trip',
      replyLanguage: 'en-IN',
      groundingSummary: `${modeTag} · Round-trip summary`,
      text: `Expected round-trip contribution is ${formatInr(ctx.expectedRoundTripContributionInr)}${probLabel}. Loaded-return contribution is ${formatInr(ctx.loadedRoundTripContributionInr)}, and empty-return contribution is ${formatInr(ctx.emptyRoundTripContributionInr)}. This uses synthetic assumptions excluding fixed lease costs.${staleSuffix(ctx)}`,
    };
  }

  // Check simulation availability for outbound simulation questions
  if (!ctx.hasSimulation) {
    const knownParts: string[] = [];
    if (ctx.shipmentId) knownParts.push(`shipment ${ctx.shipmentId}`);
    if (ctx.origin && ctx.destination) knownParts.push(`${ctx.origin} to ${ctx.destination}`);
    if (ctx.confirmedCargoKg !== null) knownParts.push(formatTonnes(ctx.confirmedCargoKg));
    if (ctx.freightRevenueInr !== null) {
      knownParts.push(`${formatInr(ctx.freightRevenueInr)} quoted revenue`);
    }

    const prefix =
      knownParts.length > 0
        ? `I see ${knownParts.join(', ')} in planning, `
        : 'I do not see an active shipment simulation yet, ';

    return {
      intent: 'missing_context',
      replyLanguage: 'en-IN',
      groundingSummary: 'No active simulation',
      text: `${prefix}but no route simulation has been executed. Please click Simulate Transportation Plan in Fleet Planning first so I can answer using actual modeled costs and feasible strategies.`,
    };
  }

  if (ctx.simulationStatus === 'no_feasible_plan' || !ctx.recommendedStrategyId) {
    return {
      intent: 'missing_context',
      replyLanguage: 'en-IN',
      groundingSummary: `${modeTag} · No feasible plan`,
      text: `The current simulation (${ctx.simulationId ?? 'active'}) has no feasible recommended strategy under the active constraints. Consider relaxing the delivery allowance or vehicle selection mode in Fleet Planning and re-running the simulation.${staleSuffix(ctx)}`,
    };
  }

  // Why spot rejected / not recommended
  if (matchesAny(query, ['spot', 'rejected', 'not selected', 'leased vs spot'])) {
    const spotAlt = ctx.alternatives.find((a) => a.ownershipType === 'spot');
    const spotRejected = ctx.rejectedCandidates.filter((r) => r.ownershipType === 'spot');

    if (ctx.selectedVehicleOwnership === 'spot') {
      return {
        intent: 'spot_rejection',
        replyLanguage: 'en-IN',
        groundingSummary: `${modeTag} · ${ctx.selectedVehicleId ?? 'Spot vehicle'} selected`,
        text: `The spot vehicle ${ctx.selectedVehicleId ?? ''} is actually the current recommended option at ${formatInr(ctx.modeledExpenditureInr)} (${ctx.travelDurationMinutes} minutes).${staleSuffix(ctx)}`,
      };
    }

    if (spotAlt) {
      const diff =
        ctx.modeledExpenditureInr !== null
          ? spotAlt.modeledExpenditureInr - ctx.modeledExpenditureInr
          : null;
      const reasonText =
        spotAlt.feasibilityStatus === 'infeasible' && spotAlt.violationSummary
          ? `It is infeasible: ${spotAlt.violationSummary}.`
          : diff !== null && diff > 0
            ? `It costs ${formatInr(diff)} more than ${ctx.recommendedStrategyId} (${formatInr(spotAlt.modeledExpenditureInr)} vs ${formatInr(ctx.modeledExpenditureInr)}).`
            : `It is modeled at ${formatInr(spotAlt.modeledExpenditureInr)} and ${spotAlt.travelDurationMinutes} minutes.`;
      return {
        intent: 'spot_rejection',
        replyLanguage: 'en-IN',
        groundingSummary: `${modeTag} · ${spotAlt.strategyId} (${spotAlt.vehicleId})`,
        text: `Spot option ${spotAlt.vehicleId} (${spotAlt.strategyId}) was not recommended over ${ctx.recommendedStrategyId}. ${reasonText}${staleSuffix(ctx)}`,
      };
    }

    const first = spotRejected[0];
    if (first) {
      return {
        intent: 'spot_rejection',
        replyLanguage: 'en-IN',
        groundingSummary: `${modeTag} · Rejected spot candidate`,
        text: `Spot candidate ${first.vehicleId} was excluded during eligibility screening: ${first.reasons.join('; ')}.${staleSuffix(ctx)}`,
      };
    }

    return {
      intent: 'spot_rejection',
      replyLanguage: 'en-IN',
      groundingSummary: `${modeTag} · No spot candidate`,
      text: `No spot vehicle alternatives appear in the current simulation (${ctx.simulationId ?? ''}).${staleSuffix(ctx)}`,
    };
  }

  // Expenditure / cost breakdown
  if (matchesAny(query, ['cost', 'expense', 'expenditure', 'fuel', 'toll', 'kharch', 'spend', 'price', 'rent', 'kitna', 'entha'])) {
    const breakdownParts: string[] = [];
    if (ctx.isAllInclusiveSpotQuote && ctx.spotQuotationInr !== null) {
      breakdownParts.push(`all-inclusive spot quote ${formatInr(ctx.spotQuotationInr)}`);
    } else {
      if (ctx.fuelInr !== null) breakdownParts.push(`fuel ${formatInr(ctx.fuelInr)}`);
      if (ctx.tollInr !== null) breakdownParts.push(`toll ${formatInr(ctx.tollInr)}`);
      if (ctx.driverInr !== null) breakdownParts.push(`driver ${formatInr(ctx.driverInr)}`);
      if (ctx.handlingInr !== null) breakdownParts.push(`handling ${formatInr(ctx.handlingInr)}`);
    }
    const detail = breakdownParts.length > 0 ? ` (${breakdownParts.join(', ')})` : '';
    return {
      intent: 'expenditure',
      replyLanguage: 'en-IN',
      groundingSummary: `${modeTag} · ${ctx.recommendedStrategyId} cost`,
      text: `Modeled outbound transportation expenditure for ${ctx.recommendedStrategyId} is ${formatInr(ctx.modeledExpenditureInr)}${detail}. Fixed lease and excluded expenses are tracked separately.${staleSuffix(ctx)}`,
    };
  }

  // Contribution / margin / profit / highest-contribution strategy
  if (
    matchesAny(query, [
      'highest contribution',
      'best contribution',
      'which strategy',
      'contribution',
      'margin',
      'profit',
      'revenue',
      'earn',
      'net',
    ])
  ) {
    const marginText =
      ctx.contributionMarginPercent !== null
        ? `${ctx.contributionMarginPercent.toFixed(2)}%`
        : 'unavailable';
    return {
      intent: 'contribution',
      replyLanguage: 'en-IN',
      groundingSummary: `${modeTag} · ${ctx.recommendedStrategyId} margin`,
      text: `${ctx.recommendedStrategyId} (${ctx.selectedVehicleId ?? 'assigned vehicle'}) produces the highest feasible modeled contribution at ${formatInr(ctx.estimatedContributionInr)} on ${formatInr(ctx.freightRevenueInr)} freight revenue (${marginText} contribution margin). This is modeled contribution, not final accounting profit.${staleSuffix(ctx)}`,
    };
  }

  // Travel duration / distance / slack
  if (matchesAny(query, ['duration', 'time', 'long', 'distance', 'km', 'minute', 'slack', 'eta', 'fast'])) {
    const allowanceText =
      ctx.deliveryAllowanceMinutes !== null
        ? ` against a ${ctx.deliveryAllowanceMinutes}-minute allowance`
        : '';
    const slackText =
      ctx.deliveryTimeSlackMinutes !== null
        ? ` (${ctx.deliveryTimeSlackMinutes} minutes slack)`
        : '';
    return {
      intent: 'duration',
      replyLanguage: 'en-IN',
      groundingSummary: `${modeTag} · ${ctx.recommendedStrategyId} timing`,
      text: `${ctx.recommendedStrategyId} covers ${ctx.distanceKm ?? 'N/A'} km with an estimated travel duration of ${ctx.travelDurationMinutes ?? 'N/A'} minutes${allowanceText}${slackText}. Values are synthetic demo estimates, not live traffic telemetry.${staleSuffix(ctx)}`,
    };
  }

  // Vehicle recommendation / capacity
  if (matchesAny(query, ['vehicle', 'truck', 'leased', 'capacity', 'utilization', 'fleet'])) {
    const utilText =
      ctx.capacityUtilizationPercent !== null
        ? `${ctx.capacityUtilizationPercent}% confirmed capacity utilization`
        : 'capacity utilization unavailable';
    return {
      intent: 'vehicle',
      replyLanguage: 'en-IN',
      groundingSummary: `${modeTag} · ${ctx.selectedVehicleId ?? 'Vehicle'}`,
      text: `Recommended vehicle is ${ctx.selectedVehicleId ?? 'unavailable'} (${ctx.selectedVehicleOwnership ?? 'unknown'}, ${formatTonnes(ctx.selectedVehicleCapacityKg)} payload) carrying ${formatTonnes(ctx.confirmedCargoKg)} (${utilText}).${staleSuffix(ctx)}`,
    };
  }

  // Why this route / recommendation (kept after specific entity intents so e.g. "Which vehicle is recommended?" matches vehicle)
  if (matchesAny(query, ['why', 'recommend', 'chosen', 'selected route', 'best route', 'strategy'])) {
    const rationale =
      ctx.decisionSummary ??
      `${ctx.recommendedStrategyId} minimizes modeled incremental expenditure among feasible strategies.`;
    return {
      intent: 'route_rationale',
      replyLanguage: 'en-IN',
      groundingSummary: `${modeTag} · ${ctx.shipmentId ?? ''} · ${ctx.recommendedStrategyId}`,
      text: `${ctx.recommendedStrategyId}${ctx.recommendedStrategyLabel ? ` (${ctx.recommendedStrategyLabel})` : ''} is recommended using ${ctx.selectedVehicleId ?? 'the selected vehicle'} for ${ctx.origin ?? 'origin'} to ${ctx.destination ?? 'destination'}. ${rationale}${staleSuffix(ctx)}`,
    };
  }

  // Unrecognized / ambiguous question — ask for clarification instead of guessing
  return {
    intent: 'clarification',
    replyLanguage: 'en-IN',
    groundingSummary: 'Local demo mode · Clarification needed',
    text: `I could not match that to a supported advisory query in local demo mode. For ${ctx.shipmentId ?? 'your active shipment'} (${ctx.recommendedStrategyId}), ask me about why this route was selected, transportation expenditure, trip contribution, duration, recommended vehicle, why spot was rejected, return loads, or expected round-trip contribution.`,
  };
}
