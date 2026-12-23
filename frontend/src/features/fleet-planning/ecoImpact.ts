import type {
  RoutingFetchResult,
  SimulatedStrategy,
} from '@/types/optimization.types';

/** IPCC / MoEFCC standard emission factors (kg CO2 per litre of fuel combusted) */
export const DIESEL_CO2_KG_PER_LITRE = 2.68;
export const PETROL_CO2_KG_PER_LITRE = 2.31;

export interface EcoRouteBarItem {
  routeId: string;
  label: string;
  distanceKm: number;
  durationMinutes: number;
  fuelLitres: number;
  trafficFuelLitres: number | null;
  co2Kg: number;
  trafficCo2Kg: number | null;
  isSelected: boolean;
  isLowestEmission: boolean;
  isRecommended: boolean;
}

export interface EcoImpactMetrics {
  co2SavedKg: number;
  reductionPercent: number;
  fuelSavedLitres: number;
  distanceSavedKm: number;
  fuelCostSavedInr: number;
  estimatedTripCo2Kg: number;
  estimatedDirectCo2Kg: number;
  estimatedTrafficCo2Kg: number | null;
  comparisonBaselineLabel: string;
  isEstimated: boolean;
  fuelType: 'diesel' | 'petrol';
  emissionFactorKgPerL: number;
  effectiveMileageKmPerL: number;
  fuelPriceInrPerL: number;
  cargoWeightTonnes: number;
  trafficAdjustmentNote: string;
  routeComparisons: EcoRouteBarItem[];
}

export interface EcoImpactInput {
  recommendedStrategy: SimulatedStrategy | null;
  routingResult: RoutingFetchResult | null;
  selectedOsrmRouteId: string | null;
  dieselPriceInrPerLitre?: number | null;
  mileageKmPerLitre?: number | null;
  confirmedCargoKg?: number;
  co2KgPerLitre?: number;
}
const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Computes direct route emissions and only adds traffic fuel supplied by the estimator.
 */
