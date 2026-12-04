// Press Box Live in one container: every app's built files, the ESPN relay
// and NHL Live's API server, behind one small Node server. Node built-ins only.
//
//   /                Press Box Live (the front page)
//   /nfl/ /ncaaf/ /nba/ /golf/ /soccer/ /mlb/ /nhl/   the apps, as under Press Box Live today
//   /espn/…  /<app>/espn/…  (/ncaaf/espn-core/…)    ESPN, each path allowed only its own sport
//   /nhl/api/…       NHL Live's own api/server.js (run beside this one, unchanged)
//   /sports.json     the sports this container serves (Press Box Live V8 reads it)
//   /healthz         200 when this server is up
//
// Settings (environment):
//   PORT               default 8080
//   SPORTS             e.g. "nba,nhl" (unset = all): nfl ncaaf nba golf soccer mlb nhl
//   GOOGLE_AI_API_KEY  optional; NHL Live's AI pieces show only with it (NHL v1.15.1)
//   AI_BRIEFS_PER_HOUR optional; NHL's cap on new AI generations (default 30)
//
// What each app's nginx did, kept here: only GET/HEAD (POST only to NHL's
// three AI routes), a request limit per visitor address on everything that goes
// on to ESPN or NHL (10/s, burst 200), ESPN answers cached 10 s and shared
// between visitors (stale ones served if ESPN fails), security headers on every
// response, Press Box Live's Content-Security-Policy on the front page, no
// server name or version, gzip.

import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WWW = process.env.PBLIVE_WWW || path.join(HERE, 'www');
const NHL_API_DIR = process.env.PBLIVE_NHL_API || '/app';
const NHL_API_PORT = 3000; // fixed in NHL's server.js; only reachable inside the container
const PORT = Number(process.env.PORT) || 8080;

// ---- which sports ----------------------------------------------------------

const ALL = ['nfl', 'ncaaf', 'nba', 'golf', 'soccer', 'mlb', 'nhl'];
const ALIASES = { pga: 'golf', mls: 'soccer', football: 'nfl', cfb: 'ncaaf', hockey: 'nhl', baseball: 'mlb', basketball: 'nba' };
const asked = (process.env.SPORTS || '').toLowerCase().split(/[\s,]+/).filter(Boolean).map(s => ALIASES[s] || s);
const unknown = asked.filter(s => !ALL.includes(s));
if (unknown.length) console.warn(`SPORTS: ignoring ${unknown.join(', ')} (known: ${ALL.join(' ')})`);
const ON = new Set(asked.filter(s => ALL.includes(s)));
if (!ON.size) ALL.forEach(s => ON.add(s));
const SPORTS_JSON = JSON.stringify({ sports: ALL.filter(s => ON.has(s)) });

// ---- ESPN: what each path may ask for --------------------------------------

const SITE = 'site.api.espn.com';
const CORE = 'sports.core.api.espn.com';
const ESPN_RULES = {
  '': [/^apis\/site\/v2\/sports\/([a-z-]+\/[a-z0-9.-]+\/scoreboard|golf\/leaderboard)$/], // the front page: scoreboards only
  nfl: [/^apis\/(site\/v2|v2)\/sports\/football\/nfl(\/|$)/],
  ncaaf: [/^apis\/(site\/v2|v2)\/sports\/football\/college-football(\/|$)/, /^v2\/sports\/football\/leagues\/college-football(\/|$)/],
  nba: [/^apis\/(site\/v2|v2)\/sports\/basketball\/nba(\/|$)/],
  golf: [/^apis\/(site\/v2|v2)\/sports\/golf(\/|$)/],
  soccer: [/^apis\/(site\/v2|v2)\/sports\/soccer(\/|$)/],
  mlb: [/^apis\/(site\/v2|v2)\/sports\/baseball\/mlb(\/|$)/],
};

// Which sport a front-page scoreboard belongs to (only the sports turned on are relayed).
const frontPageSport = (rest) => {
  const m = /^apis\/site\/v2\/sports\/([a-z-]+)\/([a-z0-9.-]+)/.exec(rest);
  if (!m) return '';
  if (m[1] === 'soccer') return 'soccer';
  if (m[1] === 'golf') return 'golf';
  return { 'football/nfl': 'nfl', 'football/college-football': 'ncaaf', 'basketball/nba': 'nba', 'hockey/nhl': 'nhl', 'baseball/mlb': 'mlb' }[`${m[1]}/${m[2]}`] || '';
};

// ---- small helpers ---------------------------------------------------------

