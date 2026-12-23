import test from 'node:test';
import assert from 'node:assert/strict';
import * as authFunction from '../api/demo-auth.mjs';
import * as proxyFunction from '../api/demo-proxy.mjs';

const authHandler = (request) => authFunction[request.method](request);
const proxyHandler = (request) => proxyFunction[request.method](request);

const authEnvKeys = [
  'DEMO_ACCESS_EMAIL',
  'DEMO_ACCESS_PASSWORD',
  'DEMO_SESSION_SECRET',
  'ENABLE_DEMO_LOGIN',
  'BACKEND_URL',
  'STRATEGY_PROXY_TOKEN',
];

function configureEnv(t) {
  const previous = Object.fromEntries(authEnvKeys.map((key) => [key, process.env[key]]));
  t.after(() => {
    for (const key of authEnvKeys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  });
  Object.assign(process.env, {
    DEMO_ACCESS_EMAIL: 'operator@example.test',
    DEMO_ACCESS_PASSWORD: 'test-password-with-sufficient-length',
    DEMO_SESSION_SECRET: 'test-session-signing-secret-with-more-than-32-characters',
    ENABLE_DEMO_LOGIN: 'false',
    BACKEND_URL: 'https://backend.example.test',
    STRATEGY_PROXY_TOKEN: 'test-server-proxy-token-with-more-than-32-characters',
  });
}

async function login() {
  const response = await authHandler(new Request('https://demo.example.test/api/demo-auth', {
    method: 'POST',
    headers: {
      Origin: 'https://demo.example.test',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      action: 'login',
      email: 'operator@example.test',
      password: 'test-password-with-sufficient-length',
    }),
  }));
  const payload = await response.json();
  return {
    response,
    payload,
    cookie: response.headers.get('set-cookie').split(';')[0],
  };
}

test('hosted demo authentication issues a protected session and enforces same-origin CSRF logout', async (t) => {
  configureEnv(t);
  const { response, payload, cookie } = await login();
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /application\/json/);
  assert.match(response.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Strict/);
  assert.equal(payload.session.isDemo, true);
  assert.equal(typeof payload.csrfToken, 'string');

  const restored = await authHandler(new Request('https://demo.example.test/api/demo-auth', {
    headers: { Cookie: cookie },
  }));
  assert.equal(restored.status, 200);

  const denied = await authHandler(new Request('https://demo.example.test/api/demo-auth', {
    method: 'POST',
    headers: { Origin: 'https://attacker.example', Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'logout' }),
  }));
  assert.equal(denied.status, 403);

  const loggedOut = await authHandler(new Request('https://demo.example.test/api/demo-auth', {
    method: 'POST',
    headers: {
      Origin: 'https://demo.example.test',
      Cookie: cookie,
      'X-CSRF-Token': payload.csrfToken,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ action: 'logout' }),
  }));
  assert.equal(loggedOut.status, 200);
  assert.match(loggedOut.headers.get('set-cookie'), /Max-Age=0/);
});

test('one-click demo access is disabled unless explicitly enabled server-side', async (t) => {
  configureEnv(t);
  const status = await authHandler(new Request('https://demo.example.test/api/demo-auth', {
    headers: { Accept: 'application/json' },
  }));
  assert.equal(status.status, 401);
  assert.equal((await status.json()).demoLoginEnabled, false);

  const denied = await authHandler(new Request('https://demo.example.test/api/demo-auth', {
    method: 'POST',
    headers: { Origin: 'https://demo.example.test', 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'demo' }),
  }));
  assert.equal(denied.status, 403);
  assert.equal((await denied.json()).code, 'DEMO_LOGIN_DISABLED');
  assert.equal(denied.headers.get('set-cookie'), null);
});

test('one-click demo session authorizes only the proxy allowlisted planning and voice routes', async (t) => {
  configureEnv(t);
  process.env.ENABLE_DEMO_LOGIN = 'true';
  delete process.env.DEMO_ACCESS_EMAIL;
  delete process.env.DEMO_ACCESS_PASSWORD;
  const response = await authHandler(new Request('https://demo.example.test/api/demo-auth', {
    method: 'POST',
    headers: { Origin: 'https://demo.example.test', 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'demo' }),
  }));
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.demoLoginEnabled, true);
  assert.equal(payload.session.email, 'guest@demo.invalid');
  assert.match(response.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Strict/);
  assert.doesNotMatch(JSON.stringify(payload), /test-password-with-sufficient-length|test-server-proxy-token/);

  const originalFetch = globalThis.fetch;
  const upstreamCalls = [];
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async (url, init) => {
    upstreamCalls.push({
      url,
      authorization: init.headers.get('Authorization'),
      demoSession: init.headers.get('X-VQ-Demo-Session'),
    });
    return Response.json({ status: 'success' });
  };

  const cookie = response.headers.get('set-cookie').split(';')[0];
  const csrfToken = payload.csrfToken;
  const strategyId = '123e4567-e89b-42d3-a456-426614174000';
  const allowedPaths = [
    '/api/v1/strategies',
    '/api/v1/optimization/routes/live',
    '/api/v1/demand/forecast',
    `/api/v1/strategies/${strategyId}/voice/text`,
  ];
  for (const path of allowedPaths) {
    const proxied = await proxyHandler(new Request(
      `https://demo.example.test/api/demo-proxy?path=${encodeURIComponent(path)}`,
      {
        method: 'POST',
        headers: {
          Origin: 'https://demo.example.test',
          Cookie: cookie,
          'X-CSRF-Token': csrfToken,
          'Content-Type': 'application/json',
        },
        body: '{}',
      },
    ));
    assert.equal(proxied.status, 200, path);
    assert.match(proxied.headers.get('content-type'), /application\/json/);
  }
  const dispatch = await proxyHandler(new Request(
    'https://demo.example.test/api/demo-proxy?path=%2Fapi%2Fv1%2Fdispatch%2Fconfirm',
    {
      method: 'POST',
      headers: {
        Origin: 'https://demo.example.test',
        Cookie: cookie,
        'X-CSRF-Token': csrfToken,
        'Content-Type': 'application/json',
      },
      body: '{}',
    },
  ));
  assert.equal(dispatch.status, 404);
  assert.equal(upstreamCalls.length, allowedPaths.length);
  assert.ok(upstreamCalls.every(({ authorization }) =>
    authorization === `Bearer ${process.env.STRATEGY_PROXY_TOKEN}`));
  assert.ok(upstreamCalls.every(({ demoSession }) => /^[a-f0-9]{32}$/.test(demoSession)));
});

