import type { PlanningRequest } from '@/features/fleet-allocation/types/planning.types';
import type { StrategyRevision } from '@/types/strategy.types';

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
    res = await fetch(path, {...options, redirect:'error', credentials:'same-origin', signal:AbortSignal.timeout(path.includes('/voice/') ? 95000 : 35000)});
  } catch {
    throw new StrategyTransportError('Connection failed. Check the local Vite and backend servers, then retry.',0);
  }
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const providerFailure = typeof payload?.code === 'string' && /^(TOMTOM_|NO_ROUTES|ROUTING_BUSY)/.test(payload.code);
    const message = providerFailure ? 'TomTom route unavailable. Check network access and provider configuration, then retry.' : res.status === 502 || res.status === 503 ?
      'Backend unavailable or at capacity. Check the server on port 4000 and retry.' :
      res.status === 401 || res.status === 403 ? 'Access denied. Check the local session and server configuration.' :
      res.status === 400 ? 'Invalid planning request. Check the shipment, dates and costs.' :
      'Local request failed. Review the inputs and retry.';
    const detail = typeof payload?.code === 'string' && /^[A-Z_]+$/.test(payload.code) ? ` (${payload.code})` : '';
    throw new StrategyTransportError(message+detail,res.status);
  }
  return payload;
}

let sessionRequest: Promise<{csrf:string}> | undefined;
export async function localRequest(path: string, body?: unknown, key?: string) {
  // Concurrent route and simulation requests share the same session handshake.
  sessionRequest ??= send('/api/demo/session',{method:'POST',headers:{'X-VQ-Session':'local'}}).finally(()=>{sessionRequest=undefined;});
  const session = await sessionRequest;
  if (typeof session?.csrf !== 'string') throw new StrategyTransportError('Invalid demo session.',403);
  const headers: Record<string,string> = {'X-VQ-CSRF':session.csrf};
  if (body !== undefined && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
  if (key) headers['Idempotency-Key'] = key;
  return send(path, { method: body === undefined ? 'GET' : 'POST', headers, body: body instanceof FormData ? body : JSON.stringify(body) });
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