const SECURITY = {
  'X-Frame-Options': 'SAMEORIGIN',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
};
// Press Box Live V4's policy, on the front page's own files only (not the apps).
const CSP = "default-src 'self'; img-src 'self' data: https://*.espncdn.com; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.eot': 'application/vnd.ms-fontobject',
  '.txt': 'text/plain; charset=utf-8', '.map': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
};
const COMPRESSIBLE = /^(text\/|application\/(json|javascript|manifest\+json)|image\/svg\+xml)/;
const LONG_CACHE = /\.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot|webp)$/i;

const send = (req, res, status, body, headers = {}) => {
  const h = { ...SECURITY, ...headers };
  let buf = Buffer.isBuffer(body) ? body : Buffer.from(body ?? '');
  const type = h['Content-Type'] || '';
  if (buf.length > 1000 && COMPRESSIBLE.test(type) && /\bgzip\b/.test(req.headers['accept-encoding'] || '') && !h['Content-Encoding']) {
    buf = zlib.gzipSync(buf);
    h['Content-Encoding'] = 'gzip';
    h['Vary'] = 'Accept-Encoding';
  }
  h['Content-Length'] = buf.length;
  res.writeHead(status, h);
  res.end(req.method === 'HEAD' ? undefined : buf);
};
const text = (req, res, status, msg, extra = {}) => send(req, res, status, msg + '\n', { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...extra });
const json = (req, res, status, obj, extra = {}) => send(req, res, status, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra });

// ---- request limit per visitor address (nginx's limit_req: 10/s, burst 200) --

const RATE = 10, BURST = 200;
const buckets = new Map();
const allow = (ip) => {
  const now = Date.now();
  const b = buckets.get(ip) || { tokens: BURST, at: now };
  b.tokens = Math.min(BURST, b.tokens + ((now - b.at) / 1000) * RATE);
  b.at = now;
  buckets.set(ip, b);
  if (b.tokens < 1) return false;
  b.tokens -= 1;
  return true;
};
setInterval(() => { const old = Date.now() - 60_000; for (const [ip, b] of buckets) if (b.at < old) buckets.delete(ip); }, 60_000).unref();

// ---- the ESPN relay: 10 s shared cache, one request at a time per address ---

const espnCache = new Map(); // key -> { at, status, type, body }
const inFlight = new Map();  // key -> Promise
const FRESH_MS = 10_000, KEEP_MS = 10 * 60_000, CACHE_MAX_BYTES = 100 * 1024 * 1024, UPSTREAM_MAX_BYTES = 20 * 1024 * 1024;
let cacheBytes = 0;
const cachePut = (key, entry) => {
  const old = espnCache.get(key);
  if (old) { cacheBytes -= old.body.length; espnCache.delete(key); }
  espnCache.set(key, entry);
  cacheBytes += entry.body.length;
  for (const [k, e] of espnCache) { // oldest first (Map keeps insertion order)
    if (cacheBytes <= CACHE_MAX_BYTES) break;
    espnCache.delete(k); cacheBytes -= e.body.length;
  }
};
setInterval(() => { const old = Date.now() - KEEP_MS; for (const [k, e] of espnCache) if (e.at < old) { espnCache.delete(k); cacheBytes -= e.body.length; } }, 60_000).unref();

const fetchEspn = (host, pathAndQuery) => new Promise((resolve, reject) => {
  const req = https.request({ host, path: pathAndQuery, method: 'GET', headers: { Accept: 'application/json', 'Accept-Encoding': 'gzip', 'User-Agent': 'press-box-live' }, timeout: 15_000 }, (up) => {
    const parts = []; let size = 0;
    const stream = up.headers['content-encoding'] === 'gzip' ? up.pipe(zlib.createGunzip()) : up;
    stream.on('data', c => { size += c.length; if (size > UPSTREAM_MAX_BYTES) { req.destroy(new Error('too large')); } else parts.push(c); });
    stream.on('end', () => resolve({ status: up.statusCode || 502, type: up.headers['content-type'] || 'application/json', body: Buffer.concat(parts) }));
    stream.on('error', reject);
  });
  req.on('timeout', () => req.destroy(new Error('timeout')));
  req.on('error', reject);
  req.end();
});

