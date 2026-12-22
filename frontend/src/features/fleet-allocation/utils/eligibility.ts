import type {
  DriverRecord,
  FleetCandidateRecord,
  PlanningConstraints,
  ShipmentInput,
  VehicleEligibilityAssessment,
} from '../types/planning.types';

/**
 * Checks whether a spot quotation applies to the target shipment or lane.
 */
function checkQuotationApplicability(
  vehicle: FleetCandidateRecord,
  shipment: ShipmentInput,
): boolean | null {
  const quote = vehicle.spotQuotation;
  if (!quote) {
    return null;
  }

  if (quote.applicableFreightIds.includes(shipment.shipmentId)) {
    return true;
  }

  if (quote.applicableScope === 'specific_shipment') {
    return false;
  }

  if (quote.applicableScope === 'corridor_lane') {
    return (
      quote.applicableOriginHub === shipment.origin &&
      (!quote.applicableDestinationHub ||
        quote.applicableDestinationHub === shipment.destination)
    );
  }

  // Regional scope matches shipments whose origin and destination match the regional hubs
  return (
    quote.applicableOriginHub === shipment.origin &&
    (!quote.applicableDestinationHub ||
      quote.applicableDestinationHub === shipment.destination)
  );
}

function checkQuotationExpired(
  vehicle: FleetCandidateRecord,
  referenceIso: string,
): boolean | null {
  const quote = vehicle.spotQuotation;
  if (!quote) {
    return null;
  }
  const expiryMs = Date.parse(quote.validUntilIso);
  const referenceMs = Date.parse(referenceIso);
  if (Number.isNaN(expiryMs) || Number.isNaN(referenceMs)) {
    return null;
  }
  return expiryMs < referenceMs;
}

/**
 * Evaluates every vehicle candidate against shipment requirements, driver availability,
 * spot quotation applicability/expiry, selection mode, and repositioning requirements.
 *
 * Key invariants:
 * - Shipments are assumed indivisible (payload < required weight => ineligible).
 * - Vehicles stationed outside the origin hub are NOT auto-rejected; they are flagged
 *   for repositioning assessment.
 * - Unknown driver duty hours never claim legal driving-hour compliance.
 */
