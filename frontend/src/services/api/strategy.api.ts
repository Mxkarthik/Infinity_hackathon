import type { PlanningRequest } from '@/features/fleet-allocation/types/planning.types';
import type { StrategyRevision } from '@/types/strategy.types';
import { envConfig } from '@/config';
import { useAuthStore } from '@/stores/auth.store';

export interface StrategyOperation {
  request: PlanningRequest;
  key: string;
}

export function newStrategyOperation(request: PlanningRequest): StrategyOperation {
  return {request: structuredClone(request), key: crypto.randomUUID()};
}

export class StrategyTransportError extends Error {
  constructor(message: string, readonlyStatus: number, challenge?: string, code?: string) {
    super(message);
    this.status = readonlyStatus;
    this.challenge = challenge;
    this.code = code;
  }
  readonly status: number;
  readonly challenge?: string;
  readonly code?: string;
}

async function send(path: string, options: RequestInit) {
  let res: Response;
  try {
    const timeout = AbortSignal.timeout(
      path.includes('/voice/') || path.startsWith('/api/demo-proxy') ? 55_000 : 35_000,
    );
    res = await fetch(path, {
      ...options,
      redirect: 'error',
      signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
    });
  } catch {
    throw new StrategyTransportError('Connection failed. Check the backend connection and retry.', 0);
  }
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const code = typeof payload?.code === 'string' ? payload.code : undefined;
    const providerFailure = code !== undefined && /^(TOMTOM_|NO_ROUTES|ROUTING_BUSY)/.test(code);
    const message = code === 'DEMO_SESSION_REQUIRED' ?
      'Your demo session expired. Sign in again to continue.' :
      code === 'CSRF_DENIED' ? 'Session verification failed. Sign in again and retry.' :
      code === 'BACKEND_PROXY_AUTH_REJECTED' || code === 'DEMO_ACCESS_REQUIRED' ?
      'The backend rejected the hosted proxy credential. Match STRATEGY_PROXY_TOKEN in Vercel and Render.' :
      code === 'BACKEND_PROXY_NOT_CONFIGURED' || code === 'PROXY_AUTH_NOT_CONFIGURED' ?
      'The hosted proxy is not configured. Check BACKEND_URL and STRATEGY_PROXY_TOKEN in Vercel and Render.' :
      code === 'ORIGIN_DENIED' ? 'The backend rejected this site origin. Check its CORS allowlist.' :
      providerFailure ? 'TomTom route unavailable. Check provider configuration and retry.' : res.status === 502 || res.status === 503 ?
      'Backend or secure demo proxy is unavailable. Retry shortly.' :
      res.status === 401 || res.status === 403 ? 'Demo session expired or access was denied. Sign in again.' :
      res.status === 400 ? 'Invalid planning request. Check the shipment, dates and costs.' :
      'Request failed. Review the inputs and retry.';
    const detail = code && /^[A-Z_]+$/.test(code) ? ` (${code})` : '';
    throw new StrategyTransportError(message+detail,res.status,undefined,code);
  }
  return payload;
}