const relayEspn = async (req, res, host, pathAndQuery) => {
  const key = host + pathAndQuery;
  const hit = espnCache.get(key);
  const headers = (e, state) => ({ 'Content-Type': e.type, 'Cache-Control': 'no-store', 'X-Cache-Status': state });
  if (hit && Date.now() - hit.at < FRESH_MS) return send(req, res, hit.status, hit.body, headers(hit, 'HIT'));
  let p = inFlight.get(key);
  if (!p) {
    p = fetchEspn(host, pathAndQuery).finally(() => inFlight.delete(key));
    inFlight.set(key, p);
  }
  try {
    const r = await p;
    if (r.status >= 500 && hit) return send(req, res, hit.status, hit.body, headers(hit, 'STALE'));
    if (r.status === 200) cachePut(key, { at: Date.now(), ...r });
    return send(req, res, r.status, r.body, headers(r, 'MISS'));
  } catch {
    if (hit) return send(req, res, hit.status, hit.body, headers(hit, 'STALE'));
    return json(req, res, 502, { error: 'ESPN did not answer' });
  }
};

// ---- NHL Live's API server, run beside this one ---------------------------

let nhlChild = null, nhlStopping = false, nhlRestarts = 0;
const startNhlApi = () => {
  if (!fs.existsSync(path.join(NHL_API_DIR, 'server.js'))) { console.warn(`NHL API: no server.js in ${NHL_API_DIR}; /nhl/api/ will answer 502`); return; }
  nhlChild = spawn(process.execPath, ['server.js'], { cwd: NHL_API_DIR, env: process.env, stdio: ['ignore', 'inherit', 'inherit'] });
  const startedAt = Date.now();
  nhlChild.on('exit', (code, signal) => {
    nhlChild = null;
    if (nhlStopping) return;
    nhlRestarts = Date.now() - startedAt > 60_000 ? 0 : nhlRestarts + 1;
    const wait = Math.min(60_000, 1000 * 2 ** nhlRestarts);
    console.warn(`NHL API stopped (${signal || code}); starting it again in ${wait / 1000} s`);
    setTimeout(startNhlApi, wait).unref();
  });
};

const relayNhl = (req, res, rest) => {
  if (!allow(req.socket.remoteAddress || '')) return text(req, res, 429, 'Too many requests');
  const up = http.request({
    host: '127.0.0.1', port: NHL_API_PORT, method: req.method, path: '/api/' + rest,
    headers: { 'content-type': req.headers['content-type'] || 'application/json', accept: 'application/json' },
    timeout: 30_000,
  }, (r) => {
    const parts = [];
    r.on('data', c => parts.push(c));
    r.on('end', () => send(req, res, r.statusCode || 502, Buffer.concat(parts), { 'Content-Type': r.headers['content-type'] || 'application/json', 'Cache-Control': 'no-store' }));
    r.on('error', () => json(req, res, 502, { error: 'NHL API error' }));
  });
  up.on('timeout', () => up.destroy(new Error('timeout')));
  up.on('error', () => { if (!res.headersSent) json(req, res, 502, { error: 'NHL API not available' }); });
  if (req.method === 'POST') {
    let size = 0;
    req.on('data', c => { size += c.length; if (size > 16 * 1024) { up.destroy(); if (!res.headersSent) json(req, res, 413, { error: 'Request too large' }); req.destroy(); } else up.write(c); });
    req.on('end', () => up.end());
  } else up.end();
};

// ---- static files ----------------------------------------------------------

const fileCache = new Map(); // full path -> { mtimeMs, body, gz, etag }
const readFile = async (full) => {
  const st = await fsp.stat(full);
  if (!st.isFile()) return null;
  const c = fileCache.get(full);
  if (c && c.mtimeMs === st.mtimeMs) return c;
  const body = await fsp.readFile(full);
  const type = TYPES[path.extname(full).toLowerCase()] || 'application/octet-stream';
  const entry = { mtimeMs: st.mtimeMs, body, type, etag: `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`,
    gz: body.length > 1000 && COMPRESSIBLE.test(type) ? zlib.gzipSync(body, { level: 9 }) : null };
  fileCache.set(full, entry);
  return entry;
};

