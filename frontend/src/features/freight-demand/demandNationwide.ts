import type { DemandFeatureCollection } from '@/components/map/map.types';
import type { VerifiedRegionDemandSummary } from './demandPipeline';

export type DemandMapMode = 'live' | 'simulation';

interface NationwideHubSeed {
  regionId: string;
  regionName: string;
  state: string;
  macroRegion: 'North India' | 'West India' | 'South India' | 'Central India' | 'East India' | 'Northeast India';
  longitude: number;
  latitude: number;
  demandTonnes: number;
  confirmedTonnes: number;
  opportunityCount: number;
  cargoCategories: string[];
  driverNote: string;
}

const SIMULATION_UPDATED_ISO = '2026-12-22T09:00:00+05:30';
const SIMULATION_SOURCE_NAME = 'Deterministic Regional Logistics Model (India Hub Profiles)';

/**
 * Deterministic, reproducible nationwide logistics hub demand dataset (42 cities across 6 macro-regions)
 * informed by industrial clusters, ports, manufacturing belts, agricultural mandis, and distribution hubs.
 * Explicitly classified as modelled/simulated demand (never conflated with verified live bookings).
 */
export const NATIONWIDE_SIMULATED_HUBS: readonly NationwideHubSeed[] = [
  // North India
  { regionId: 'Delhi NCR', regionName: 'Delhi NCR', state: 'Delhi / NCR', macroRegion: 'North India', longitude: 77.2090, latitude: 28.6139, demandTonnes: 185, confirmedTonnes: 0, opportunityCount: 14, cargoCategories: ['FMCG & Retail', 'E-commerce', 'Auto Components'], driverNote: 'National distribution & consumption hub' },
  { regionId: 'Ludhiana', regionName: 'Ludhiana', state: 'Punjab', macroRegion: 'North India', longitude: 75.8573, latitude: 30.9010, demandTonnes: 82, confirmedTonnes: 0, opportunityCount: 7, cargoCategories: ['Textiles & Apparel', 'Agricultural Produce', 'Engineering'], driverNote: 'Textile & agro-industrial cluster' },
  { regionId: 'Chandigarh', regionName: 'Chandigarh', state: 'Chandigarh', macroRegion: 'North India', longitude: 76.7794, latitude: 30.7333, demandTonnes: 46, confirmedTonnes: 0, opportunityCount: 4, cargoCategories: ['Pharma', 'Consumer Goods'], driverNote: 'Tri-city regional distribution corridor' },
  { regionId: 'Jaipur', regionName: 'Jaipur', state: 'Rajasthan', macroRegion: 'North India', longitude: 75.7873, latitude: 26.9124, demandTonnes: 94, confirmedTonnes: 0, opportunityCount: 8, cargoCategories: ['Building Materials', 'Handicrafts', 'FMCG'], driverNote: 'DMIC corridor warehousing hub' },
  { regionId: 'Lucknow', regionName: 'Lucknow', state: 'Uttar Pradesh', macroRegion: 'North India', longitude: 80.9462, latitude: 26.8467, demandTonnes: 76, confirmedTonnes: 0, opportunityCount: 6, cargoCategories: ['Consumer Goods', 'Agricultural Produce'], driverNote: 'Central UP distribution hub' },
  { regionId: 'Kanpur', regionName: 'Kanpur', state: 'Uttar Pradesh', macroRegion: 'North India', longitude: 80.3319, latitude: 26.4499, demandTonnes: 68, confirmedTonnes: 0, opportunityCount: 5, cargoCategories: ['Leather & Textiles', 'Industrial Supplies'], driverNote: 'Manufacturing & leather corridor' },
  { regionId: 'Agra', regionName: 'Agra', state: 'Uttar Pradesh', macroRegion: 'North India', longitude: 78.0081, latitude: 27.1767, demandTonnes: 44, confirmedTonnes: 0, opportunityCount: 4, cargoCategories: ['Footwear', 'Agricultural Produce'], driverNote: 'Yamuna Expressway logistics feeder' },

  // West India
  { regionId: 'Mumbai', regionName: 'Mumbai', state: 'Maharashtra', macroRegion: 'West India', longitude: 72.8777, latitude: 19.0760, demandTonnes: 210, confirmedTonnes: 0, opportunityCount: 16, cargoCategories: ['Port Containers', 'FMCG', 'Chemicals'], driverNote: 'JNPT port & western gateway' },
  { regionId: 'Pune', regionName: 'Pune', state: 'Maharashtra', macroRegion: 'West India', longitude: 73.8567, latitude: 18.5204, demandTonnes: 132, confirmedTonnes: 0, opportunityCount: 10, cargoCategories: ['Automotive', 'Engineering Goods'], driverNote: 'Chakan-Ranjangaon auto belt' },
  { regionId: 'Ahmedabad', regionName: 'Ahmedabad', state: 'Gujarat', macroRegion: 'West India', longitude: 72.5714, latitude: 23.0225, demandTonnes: 148, confirmedTonnes: 0, opportunityCount: 11, cargoCategories: ['Textiles', 'Pharma', 'Chemicals'], driverNote: 'Sanand-Changodar industrial belt' },
  { regionId: 'Surat', regionName: 'Surat', state: 'Gujarat', macroRegion: 'West India', longitude: 72.8311, latitude: 21.1702, demandTonnes: 98, confirmedTonnes: 0, opportunityCount: 8, cargoCategories: ['Textiles', 'Polymers & Chemicals'], driverNote: 'Hazira port & textile cluster' },
  { regionId: 'Vadodara', regionName: 'Vadodara', state: 'Gujarat', macroRegion: 'West India', longitude: 73.1812, latitude: 22.3072, demandTonnes: 74, confirmedTonnes: 0, opportunityCount: 6, cargoCategories: ['Petrochemicals', 'Engineering'], driverNote: 'Petrochemical & industrial corridor' },
  { regionId: 'Rajkot', regionName: 'Rajkot', state: 'Gujarat', macroRegion: 'West India', longitude: 70.8022, latitude: 22.3039, demandTonnes: 58, confirmedTonnes: 0, opportunityCount: 5, cargoCategories: ['Auto Parts', 'Machinery'], driverNote: 'Saurashtra engineering cluster' },
  { regionId: 'Nashik', regionName: 'Nashik', state: 'Maharashtra', macroRegion: 'West India', longitude: 73.7898, latitude: 19.9975, demandTonnes: 52, confirmedTonnes: 0, opportunityCount: 4, cargoCategories: ['Agricultural Produce', 'Electricals'], driverNote: 'Agro-horticulture & MIDC hub' },
  { regionId: 'Mundra', regionName: 'Mundra', state: 'Gujarat', macroRegion: 'West India', longitude: 69.7213, latitude: 22.8395, demandTonnes: 118, confirmedTonnes: 0, opportunityCount: 9, cargoCategories: ['Port Containers', 'Bulk Commodities'], driverNote: 'Kutch deep-draft port corridor' },

  // South India
  { regionId: 'Hyderabad', regionName: 'Hyderabad', state: 'Telangana', macroRegion: 'South India', longitude: 78.4867, latitude: 17.3850, demandTonnes: 140, confirmedTonnes: 0, opportunityCount: 11, cargoCategories: ['Pharma', 'Consumer Goods', 'Industrial Supplies'], driverNote: 'Pilot hub + pharma/tech logistics' },
  { regionId: 'Bengaluru', regionName: 'Bengaluru', state: 'Karnataka', macroRegion: 'South India', longitude: 77.5946, latitude: 12.9716, demandTonnes: 164, confirmedTonnes: 0, opportunityCount: 13, cargoCategories: ['Electronics', 'E-commerce', 'Auto Parts'], driverNote: 'Southern distribution & manufacturing' },
  { regionId: 'Chennai', regionName: 'Chennai', state: 'Tamil Nadu', macroRegion: 'South India', longitude: 80.2707, latitude: 13.0827, demandTonnes: 152, confirmedTonnes: 0, opportunityCount: 12, cargoCategories: ['Port Containers', 'Automotive'], driverNote: 'Chennai-Ennore port & auto belt' },
  { regionId: 'Coimbatore', regionName: 'Coimbatore', state: 'Tamil Nadu', macroRegion: 'South India', longitude: 76.9558, latitude: 11.0168, demandTonnes: 78, confirmedTonnes: 0, opportunityCount: 6, cargoCategories: ['Textiles', 'Industrial Pumps'], driverNote: 'Western TN manufacturing cluster' },
  { regionId: 'Kochi', regionName: 'Kochi', state: 'Kerala', macroRegion: 'South India', longitude: 76.2673, latitude: 9.9312, demandTonnes: 64, confirmedTonnes: 0, opportunityCount: 5, cargoCategories: ['Port Containers', 'Spices & Seafood'], driverNote: 'Vallarpadam transshipment corridor' },
  { regionId: 'Visakhapatnam', regionName: 'Visakhapatnam', state: 'Andhra Pradesh', macroRegion: 'South India', longitude: 83.2185, latitude: 17.6868, demandTonnes: 92, confirmedTonnes: 0, opportunityCount: 7, cargoCategories: ['Port Cargo', 'Steel & Packaging'], driverNote: 'Pilot port & coastal industrial hub' },
  { regionId: 'Vijayawada', regionName: 'Vijayawada', state: 'Andhra Pradesh', macroRegion: 'South India', longitude: 80.6480, latitude: 16.5062, demandTonnes: 66, confirmedTonnes: 0, opportunityCount: 5, cargoCategories: ['Agricultural Produce', 'FMCG'], driverNote: 'Coastal AP highway junction' },
  { regionId: 'Tirupati', regionName: 'Tirupati', state: 'Andhra Pradesh', macroRegion: 'South India', longitude: 79.4192, latitude: 13.6288, demandTonnes: 42, confirmedTonnes: 0, opportunityCount: 3, cargoCategories: ['Electronics', 'Consumer Goods'], driverNote: 'Sri City industrial feeder' },
  { regionId: 'Kakinada', regionName: 'Kakinada', state: 'Andhra Pradesh', macroRegion: 'South India', longitude: 82.2475, latitude: 16.9891, demandTonnes: 54, confirmedTonnes: 0, opportunityCount: 4, cargoCategories: ['Fertilizers', 'Agricultural Produce'], driverNote: 'Kakinada deep-water port corridor' },
  { regionId: 'Mangaluru', regionName: 'Mangaluru', state: 'Karnataka', macroRegion: 'South India', longitude: 74.8560, latitude: 12.9141, demandTonnes: 48, confirmedTonnes: 0, opportunityCount: 4, cargoCategories: ['Petrochemicals', 'Coffee & Cashew'], driverNote: 'NMPT coastal corridor' },
  { regionId: 'Hosur', regionName: 'Hosur', state: 'Tamil Nadu', macroRegion: 'South India', longitude: 77.8253, latitude: 12.7409, demandTonnes: 62, confirmedTonnes: 0, opportunityCount: 5, cargoCategories: ['Automotive', 'EV Components'], driverNote: 'Two-wheeler & EV manufacturing' },

  // Central India
  { regionId: 'Nagpur', regionName: 'Nagpur', state: 'Maharashtra', macroRegion: 'Central India', longitude: 79.0882, latitude: 21.1458, demandTonnes: 108, confirmedTonnes: 0, opportunityCount: 9, cargoCategories: ['MIHAN Cargo', 'Agricultural Produce'], driverNote: 'Central India zero-mile crossroad' },
  { regionId: 'Indore', regionName: 'Indore', state: 'Madhya Pradesh', macroRegion: 'Central India', longitude: 75.8577, latitude: 22.7196, demandTonnes: 86, confirmedTonnes: 0, opportunityCount: 7, cargoCategories: ['Pharma', 'Soybean & Agro'], driverNote: 'Pithampur industrial corridor' },
  { regionId: 'Bhopal', regionName: 'Bhopal', state: 'Madhya Pradesh', macroRegion: 'Central India', longitude: 77.4126, latitude: 23.2599, demandTonnes: 54, confirmedTonnes: 0, opportunityCount: 4, cargoCategories: ['Electrical Equipment', 'FMCG'], driverNote: 'Mandideep industrial estate' },
  { regionId: 'Raipur', regionName: 'Raipur', state: 'Chhattisgarh', macroRegion: 'Central India', longitude: 81.6296, latitude: 21.2514, demandTonnes: 88, confirmedTonnes: 0, opportunityCount: 7, cargoCategories: ['Steel & Alloys', 'Rice & Agro'], driverNote: 'Urla-Siltara steel belt' },
  { regionId: 'Jabalpur', regionName: 'Jabalpur', state: 'Madhya Pradesh', macroRegion: 'Central India', longitude: 79.9864, latitude: 23.1815, demandTonnes: 40, confirmedTonnes: 0, opportunityCount: 3, cargoCategories: ['Building Materials', 'Agro'], driverNote: 'Mahakoshal regional feeder' },

  // East India
  { regionId: 'Kolkata', regionName: 'Kolkata', state: 'West Bengal', macroRegion: 'East India', longitude: 88.3639, latitude: 22.5726, demandTonnes: 146, confirmedTonnes: 0, opportunityCount: 11, cargoCategories: ['Port Cargo', 'FMCG', 'Jute & Tea'], driverNote: 'Eastern distribution & Haldia gateway' },
  { regionId: 'Bhubaneswar', regionName: 'Bhubaneswar', state: 'Odisha', macroRegion: 'East India', longitude: 85.8245, latitude: 20.2961, demandTonnes: 64, confirmedTonnes: 0, opportunityCount: 5, cargoCategories: ['Consumer Goods', 'Industrial Supplies'], driverNote: 'Coastal Odisha NH16 corridor' },
  { regionId: 'Durgapur', regionName: 'Durgapur', state: 'West Bengal', macroRegion: 'East India', longitude: 87.3119, latitude: 23.5204, demandTonnes: 58, confirmedTonnes: 0, opportunityCount: 5, cargoCategories: ['Steel & Heavy Engineering'], driverNote: 'Asansol-Durgapur industrial belt' },
  { regionId: 'Ranchi', regionName: 'Ranchi', state: 'Jharkhand', macroRegion: 'East India', longitude: 85.3096, latitude: 23.3441, demandTonnes: 52, confirmedTonnes: 0, opportunityCount: 4, cargoCategories: ['Mining Equipment', 'FMCG'], driverNote: 'Chota Nagpur distribution hub' },
  { regionId: 'Jamshedpur', regionName: 'Jamshedpur', state: 'Jharkhand', macroRegion: 'East India', longitude: 86.2029, latitude: 22.8046, demandTonnes: 92, confirmedTonnes: 0, opportunityCount: 7, cargoCategories: ['Steel & Metals', 'Auto Components'], driverNote: 'Adityapur steel & auto cluster' },
  { regionId: 'Patna', regionName: 'Patna', state: 'Bihar', macroRegion: 'East India', longitude: 85.1376, latitude: 25.5941, demandTonnes: 66, confirmedTonnes: 0, opportunityCount: 5, cargoCategories: ['Agricultural Produce', 'FMCG'], driverNote: 'Gangetic valley distribution hub' },
  { regionId: 'Paradip', regionName: 'Paradip', state: 'Odisha', macroRegion: 'East India', longitude: 86.6095, latitude: 20.3166, demandTonnes: 74, confirmedTonnes: 0, opportunityCount: 6, cargoCategories: ['Port Bulk & Containers', 'Fertilizers'], driverNote: 'Paradip major port corridor' },

  // Northeast India
  { regionId: 'Guwahati', regionName: 'Guwahati', state: 'Assam', macroRegion: 'Northeast India', longitude: 91.7362, latitude: 26.1445, demandTonnes: 78, confirmedTonnes: 0, opportunityCount: 6, cargoCategories: ['FMCG', 'Tea & Agro', 'Pharma'], driverNote: 'Northeast logistics gateway' },
  { regionId: 'Silchar', regionName: 'Silchar', state: 'Assam', macroRegion: 'Northeast India', longitude: 92.7789, latitude: 24.8333, demandTonnes: 28, confirmedTonnes: 0, opportunityCount: 2, cargoCategories: ['Tea', 'Consumer Supplies'], driverNote: 'Barak Valley distribution feeder' },
  { regionId: 'Agartala', regionName: 'Agartala', state: 'Tripura', macroRegion: 'Northeast India', longitude: 91.2868, latitude: 23.8315, demandTonnes: 24, confirmedTonnes: 0, opportunityCount: 2, cargoCategories: ['Rubber & Agro', 'FMCG'], driverNote: 'Tripura border trade corridor' },
  { regionId: 'Dibrugarh', regionName: 'Dibrugarh', state: 'Assam', macroRegion: 'Northeast India', longitude: 94.9120, latitude: 27.4728, demandTonnes: 30, confirmedTonnes: 0, opportunityCount: 2, cargoCategories: ['Tea', 'Oilfield Supplies'], driverNote: 'Upper Assam industrial corridor' },
];

