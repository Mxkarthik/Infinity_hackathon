import { envConfig } from '@/config';
import { assessReturnLoadMatchRate } from '@/features/round-trip-analysis/utils/roundTripMath';
import { MOCK_RETURN_FREIGHT_OPPORTUNITIES } from '@/services/mocks/returnLoad.mock';
import type { DataSourceMode } from '@/types';
import type {
  ReturnFreightOpportunity,
  ReturnLoadAssessmentResult,
} from '@/types/returnJourney.types';
import { apiRequest, normalizeApiError } from './client';

/** Provisional backend endpoints (pending backend team confirmation) */
export const RETURN_OPPORTUNITIES_ENDPOINT = '/return-load/opportunities';
export const RETURN_ASSESS_ENDPOINT = '/return-load/assess';
export const ROUND_TRIP_EVALUATE_ENDPOINT = '/round-trip/evaluate';

export async function fetchReturnFreightOpportunities(
  mode: DataSourceMode = envConfig.dataMode,
  signal?: AbortSignal,
): Promise<ReturnFreightOpportunity[]> {
  if (mode === 'api') {
    const res = await apiRequest<ReturnFreightOpportunity[]>(
      RETURN_OPPORTUNITIES_ENDPOINT,
      { signal },
    );
    if (!Array.isArray(res.data)) {
      throw {
        code: 'INVALID_PAYLOAD',
        message: 'Return-load opportunities API did not return an array.',
      };
    }
    return res.data;
  }

  return Promise.resolve(
    MOCK_RETURN_FREIGHT_OPPORTUNITIES.map((item) => ({
      ...item,
      originCoordinates: { ...item.originCoordinates },
      destinationCoordinates: { ...item.destinationCoordinates },
    })),
  );
}

function isValidReturnAssessment(payload: unknown): payload is ReturnLoadAssessmentResult {
  if (typeof payload !== 'object' || payload === null) {
    return false;
  }
  const p = payload as Partial<ReturnLoadAssessmentResult>;
  if (p.status !== 'assessed' && p.status !== 'insufficient_historical_data') {
    return false;
  }
  if (
    p.matchRateProbability !== null &&
    (typeof p.matchRateProbability !== 'number' ||
      !Number.isFinite(p.matchRateProbability) ||
      p.matchRateProbability < 0 ||
      p.matchRateProbability > 1)
  ) {
    return false;
  }
  return typeof p.disclaimer === 'string';
}

export async function assessReturnLoad(params: {
  origin: string;
  destination: string;
  returnFreightId: string | null;
  whatIfOverride: number | null;
  mode?: DataSourceMode;
  signal?: AbortSignal;
}): Promise<ReturnLoadAssessmentResult> {
  const mode = params.mode ?? envConfig.dataMode;

  if (mode === 'api') {
    const url = `${envConfig.apiBaseUrl.replace(/\/$/, '')}${RETURN_ASSESS_ENDPOINT}`;
    try {
      const response = await fetch(url, {
        method: 'POST',
        signal: params.signal,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          origin: params.origin,
          destination: params.destination,
          returnFreightId: params.returnFreightId,
        }),
      });
      if (!response.ok) {
        throw {
          code: `HTTP_${response.status}`,
          message: `Return-load assess API returned HTTP ${response.status}`,
          status: response.status,
        };
      }
      const data: unknown = await response.json();
      if (!isValidReturnAssessment(data)) {
        throw {
          code: 'INVALID_RESPONSE',
          message: 'Return-load assess API returned an invalid assessment payload.',
        };
      }
      return data;
    } catch (error) {
      throw normalizeApiError(error);
    }
  }

  return Promise.resolve(
    assessReturnLoadMatchRate(
      params.origin,
      params.destination,
      params.returnFreightId,
      params.whatIfOverride,
    ),
  );
}
