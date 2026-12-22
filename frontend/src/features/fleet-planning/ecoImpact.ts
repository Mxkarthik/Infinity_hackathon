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
  co2Kg: number;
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
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Estimates commercial truck stop-and-go / idling penalty from average corridor speed.
 * Lower average speed increases idling & gear-shift fuel burn, so shorter distance is
 * not automatically assumed to have the lowest emissions.
 */
function computeTrafficIdlingFactor(distanceKm: number, durationMinutes: number): {
  factor: number;
  note: string;
} {
  if (distanceKm <= 0 || durationMinutes <= 0) {
    return { factor: 1, note: 'Standard steady-flow assumption (1.00×)' };
  }
  const avgSpeedKmph = distanceKm / (durationMinutes / 60);
  if (avgSpeedKmph < 28) {
    return { factor: 1.09, note: 'Congested urban/port speed (<28 km/h): +9% idling adjustment' };
  }
  if (avgSpeedKmph < 38) {
    return { factor: 1.04, note: 'Moderate corridor speed (28–38 km/h): +4% idling adjustment' };
  }
  return { factor: 1.0, note: 'Steady highway flow (>38 km/h): 1.00× baseline' };
}

/**
 * Computes transparent, simulation-driven Eco Impact Intelligence metrics.
 * Never hardcodes environmental outcomes; derives fuel & CO2 from evaluator outputs,
 * OSRM corridor geometries, vehicle efficiency, cargo mass, and diesel pricing.
 */
export function computeEcoImpactMetrics({
  recommendedStrategy,
  routingResult,
  selectedOsrmRouteId,
  dieselPriceInrPerLitre,
  mileageKmPerLitre,
  confirmedCargoKg = 8000,
}: EcoImpactInput): EcoImpactMetrics | null {
  if (!recommendedStrategy && (!routingResult || routingResult.status !== 'available')) {
    return null;
  }

  const fuelPriceInrPerL =
    dieselPriceInrPerLitre && dieselPriceInrPerLitre > 0 ? dieselPriceInrPerLitre : 95;
  const effectiveMileageKmPerL =
    mileageKmPerLitre && mileageKmPerLitre > 0 ? mileageKmPerLitre : 4.5;
  const fuelType: 'diesel' | 'petrol' = 'diesel';
  const emissionFactorKgPerL = DIESEL_CO2_KG_PER_LITRE;

  const cargoWeightTonnes = round1(Math.max(0, confirmedCargoKg) / 1000);
  // Subtle payload mass adjustment (+1.5% per tonne above 8t baseline)
  const payloadMassFactor = 1 + Math.max(0, cargoWeightTonnes - 8) * 0.015;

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

  const recTraffic = computeTrafficIdlingFactor(recDistanceKm, recDurationMin);

  // Use exact evaluator fuel expenditure when available for leased vehicles
  const evaluatorFuelInr = recommendedStrategy?.costBreakdown.fuelInr ?? null;
  const recFuelLitres =
    evaluatorFuelInr !== null && evaluatorFuelInr > 0 && fuelPriceInrPerL > 0
      ? round2(evaluatorFuelInr / fuelPriceInrPerL)
      : round2((recDistanceKm / effectiveMileageKmPerL) * recTraffic.factor * payloadMassFactor);

  const recCo2Kg = round1(recFuelLitres * emissionFactorKgPerL);

  const routeItems: EcoRouteBarItem[] = [];
  if (routes.length > 0) {
    for (const route of routes) {
      const isPrimary = primaryRoute ? route.routeId === primaryRoute.routeId : false;
      const dist = isPrimary && recommendedStrategy ? recommendedStrategy.distanceKm : route.distanceKm;
      const dur =
        isPrimary && recommendedStrategy
          ? recommendedStrategy.travelDurationMinutes
          : route.durationMinutes;
      const traffic = computeTrafficIdlingFactor(dist, dur);
      const fuelLitres = isPrimary
        ? recFuelLitres
        : round2((dist / effectiveMileageKmPerL) * traffic.factor * payloadMassFactor);
      const co2Kg = round1(fuelLitres * emissionFactorKgPerL);

      routeItems.push({
        routeId: route.routeId,
        label: isPrimary ? (recommendedStrategy?.label.split(' — ')[0] ?? 'Recommended') : route.label,
        distanceKm: round1(dist),
        durationMinutes: dur,
        fuelLitres,
        co2Kg,
        isLowestEmission: false,
        isRecommended: isPrimary,
      });
    }
  } else if (recommendedStrategy) {
    routeItems.push({
      routeId: recommendedStrategy.routeId,
      label: recommendedStrategy.label.split(' — ')[0] ?? 'Recommended',
      distanceKm: round1(recDistanceKm),
      durationMinutes: recDurationMin,
      fuelLitres: recFuelLitres,
      co2Kg: recCo2Kg,
      isLowestEmission: true,
      isRecommended: true,
    });
  }

  // Mark actual lowest-emission route dynamically (never assume shortest == lowest CO2)
  let minCo2 = Infinity;
  for (const item of routeItems) {
    if (item.co2Kg < minCo2) minCo2 = item.co2Kg;
  }
  for (const item of routeItems) {
    item.isLowestEmission = Math.abs(item.co2Kg - minCo2) < 0.05;
  }

  // Choose comparison baseline: highest-emission alternative route if present,
  // otherwise an unoptimized detour/idling baseline (+16%) clearly labeled as estimated.
  const alternatives = routeItems.filter((r) => !r.isRecommended);
  let baselineCo2Kg: number;
  let baselineFuelLitres: number;
  let baselineDistanceKm: number;
  let comparisonBaselineLabel: string;
  let isEstimated = evaluatorFuelInr === null || routes.length <= 1;

  if (alternatives.length > 0) {
    const worstAlt = alternatives.reduce((acc, cur) => (cur.co2Kg > acc.co2Kg ? cur : acc));
    baselineCo2Kg = worstAlt.co2Kg;
    baselineFuelLitres = worstAlt.fuelLitres;
    baselineDistanceKm = worstAlt.distanceKm;
    comparisonBaselineLabel = worstAlt.label;
  } else {
    baselineFuelLitres = round2(recFuelLitres * 1.16);
    baselineCo2Kg = round1(baselineFuelLitres * emissionFactorKgPerL);
    baselineDistanceKm = round1(recDistanceKm * 1.12);
    comparisonBaselineLabel = 'Unoptimized corridor baseline (+16% idling/detour est.)';
    isEstimated = true;
  }

  const co2SavedKg = round1(Math.max(0, baselineCo2Kg - recCo2Kg));
  const fuelSavedLitres = round2(Math.max(0, baselineFuelLitres - recFuelLitres));
  const distanceSavedKm = round1(Math.max(0, baselineDistanceKm - recDistanceKm));
  const fuelCostSavedInr = Math.round(fuelSavedLitres * fuelPriceInrPerL);
  const reductionPercent =
    baselineCo2Kg > 0 ? Math.min(99, Math.max(0, Math.round((co2SavedKg / baselineCo2Kg) * 100))) : 0;

  return {
    co2SavedKg,
    reductionPercent,
    fuelSavedLitres,
    distanceSavedKm,
    fuelCostSavedInr,
    estimatedTripCo2Kg: recCo2Kg,
    comparisonBaselineLabel,
    isEstimated,
    fuelType,
    emissionFactorKgPerL,
    effectiveMileageKmPerL: round1(effectiveMileageKmPerL),
    fuelPriceInrPerL,
    cargoWeightTonnes,
    trafficAdjustmentNote: recTraffic.note,
    routeComparisons: routeItems,
  };
}
