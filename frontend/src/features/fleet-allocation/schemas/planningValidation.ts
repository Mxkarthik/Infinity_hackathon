import { isValidLngLat } from '@/components/map/utils/geojson';
import type { DataSourceMode } from '@/types';
import type {
  DemandInput,
  OperationalCostInput,
  PlanningConstraints,
  PlanningRequest,
  PlanningRequestVehicleCandidate,
  PlanningValidationIssue,
  PlanningValidationResult,
  ShipmentInput,
  VehicleEligibilityAssessment,
} from '../types/planning.types';

export const PLANNING_REQUEST_SCHEMA_VERSION = '1.0.0-phase03';

/**
 * Validates planning inputs before generating a PlanningRequest.
 * Strictly separates blocking errors, financial/operational warnings, and pending info.
 */
export function validatePlanningInputs(
  shipment: ShipmentInput,
  forecastLaneDemandKg: number,
  operationalCosts: OperationalCostInput,
  constraints: PlanningConstraints,
  assessments: readonly VehicleEligibilityAssessment[],
): PlanningValidationResult {
  const blockingErrors: PlanningValidationIssue[] = [];
  const warnings: PlanningValidationIssue[] = [];
  const pendingInfo: PlanningValidationIssue[] = [];

  // 1. Required shipment fields
  if (!shipment.shipmentId.trim()) {
    blockingErrors.push({
      id: 'missing-shipment-id',
      severity: 'blocking_error',
      field: 'shipment.shipmentId',
      message: 'Shipment ID is required.',
    });
  }
  if (!shipment.origin.trim()) {
    blockingErrors.push({
      id: 'missing-origin',
      severity: 'blocking_error',
      field: 'shipment.origin',
      message: 'Origin hub or location is required.',
    });
  }
  if (!shipment.destination.trim()) {
    blockingErrors.push({
      id: 'missing-destination',
      severity: 'blocking_error',
      field: 'shipment.destination',
      message: 'Destination hub or location is required.',
    });
  }
  if (!shipment.cargoCategory.trim()) {
    blockingErrors.push({
      id: 'missing-cargo-category',
      severity: 'blocking_error',
      field: 'shipment.cargoCategory',
      message: 'Cargo category is required.',
    });
  }

  // 2. Coordinates
  if (
    !isValidLngLat(
      shipment.originCoordinates.longitude,
      shipment.originCoordinates.latitude,
    )
  ) {
    blockingErrors.push({
      id: 'invalid-origin-coords',
      severity: 'blocking_error',
      field: 'shipment.originCoordinates',
      message: 'Origin coordinates must be valid WGS84 longitude/latitude values.',
    });
  }
  if (
    !isValidLngLat(
      shipment.destinationCoordinates.longitude,
      shipment.destinationCoordinates.latitude,
    )
  ) {
    blockingErrors.push({
      id: 'invalid-dest-coords',
      severity: 'blocking_error',
      field: 'shipment.destinationCoordinates',
      message: 'Destination coordinates must be valid WGS84 longitude/latitude values.',
    });
  }

  // 3. Cargo weight & revenue
  if (!Number.isFinite(shipment.confirmedCargoKg) || shipment.confirmedCargoKg <= 0) {
    blockingErrors.push({
      id: 'invalid-cargo-weight',
      severity: 'blocking_error',
      field: 'shipment.confirmedCargoKg',
      message: 'Confirmed cargo weight must be greater than 0 kg.',
    });
  }
  if (!Number.isFinite(shipment.freightRevenueInr) || shipment.freightRevenueInr < 0) {
    blockingErrors.push({
      id: 'invalid-freight-revenue',
      severity: 'blocking_error',
      field: 'shipment.freightRevenueInr',
      message: 'Freight revenue must be a nonnegative INR value.',
    });
  }

  // 4. Timestamps & delivery allowance
  const departureMs = Date.parse(constraints.hardConstraints.earliestDepartureIso);
  const deadlineMs = Date.parse(constraints.hardConstraints.latestDeliveryDeadlineIso);

  if (Number.isNaN(departureMs)) {
    blockingErrors.push({
      id: 'invalid-departure',
      severity: 'blocking_error',
      field: 'constraints.hardConstraints.earliestDepartureIso',
      message: 'Earliest departure must be a valid ISO 8601 timestamp.',
    });
  }
  if (Number.isNaN(deadlineMs)) {
    blockingErrors.push({
      id: 'invalid-deadline',
      severity: 'blocking_error',
      field: 'constraints.hardConstraints.latestDeliveryDeadlineIso',
      message: 'Delivery deadline must be a valid ISO 8601 timestamp.',
    });
  } else if (!Number.isNaN(departureMs) && deadlineMs <= departureMs) {
    blockingErrors.push({
      id: 'deadline-before-departure',
      severity: 'blocking_error',
      field: 'constraints.hardConstraints.latestDeliveryDeadlineIso',
      message: 'Delivery deadline must be after the earliest departure time.',
    });
  }

  if (
    !Number.isFinite(constraints.hardConstraints.deliveryAllowanceMinutes) ||
    constraints.hardConstraints.deliveryAllowanceMinutes <= 0
  ) {
    blockingErrors.push({
      id: 'invalid-delivery-allowance',
      severity: 'blocking_error',
      field: 'constraints.hardConstraints.deliveryAllowanceMinutes',
      message: 'Maximum delivery allowance must be greater than 0 minutes.',
    });
  }

  if (
    !Number.isFinite(constraints.hardConstraints.loadingUnloadingMinutes) ||
    constraints.hardConstraints.loadingUnloadingMinutes < 0
  ) {
    blockingErrors.push({
      id: 'invalid-loading-duration',
      severity: 'blocking_error',
      field: 'constraints.hardConstraints.loadingUnloadingMinutes',
      message: 'Loading and unloading duration cannot be negative.',
    });
  }

  // 5. Vehicle eligibility & pinned vehicle check
  const eligibleCandidates = assessments.filter((a) => a.status === 'eligible');
  const pendingCandidates = assessments.filter(
    (a) => a.status === 'pending_verification',
  );

  const pinnedId = constraints.hardConstraints.pinnedVehicleId;
  if (pinnedId) {
    const pinnedAssessment = assessments.find((a) => a.vehicle.id === pinnedId);
    if (!pinnedAssessment) {
      blockingErrors.push({
        id: 'pinned-vehicle-missing',
        severity: 'blocking_error',
        field: 'constraints.hardConstraints.pinnedVehicleId',
        message: `Pinned vehicle ${pinnedId} was not found in the fleet list.`,
      });
    } else if (pinnedAssessment.status === 'ineligible') {
      blockingErrors.push({
        id: 'pinned-vehicle-ineligible',
        severity: 'blocking_error',
        field: 'constraints.hardConstraints.pinnedVehicleId',
        message: `Pinned vehicle ${pinnedId} is ineligible: ${pinnedAssessment.reasons[0] ?? 'constraint violated'}`,
      });
    } else if (pinnedAssessment.status === 'pending_verification') {
      warnings.push({
        id: 'pinned-vehicle-pending',
        severity: 'warning',
        field: 'constraints.hardConstraints.pinnedVehicleId',
        message: `Pinned vehicle ${pinnedId} requires verification: ${pinnedAssessment.reasons[0] ?? 'check availability'}`,
      });
    }
  }

  if (eligibleCandidates.length === 0) {
    blockingErrors.push({
      id: 'no-eligible-vehicle',
      severity: 'blocking_error',
      field: 'vehicleCandidates',
      message:
        pendingCandidates.length > 0
          ? 'No fully eligible vehicles available. Resolve pending verifications or adjust constraints.'
          : 'No eligible vehicle candidates satisfy capacity, availability, and mode constraints.',
    });
  }

  // 6. Fuel price & mileage checks (only for evaluated diesel/petrol leased vehicles)
  const needsDieselPrice = eligibleCandidates.some(
    (a) => a.vehicle.fuelType === 'diesel',
  );
  const needsPetrolPrice = eligibleCandidates.some(
    (a) => a.vehicle.fuelType === 'petrol',
  );

  if (
    needsDieselPrice &&
    (operationalCosts.dieselPriceInrPerLitre === null ||
      !Number.isFinite(operationalCosts.dieselPriceInrPerLitre) ||
      operationalCosts.dieselPriceInrPerLitre <= 0)
  ) {
    blockingErrors.push({
      id: 'missing-diesel-price',
      severity: 'blocking_error',
      field: 'operationalCosts.dieselPriceInrPerLitre',
      message: 'A valid positive diesel price (INR/litre) is required for leased diesel candidates.',
    });
  }

  if (
    needsPetrolPrice &&
    (operationalCosts.petrolPriceInrPerLitre === null ||
      !Number.isFinite(operationalCosts.petrolPriceInrPerLitre) ||
      operationalCosts.petrolPriceInrPerLitre <= 0)
  ) {
    blockingErrors.push({
      id: 'missing-petrol-price',
      severity: 'blocking_error',
      field: 'operationalCosts.petrolPriceInrPerLitre',
      message: 'A valid positive petrol price (INR/litre) is required for petrol candidates.',
    });
  }

  if (
    operationalCosts.mileageOverrideKmPerLitre !== null &&
    (!Number.isFinite(operationalCosts.mileageOverrideKmPerLitre) ||
      operationalCosts.mileageOverrideKmPerLitre <= 0)
  ) {
    blockingErrors.push({
      id: 'invalid-mileage-override',
      severity: 'blocking_error',
      field: 'operationalCosts.mileageOverrideKmPerLitre',
      message: 'Mileage override must be greater than 0 km/litre when provided.',
    });
  }

  // Check candidate-specific mileage presence for fuel-consuming leased candidates
  for (const assessment of eligibleCandidates) {
    if (
      assessment.vehicle.ownershipType === 'leased' &&
      assessment.vehicle.fuelType !== 'not_applicable'
    ) {
      const effectiveMileage =
        operationalCosts.mileageOverrideKmPerLitre ??
        assessment.vehicle.mileageKmPerLitre;
      if (effectiveMileage === null || effectiveMileage <= 0) {
        blockingErrors.push({
          id: `missing-mileage-${assessment.vehicle.id}`,
          severity: 'blocking_error',
          field: 'operationalCosts.mileageOverrideKmPerLitre',
          message: `Mileage is required for fuel-based vehicle ${assessment.vehicle.id}.`,
        });
      }
    }
  }

  // 6b. Additional nonnegative expenditure & constraint checks
  if (
    operationalCosts.driverVariableCostInrPerHour !== null &&
    (!Number.isFinite(operationalCosts.driverVariableCostInrPerHour) ||
      operationalCosts.driverVariableCostInrPerHour < 0)
  ) {
    blockingErrors.push({
      id: 'invalid-driver-variable-cost',
      severity: 'blocking_error',
      field: 'operationalCosts.driverVariableCostInrPerHour',
      message: 'Driver variable cost (INR/hour) cannot be negative.',
    });
  }

  if (
    operationalCosts.loadingAndHandlingInr !== null &&
    (!Number.isFinite(operationalCosts.loadingAndHandlingInr) ||
      operationalCosts.loadingAndHandlingInr < 0)
  ) {
    blockingErrors.push({
      id: 'invalid-loading-cost',
      severity: 'blocking_error',
      field: 'operationalCosts.loadingAndHandlingInr',
      message: 'Loading and handling expenditure (INR) cannot be negative.',
    });
  }

  if (
    operationalCosts.maintenanceCost.status === 'specified' &&
    (operationalCosts.maintenanceCost.amountInr === null ||
      !Number.isFinite(operationalCosts.maintenanceCost.amountInr) ||
      operationalCosts.maintenanceCost.amountInr < 0)
  ) {
    blockingErrors.push({
      id: 'invalid-maintenance-cost',
      severity: 'blocking_error',
      field: 'operationalCosts.maintenanceCost.amountInr',
      message: 'Enter a valid nonnegative INR amount when maintenance cost is set to Specified.',
    });
  }

  if (
    constraints.preferences.maxBudgetInr !== null &&
    (!Number.isFinite(constraints.preferences.maxBudgetInr) ||
      constraints.preferences.maxBudgetInr < 0)
  ) {
    blockingErrors.push({
      id: 'invalid-max-budget',
      severity: 'blocking_error',
      field: 'constraints.preferences.maxBudgetInr',
      message: 'Maximum transportation budget cannot be negative.',
    });
  }

  if (
    !Number.isFinite(constraints.hardConstraints.minPayloadKg) ||
    constraints.hardConstraints.minPayloadKg < 0
  ) {
    blockingErrors.push({
      id: 'invalid-min-payload',
      severity: 'blocking_error',
      field: 'constraints.hardConstraints.minPayloadKg',
      message: 'Minimum payload capacity (kg) cannot be negative.',
    });
  }

  // 7. Unknown expenditure warnings (NEVER silently treat unknown as 0)
  if (operationalCosts.tollCost.status === 'pending_route_evaluation') {
    pendingInfo.push({
      id: 'toll-pending-route',
      severity: 'pending_info',
      field: 'operationalCosts.tollCost',
      message:
        'Toll expenditure is pending route evaluation (not treated as ₹0).',
    });
  }

  if (operationalCosts.maintenanceCost.status === 'unknown') {
    warnings.push({
      id: 'maintenance-cost-unknown',
      severity: 'warning',
      field: 'operationalCosts.maintenanceCost',
      message:
        'Maintenance expenditure is unknown (financial completeness warning; not treated as ₹0).',
    });
  }

  // 8. Demand & forecast warnings
  if (forecastLaneDemandKg > shipment.confirmedCargoKg) {
    const unconfirmedKg = forecastLaneDemandKg - shipment.confirmedCargoKg;
    pendingInfo.push({
      id: 'unconfirmed-forecast-remainder',
      severity: 'pending_info',
      field: 'demand.forecastLaneDemandKg',
      message: `${(unconfirmedKg / 1000).toFixed(unconfirmedKg % 1000 === 0 ? 0 : 1)} t unconfirmed forecast remainder is not guaranteed cargo or revenue.`,
    });
  }

  if (operationalCosts.isFuelPriceIllustrative) {
    pendingInfo.push({
      id: 'illustrative-fuel-price',
      severity: 'pending_info',
      field: 'operationalCosts.dieselPriceInrPerLitre',
      message: 'Fuel price is an illustrative owner-editable input (not a live feed).',
    });
  }

  return {
    isValid: blockingErrors.length === 0,
    blockingErrors,
    warnings,
    pendingInfo,
    eligibleCount: eligibleCandidates.length,
    pendingVerificationCount: pendingCandidates.length,
  };
}