export function assessVehicleEligibility(
  vehicle: FleetCandidateRecord,
  driver: DriverRecord | null,
  shipment: ShipmentInput,
  forecastLaneDemandKg: number,
  constraints: PlanningConstraints,
): VehicleEligibilityAssessment {
  const reasons: string[] = [];
  const warnings: string[] = [];

  const requiredPayloadKg = Math.max(
    shipment.confirmedCargoKg,
    constraints.hardConstraints.minPayloadKg,
  );

  const confirmedUtilizationPercent =
    vehicle.payloadCapacityKg > 0
      ? Math.round((shipment.confirmedCargoKg / vehicle.payloadCapacityKg) * 100)
      : 0;

  const remainingPayloadKg = vehicle.payloadCapacityKg - shipment.confirmedCargoKg;

  const potentialUtilizationPercent =
    vehicle.payloadCapacityKg > 0 && forecastLaneDemandKg > shipment.confirmedCargoKg
      ? Math.min(
          100,
          Math.round((forecastLaneDemandKg / vehicle.payloadCapacityKg) * 100),
        )
      : null;

  const requiresRepositioning =
    Boolean(shipment.origin) && vehicle.currentHub !== shipment.origin;

  const { vehicleSelectionMode, pinnedVehicleId, requireAvailableDriver, requireAvailableVehicle, earliestDepartureIso } =
    constraints.hardConstraints;

  const isPinned = pinnedVehicleId === vehicle.id;

  const isExcludedBySelectionMode =
    (vehicleSelectionMode === 'leased_only' && vehicle.ownershipType !== 'leased') ||
    (vehicleSelectionMode === 'spot_only' && vehicle.ownershipType !== 'spot');

  const isQuotationApplicable = checkQuotationApplicability(vehicle, shipment);
  const isQuotationExpired = checkQuotationExpired(vehicle, earliestDepartureIso);

  let hasHardFailure = false;
  let needsVerification = false;

  // 1. Ownership selection mode
  if (isExcludedBySelectionMode) {
    hasHardFailure = true;
    reasons.push(
      `Excluded by ${vehicleSelectionMode === 'leased_only' ? 'leased-only' : 'spot-only'} selection mode.`,
    );
  }

  // 2. Payload capacity (indivisible shipment assumption)
  if (vehicle.payloadCapacityKg < requiredPayloadKg) {
    hasHardFailure = true;
    const capT = (vehicle.payloadCapacityKg / 1000).toFixed(
      vehicle.payloadCapacityKg % 1000 === 0 ? 0 : 1,
    );
    const reqT = (requiredPayloadKg / 1000).toFixed(
      requiredPayloadKg % 1000 === 0 ? 0 : 1,
    );
    reasons.push(
      `Insufficient payload capacity (${capT} t < ${reqT} t required; shipments are indivisible).`,
    );
  }

  // 3. Vehicle availability
  if (vehicle.availabilityStatus === 'maintenance') {
    hasHardFailure = true;
    reasons.push('Under maintenance and unavailable for dispatch.');
  } else if (
    requireAvailableVehicle &&
    (vehicle.availabilityStatus === 'in_transit' ||
      vehicle.availabilityStatus === 'unavailable')
  ) {
    hasHardFailure = true;
    reasons.push(
      vehicle.availabilityStatus === 'in_transit'
        ? `Currently unavailable (in transit near ${vehicle.currentHub}).`
        : 'Vehicle currently marked unavailable.',
    );
  } else if (vehicle.availabilityStatus === 'unconfirmed') {
    needsVerification = true;
    warnings.push('Availability confirmation required before dispatch.');
  }

  // 4. Driver availability (never claim legal duty-hour compliance if unknown)
  if (!driver) {
    if (requireAvailableDriver) {
      hasHardFailure = true;
      reasons.push('No driver record linked to this vehicle.');
    } else {
      needsVerification = true;
      warnings.push('No driver assigned yet.');
    }
  } else if (
    requireAvailableDriver &&
    (driver.availabilityStatus === 'on_trip' ||
      driver.availabilityStatus === 'unavailable')
  ) {
    hasHardFailure = true;
    reasons.push(
      driver.availabilityStatus === 'on_trip'
        ? `Assigned driver ${driver.driverId} is currently on another trip.`
        : `Assigned driver ${driver.driverId} is unavailable.`,
    );
  } else if (driver.availabilityStatus === 'unconfirmed') {
    needsVerification = true;
    warnings.push(`Driver ${driver.driverId} availability awaiting confirmation.`);
  } else if (driver.remainingPermittedDutyMinutes === null) {
    warnings.push(
      `Driver ${driver.driverId} permitted duty hours not verified (compliance not assumed).`,
    );
  }

  // 5. Repositioning assessment (NOT auto-rejected!)
  if (requiresRepositioning) {
    needsVerification = true;
    warnings.push(
      `Repositioning assessment required (stationed in ${vehicle.currentHub}, origin is ${shipment.origin}).`,
    );
  }

  // 6. Spot quotation applicability and expiry
  if (vehicle.ownershipType === 'spot') {
    if (!vehicle.spotQuotation) {
      needsVerification = true;
      warnings.push('No spot quotation attached for this vehicle.');
    } else {
      if (isQuotationExpired === true) {
        hasHardFailure = true;
        reasons.push(
          `Spot quotation ${vehicle.spotQuotation.quotationId} expired before earliest departure.`,
        );
      }
      if (isQuotationApplicable === false) {
        needsVerification = true;
        warnings.push(
          `Lane compatibility assessment required (quote ${vehicle.spotQuotation.quotationId} is not scoped to ${shipment.shipmentId}).`,
        );
      } else if (isQuotationApplicable === true && isQuotationExpired === false) {
        warnings.push(
          `Subject to quotation ${vehicle.spotQuotation.quotationId} validity (₹${vehicle.spotQuotation.amountInr.toLocaleString('en-IN')}).`,
        );
      }
    }
  }

  // Compose final status & primary explanation
  const status: VehicleEligibilityAssessment['status'] = hasHardFailure
    ? 'ineligible'
    : needsVerification
      ? 'pending_verification'
      : 'eligible';

  if (status === 'eligible' && reasons.length === 0) {
    reasons.push(
      vehicle.ownershipType === 'spot'
        ? 'Eligible, subject to quotation validity.'
        : 'Eligible at origin hub with available driver and sufficient capacity.',
    );
  } else if (status === 'pending_verification' && reasons.length === 0) {
    reasons.push(
      warnings[0] ?? 'Pending operational confirmation or repositioning assessment.',
    );
  }

  return {
    vehicle,
    driver,
    status,
    reasons,
    warnings,
    confirmedUtilizationPercent,
    remainingPayloadKg,
    potentialUtilizationPercent,
    requiresRepositioning,
    isQuotationApplicable,
    isQuotationExpired,
    isExcludedBySelectionMode,
    isPinned,
  };
}

export function assessAllVehicles(
  vehicles: readonly FleetCandidateRecord[],
  drivers: readonly DriverRecord[],
  shipment: ShipmentInput,
  forecastLaneDemandKg: number,
  constraints: PlanningConstraints,
): VehicleEligibilityAssessment[] {
  const driverByVehicle = new Map<string, DriverRecord>();
  for (const driver of drivers) {
    driverByVehicle.set(driver.vehicleId, driver);
  }

  return vehicles.map((vehicle) =>
    assessVehicleEligibility(
      vehicle,
      driverByVehicle.get(vehicle.id) ?? null,
      shipment,
      forecastLaneDemandKg,
      constraints,
    ),
  );
}
