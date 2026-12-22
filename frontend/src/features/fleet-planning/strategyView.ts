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
      durationMinutes: candidate.travelDurationMinutes, source: candidate.routeProvider ?? 'strategy',
      profile: 'truck', isTruckVerified: false, label: candidate.label }],
  };
  return { routing, bounds: [[west, south], [east, north]] as const };
}

const charges = [
  ['fuel','Fuel','#0f6b6b'], ['driver','Driver','#14948f'], ['handling','Handling','#334155'],
  ['toll','Toll','#d97706'], ['maintenance','Maintenance','#64748b'], ['spotQuotation','Spot quote','#2563eb'],
] as const;

export function expenseRows(strategy: SimulatedStrategy) {
  const lines = strategy.financialEvaluation?.linesPaise;
  const costs = strategy.costBreakdown;
  const legacy = { fuel: costs.fuelInr, driver: costs.driverInr, handling: costs.handlingInr,
    toll: costs.tollInr, maintenance: costs.otherIncludedInr, spotQuotation: costs.spotQuotationInr };
  return charges.filter(([key]) => key !== 'spotQuotation' || strategy.ownershipType === 'spot')
    .map(([key, name, color]) => {
      const line = lines?.[key];
      const covered = lines ? typeof line === 'object' && line?.coveredBy === 'spotQuotation'
        : costs.isAllInclusiveSpotQuote && key !== 'spotQuotation';
      const value = lines ? (typeof line === 'number' && Number.isSafeInteger(line) ? line / 100 : null)
        : covered ? null : legacy[key];
      const note = covered ? 'Included in spot quote' : line === 'not_applicable' ? 'Not applicable' : 'Unavailable';
      return { name, color, value, note };
    });
}
