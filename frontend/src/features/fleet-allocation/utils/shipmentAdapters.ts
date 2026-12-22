import { REGION_BY_ID } from '@/components/map/map.config';
import type { VehicleFeatureCollection } from '@/components/map/map.types';
import { toValidLngLat } from '@/components/map/utils/geojson';
import type { FreightOpportunity } from '@/types';
import type {
  OperationalCostInput,
  PlanningConstraints,
  ShipmentInput,
  VehicleEligibilityAssessment,
} from '../types/planning.types';

export const DEFAULT_OPERATIONAL_COSTS: OperationalCostInput = {
  dieselPriceInrPerLitre: 95,
  petrolPriceInrPerLitre: 105,
  mileageOverrideKmPerLitre: null,
  driverVariableCostInrPerHour: 200,
  loadingAndHandlingInr: 300,
  tollCost: {
    status: 'pending_route_evaluation',
    amountInr: null,
  },
  maintenanceCost: {
    status: 'unknown',
    amountInr: null,
  },
  fixedLeaseCost: {
    status: 'tracked_separately',
    amountInr: null,
  },
  isFuelPriceIllustrative: true,
};

export function freightOpportunityToShipmentInput(
  freight: FreightOpportunity,
): ShipmentInput {
  return {
    shipmentId: freight.id,
    sourceMode: 'existing_freight',
    origin: freight.origin,
    destination: freight.destination,
    originCoordinates: { ...freight.originCoordinates },
    destinationCoordinates: { ...freight.destinationCoordinates },
    cargoCategory: freight.cargoCategory,
    confirmedCargoKg: freight.weightKg,
    freightRevenueInr: freight.quotedRevenueInr,
    requiredVehicleCategory: freight.requiredVehicleType,
    pickupWindowStartIso: freight.pickupWindowStart,
    deliveryDeadlineIso: freight.deliveryDeadline,
    loadingUnloadingMinutes: 30,
    notes: freight.demoTag ? `${freight.demoTag} — synthetic record.` : '',
    isSynthetic: freight.isSynthetic,
  };
}

export function createManualShipmentTemplate(): ShipmentInput {
  const originDef = REGION_BY_ID.Anakapalli;
  const destDef = REGION_BY_ID.Visakhapatnam;

  return {
    shipmentId: 'MAN-001',
    sourceMode: 'manual',
    origin: 'Anakapalli',
    destination: 'Visakhapatnam',
    originCoordinates: {
      longitude: originDef.center[0],
      latitude: originDef.center[1],
    },
    destinationCoordinates: {
      longitude: destDef.center[0],
      latitude: destDef.center[1],
    },
    cargoCategory: 'Industrial goods',
    confirmedCargoKg: 8_000,
    freightRevenueInr: 4_500,
    requiredVehicleCategory: '10t HCV',
    pickupWindowStartIso: '2026-12-22T10:00:00+05:30',
    deliveryDeadlineIso: '2026-12-22T12:00:00+05:30',
    loadingUnloadingMinutes: 30,
    notes: 'Manual shipment draft.',
    isSynthetic: true,
  };
}

export function createDefaultConstraintsForShipment(
  shipment: ShipmentInput,
): PlanningConstraints {
  const deliveryAllowanceMinutes =
    shipment.shipmentId === 'FR-001' ? 120 : 180;

  return {
    hardConstraints: {
      earliestDepartureIso: shipment.pickupWindowStartIso,
      deliveryAllowanceMinutes,
      latestDeliveryDeadlineIso: shipment.deliveryDeadlineIso,
      requiredVehicleCategory: shipment.requiredVehicleCategory,
      minPayloadKg: shipment.confirmedCargoKg,
      requireAvailableDriver: true,
      requireAvailableVehicle: true,
      vehicleSelectionMode: 'automatic',
      pinnedVehicleId: null,
      loadingUnloadingMinutes: shipment.loadingUnloadingMinutes,
    },
    preferences: {
      maxBudgetInr: null,
      allowTollRoads: true,
    },
  };
}

/**
 * Converts vehicle eligibility assessments into a GeoJSON Point FeatureCollection
 * for rendering on MapView's reusable VehicleLayer.
 */
export function assessmentsToVehicleGeoJson(
  assessments: readonly VehicleEligibilityAssessment[],
  selectedVehicleId: string | null,
): VehicleFeatureCollection {
  const features: VehicleFeatureCollection['features'] = [];

  for (const assessment of assessments) {
    const coords = toValidLngLat(assessment.vehicle.coordinates);
    if (!coords) {
      continue;
    }

    features.push({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [coords[0], coords[1]],
      },
      properties: {
        id: assessment.vehicle.id,
        label: assessment.vehicle.id,
        ownershipType: assessment.vehicle.ownershipType,
        status: assessment.status,
        isSelected:
          assessment.isPinned || assessment.vehicle.id === selectedVehicleId,
      },
    });
  }

  return { type: 'FeatureCollection', features };
}

/**
 * Converts a ShipmentInput draft into a single-point FreightFeatureCollection
 * so manual shipments also appear cleanly on MapView.
 */
export function shipmentToFreightMarkerGeoJson(shipment: ShipmentInput) {
  const origin = toValidLngLat(shipment.originCoordinates);
  if (!origin) {
    return { type: 'FeatureCollection' as const, features: [] };
  }
  return {
    type: 'FeatureCollection' as const,
    features: [
      {
        type: 'Feature' as const,
        geometry: {
          type: 'Point' as const,
          coordinates: [origin[0], origin[1]],
        },
        properties: {
          id: shipment.shipmentId || 'DRAFT',
          origin: shipment.origin,
          destination: shipment.destination,
          cargoCategory: shipment.cargoCategory,
          weightKg: shipment.confirmedCargoKg,
          quotedRevenueInr: shipment.freightRevenueInr,
          availabilityStatus: 'confirmed' as const,
          verificationStatus: 'verified_demo',
          isSynthetic: shipment.isSynthetic,
        },
      },
    ],
  };
}

export function shipmentToDestinationGeoJson(shipment: ShipmentInput) {
  const dest = toValidLngLat(shipment.destinationCoordinates);
  if (!dest) {
    return { type: 'FeatureCollection' as const, features: [] };
  }
  return {
    type: 'FeatureCollection' as const,
    features: [
      {
        type: 'Feature' as const,
        geometry: {
          type: 'Point' as const,
          coordinates: [dest[0], dest[1]],
        },
        properties: {
          freightId: shipment.shipmentId || 'DRAFT',
          destination: shipment.destination,
          origin: shipment.origin,
          availabilityStatus: 'confirmed' as const,
        },
      },
    ],
  };
}
