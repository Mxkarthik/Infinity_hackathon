import { envConfig } from '@/config';
import type { PlanningRequest } from '@/features/fleet-allocation/types/planning.types';
import { normalizeApiError } from './client';

/**
 * Proposed backend optimization endpoint (pending confirmation by backend team).
 * Not invoked during Phase 03 — prepared strictly as the Phase 04 service boundary.
 */
export const OPTIMIZATION_EVALUATE_ENDPOINT = '/optimization/evaluate';

export function getOptimizationEndpointUrl(): string {
  return `${envConfig.apiBaseUrl.replace(/\/$/, '')}${OPTIMIZATION_EVALUATE_ENDPOINT}`;
}

export async function submitPlanningRequest(
  request: PlanningRequest,
  signal?: AbortSignal,
): Promise<unknown> {
  const url = getOptimizationEndpointUrl();
  try {
    const response = await fetch(url, {
      method: 'POST',
      signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      throw {
        code: `HTTP_${response.status}`,
        message: `Optimization endpoint returned HTTP ${response.status}`,
        status: response.status,
      };
    }

    return await response.json();
  } catch (error) {
    throw normalizeApiError(error);
  }
}
