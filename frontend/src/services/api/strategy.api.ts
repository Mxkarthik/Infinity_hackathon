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
  constructor(message: string, readonlyStatus: number, challenge?: string) {
    super(message);
    this.status = readonlyStatus;
    this.challenge = challenge;
  }
  readonly status: number;
  readonly challenge?: string;
}

async function send(path: string, options: RequestInit) {
  let res: Response;
  try {
    res = await fetch(path, {
      ...options,
      redirect: 'error',
      signal: AbortSignal.timeout(
        path.includes('/voice/') || path.startsWith('/api/demo-proxy') ? 55_000 : 35_000,
      ),
    });
  } catch {
    throw new StrategyTransportError('Connection failed. Check the backend connection and retry.', 0);
  }
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const providerFailure = typeof payload?.code === 'string' && /^(TOMTOM_|NO_ROUTES|ROUTING_BUSY)/.test(payload.code);
    const message = providerFailure ? 'TomTom route unavailable. Check provider configuration and retry.' : res.status === 502 || res.status === 503 ?
      'Backend or secure demo proxy is unavailable. Retry shortly.' :
      res.status === 401 || res.status === 403 ? 'Demo session expired or access was denied. Sign in again.' :
      res.status === 400 ? 'Invalid planning request. Check the shipment, dates and costs.' :
      'Request failed. Review the inputs and retry.';
    const detail = typeof payload?.code === 'string' && /^[A-Z_]+$/.test(payload.code) ? ` (${payload.code})` : '';
    throw new StrategyTransportError(message+detail,res.status);
  }
  return payload;
}

let sessionRequest: Promise<{csrf:string}> | undefined;
export async function localRequest(path: string, body?: unknown, key?: string) {
  const method = body === undefined ? 'GET' : 'POST';

  if (import.meta.env.DEV) {
    sessionRequest ??= send('/api/demo/session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'X-VQ-Session': 'local' },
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
    });
  }

  if (path === '/api/demo/allocation') {
    throw new StrategyTransportError('The local synthetic replay is unavailable on the hosted site.', 404);
  }

  const protectedPath =
    path.startsWith('/api/v1/strategies/') ||
    path === '/api/v1/strategies' ||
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

  if (body instanceof FormData) {
    throw new StrategyTransportError('Hosted strategy voice requests must use text after direct STT.', 413);
  }

  const authState = useAuthStore.getState();
  let { csrfToken, isAuthenticated } = authState;
  const { restoreSession } = authState;
  if (!isAuthenticated || !csrfToken) {
    await restoreSession();
    ({ csrfToken, isAuthenticated } = useAuthStore.getState());
  }
  if (!isAuthenticated || !csrfToken) {
    throw new StrategyTransportError('Sign in to the hosted demo before using strategy and live routing.', 401);
  }

  const headers: Record<string, string> = { 'X-CSRF-Token': csrfToken };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (key) headers['Idempotency-Key'] = key;
  const proxyUrl = `/api/demo-proxy?path=${encodeURIComponent(path)}`;
  return send(proxyUrl, {
    method,
    credentials: 'same-origin',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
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
