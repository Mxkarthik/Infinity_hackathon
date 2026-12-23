import { csrfMatches, readDemoSession } from './demoAuth.mjs';

const STRATEGY_ID = '[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}';

function jsonResponse(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function isSameOrigin(request, allowMissingOrigin = false) {
  const origin = request.headers.get('origin');
  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') return false;
  if (!origin) return allowMissingOrigin && request.method === 'GET';
  try {
    return Boolean(origin) && new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function isAllowedBackendRequest(method, path) {
  if (!path.startsWith('/api/') || path.includes('?') || path.includes('#') || path.includes('\\')) {
    return false;
  }
  const id = STRATEGY_ID;
  if (method === 'POST' && path === '/api/v1/strategies') return true;
  if (method === 'POST' && path === '/api/v1/optimization/routes/live') return true;
  if (method === 'POST' && path === '/api/v1/optimization/routes/traffic') return true;
  if (method === 'GET' && new RegExp(`^/api/v1/strategies/${id}(?:/revisions)?$`).test(path)) {
    return true;
  }
  if (method === 'POST' && new RegExp(`^/api/v1/strategies/${id}/reevaluate$`).test(path)) {
    return true;
  }
  return method === 'POST' &&
    new RegExp(`^/api/v1/strategies/${id}/voice/(?:text|confirm)$`).test(path);
}

function backendOrigin() {
  const raw = process.env.BACKEND_URL?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' ||
        url.search || url.hash) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export default async function handler(request) {
  const session = readDemoSession(request);
  if (!session) return jsonResponse(401, { code: 'DEMO_SESSION_REQUIRED' });
  if (!isSameOrigin(request, true)) return jsonResponse(403, { code: 'ORIGIN_DENIED' });
  if (request.method !== 'GET' && !csrfMatches(request, session)) {
    return jsonResponse(403, { code: 'CSRF_DENIED' });
  }

  const url = new URL(request.url);
  const backendPath = url.searchParams.get('path') ?? '';
  if (!isAllowedBackendRequest(request.method, backendPath)) {
    return jsonResponse(404, { code: 'PATH_NOT_ALLOWED' });
  }

  const origin = backendOrigin();
  const proxyToken = process.env.STRATEGY_PROXY_TOKEN?.trim();
  if (!origin || !proxyToken || proxyToken.length < 32) {
    return jsonResponse(503, { code: 'BACKEND_PROXY_NOT_CONFIGURED' });
  }

  const headers = new Headers({
    Accept: 'application/json',
    Authorization: `Bearer ${proxyToken}`,
  });
  let body;
  if (request.method !== 'GET') {
    const contentType = request.headers.get('content-type') ?? '';
    if (!/^application\/json(?:;|$)/i.test(contentType)) {
      return jsonResponse(415, { code: 'JSON_REQUIRED' });
    }
    if (Number(request.headers.get('content-length') ?? 0) > 1024 * 1024) {
      return jsonResponse(413, { code: 'PAYLOAD_TOO_LARGE' });
    }
    body = await request.text();
    if (body.length > 1024 * 1024) return jsonResponse(413, { code: 'PAYLOAD_TOO_LARGE' });
    headers.set('Content-Type', 'application/json');
    const idempotencyKey = request.headers.get('idempotency-key');
    if (idempotencyKey) {
      if (!/^[\w.:-]{1,128}$/.test(idempotencyKey)) {
        return jsonResponse(400, { code: 'INVALID_IDEMPOTENCY_KEY' });
      }
      headers.set('Idempotency-Key', idempotencyKey);
    }
  }

  try {
    const response = await fetch(`${origin}${backendPath}`, {
      method: request.method,
      headers,
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(55_000),
    });
    const responseText = await response.text();
    if (responseText.includes(proxyToken)) {
      return jsonResponse(502, { code: 'UNSAFE_BACKEND_RESPONSE' });
    }
    if (!response.ok && /application\/json/i.test(response.headers.get('content-type') ?? '')) {
      let payload;
      try {
        payload = JSON.parse(responseText);
      } catch {
        payload = null;
      }
      if (payload?.code === 'DEMO_ACCESS_REQUIRED') {
        return jsonResponse(502, { code: 'BACKEND_PROXY_AUTH_REJECTED' });
      }
      if (payload?.code === 'LOCAL_DEMO_ONLY' || payload?.code === 'PROXY_AUTH_NOT_CONFIGURED') {
        return jsonResponse(503, { code: 'BACKEND_PROXY_NOT_CONFIGURED' });
      }
    }
    const responseHeaders = new Headers({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    const contentType = response.headers.get('content-type');
    if (contentType) responseHeaders.set('Content-Type', contentType);
    const retryAfter = response.headers.get('retry-after');
    if (retryAfter) responseHeaders.set('Retry-After', retryAfter);
    return new Response(responseText, { status: response.status, headers: responseHeaders });
  } catch {
    return jsonResponse(502, { code: 'BACKEND_UNAVAILABLE' });
  }
}