let sessionRequest: Promise<{csrf:string}> | undefined;
export async function localRequest(path: string, body?: unknown, key?: string, signal?: AbortSignal) {
  const method = body === undefined ? 'GET' : 'POST';

  if (import.meta.env.DEV) {
    sessionRequest ??= send('/api/demo/session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'X-VQ-Session': 'local' },
      signal,
    }).finally(() => { sessionRequest = undefined; });
    const session = await sessionRequest;
    if (typeof session?.csrf !== 'string') throw new StrategyTransportError('Invalid local demo session.', 403);
    const headers: Record<string, string> = { 'X-VQ-CSRF': session.csrf };
    if (body !== undefined && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
    if (key) headers['Idempotency-Key'] = key;
    return send(path, {
      method,
      credentials: 'same-origin',
      headers,
      body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  }

  if (path === '/api/demo/allocation') {
    throw new StrategyTransportError('The local synthetic replay is unavailable on the hosted site.', 404);
  }

  const protectedPath =
    path.startsWith('/api/v1/strategies/') ||
    path === '/api/v1/strategies' ||
    path.startsWith('/api/v1/demand/') ||
    path.startsWith('/api/voice/') ||
    path === '/api/v1/optimization/routes/live' ||
    path === '/api/v1/optimization/routes/traffic';
  if (!protectedPath) {
    return send(`${envConfig.backendUrl}${path}`, {
      method,
      credentials: 'omit',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  if (body instanceof FormData && path !== '/api/voice/stt') {
    throw new StrategyTransportError('Only voice transcription accepts multipart uploads.', 415);
  }

  const authState = useAuthStore.getState();
  let { csrfToken, isAuthenticated } = authState;
  const { restoreSession } = authState;
  if (!isAuthenticated || !csrfToken) {
    await restoreSession();
    ({ csrfToken, isAuthenticated } = useAuthStore.getState());
  }
  if (!isAuthenticated && useAuthStore.getState().demoLoginEnabled) {
    await useAuthStore.getState().loginDemoInstant();
    ({ csrfToken, isAuthenticated } = useAuthStore.getState());
  }
  if (!isAuthenticated || !csrfToken) {
    throw new StrategyTransportError('Sign in to the hosted demo before using strategy and live routing.', 401);
  }

  const headers: Record<string, string> = { 'X-CSRF-Token': csrfToken };
  if (body !== undefined && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
  if (key) headers['Idempotency-Key'] = key;
  const proxyUrl = `/api/demo-proxy?path=${encodeURIComponent(path)}`;
  const options: RequestInit = {
    method,
    credentials: 'same-origin',
    headers,
    body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
    signal,
  };
  try {
    return await send(proxyUrl, options);
  } catch (error) {
    const auth = useAuthStore.getState();
    if (!(error instanceof StrategyTransportError) ||
        error.code !== 'DEMO_SESSION_REQUIRED' || !auth.demoLoginEnabled) {
      throw error;
    }
    await auth.loginDemoInstant();
    const renewedSession = useAuthStore.getState();
    if (!renewedSession.isAuthenticated || !renewedSession.csrfToken) {
      throw new StrategyTransportError('Demo sign-in did not restore a valid session.', 401);
    }
    headers['X-CSRF-Token'] = renewedSession.csrfToken;
    return send(proxyUrl, options);
  }
}

async function requestRevision(id: string | null, operation?: StrategyOperation): Promise<StrategyRevision> {
  const row = await localRequest('/api/v1/strategies'+(id ? '/'+encodeURIComponent(id) : ''),
    operation?.request, operation?.key);
  if (!row?.strategyId || typeof row.strategyId !== 'string' || (id && row.strategyId !== id) ||
      !Number.isSafeInteger(row.revision) || row.revision < 1 || !row.result?.simulationId ||
      !row.provenance || !row.request?.requestId || row.result.requestId !== row.request.requestId ||
      (operation && (row.revision !== 1 || row.request.requestId !== operation.request.requestId)) ||
      !['success','insufficient_data','no_feasible_plan'].includes(row.status) || row.status !== row.result.status ||
      (row.status === 'success' ? !row.result.recommendedStrategy : row.result.recommendedStrategy !== null)) {
    throw new StrategyTransportError('Invalid strategy response. Check the backend version.',502);
  }
  return row;
}

export const createStrategy = (operation: StrategyOperation) => requestRevision(null,operation);
export const getStrategy = (id: string) => requestRevision(id);

export async function getRevisions(id: string): Promise<StrategyRevision[]> {
  const {revisions} = await localRequest('/api/v1/strategies/'+encodeURIComponent(id)+'/revisions');
  if (!Array.isArray(revisions) || !revisions.length ||
      revisions.some((row,i)=>row.strategyId !== id || row.revision !== i+1 || !row.result)) {
    throw new Error('Invalid revision history.');
  }
  return revisions;
}
