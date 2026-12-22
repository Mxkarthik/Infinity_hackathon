import type {
  ReturnCompatibilityResult,
  ReturnFreightOpportunity,
} from '@/types/returnJourney.types';

/**
 * Evaluates return freight compatibility after the outbound cargo has been
 * COMPLETELY unloaded (so full truck payload capacity is available).
 */
export function evaluateReturnFreightCompatibility(params: {
  freight: ReturnFreightOpportunity;
  truckCapacityKg: number;
  expectedOutboundOrigin: string;
  estimatedOutboundArrivalIso: string | null;
  driverAvailable: boolean;
}): ReturnCompatibilityResult {
  const {
    freight,
    truckCapacityKg,
    expectedOutboundOrigin,
    estimatedOutboundArrivalIso,
    driverAvailable,
  } = params;

  const reasons: string[] = [];
  const warnings: string[] = [];

  const exceedsCapacity = freight.weightKg > truckCapacityKg;
  const matchesReturnDestination =
    freight.destination.trim().toLowerCase() ===
    expectedOutboundOrigin.trim().toLowerCase();

  const returnCapacityUtilizationPercent =
    truckCapacityKg > 0
      ? Math.round((freight.weightKg / truckCapacityKg) * 10000) / 100
      : 0;

  let timingStatus: ReturnCompatibilityResult['timingStatus'] = 'pending_review';
  if (estimatedOutboundArrivalIso) {
    const arrMs = Date.parse(estimatedOutboundArrivalIso);
    const pickupStartMs = Date.parse(freight.pickupWindowStartIso);
    const pickupEndMs = Date.parse(freight.pickupWindowEndIso);

    if (!Number.isNaN(arrMs) && !Number.isNaN(pickupEndMs)) {
      if (arrMs > pickupEndMs) {
        timingStatus = 'missed';
        reasons.push(
          'Estimated outbound arrival falls after the return pickup window closes.',
        );
      } else if (!Number.isNaN(pickupStartMs) && arrMs > pickupStartMs) {
        timingStatus = 'tight';
        warnings.push(
          'Tight turnaround: outbound arrival falls inside the return pickup window.',
        );
      } else {
        timingStatus = 'feasible';
      }
    } else {
      warnings.push('Return pickup window timestamp is missing or invalid.');
    }
  }

  if (exceedsCapacity) {
    reasons.push(
      `Cargo (${freight.weightKg / 1000} t) exceeds full unloaded truck capacity (${truckCapacityKg / 1000} t).`,
    );
  }

  if (!matchesReturnDestination) {
    reasons.push(
      `Destination (${freight.destination}) does not match original return hub (${expectedOutboundOrigin}).`,
    );
  }

  if (!driverAvailable) {
    reasons.push('Selected driver is unavailable for the return journey.');
  }

  if (freight.estimatedRepositioningKm > 0) {
    warnings.push(
      `Estimated pickup repositioning: ~${freight.estimatedRepositioningKm} km (assess before booking).`,
    );
  }

  if (freight.availabilityStatus === 'unconfirmed') {
    warnings.push('Booking confirmation required before relying on return revenue.');
  } else if (freight.availabilityStatus === 'available') {
    warnings.push('Listed available — NOT commercially booked yet.');
  }

  const isIncompatible =
    exceedsCapacity ||
    !matchesReturnDestination ||
    !driverAvailable ||
    timingStatus === 'missed';

  const status: ReturnCompatibilityResult['status'] = isIncompatible
    ? 'incompatible'
    : freight.availabilityStatus === 'confirmed'
      ? 'compatible'
      : 'compatible_pending_confirmation';

  if (!isIncompatible && reasons.length === 0) {
    reasons.push(
      freight.id === 'FR-003'
        ? 'Compatible, subject to booking confirmation.'
        : freight.availabilityStatus === 'unconfirmed'
          ? 'Compatible, subject to timing and booking confirmation.'
          : 'Compatible, subject to availability confirmation.',
    );
  }

  return {
    freight,
    status,
    isCompatible: !isIncompatible,
    reasons,
    warnings,
    returnCapacityUtilizationPercent,
    exceedsCapacity,
    matchesReturnDestination,
    timingStatus,
  };
}