/**
 * Generates the strongly typed, unit-normalized PlanningRequest contract
 * ready for the future backend endpoint POST /api/v1/optimization/evaluate.
 */
export function buildPlanningRequest(params: {
  dataMode: DataSourceMode;
  dataSourceLabel: string;
  shipment: ShipmentInput;
  forecastLaneDemandKg: number;
  demandDisclaimer: string;
  assessments: readonly VehicleEligibilityAssessment[];
  operationalCosts: OperationalCostInput;
  constraints: PlanningConstraints;
  source?: 'manual' | 'voice_confirmed';
}): PlanningRequest {
  const {
    dataMode,
    dataSourceLabel,
    shipment,
    forecastLaneDemandKg,
    demandDisclaimer,
    assessments,
    operationalCosts,
    constraints,
    source = 'manual',
  } = params;

  const pinnedId = constraints.hardConstraints.pinnedVehicleId;
  const candidateAssessments = assessments.filter((a) => {
    if (pinnedId) {
      return a.vehicle.id === pinnedId;
    }
    return a.status !== 'ineligible';
  });

  const vehicleCandidates: PlanningRequestVehicleCandidate[] = candidateAssessments.map(
    (assessment) => {
      const { vehicle, driver } = assessment;
      const effectiveMileage =
        vehicle.ownershipType === 'leased'
          ? operationalCosts.mileageOverrideKmPerLitre ?? vehicle.mileageKmPerLitre
          : null;

      return {
        vehicleId: vehicle.id,
        ownershipType: vehicle.ownershipType,
        vehicleType: vehicle.vehicleType,
        payloadCapacityKg: vehicle.payloadCapacityKg,
        fuelType: vehicle.fuelType,
        effectiveMileageKmPerLitre: effectiveMileage,
        currentHub: vehicle.currentHub,
        coordinates: { ...vehicle.coordinates },
        eligibilityStatus: assessment.status,
        requiresRepositioning: assessment.requiresRepositioning,
        driver: {
          driverId: driver?.driverId ?? null,
          providerType: driver?.providerType ?? null,
          availabilityStatus: driver?.availabilityStatus ?? null,
          remainingPermittedDutyMinutes:
            driver?.remainingPermittedDutyMinutes ?? null,
        },
        spotQuotation: vehicle.spotQuotation
          ? {
              quotationId: vehicle.spotQuotation.quotationId,
              amountInr: vehicle.spotQuotation.amountInr,
              validUntilIso: vehicle.spotQuotation.validUntilIso,
              includedExpenses: [...vehicle.spotQuotation.includedExpenses],
              excludedExpenses: [...vehicle.spotQuotation.excludedExpenses],
            }
          : null,
        isPinned: assessment.isPinned,
      };
    },
  );

  const demand: DemandInput = {
    confirmedCargoKg: shipment.confirmedCargoKg,
    forecastLaneDemandKg,
    unconfirmedForecastRemainderKg: Math.max(
      0,
      forecastLaneDemandKg - shipment.confirmedCargoKg,
    ),
    scope: 'lane_specific',
    isSynthetic: true,
    disclaimer: demandDisclaimer,
  };

  const nowIso = new Date().toISOString();
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();

  return {
    requestId: `REQ-${shipment.shipmentId || 'MAN'}-${suffix}`,
    schemaVersion: PLANNING_REQUEST_SCHEMA_VERSION,
    dataMode,
    shipment: {
      ...shipment,
      originCoordinates: { ...shipment.originCoordinates },
      destinationCoordinates: { ...shipment.destinationCoordinates },
    },
    demand,
    vehicleCandidates,
    operationalCosts: {
      ...operationalCosts,
      tollCost: { ...operationalCosts.tollCost },
      maintenanceCost: { ...operationalCosts.maintenanceCost },
      fixedLeaseCost: { ...operationalCosts.fixedLeaseCost },
    },
    constraints: {
      hardConstraints: { ...constraints.hardConstraints },
      preferences: { ...constraints.preferences },
    },
    objective: 'minimize_incremental_cost',
    metadata: {
      createdAtIso: nowIso,
      source,
      dataSourceLabel,
      isSyntheticData: shipment.isSynthetic || dataMode === 'mock',
      phase: 'phase_03_prepared',
      units: {
        weight: 'kg',
        distance: 'km',
        duration: 'minutes',
        fuelPrice: 'INR/litre',
        currency: 'INR',
        timestamps: 'ISO-8601',
      },
    },
  };
}
