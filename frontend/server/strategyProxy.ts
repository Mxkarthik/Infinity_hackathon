import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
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
  csrf: string;
  expires: number;
}

export function strategyMiddleware(backendDir: string, transport = fetch): Connect.NextHandleFunction {
  const sessions = new Map<string, Session>();
  // Shared tile budget and in-flight cache keep multiple map requests bounded.
  const tiles = new Map<string, {expires: number; image: Promise<Buffer>}>();
  let tileWindow = 0, tileCount = 0, blockedUntil = 0;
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
    const directVoice = (req.method === 'GET' && path === '/api/voice/health') ||
      (req.method === 'POST' && ['/api/voice/stt','/api/voice/tts'].includes(path));
    const directAudio = directVoice && path === '/api/voice/stt';
    const strategy = create || voice || (scoped && req.method === 'GET' && (suffix === '' || suffix === '/revisions'));
    const replay = req.method === 'GET' && path === '/api/demo/allocation';
    const tile = req.method === 'GET' && /^\/api\/v1\/traffic\/(\d{1,2})\/(\d{1,7})\/(\d{1,7})\.png(?:\?v=\d{1,12})?$/.exec(path);
    const planning = req.method === 'POST' &&
      (path === '/api/v1/demand/forecast' || path === '/api/v1/optimization/allocate' || path === '/api/v1/optimization/routes/live' || path === '/api/v1/optimization/routes/traffic');
    const metricsPath = '/api/v1/demand/model/metrics?';
    let metrics = false;
    if (req.method === 'GET' && path.startsWith(metricsPath) && path.length < 5000 && !path.includes('#')) {
      const query = new URLSearchParams(path.slice(metricsPath.length));
      const names = ['originHub','destinationHub','cargoCategory','predictionDate'];
      metrics = query.size === names.length && names
        .every(name => query.getAll(name).length === 1 && Boolean(query.get(name)?.trim()));
    }
    if (!handshake && !strategy && !planning && !metrics && !directVoice && !replay && !tile) {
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
        current = {csrf:random(), expires:now + 3600000};
        sessions.set(id,current);
        res.setHeader('Set-Cookie',cookieName+'='+id+'; HttpOnly; SameSite=Strict; Path=/api; Max-Age=3600');
      }
      return send(200,{csrf:current.csrf});
    }
    if (!session || (!tile && req.headers['x-vq-csrf'] !== session.csrf)) return deny();
    if (tile) {
      const [z,x,y] = tile.slice(1).map(Number);
      if (z < 6 || z > 18 || x >= 2 ** z || y >= 2 ** z) return send(400,{code:'INVALID_TILE'});
      const key = `${z}/${x}/${y}`;
      for (const [id,entry] of tiles) if (entry.expires <= now) tiles.delete(id);
      let entry = tiles.get(key);
      if (!entry) {
        if (now >= tileWindow + 60000) { tileWindow = now; tileCount = 0; }
        if (now < blockedUntil || tileCount >= 60 || tiles.size >= 180) return send(429,{code:'TRAFFIC_RATE_LIMIT'});
        let apiKey: string | undefined;
        try { apiKey = parseEnv(readFileSync(join(backendDir,'.env'),'utf8')).TOMTOM_API_KEY?.trim(); } catch { /* unavailable */ }
        if (!apiKey) return send(503,{code:'TRAFFIC_NOT_CONFIGURED'});
        tileCount++;
        const image = (async () => {
          const url = `https://api.tomtom.com/traffic/map/4/tile/flow/relative/${key}.png?tileSize=256&key=${encodeURIComponent(apiKey)}`;
          const response = await transport(url,{redirect:'error',signal:AbortSignal.timeout(8000)});
          if (!response.ok || !response.headers.get('content-type')?.startsWith('image/png')) {
            await response.body?.cancel();
            if (response.status === 429) blockedUntil = Date.now() + Math.max(60000, Number(response.headers.get('retry-after') || 0)*1000 || 0);
            throw Error('Traffic unavailable');
          }
          return Buffer.from(await response.arrayBuffer());
        })();
        entry = {expires:now+60000,image};
        tiles.set(key,entry);
      }
      try {
        const image = await entry.image;
        res.setHeader('Content-Type','image/png');
        res.setHeader('Cache-Control','private, max-age=30');
        res.statusCode = 200;
        res.end(image);
      } catch { blockedUntil = Math.max(blockedUntil,Date.now()+30000); send(503,{code:'TRAFFIC_UNAVAILABLE'}); }
      return;
    }
    if (replay) {
      try {
        const load = createRequire(join(backendDir, 'package.json'));
        return send(200, load('./src/optimization/allocationReplay.js').allocationReplay());
      } catch {
        return send(503, {code:'REPLAY_UNAVAILABLE'});
      }
    }
    if ((planning || (voice && !audio) || (directVoice && !directAudio)) &&
        !/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) {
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
      if (strategy || planning || metrics || directVoice) headers.Authorization = 'Bearer ' + token;
      let body: string | Uint8Array<ArrayBuffer> | undefined;
      if (create || planning || voice || (directVoice && req.method === 'POST')) {
        const type = req.headers['content-type'] ?? '';
        if ((audio || directAudio) && !/^multipart\/form-data;\s*boundary=(?:"[^"]+"|[\w.-]+)$/i.test(type)) {
          return send(400,{code:'MULTIPART_REQUIRED'});
        }
        headers['Content-Type'] = audio || directAudio ? type : 'application/json';
        if (create) headers['Idempotency-Key'] = String(key);
        let size = 0;
        const chunks: Buffer[] = [];
        for await (const chunk of req) {
          size += chunk.length;
          if (size > (audio || directAudio ? 4 * 1024 * 1024 : 1048576)) return send(413,{code:'PAYLOAD_TOO_LARGE'});
          chunks.push(chunk);
        }
        body = audio || directAudio ? new Uint8Array(Buffer.concat(chunks)) : Buffer.concat(chunks).toString('utf8');
      }
      // No incoming authorization, cookies, redirects, arbitrary query fields or client-specified destinations.
      const upstream = await transport('http://127.0.0.1:4000'+path, {
        method:req.method, headers, body, redirect:'manual', signal:AbortSignal.timeout(voice || directVoice ? 90000 : 30000),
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