export function buildNationwideSimulationSummaries(): VerifiedRegionDemandSummary[] {
  return NATIONWIDE_SIMULATED_HUBS.map((hub) => ({
    regionId: hub.regionId,
    regionName: hub.regionName,
    state: hub.state,
    longitude: hub.longitude,
    latitude: hub.latitude,
    confirmedTonnes: hub.confirmedTonnes,
    availableQuotedTonnes: hub.demandTonnes,
    eligibleActiveTonnes: hub.demandTonnes,
    unconfirmedTonnes: 0,
    eligibleOpportunityCount: hub.opportunityCount,
    unconfirmedOpportunityCount: 0,
    cargoCategories: hub.cargoCategories,
    observationPeriod: '2026-12-22 (Modelled)',
    sourceName: SIMULATION_SOURCE_NAME,
    lastUpdatedIso: SIMULATION_UPDATED_ISO,
    verificationStatus: `Simulated demand · ${hub.driverNote}`,
  }));
}

export function buildNationwideMacroSummaries(): VerifiedRegionDemandSummary[] {
  const byMacro = new Map<string, NationwideHubSeed[]>();
  for (const hub of NATIONWIDE_SIMULATED_HUBS) {
    const list = byMacro.get(hub.macroRegion) ?? [];
    list.push(hub);
    byMacro.set(hub.macroRegion, list);
  }

  const out: VerifiedRegionDemandSummary[] = [];
  for (const [macroName, hubs] of byMacro.entries()) {
    let totalTonnes = 0;
    let totalOpps = 0;
    let sumLng = 0;
    let sumLat = 0;
    const cats = new Set<string>();
    for (const h of hubs) {
      totalTonnes += h.demandTonnes;
      totalOpps += h.opportunityCount;
      sumLng += h.longitude;
      sumLat += h.latitude;
      for (const c of h.cargoCategories) cats.add(c);
    }
    out.push({
      regionId: macroName,
      regionName: macroName,
      state: `${hubs.length} hubs aggregated`,
      longitude: Math.round((sumLng / hubs.length) * 10000) / 10000,
      latitude: Math.round((sumLat / hubs.length) * 10000) / 10000,
      confirmedTonnes: 0,
      availableQuotedTonnes: totalTonnes,
      eligibleActiveTonnes: totalTonnes,
      unconfirmedTonnes: 0,
      eligibleOpportunityCount: totalOpps,
      unconfirmedOpportunityCount: 0,
      cargoCategories: Array.from(cats).slice(0, 4),
      observationPeriod: '2026-12-22 (Modelled)',
      sourceName: SIMULATION_SOURCE_NAME,
      lastUpdatedIso: SIMULATION_UPDATED_ISO,
      verificationStatus: `National aggregation (${hubs.length} hubs)`,
    });
  }
  return out;
}

