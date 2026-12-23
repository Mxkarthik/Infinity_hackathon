import type { RoutingFetchResult, SimulatedStrategy } from '@/types/optimization.types';
import type { StrategyRevision } from '@/types/strategy.types';

function eligible(candidate: SimulatedStrategy) {
  const f = candidate.financialEvaluation;
  return candidate.feasibilityStatus === 'feasible' && f?.comparable &&
    f.currency === 'INR' && f.missingExpenses?.length === 0 && f.financialCompleteness === 'complete_modeled' &&
    f.routeId === candidate.routeId && f.vehicleId === candidate.vehicleId &&
    candidate.tollResult?.routeId === candidate.routeId &&
    [candidate.modeledExpenditureInr, candidate.estimatedContributionInr,
      candidate.contributionMarginPercent, candidate.costPerTonneInr,
      candidate.capacityUtilizationPercent, candidate.deliveryTimeSlackMinutes,
      candidate.freightRevenueInr, candidate.distanceKm, candidate.travelDurationMinutes,
      candidate.completionDurationMinutes].every(Number.isFinite);
}

export function strategyView(revision: StrategyRevision | null, requestId?: string, inspectedId?: string) {
  const active = revision?.request.requestId === requestId ? revision : null;
  const result = active?.result;
  const winner = result?.recommendedStrategy;
  const ranked = result?.status === 'success' && winner && eligible(winner)
    ? [winner, ...result.alternatives.filter(eligible)] : [];
  const candidate = ranked.find(item => item.strategyId === inspectedId) ?? ranked[0] ?? null;
  return { active, ranked, candidate, outdated: Boolean(revision && !active) };
}

// Adapt just one candidate to the existing map layer. No secondary directions request.
export function candidateRoute(candidate: SimulatedStrategy | null) {
  const geometry = candidate?.routeGeometry;
  const unavailable: RoutingFetchResult = {status:'unavailable', routes:[], sourceUrl:'', fromCache:false};
  if (!candidate || !eligible(candidate) || !geometry) return { routing: unavailable, bounds: null };
  const lines = geometry.type === 'LineString' ? [geometry.coordinates] :
    geometry.type === 'MultiLineString' ? geometry.coordinates : [];
  if (!Array.isArray(lines) || !lines.length) return { routing: unavailable, bounds: null };
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
  for (const line of lines) {
    if (!Array.isArray(line) || line.length < 2) return { routing: unavailable, bounds: null };
    for (const point of line) {
      if (!Array.isArray(point) || point.length !== 2 || typeof point[0] !== 'number' ||
          typeof point[1] !== 'number' || !point.every(Number.isFinite) ||
          Math.abs(point[0]) > 180 || Math.abs(point[1]) > 90) return { routing: unavailable, bounds: null };
      west = Math.min(west, point[0]);
      east = Math.max(east, point[0]);
      south = Math.min(south, point[1]);
      north = Math.max(north, point[1]);
    }
  }
  if (west === east && south === north) return { routing: unavailable, bounds: null };
  const routing: RoutingFetchResult = {
    status: 'available', sourceUrl: '', fromCache: false,
    routes: [{ routeId: candidate.routeId, geometry, distanceKm: candidate.distanceKm,
      durationMinutes: candidate.travelDurationMinutes, trafficSegments: candidate.trafficSegments, flowStatus:candidate.flowStatus,
      trafficExpiresAtIso: candidate.trafficExpiresAtIso, estimatedCostInr: candidate.modeledExpenditureInr, trafficDelayMinutes: candidate.trafficDelayMinutes,
      estimatedFuelLitres:candidate.tripEstimate?.outboundFuelLitres ?? null,
      estimatedCo2Kg:candidate.tripEstimate?.estimatedOutboundCo2Kg ?? candidate.estimatedCo2Kg ?? null,
      estimatedTrafficFuelLitres:candidate.tripEstimate?.trafficFuelLitres ?? null,
      estimatedTrafficCo2Kg:candidate.tripEstimate?.estimatedTrafficCo2Kg ?? null,
      estimatedArrivalTimeIso: candidate.estimatedArrivalTimeIso ?? undefined, source: candidate.routeProvider ?? 'strategy',
      profile: 'truck', isTruckVerified: false, label: candidate.label }],
  };
  return { routing, bounds: [[west, south], [east, north]] as const };
}

/** Keep backend ranking intact; deduplicate roads and keep the selected route visible. */
export function rankedRoutes(ranked: SimulatedStrategy[], candidate: SimulatedStrategy | null): RoutingFetchResult | null {
  const unique = new Map<string, RoutingFetchResult['routes'][number]>();
  for (const item of ranked) {
    const road = candidateRoute(item).routing.routes[0];
    if (road && !unique.has(road.routeId)) unique.set(road.routeId, {...road,isRecommended:item===ranked[0]});
  }
  const selected = candidateRoute(candidate).routing.routes[0];
  if (selected) unique.set(selected.routeId,{...selected,isRecommended:selected.routeId===ranked[0]?.routeId});
  const routes=[...unique.values()].slice(0,3);
  if(selected && !routes.some(r=>r.routeId===selected.routeId)) routes[2]=unique.get(selected.routeId)!;
  return routes.length ? {status:'available',routes,sourceUrl:'TomTom',fromCache:false} : null;
}

const charges = [
  ['fuel','Fuel','#0f6b6b'], ['driver','Driver','#14948f'], ['handling','Handling','#334155'],
  ['toll','Toll','#d97706'], ['maintenance','Maintenance','#64748b'], ['spotQuotation','Spot quote','#2563eb'],
] as const;

export function expenseRows(strategy: SimulatedStrategy) {
  const lines = strategy.financialEvaluation?.linesPaise;
  const costs = strategy.costBreakdown;
  const legacy: Record<string,number|null> = { fuel: costs.fuelInr, driver: costs.driverInr, handling: costs.handlingInr,
    toll: costs.tollInr, maintenance: costs.otherIncludedInr, spotQuotation: costs.spotQuotationInr };
  const estimateCharges: readonly (readonly [string,string,string])[] = [
    ['trafficFuel','Traffic fuel','#d97706'], ['lease','Lease allocation','#0891b2'], ['emptyReturn','Expected empty return','#7c3aed'],
    ['loadedReturn','Expected loaded return','#818cf8'], ['reposition','Mobilization and return to base','#475569'], ['delayPenalty','Delay penalties','#dc2626'],
  ];
  const all = strategy.tripEstimate ? [...charges,...estimateCharges.filter(([key])=>key!=='reposition'||lines?.reposition!==undefined)] : charges;
  return all.filter(([key]) => key !== 'lease' || strategy.ownershipType === 'leased').filter(([key]) => key !== 'spotQuotation' || strategy.ownershipType === 'spot')
    .map(([key, name, color]) => {
      const line = lines?.[key];
      const covered = lines ? typeof line === 'object' && line?.coveredBy === 'spotQuotation'
        : costs.isAllInclusiveSpotQuote && key !== 'spotQuotation';
      const value = lines ? (typeof line === 'number' && Number.isSafeInteger(line) ? line / 100 : null)
        : covered ? null : legacy[key] ?? null;
      const note = covered ? 'Included in spot quote' : line === 'not_applicable' ? 'Not applicable' : 'Unavailable';
      return {
        name: key === 'spotQuotation' && strategy.tripEstimate && strategy.ownershipType === 'spot'
          ? 'Estimated spot hire'
          : name,
        color,
        value,
        note,
      };
    });
}