export function computeEcoImpactMetrics({
  recommendedStrategy,
  routingResult,
  selectedOsrmRouteId,
  dieselPriceInrPerLitre,
  mileageKmPerLitre,
  confirmedCargoKg = 8000,
  co2KgPerLitre = 2.68,
}: EcoImpactInput): EcoImpactMetrics | null {
  if (!recommendedStrategy && (!routingResult || routingResult.status !== 'available')) {
    return null;
  }

  const fuelPriceInrPerL =
    dieselPriceInrPerLitre && dieselPriceInrPerLitre > 0 ? dieselPriceInrPerLitre : 95;
  const assumptions = recommendedStrategy?.tripEstimate?.assumptions;
  const assumedMileage = Number(assumptions?.effectiveMileageKmPerLitre);
  const assumedEmissionFactor = Number(assumptions?.co2KgPerLitre);
  const effectiveMileageKmPerL =
    assumedMileage > 0 ? assumedMileage : mileageKmPerLitre && mileageKmPerLitre > 0 ? mileageKmPerLitre : 5;
  const fuelType: 'diesel' | 'petrol' = assumptions?.fuelType === 'petrol' ? 'petrol' : 'diesel';
  const emissionFactorKgPerL = assumedEmissionFactor > 0 ? assumedEmissionFactor :
    co2KgPerLitre > 0 ? co2KgPerLitre :
      fuelType === 'diesel' ? DIESEL_CO2_KG_PER_LITRE : PETROL_CO2_KG_PER_LITRE;
  const cargoWeightTonnes = round1(Math.max(0, confirmedCargoKg) / 1000);

  const routes =
    routingResult?.status === 'available' && routingResult.routes.length > 0
      ? routingResult.routes
      : [];

  const primaryRoute =
    routes.find((r) => r.routeId === selectedOsrmRouteId) ?? routes[0] ?? null;

  const recDistanceKm = recommendedStrategy?.distanceKm ?? primaryRoute?.distanceKm ?? 0;
  const recDurationMin =
    recommendedStrategy?.travelDurationMinutes ?? primaryRoute?.durationMinutes ?? 0;

  if (recDistanceKm <= 0) {
    return null;
  }

  const recFuelLitres = primaryRoute?.estimatedFuelLitres ??
    recommendedStrategy?.tripEstimate?.outboundFuelLitres ?? round2(recDistanceKm / effectiveMileageKmPerL);
  const recTrafficFuelLitres = primaryRoute?.estimatedTrafficFuelLitres ??
    recommendedStrategy?.tripEstimate?.trafficFuelLitres ?? null;
  const recDirectCo2Kg = primaryRoute?.estimatedCo2Kg ??
    recommendedStrategy?.tripEstimate?.estimatedOutboundCo2Kg ?? round1(recFuelLitres * emissionFactorKgPerL);
  const recTrafficCo2Kg = primaryRoute?.estimatedTrafficCo2Kg ??
    recommendedStrategy?.tripEstimate?.estimatedTrafficCo2Kg ??
    (recTrafficFuelLitres === null ? null : round1(recTrafficFuelLitres * emissionFactorKgPerL));
  const recCo2Kg = round1(recDirectCo2Kg + (recTrafficCo2Kg ?? 0));

  const routeItems: EcoRouteBarItem[] = [];
  if (routes.length > 0) {
    for (const route of routes) {
      const isPrimary = primaryRoute ? route.routeId === primaryRoute.routeId : false;
      const dist = isPrimary && recommendedStrategy ? recommendedStrategy.distanceKm : route.distanceKm;
      const dur =
        isPrimary && recommendedStrategy
          ? recommendedStrategy.travelDurationMinutes
          : route.durationMinutes;
      const fuelLitres = route.estimatedFuelLitres ?? (isPrimary ? recFuelLitres : round2(dist / effectiveMileageKmPerL));
      const trafficFuelLitres = route.estimatedTrafficFuelLitres ?? (isPrimary ? recTrafficFuelLitres : null);
      const co2Kg = route.estimatedCo2Kg ?? (isPrimary ? recDirectCo2Kg : round1(fuelLitres * emissionFactorKgPerL));
      const trafficCo2Kg = route.estimatedTrafficCo2Kg ??
        (trafficFuelLitres === null ? null : round1(trafficFuelLitres * emissionFactorKgPerL));

      routeItems.push({
        routeId: route.routeId,
        label: isPrimary ? (recommendedStrategy?.label.split(' — ')[0] ?? 'Recommended') : route.label,
        distanceKm: round1(dist),
        durationMinutes: dur,
        fuelLitres,
        trafficFuelLitres,
        co2Kg,
        trafficCo2Kg,
        isSelected: isPrimary,
        isLowestEmission: false,
        isRecommended: route.isRecommended ?? false,
      });
    }
  } else if (recommendedStrategy) {
    routeItems.push({
      routeId: recommendedStrategy.routeId,
      label: recommendedStrategy.label.split(' — ')[0] ?? 'Recommended',
      distanceKm: round1(recDistanceKm),
      durationMinutes: recDurationMin,
      fuelLitres: recFuelLitres,
      trafficFuelLitres: recTrafficFuelLitres,
      co2Kg: recDirectCo2Kg,
      trafficCo2Kg: recTrafficCo2Kg,
      isSelected: true,
      isLowestEmission: true,
      isRecommended: true,
    });
  }

  // Compare direct emissions plus any separately modeled traffic-fuel increment.
  let minCo2 = Infinity;
  for (const item of routeItems) {
    if (item.co2Kg + (item.trafficCo2Kg ?? 0) < minCo2) {
      minCo2 = item.co2Kg + (item.trafficCo2Kg ?? 0);
    }
  }
  for (const item of routeItems) {
    item.isLowestEmission = Math.abs(item.co2Kg + (item.trafficCo2Kg ?? 0) - minCo2) < 0.05;
  }

  const alternatives = routeItems.filter((r) => !r.isSelected);
  const totalEmissions = (r: EcoRouteBarItem) => r.co2Kg + (r.trafficCo2Kg ?? 0);
  const baseline = alternatives.reduce<EcoRouteBarItem | null>(
    (best, item) => !best || totalEmissions(item) > totalEmissions(best) ? item : best,
    null,
  );
  const baselineCo2Kg = baseline ? totalEmissions(baseline) : recCo2Kg;
  const baselineFuelLitres = baseline ? baseline.fuelLitres + (baseline.trafficFuelLitres ?? 0) :
    recFuelLitres + (recTrafficFuelLitres ?? 0);
  const baselineDistanceKm = baseline?.distanceKm ?? recDistanceKm;
  const comparisonBaselineLabel = baseline?.label ?? 'No alternative route available';
  const isEstimated = Boolean(recommendedStrategy?.tripEstimate) || !primaryRoute?.estimatedCo2Kg;

  const co2SavedKg = baseline ? round1(Math.max(0, baselineCo2Kg - recCo2Kg)) : 0;
  const fuelSavedLitres = baseline
    ? round2(Math.max(0, baselineFuelLitres - recFuelLitres - (recTrafficFuelLitres ?? 0)))
    : 0;
  const distanceSavedKm = baseline ? round1(Math.max(0, baselineDistanceKm - recDistanceKm)) : 0;
  const fuelCostSavedInr = Math.round(fuelSavedLitres * fuelPriceInrPerL);
  const reductionPercent =
    baseline && baselineCo2Kg > 0 ? Math.min(99, Math.max(0, Math.round((co2SavedKg / baselineCo2Kg) * 100))) : 0;

  return {
    co2SavedKg,
    reductionPercent,
    fuelSavedLitres,
    distanceSavedKm,
    fuelCostSavedInr,
    estimatedTripCo2Kg: recCo2Kg,
    estimatedDirectCo2Kg: recDirectCo2Kg,
    estimatedTrafficCo2Kg: recTrafficCo2Kg,
    comparisonBaselineLabel,
    isEstimated,
    fuelType,
    emissionFactorKgPerL,
    effectiveMileageKmPerL: round1(effectiveMileageKmPerL),
    fuelPriceInrPerL,
    cargoWeightTonnes,
    trafficAdjustmentNote: recTrafficFuelLitres === null
      ? 'No incremental traffic fuel added; provider delay unavailable.'
      : `Provider delay supports an incremental idle-fuel estimate of ${round2(recTrafficFuelLitres)} L.`,
    routeComparisons: routeItems,
  };
}
