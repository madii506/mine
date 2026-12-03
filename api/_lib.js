// MINE server helpers (Vercel, Node 20+): JSON replies, signed challenges, proof checks and the work store.
// Store: Upstash Redis when UPSTASH_REDIS_REST_URL/TOKEN are set (production), memory otherwise (local only:
// serverless memory does not survive between invocations, so production needs Redis).
const crypto = require('crypto');
async function fetchT(url, opts = {}, ms = 8000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { ...opts, signal: c.signal, headers: { accept: 'application/json', ...(opts.headers || {}) } }); } finally { clearTimeout(t); }
}
function send(res, code, body, cache = 'no-store') {
  res.statusCode = code; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', cache);
  res.end(JSON.stringify(body));
}
async function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  return await new Promise(ok => { let s = ''; req.on('data', d => { s += d; if (s.length > 1e5) req.destroy(); }); req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch (e) { ok({}); } }); });
}
// ---- settings (env first, safe local defaults) ----
const CFG = {
  secret: process.env.MINE_SECRET || (global.__mineDevSecret = global.__mineDevSecret || crypto.randomBytes(32).toString('hex')),
  minBits: +(process.env.MINE_MIN_BITS || 24),
  windowMs: 60000,
  ttlMs: 10 * 60000,
  ca: process.env.MINE_CA || '',
  holdUnit: +(process.env.MINE_HOLD_UNIT || 100000),
  launched: !!process.env.MINE_CA,
};
// ---- base58 (wallet addresses to 32 bytes) ----
const A = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function b58(s) {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s || '')) return null;
  let n = 0n; for (const c of s) n = n * 58n + BigInt(A.indexOf(c));
  const out = new Uint8Array(32); for (let i = 31; i >= 0; i--) { out[i] = Number(n & 255n); n >>= 8n; }
  return n === 0n ? out : null;
}
// ---- challenges: stateless, HMAC-signed; the seed is derived, so nothing is stored per challenge ----
const b64u = b => Buffer.from(b).toString('base64url');
const hmac = (...parts) => crypto.createHmac('sha256', CFG.secret).update(parts.join('|')).digest();
function issue(wallet, bits) {
  // the target is fixed when the challenge is issued (vardiff): a proof is credited 2^target, never more, so a lucky
  // hash can't be claimed at a higher difficulty after the fact
  bits = Math.max(CFG.minBits, Math.min(40, Math.floor(+bits) || CFG.minBits));
  const id = crypto.randomBytes(12).toString('hex'), exp = Date.now() + CFG.ttlMs;
  const seed = hmac('seed', id, wallet).toString('hex');
  const payload = b64u(JSON.stringify({ id, w: wallet, m: bits, e: exp }));
  return { token: payload + '.' + b64u(hmac('tok', payload)), id, seed, bits, minBits: CFG.minBits, expires: exp, windowMs: CFG.windowMs };
}
function open(token) {
  const [p, sig] = String(token || '').split('.');
  if (!p || !sig) return null;
  const good = b64u(hmac('tok', p));
  if (good.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(good), Buffer.from(sig))) return null;
  try { const j = JSON.parse(Buffer.from(p, 'base64url').toString()); j.seed = hmac('seed', j.id, j.w); return j; } catch (e) { return null; }
}
// SHA-256(seed 32 || wallet 32 || nonce 8, little-endian)
function digest(seed, walletBytes, nonce) {
  const nb = Buffer.alloc(8); nb.writeBigUInt64LE(BigInt.asUintN(64, BigInt(nonce)));
  return crypto.createHash('sha256').update(Buffer.concat([Buffer.from(seed), Buffer.from(walletBytes), nb])).digest();
}
function lz(h) { let n = 0; for (const b of h) { if (b === 0) { n += 8; continue; } n += Math.clz32(b) - 24; break; } return n; }
// ---- the work store ----
const mem = global.__mineMem || (global.__mineMem = { seen: new Map(), win: new Map(), recent: [] });
// Upstash Redis (Vercel Marketplace names its variables UPSTASH_REDIS_REST_* or KV_REST_API_*)
const UP = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL, UPT = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
async function redis(cmds) {
  const r = await fetchT(UP + '/pipeline', { method: 'POST', headers: { authorization: 'Bearer ' + UPT, 'content-type': 'application/json' }, body: JSON.stringify(cmds) }, 6000);
  const j = await r.json(); return j.map(x => x.result);
}
// The HMAC secret: MINE_SECRET when set. Otherwise the pool makes its own on first use and keeps it in Redis
// (SET NX, so every instance agrees on one value); nobody has to create or paste a key. Memory store: per process.
let secretP = null;
function ready() {
  if (process.env.MINE_SECRET || !UP) return Promise.resolve();
  if (!secretP) secretP = redis([['SET', 'mine:secret', crypto.randomBytes(32).toString('hex'), 'NX'], ['GET', 'mine:secret']])
    .then(([, s]) => { if (!/^[0-9a-f]{64}$/.test(s || '')) throw new Error('pool secret unavailable'); CFG.secret = s; })
    .catch(e => { secretP = null; throw e; });
  return secretP;
}
const winOf = t => Math.floor(t / CFG.windowMs);
async function credit(key, wallet, work, bits, hash) {
  const w = winOf(Date.now()), rec = JSON.stringify({ t: Date.now(), w: wallet, b: bits, h: String(hash || '').slice(0, 20) });
  if (UP) {
    const [fresh] = await redis([['SET', 'seen:' + key, '1', 'NX', 'EX', '900']]);
    if (fresh !== 'OK') return { dup: true };
    await redis([['HINCRBYFLOAT', 'w:' + w, wallet, String(work)], ['HINCRBY', 'p:' + w, wallet, '1'], ['EXPIRE', 'w:' + w, '172800'], ['EXPIRE', 'p:' + w, '172800'], ['HINCRBYFLOAT', 'life', wallet, String(work)], ['INCR', 'proofs'], ['LPUSH', 'recent', rec], ['LTRIM', 'recent', '0', '29']]);
    return { window: w };
  }
  if (mem.seen.has(key)) return { dup: true };
  mem.seen.set(key, Date.now()); if (mem.seen.size > 50000) mem.seen.clear();
  const e = mem.win.get(w) || { work: {}, proofs: {} }; e.work[wallet] = (e.work[wallet] || 0) + work; e.proofs[wallet] = (e.proofs[wallet] || 0) + 1; mem.win.set(w, e);
  for (const k of mem.win.keys()) if (k < w - 1440) mem.win.delete(k);
  mem.recent.unshift(JSON.parse(rec)); if (mem.recent.length > 30) mem.recent.length = 30;
  return { window: w };
}
// a window older than the last closed one can't change any more (credit always writes to the current window), so each
// instance reads it from Redis once and keeps it: a pool read costs a handful of commands instead of 120
const closed = global.__mineClosed || (global.__mineClosed = new Map());
async function windows(n) {
  const now = winOf(Date.now()), out = [];
  if (UP) {
    const need = []; for (let i = 0; i < n; i++) { const w = now - i; if (i < 2 || !closed.has(w)) need.push(w); }
    const cmds = []; need.forEach(w => cmds.push(['HGETALL', 'w:' + w], ['HGETALL', 'p:' + w]));
    const r = await redis(cmds), got = new Map();
    const obj = a => { const o = {}; for (let i = 0; i < (a || []).length; i += 2) o[a[i]] = +a[i + 1]; return o; };
    need.forEach((w, j) => { const e = { work: obj(r[2 * j]), proofs: obj(r[2 * j + 1]) }; got.set(w, e); if (w < now - 1) closed.set(w, e); });
    for (const k of closed.keys()) if (k <= now - n - 2) closed.delete(k);
    for (let i = 0; i < n; i++) out.push({ window: now - i, ...(got.get(now - i) || closed.get(now - i)) });
    return out;
  }
  for (let i = 0; i < n; i++) { const e = mem.win.get(now - i) || { work: {}, proofs: {} }; out.push({ window: now - i, ...e }); }
  return out;
}
// the latest accepted proofs, newest first
async function recent(n) {
  if (UP) { const [r] = await redis([['LRANGE', 'recent', '0', String(n - 1)]]); return (r || []).map(x => { try { return JSON.parse(x); } catch (e) { return null; } }).filter(Boolean); }
  return mem.recent.slice(0, n);
}
module.exports = { recent, fetchT, send, body, CFG, b58, ready, issue, open, digest, lz, credit, windows, winOf, store: UP ? 'redis' : 'memory' };
