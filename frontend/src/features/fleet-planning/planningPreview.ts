import type {
  FleetCandidateRecord,
  OperationalCostInput,
  ShipmentInput,
  VehicleSelectionMode,
} from '@/features/fleet-allocation/types/planning.types';
import type { RoutingProviderRoute } from '@/types/optimization.types';

export interface DemoPlanningCost {
  name: string;
  valueInr: number | null;
  note: string;
}

export interface DemoRouteEstimate {
  routeId: string;
  routeName: string;
  distanceKm: number;
  travelDurationMinutes: number;
  trafficDelayMinutes: number | null;
  vehicleId: string;
  ownershipType: 'leased' | 'spot';
  payloadCapacityKg: number;
  mileageKmPerLitre: number;
  assignedCargoKg: number;
  utilizationPercent: number;
  fuelLitres: number;
  trafficFuelLitres: number | null;
  co2Kg: number;
  trafficCo2Kg: number | null;
  revenueInr: number;
  expenditureInr: number;
  profitInr: number;
  marginPercent: number;
  profitPerKmInr: number;
  isFeasible: boolean;
  isRecommended: boolean;
  costs: DemoPlanningCost[];
}

interface DemoPlanningAssumptions {
  defaultMileageKmPerLitre: number;
  maintenanceInrPerKm: number;
  leaseInrPerKm: number;
  spotHireInrPerKm: number;
  tollInrPerKm: number;
  trafficIdleLitresPerHour: number;
  co2KgPerLitre: number;
}

interface EstimateDemoRoutesInput {
  routes: readonly RoutingProviderRoute[];
  vehicles: readonly FleetCandidateRecord[];
  shipment: ShipmentInput;
  vehicleSelectionMode: VehicleSelectionMode;
  operationalCosts: OperationalCostInput;
  deliveryAllowanceMinutes: number;
  allowTollRoads: boolean;
  assumptions: DemoPlanningAssumptions;
}

const round2 = (value: number) => Math.round(value * 100) / 100;
const nonnegative = (value: number | null | undefined, fallback: number) =>
  value != null && Number.isFinite(value) && value >= 0 ? value : fallback;