/**
 * Emits zoom-tagged GeoJSON features:
 * - `level: 'macro'` (zoom < 5.6) -> 6 macro-regional totals
 * - `level: 'city'` (zoom >= 5.6) -> 42 city-level demand circles
 */
export function nationwideDemandToGeoJson(): DemandFeatureCollection {
  const macros = buildNationwideMacroSummaries();
  const cities = buildNationwideSimulationSummaries();

  const features: DemandFeatureCollection['features'] = [];

  for (const m of macros) {
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [m.longitude, m.latitude] },
      properties: {
        region: m.regionName,
        confirmedCargoKg: 0,
        forecastDemandKg: m.eligibleActiveTonnes * 1000,
        eligibleActiveTonnes: m.eligibleActiveTonnes,
        availableQuotedTonnes: m.availableQuotedTonnes,
        eligibleOpportunityCount: m.eligibleOpportunityCount,
        zoomLevel: 'macro',
        isSynthetic: true,
      },
    });
  }

  for (const c of cities) {
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [c.longitude, c.latitude] },
      properties: {
        region: c.regionName,
        confirmedCargoKg: 0,
        forecastDemandKg: c.eligibleActiveTonnes * 1000,
        eligibleActiveTonnes: c.eligibleActiveTonnes,
        availableQuotedTonnes: c.availableQuotedTonnes,
        eligibleOpportunityCount: c.eligibleOpportunityCount,
        zoomLevel: 'city',
        isSynthetic: true,
      },
    });
  }

  return { type: 'FeatureCollection', features };
}