test('disabling guest login revokes previously issued guest sessions', async (t) => {
  configureEnv(t);
  process.env.ENABLE_DEMO_LOGIN = 'true';
  const loginResponse = await authHandler(new Request('https://demo.example.test/api/demo-auth', {
    method: 'POST',
    headers: { Origin: 'https://demo.example.test', 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'demo' }),
  }));
  const cookie = loginResponse.headers.get('set-cookie').split(';')[0];

  process.env.ENABLE_DEMO_LOGIN = 'false';
  const restored = await authHandler(new Request('https://demo.example.test/api/demo-auth', {
    headers: { Cookie: cookie },
  }));
  assert.equal(restored.status, 401);

  const proxyResponse = await proxyHandler(new Request(
    'https://demo.example.test/api/demo-proxy?path=%2Fapi%2Fv1%2Foptimization%2Froutes%2Flive',
    {
      method: 'POST',
      headers: {
        Origin: 'https://demo.example.test',
        Cookie: cookie,
        'Content-Type': 'application/json',
      },
      body: '{}',
    },
  ));
  assert.equal(proxyResponse.status, 401);
  assert.equal((await proxyResponse.json()).code, 'DEMO_SESSION_REQUIRED');
});

test('hosted proxy enforces the session, CSRF, route allowlist and server-only backend credential', async (t) => {
  configureEnv(t);
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  const { payload, cookie } = await login();
  const strategyId = '123e4567-e89b-42d3-a456-426614174000';
  let upstream;
  globalThis.fetch = async (url, init) => {
    upstream = { url, init };
    return Response.json({ strategyId, revision: 1 });
  };

  const invoke = (path, { method = 'GET', csrfToken, origin = 'https://demo.example.test' } = {}) =>
    proxyHandler(new Request(`https://demo.example.test/api/demo-proxy?path=${encodeURIComponent(path)}`, {
      method,
      headers: {
        Cookie: cookie,
        Origin: origin,
        ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
        ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(method === 'POST' ? { body: '{}' } : {}),
    }));

  const missingCsrf = await invoke('/api/v1/optimization/routes/live', { method: 'POST' });
  assert.equal(missingCsrf.status, 403);
  assert.equal(upstream, undefined);

  const allowed = await invoke(`/api/v1/strategies/${strategyId}`, { csrfToken: payload.csrfToken });
  assert.equal(allowed.status, 200);
  assert.match(allowed.headers.get('content-type'), /application\/json/);
  assert.equal(upstream.url, `https://backend.example.test/api/v1/strategies/${strategyId}`);
  assert.equal(upstream.init.headers.get('Authorization'), `Bearer ${process.env.STRATEGY_PROXY_TOKEN}`);
  assert.doesNotMatch(await allowed.text(), /test-server-proxy-token/);

  const rejectedPath = await invoke('/api/v1/dispatch/confirm', {
    method: 'POST',
    csrfToken: payload.csrfToken,
  });
  assert.equal(rejectedPath.status, 404);
  assert.equal(upstream.url, `https://backend.example.test/api/v1/strategies/${strategyId}`);
});

test('hosted proxy distinguishes backend token rejection from missing backend configuration', async (t) => {
  configureEnv(t);
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  const { payload, cookie } = await login();
  const proxyToken = process.env.STRATEGY_PROXY_TOKEN;
  process.env.STRATEGY_PROXY_TOKEN = ` ${proxyToken} `;
  globalThis.fetch = async (_url, init) => {
    assert.equal(init.headers.get('Authorization'), `Bearer ${proxyToken}`);
    return Response.json({ code: 'DEMO_ACCESS_REQUIRED' }, { status: 401 });
  };

  const invoke = () => proxyHandler(new Request(
    'https://demo.example.test/api/demo-proxy?path=%2Fapi%2Fv1%2Foptimization%2Froutes%2Flive',
    {
      method: 'POST',
      headers: {
        Origin: 'https://demo.example.test',
        Cookie: cookie,
        'X-CSRF-Token': payload.csrfToken,
        'Content-Type': 'application/json',
      },
      body: '{}',
    },
  ));
  const rejectedCredential = await invoke();
  assert.equal(rejectedCredential.status, 502);
  assert.equal((await rejectedCredential.json()).code, 'BACKEND_PROXY_AUTH_REJECTED');

  globalThis.fetch = async () => Response.json({ code: 'LOCAL_DEMO_ONLY' }, { status: 403 });
  const missingBackendConfiguration = await invoke();
  assert.equal(missingBackendConfiguration.status, 503);
  assert.equal((await missingBackendConfiguration.json()).code, 'BACKEND_PROXY_NOT_CONFIGURED');
});