export function estimateDemoRoutes({
  routes,
  vehicles,
  shipment,
  vehicleSelectionMode,
  operationalCosts,
  deliveryAllowanceMinutes,
  allowTollRoads,
  assumptions,
}: EstimateDemoRoutesInput): DemoRouteEstimate[] {
  if (!shipment.isSynthetic || shipment.sourceMode !== 'existing_freight' ||
      shipment.confirmedCargoKg <= 0 || !Number.isFinite(shipment.freightRevenueInr)) {
    return [];
  }

  const candidates = vehicles.filter((vehicle) =>
    vehicle.isSynthetic &&
    vehicle.availabilityStatus === 'available' &&
    vehicle.currentHub.toLowerCase() === shipment.origin.toLowerCase() &&
    vehicle.payloadCapacityKg >= shipment.confirmedCargoKg &&
    (vehicleSelectionMode === 'automatic' || vehicle.ownershipType ===
      (vehicleSelectionMode === 'leased_only' ? 'leased' : 'spot')),
  );
  if (!candidates.length) return [];

  const dieselPrice = nonnegative(operationalCosts.dieselPriceInrPerLitre, 95);
  const petrolPrice = nonnegative(operationalCosts.petrolPriceInrPerLitre, 105);
  const driverRate = nonnegative(operationalCosts.driverVariableCostInrPerHour, 200);
  const handling = nonnegative(operationalCosts.loadingAndHandlingInr, 300);
  const mileageOverride = operationalCosts.mileageOverrideKmPerLitre;
  const provisional = routes.map((route, index) => {
    const options = candidates.map((vehicle) => {
      const mileage = nonnegative(
        mileageOverride && mileageOverride > 0 ? mileageOverride : vehicle.mileageKmPerLitre,
        assumptions.defaultMileageKmPerLitre,
      );
      const fuelLitres = route.distanceKm / mileage;
      const trafficFuelLitres = route.trafficDelayMinutes == null
        ? null
        : Math.max(0, route.trafficDelayMinutes) / 60 * assumptions.trafficIdleLitresPerHour;
      const fuelPrice = vehicle.fuelType === 'petrol' ? petrolPrice : dieselPrice;
      const fuelCost = fuelLitres * fuelPrice;
      const trafficFuelCost = (trafficFuelLitres ?? 0) * fuelPrice;
      const toll = allowTollRoads
        ? operationalCosts.tollCost.status === 'specified'
          ? nonnegative(operationalCosts.tollCost.amountInr, route.distanceKm * assumptions.tollInrPerKm)
          : route.distanceKm * assumptions.tollInrPerKm
        : 0;
      const driver = (route.durationMinutes + shipment.loadingUnloadingMinutes) / 60 * driverRate;
      const maintenance = operationalCosts.maintenanceCost.status === 'specified'
        ? nonnegative(operationalCosts.maintenanceCost.amountInr, route.distanceKm * assumptions.maintenanceInrPerKm)
        : route.distanceKm * assumptions.maintenanceInrPerKm;
      const allocation = vehicle.ownershipType === 'leased'
        ? operationalCosts.fixedLeaseCost.status === 'specified'
          ? nonnegative(operationalCosts.fixedLeaseCost.amountInr, route.distanceKm * assumptions.leaseInrPerKm)
          : route.distanceKm * assumptions.leaseInrPerKm
        : route.distanceKm * assumptions.spotHireInrPerKm;
      const costs = [
        { name: 'Fuel', valueInr: round2(fuelCost), note: 'Demo assumption' },
        {
          name: 'Traffic fuel',
          valueInr: trafficFuelLitres == null ? null : round2(trafficFuelCost),
          note: trafficFuelLitres == null ? 'Unavailable · excluded' : 'Provider-delay estimate',
        },
        { name: 'Tolls (assumed)', valueInr: round2(toll), note: 'Distance-based assumption' },
        { name: 'Driver', valueInr: round2(driver), note: 'Demo assumption' },
        { name: 'Loading / handling', valueInr: round2(handling), note: 'Demo assumption' },
        { name: 'Maintenance', valueInr: round2(maintenance), note: 'Demo assumption' },
        {
          name: vehicle.ownershipType === 'leased' ? 'Vehicle allocation' : 'Spot hire',
          valueInr: round2(allocation),
          note: 'Demo assumption',
        },
      ];
      const expenditureInr = round2(costs.reduce((sum, item) => sum + (item.valueInr ?? 0), 0));
      const profitInr = round2(shipment.freightRevenueInr - expenditureInr);
      const co2Kg = round2(fuelLitres * assumptions.co2KgPerLitre);
      const trafficCo2Kg = trafficFuelLitres == null
        ? null
        : round2(trafficFuelLitres * assumptions.co2KgPerLitre);
      return {
        routeId: route.routeId,
        routeName: route.label || `Route ${index + 1}`,
        distanceKm: route.distanceKm,
        travelDurationMinutes: route.durationMinutes,
        trafficDelayMinutes: route.trafficDelayMinutes ?? null,
        vehicleId: vehicle.id,
        ownershipType: vehicle.ownershipType,
        payloadCapacityKg: vehicle.payloadCapacityKg,
        mileageKmPerLitre: mileage,
        assignedCargoKg: shipment.confirmedCargoKg,
        utilizationPercent: Math.round(shipment.confirmedCargoKg / vehicle.payloadCapacityKg * 100),
        fuelLitres: round2(fuelLitres),
        trafficFuelLitres: trafficFuelLitres == null ? null : round2(trafficFuelLitres),
        co2Kg,
        trafficCo2Kg,
        revenueInr: shipment.freightRevenueInr,
        expenditureInr,
        profitInr,
        marginPercent: shipment.freightRevenueInr > 0
          ? round2(profitInr / shipment.freightRevenueInr * 100)
          : 0,
        profitPerKmInr: route.distanceKm > 0 ? round2(profitInr / route.distanceKm) : 0,
        isFeasible: route.durationMinutes + shipment.loadingUnloadingMinutes <= deliveryAllowanceMinutes,
        isRecommended: false,
        costs,
      };
    });
    return options.reduce<DemoRouteEstimate | null>((best, option) =>
      best === null || option.expenditureInr < best.expenditureInr ? option : best, null);
  }).filter((estimate): estimate is DemoRouteEstimate => estimate !== null);

  const recommended = provisional
    .filter((estimate) => estimate.isFeasible)
    .reduce<DemoRouteEstimate | null>((best, estimate) =>
      best === null || estimate.profitInr > best.profitInr ? estimate : best, null);
  return provisional.map((estimate) => ({
    ...estimate,
    isRecommended: recommended !== null && estimate.routeId === recommended.routeId,
  }));
}
