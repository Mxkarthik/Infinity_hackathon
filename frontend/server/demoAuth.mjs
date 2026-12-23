import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const COOKIE_NAME = 'vq_hosted_demo';
const SESSION_TTL_SECONDS = 8 * 60 * 60;

function jsonResponse(status, payload, headers = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    },
  });
}

function safeEqual(left, right) {
  const leftDigest = createHmac('sha256', 'vq-demo-compare').update(String(left)).digest();
  const rightDigest = createHmac('sha256', 'vq-demo-compare').update(String(right)).digest();
  return timingSafeEqual(leftDigest, rightDigest);
}

function sessionSecret() {
  const value = process.env.DEMO_SESSION_SECRET;
  return typeof value === 'string' && value.length >= 32 ? value : null;
}

function demoLoginEnabled() {
  return process.env.ENABLE_DEMO_LOGIN === 'true';
}

function sign(payload, secret) {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

function cookieValue(request) {
  const cookies = request.headers.get('cookie') ?? '';
  const prefix = `${COOKIE_NAME}=`;
  const pair = cookies.split(/;\s*/).find((part) => part.startsWith(prefix));
  return pair?.slice(prefix.length) ?? '';
}

export function readDemoSession(request) {
  const secret = sessionSecret();
  if (!secret) return null;
  const [payload, signature, extra] = cookieValue(request).split('.');
  if (!payload || !signature || extra !== undefined || !safeEqual(signature, sign(payload, secret))) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (
      typeof decoded.email !== 'string' ||
      typeof decoded.csrf !== 'string' ||
      !Number.isSafeInteger(decoded.expiresAt) ||
      decoded.expiresAt <= Date.now()
    ) {
      return null;
    }
    const isGuest = decoded.isGuest === true;
    if (isGuest && (!demoLoginEnabled() ||
      typeof decoded.guestSessionId !== 'string' ||
      !/^[a-f0-9]{32}$/.test(decoded.guestSessionId))) {
      return null;
    }
    return {
      email: decoded.email,
      csrf: decoded.csrf,
      isGuest,
      guestSessionId: isGuest ? decoded.guestSessionId : null,
    };
  } catch {
    return null;
  }
}

export function csrfMatches(request, session) {
  const supplied = request.headers.get('x-csrf-token') ?? '';
  return Boolean(session && supplied && safeEqual(supplied, session.csrf));
}

function isSameOrigin(request, requireOrigin) {
  const origin = request.headers.get('origin');
  if (!origin) return !requireOrigin;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function makeSession(email, secret, isGuest = false) {
  const payload = Buffer.from(
    JSON.stringify({
      email,
      csrf: randomBytes(32).toString('base64url'),
      expiresAt: Date.now() + SESSION_TTL_SECONDS * 1000,
      ...(isGuest ? { isGuest: true, guestSessionId: randomBytes(16).toString('hex') } : {}),
    }),
  ).toString('base64url');
  return {
    cookie: `${payload}.${sign(payload, secret)}`,
    session: JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')),
  };
}

function setCookie(value, maxAge = SESSION_TTL_SECONDS) {
  return `${COOKIE_NAME}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

export default async function handler(request) {
  if (request.method === 'GET') {
    if (!isSameOrigin(request, false)) return jsonResponse(403, { code: 'ORIGIN_DENIED' });
    const session = readDemoSession(request);
    if (!session) {
      return jsonResponse(401, {
        code: 'DEMO_SESSION_REQUIRED',
        demoLoginEnabled: demoLoginEnabled(),
      });
    }
    return jsonResponse(200, {
      session: { email: session.email, isDemo: true },
      csrfToken: session.csrf,
      demoLoginEnabled: demoLoginEnabled(),
    });
  }

  if (request.method !== 'POST') return jsonResponse(405, { code: 'METHOD_NOT_ALLOWED' });
  if (!isSameOrigin(request, true)) return jsonResponse(403, { code: 'ORIGIN_DENIED' });
  if (Number(request.headers.get('content-length') ?? 0) > 8192) {
    return jsonResponse(413, { code: 'PAYLOAD_TOO_LARGE' });
  }

  let body;
  try {
    const text = await request.text();
    if (text.length > 8192) return jsonResponse(413, { code: 'PAYLOAD_TOO_LARGE' });
    body = JSON.parse(text);
  } catch {
    return jsonResponse(400, { code: 'INVALID_JSON' });
  }

  if (body?.action === 'logout') {
    const session = readDemoSession(request);
    if (!session) return jsonResponse(401, { code: 'DEMO_SESSION_REQUIRED' });
    if (!csrfMatches(request, session)) return jsonResponse(403, { code: 'CSRF_DENIED' });
    return jsonResponse(200, { status: 'ok' }, { 'Set-Cookie': setCookie('', 0) });
  }

  const isInstantDemo = body?.action === 'demo';
  if (!isInstantDemo && body?.action !== 'login') return jsonResponse(400, { code: 'INVALID_ACTION' });
  if (isInstantDemo && !demoLoginEnabled()) {
    return jsonResponse(403, { code: 'DEMO_LOGIN_DISABLED' });
  }

  const secret = sessionSecret();
  if (!secret) {
    return jsonResponse(503, { code: 'DEMO_AUTH_NOT_CONFIGURED' });
  }

  const email = isInstantDemo ? 'guest@demo.invalid' : process.env.DEMO_ACCESS_EMAIL?.trim().toLowerCase();
  const password = isInstantDemo ? null : process.env.DEMO_ACCESS_PASSWORD;
  if (!isInstantDemo && (!email || !password || password.length < 16)) {
    return jsonResponse(503, { code: 'DEMO_AUTH_NOT_CONFIGURED' });
  }

  if (!isInstantDemo) {
    const suppliedEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const suppliedPassword = typeof body.password === 'string' ? body.password : '';
    if (
      suppliedEmail.length > 320 ||
      suppliedPassword.length > 1024 ||
      !safeEqual(suppliedEmail, email) ||
      !safeEqual(suppliedPassword, password)
    ) {
      return jsonResponse(401, { code: 'INVALID_DEMO_CREDENTIALS' });
    }
  }

  const { cookie, session } = makeSession(email, secret, isInstantDemo);
  return jsonResponse(
    200,
    {
      session: { email: session.email, isDemo: true },
      csrfToken: session.csrf,
      demoLoginEnabled: demoLoginEnabled(),
    },
    { 'Set-Cookie': setCookie(cookie) },
  );
}

