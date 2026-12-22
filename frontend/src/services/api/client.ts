import { envConfig } from '@/config';
import type { ApiError, ApiResponse } from '@/types';

export interface RequestOptions {
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

/**
 * Normalizes network and HTTP errors into a predictable ApiError shape.
 */
export function normalizeApiError(error: unknown, fallbackStatus?: number): ApiError {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    'message' in error &&
    typeof error.code === 'string' &&
    typeof error.message === 'string'
  ) {
    return error as ApiError;
  }

  if (error instanceof Error) {
    return {
      code: 'REQUEST_FAILED',
      message: error.message,
      status: fallbackStatus,
    };
  }

  return {
    code: 'UNKNOWN_ERROR',
    message: 'An unexpected communication error occurred.',
    status: fallbackStatus,
  };
}

/**
 * Lightweight HTTP transport scaffold for Phase 02+ backend endpoints.
 * Reads base URL exclusively from runtime environment configuration.
 */
export async function apiRequest<T>(
  endpoint: string,
  options: RequestOptions = {},
): Promise<ApiResponse<T>> {
  const normalizedPath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = `${envConfig.apiBaseUrl.replace(/\/$/, '')}${normalizedPath}`;

  try {
    const response = await fetch(url, {
      method: 'GET',
      signal: options.signal,
      headers: {
        Accept: 'application/json',
        ...options.headers,
      },
    });

    if (!response.ok) {
      throw {
        code: `HTTP_${response.status}`,
        message: `Request failed with status ${response.status}`,
        status: response.status,
      } satisfies ApiError;
    }

    const payload = (await response.json()) as T;
    return {
      data: payload,
      meta: {
        timestamp: new Date().toISOString(),
        source: 'api',
      },
    };
  } catch (error) {
    throw normalizeApiError(error);
  }
}
