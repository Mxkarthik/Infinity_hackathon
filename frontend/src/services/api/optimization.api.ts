import { envConfig } from '@/config';
import type { PlanningRequest } from '@/features/fleet-allocation/types/planning.types';
import { evaluateSimulationMock } from '@/services/mocks/optimization.mock';
import type { DataSourceMode } from '@/types';
import type { SimulationResponse } from '@/types/optimization.types';
import { normalizeApiError } from './client';

/** Provisional backend endpoints (pending confirmation by backend team) */
export const OPTIMIZATION_EVALUATE_PATH = '/optimization/evaluate';
export const OPTIMIZATION_REEVALUATE_PATH = '/optimization/reevaluate';

function isValidSimulationResponse(payload: unknown): payload is SimulationResponse {
  if (typeof payload !== 'object' || payload === null) {
    return false;
  }
  const candidate = payload as Partial<SimulationResponse>;
  return (
    typeof candidate.simulationId === 'string' &&
    typeof candidate.requestId === 'string' &&
    (candidate.status === 'success' ||
      candidate.status === 'no_feasible_plan' ||
      candidate.status === 'insufficient_data') &&
    Array.isArray(candidate.alternatives) &&
    Array.isArray(candidate.rejectedCandidates) &&
    Array.isArray(candidate.constraintResults)
  );
}

/**
 * Interchangeable simulation evaluator supporting mock and live API modes.
 * - Mock mode executes the centralized deterministic evaluator.
 * - API mode posts to /optimization/evaluate or /optimization/reevaluate.
 * - NEVER silently falls back to mock data if a live API request fails.
 */
export async function evaluateOptimization(
  request: PlanningRequest,
  options: {
    mode?: DataSourceMode;
    isReevaluation?: boolean;
    signal?: AbortSignal;
  } = {},
): Promise<SimulationResponse> {
  const mode = options.mode ?? request.dataMode ?? envConfig.dataMode;

  if (mode === 'api') {
    const endpoint = options.isReevaluation
      ? OPTIMIZATION_REEVALUATE_PATH
      : OPTIMIZATION_EVALUATE_PATH;
    const url = `${envConfig.apiBaseUrl.replace(/\/$/, '')}${endpoint}`;

    try {
      const response = await fetch(url, {
        method: 'POST',
        signal: options.signal,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(request),
      });

      if (!response.ok) {
        throw {
          code: `HTTP_${response.status}`,
          message: `Optimization API returned HTTP ${response.status}`,
          status: response.status,
        };
      }

      const payload: unknown = await response.json();
      if (!isValidSimulationResponse(payload)) {
        throw {
          code: 'INVALID_RESPONSE',
          message:
            'Optimization API returned an invalid SimulationResponse payload.',
        };
      }
      return payload;
    } catch (error) {
      throw normalizeApiError(error);
    }
  }

  return Promise.resolve(evaluateSimulationMock(request));
}
