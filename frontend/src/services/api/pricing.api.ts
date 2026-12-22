import type { LineString, MultiLineString } from 'geojson';
import { envConfig } from '@/config';
import type { GeoCoordinates } from '@/types';

export type VehicleClassId = '10t_closed' | '16t_closed' | '20t_multi_axle';

export type PricingSourceClassification =
  | 'verified_carrier_quote'
  | 'published_market_benchmark'
  | 'calculated_market_estimate'
  | 'pricing_unavailable';

export interface MarketPricingBreakdown {
  fuelCostInr: number;
  tollCostInr: number;
  driverOperatingInr: number;
  maintenanceInr: number;
  repositioningInr: number;
  carrierMarginInr: number;
  dieselPriceInrPerL: number;
  dieselSource: string;
  tollPerKmInr: number;
}

export interface MarketPricingLegSummary {
  operatingCostInr: number;
  marketPricePreGstInr: number;
  gstInr: number;
  totalMarketPriceInr: number;
  pricePerKmInr: number;
}

export interface MarketPricingEstimate {
  origin: string;
  destination: string;
  distanceKm: number;
  durationMinutes: number;
  vehicleClass: {
    id: VehicleClassId;
    label: string;
    payloadTonnes: number;
    axleClass: string;
    mileageKmPerLitre: number;
  };
  capacityExceeded: boolean;
  gstMode: string;
  gstRate: number;
  sourceClassification: PricingSourceClassification;
  pricingSourceLabel: string;
  publishedBenchmark: {
    corridor: string;
    payloadTonnes: number;
    roundTripRangeInr: [number, number];
    source: string;
    updatedAt: string;
  } | null;
  oneWay: MarketPricingLegSummary;
  roundTrip: MarketPricingLegSummary;
  costBreakdownOneWay: MarketPricingBreakdown;
  benchmarkUpdatedAt: string;
  calculatedAt: string;
  isCached: boolean;
}

export interface MarketPricingRoute {
  distanceKm: number;
  durationMinutes: number;
  geometry: LineString | MultiLineString;
  providerUrl: string;
  fromCache: boolean;
}

export type MarketPricingFetchResult =
  | {
      status: 'ready';
      route: MarketPricingRoute;
      pricing: MarketPricingEstimate;
    }
  | {
      status: 'unavailable';
      code: string;
      message: string;
      sourceClassification: 'pricing_unavailable';
    };

export const VEHICLE_CLASS_OPTIONS: ReadonlyArray<{
  id: VehicleClassId;
  label: string;
  payloadTonnes: number;
}> = [
  { id: '10t_closed', label: '10t Closed Container', payloadTonnes: 10 },
  { id: '16t_closed', label: '16t Closed Container', payloadTonnes: 16 },
  { id: '20t_multi_axle', label: '20t Multi-Axle Truck', payloadTonnes: 20 },
];

export function inferVehicleClassFromLabel(label?: string): VehicleClassId {
  const lower = (label ?? '').toLowerCase();
  if (lower.includes('20t') || lower.includes('taurus') || lower.includes('multi')) {
    return '20t_multi_axle';
  }
  if (lower.includes('10t')) {
    return '10t_closed';
  }
  return '16t_closed';
}

export async function fetchMarketPricingEstimate(
  params: {
    origin: string;
    destination: string;
    originCoords?: GeoCoordinates;
    destinationCoords?: GeoCoordinates;
    vehicleClassId?: VehicleClassId;
    cargoWeightKg?: number;
    gstMode?: 'rcm_5' | 'fcm_12';
  },
  signal?: AbortSignal,
): Promise<MarketPricingFetchResult> {
  const baseUrl = envConfig.voiceApiUrl.replace(/\/$/, '');
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), 12_000);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);

  try {
    const res = await fetch(`${baseUrl}/api/pricing/estimate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(params),
      signal: controller.signal,
    });

    const payload = (await res.json()) as {
      status?: string;
      code?: string;
      message?: string;
      route?: MarketPricingRoute;
      pricing?: MarketPricingEstimate;
    };

    if (!res.ok || payload.status !== 'ok' || !payload.route || !payload.pricing) {
      return {
        status: 'unavailable',
        code: payload.code ?? `HTTP_${res.status}`,
        message:
          payload.message ??
          'Unable to retrieve road routing and market pricing benchmark.',
        sourceClassification: 'pricing_unavailable',
      };
    }

    return {
      status: 'ready',
      route: payload.route,
      pricing: payload.pricing,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        status: 'unavailable',
        code: 'REQUEST_ABORTED',
        message: 'Market pricing request timed out or was cancelled.',
        sourceClassification: 'pricing_unavailable',
      };
    }
    return {
      status: 'unavailable',
      code: 'BACKEND_UNREACHABLE',
      message: 'Market pricing service is currently unreachable.',
      sourceClassification: 'pricing_unavailable',
    };
  } finally {
    globalThis.clearTimeout(timeout);
    signal?.removeEventListener('abort', onAbort);
  }
}