/** Serves `rel` from `root` (an app's folder), falling back to its index.html like nginx's try_files. */
const serveStatic = async (req, res, root, rel, { csp = false } = {}) => {
  let decoded;
  try { decoded = decodeURIComponent(rel); } catch { return text(req, res, 400, 'Bad request'); }
  if (decoded.includes('\0')) return text(req, res, 400, 'Bad request');
  const full = path.resolve(root, '.' + path.posix.normalize('/' + decoded));
  if (full !== root && !full.startsWith(root + path.sep)) return text(req, res, 403, 'Forbidden');
  let f = null;
  try { f = await readFile(full); } catch { /* not a file */ }
  if (!f) {
    try { f = await readFile(path.join(full, 'index.html')); } catch { /* no */ }
  }
  if (!f) {
    // A missing asset is a 404; anything else is the app's page (its own routing).
    if (/\.[a-z0-9]{1,8}$/i.test(decoded)) return text(req, res, 404, 'Not found');
    try { f = await readFile(path.join(root, 'index.html')); } catch { return text(req, res, 404, 'Not found'); }
  }
  const isHtml = f.type.startsWith('text/html');
  const headers = {
    'Content-Type': f.type,
    ETag: f.etag,
    // Pages are always checked again, so a new version shows without a hard refresh;
    // the hashed files they load are kept a year.
    'Cache-Control': isHtml ? 'no-cache' : LONG_CACHE.test(full) ? 'public, max-age=31536000, immutable' : 'no-cache',
  };
  if (csp) headers['Content-Security-Policy'] = CSP;
  if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, { ...SECURITY, ...headers }); return res.end(); }
  if (f.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    return send(req, res, 200, f.gz, { ...headers, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' });
  }
  return send(req, res, 200, f.body, headers);
};

// ---- routing ---------------------------------------------------------------

const APP_PATH = /^\/(nfl|ncaaf|nba|golf|soccer|mlb|nhl)(\/.*)?$/;
const NHL_POST = /^\/nhl\/api\/ai-(brief|series-brief|matchup)$/;

const handle = async (req, res) => {
  if ((req.url || '').length > 4096) return text(req, res, 414, 'URI too long');
  const url = new URL(req.url || '/', 'http://x');
  const p = url.pathname;
  const q = url.search;

  // Read-only, except NHL's three AI routes.
  const okMethod = req.method === 'GET' || req.method === 'HEAD' || (req.method === 'POST' && NHL_POST.test(p));
  if (!okMethod) return text(req, res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });

  if (p === '/healthz') return json(req, res, 200, { ok: true });
  if (p === '/sports.json') return send(req, res, 200, SPORTS_JSON, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });

  // The front page's ESPN route: scoreboards only.
  if (p.startsWith('/espn/')) {
    const rest = p.slice('/espn/'.length);
    if (!ESPN_RULES[''].some(r => r.test(rest)) || !ON.has(frontPageSport(rest))) return text(req, res, 404, 'Not found');
    if (!allow(req.socket.remoteAddress || '')) return text(req, res, 429, 'Too many requests');
    return relayEspn(req, res, SITE, '/' + rest + q);
  }

  const m = APP_PATH.exec(p);
  if (m) {
    const app = m[1], sub = m[2];
    if (!ON.has(app)) return text(req, res, 404, `${app} isn't turned on here (SPORTS=${[...ON].join(',')})`);
    if (sub === undefined) { res.writeHead(301, { ...SECURITY, Location: `/${app}/${q}` }); return res.end(); }
    // The app's own ESPN route (NCAAF also has espn-core/ for the CFP rankings).
    const espn = /^\/(espn|espn-core)\/(.*)$/.exec(sub);
    if (espn) {
      const rules = ESPN_RULES[app];
      const isCore = espn[1] === 'espn-core';
      if (!rules || (isCore && app !== 'ncaaf') || !rules.some(r => r.test(espn[2]))) return text(req, res, 404, 'Not found');
      if (!allow(req.socket.remoteAddress || '')) return text(req, res, 429, 'Too many requests');
      return relayEspn(req, res, isCore ? CORE : SITE, '/' + espn[2] + q);
    }
    if (app === 'nhl' && sub.startsWith('/api/')) return relayNhl(req, res, sub.slice('/api/'.length) + q);
    if (req.method === 'POST') return text(req, res, 405, 'Method not allowed');
    return serveStatic(req, res, path.join(WWW, app), sub);
  }

  // Press Box Live itself.
  return serveStatic(req, res, WWW, p, { csp: true });
};

const server = http.createServer((req, res) => {
  handle(req, res).catch(err => {
    console.error('Error:', err?.message || err);
    if (!res.headersSent) text(req, res, 500, 'Server error');
  });
});
server.requestTimeout = 60_000;
server.headersTimeout = 20_000;
server.keepAliveTimeout = 65_000;

if (ON.has('nhl')) startNhlApi();
server.listen(PORT, () => {
  console.log(`Press Box Live on port ${PORT}: ${[...ON].join(' ')}` + (ON.has('nhl') ? (process.env.GOOGLE_AI_API_KEY ? ' (NHL AI on)' : ' (NHL AI off: no GOOGLE_AI_API_KEY)') : ''));
});

const stop = () => {
  nhlStopping = true;
  if (nhlChild) nhlChild.kill('SIGTERM');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
