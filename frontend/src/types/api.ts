export interface ApiError {
  code: string;
  message: string;
  status?: number;
  details?: unknown;
}

export interface ApiResponse<T> {
  data: T;
  meta?: {
    requestId?: string;
    timestamp: string;
    source: 'mock' | 'api';
  };
}

export interface ServiceState<T> {
  data: T | null;
  status: 'idle' | 'loading' | 'success' | 'error';
  error: ApiError | null;
}
