import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { readFileSync, statSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import type { Connect, Plugin } from 'vite';

const hosts = new Set(['localhost:5173', '127.0.0.1:5173']);
const base = '/api/v1/strategies';
const idPath = /^\/api\/v1\/strategies\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const local = new Set(['127.0.0.1','::1','::ffff:127.0.0.1']);
const cookieName = 'vq_demo';
const random = () => randomBytes(32).toString('hex');

interface Session {
  challenge: string;
  csrf: string;
  issued: number;
  expires: number;
  approved: boolean;
}

export function strategyMiddleware(backendDir: string, transport = fetch): Connect.NextHandleFunction {
  const sessions = new Map<string, Session>();
  return async (req, res, next) => {
    const path = req.url ?? '';
    if (!path.startsWith('/api/')) return next();
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const send = (status: number, data: object) => {
      res.statusCode = status;
      res.end(JSON.stringify(data));
    };
    const deny = () => send(403, {code:'DEMO_ACCESS_DENIED'});
    const host = req.headers.host ?? '';
    const origin = req.headers.origin;
    if (!local.has(req.socket.remoteAddress ?? '') || !hosts.has(host) ||
        ((req.method !== 'GET' || origin !== undefined) && origin !== 'http://' + host) ||
        (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) return deny();

    const handshake = path === '/api/demo/session' && req.method === 'POST';
    const create = path === base && req.method === 'POST';
    const suffix = path.slice(base.length + 37);
    const scoped = idPath.test(path.slice(0, base.length + 37));
    const voice = scoped && req.method === 'POST' && ['/voice/text','/voice/turn','/voice/confirm'].includes(suffix);
    const audio = voice && suffix === '/voice/turn';
    const strategy = create || voice || (scoped && req.method === 'GET' && (suffix === '' || suffix === '/revisions'));
    const replay = req.method === 'GET' && path === '/api/demo/allocation';
    const planning = req.method === 'POST' &&
      (path === '/api/v1/demand/forecast' || path === '/api/v1/optimization/allocate');
    const metricsPath = '/api/v1/demand/model/metrics?';
    let metrics = false;
    if (req.method === 'GET' && path.startsWith(metricsPath) && path.length < 5000 && !path.includes('#')) {
      const query = new URLSearchParams(path.slice(metricsPath.length));
      metrics = query.size === 4 && ['originHub','destinationHub','cargoCategory','predictionDate']
        .every(name => query.has(name));
    }
    if (!handshake && !strategy && !planning && !metrics && !replay) {
      return send(404,{code:'PATH_NOT_ALLOWED'});
    }
    const now = Date.now();
    for (const [id,s] of sessions) if (s.expires <= now) sessions.delete(id);
    const cookie = req.headers.cookie?.split(/; */).find(pair => pair.startsWith(cookieName + '='));
    const session = sessions.get(cookie?.slice(cookieName.length + 1) ?? '');
    if (handshake) {
      if (req.headers['x-vq-session'] !== 'local') return deny();
      let current = session;
      if (!current) {
        if (sessions.size >= 64) return send(429,{code:'SESSION_LIMIT'});
        const id = random();
        current = {challenge:randomBytes(12).toString('hex'), csrf:random(), issued:now,
          expires:now + 300000, approved:false};
        sessions.set(id,current);
        res.setHeader('Set-Cookie',cookieName+'='+id+'; HttpOnly; SameSite=Strict; Path=/api; Max-Age=3600');
      }
      if (!current.approved) {
        const marker = join(backendDir,'.local-demo','approve-'+current.challenge);
        try {
          const time = statSync(marker).mtimeMs;
          unlinkSync(marker);
          current.approved = time >= current.issued - 1000 && time <= now + 1000;
        } catch { /* No local operator approval yet. */ }
        if (!current.approved) return send(403,{code:'APPROVAL_REQUIRED',challenge:current.challenge});
        current.expires = now + 3600000;
      }
      return send(200,{csrf:current.csrf});
    }
    if (!session?.approved || req.headers['x-vq-csrf'] !== session.csrf) return deny();
    if (replay) {
      try {
        const load = createRequire(join(backendDir, 'package.json'));
        return send(200, load('./src/optimization/allocationReplay.js').allocationReplay());
      } catch {
        return send(503, {code:'REPLAY_UNAVAILABLE'});
      }
    }
    if ((planning || (voice && !audio)) && !/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) {
      return send(400, {code:'JSON_REQUIRED'});
    }
    const key = req.headers['idempotency-key'];
    if (create && (typeof key !== 'string' || !/^[\w.:-]{1,128}$/.test(key) ||
        !/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? ''))) {
      return send(400,{code:'INVALID_STRATEGY_HEADERS'});
    }

    let token: string | undefined;
    try {
      token = parseEnv(readFileSync(join(backendDir,'.env'),'utf8')).STRATEGY_DEMO_TOKEN;
    } catch { /* fail closed */ }
    if (!token || token.length < 32) return send(503,{code:'STRATEGY_NOT_CONFIGURED'});
    try {
      const headers: Record<string,string> = { Accept:'application/json' };
      if (strategy) headers.Authorization = 'Bearer ' + token;
      let body: string | Uint8Array<ArrayBuffer> | undefined;
      if (create || planning || voice) {
        const type = req.headers['content-type'] ?? '';
        if (audio && !/^multipart\/form-data;\s*boundary=(?:"[^"]+"|[\w.-]+)$/i.test(type)) {
          return send(400,{code:'MULTIPART_REQUIRED'});
        }
        headers['Content-Type'] = audio ? type : 'application/json';
        if (create) headers['Idempotency-Key'] = String(key);
        let size = 0;
        const chunks: Buffer[] = [];
        for await (const chunk of req) {
          size += chunk.length;
          if (size > (audio ? 11 * 1024 * 1024 : 1048576)) return send(413,{code:'PAYLOAD_TOO_LARGE'});
          chunks.push(chunk);
        }
        body = audio ? new Uint8Array(Buffer.concat(chunks)) : Buffer.concat(chunks).toString('utf8');
      }
      // No incoming authorization, cookies, redirects, arbitrary query fields or client-specified destinations.
      const upstream = await transport('http://127.0.0.1:4000'+path, {
        method:req.method, headers, body, redirect:'manual', signal:AbortSignal.timeout(voice ? 90000 : 30000),
      });
      if (upstream.status >= 300 && upstream.status < 400) return send(502,{code:'UNEXPECTED_REDIRECT'});
      const payload = await upstream.text();
      if (payload.includes(token)) return send(502,{code:'UNSAFE_RESPONSE'});
      send(upstream.status,JSON.parse(payload));
    } catch {
      send(502,{code:'STRATEGY_BACKEND_UNAVAILABLE'});
    }
  };
}

export function strategyProxy(backendDir: string): Plugin {
  return {
    name:'local-strategy-demo',
    apply:'serve',
    configureServer(server) {
      server.middlewares.use(strategyMiddleware(backendDir));
    },
  };
}
