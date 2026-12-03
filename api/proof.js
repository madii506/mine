// POST {token, nonce} -> recompute the hash, check it meets the challenge's target, credit 2^target of work to the
// wallet in this 60 s window. Duplicates, expired or forged challenges and short hashes earn nothing.
const L = require('./_lib');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return L.send(res, 405, { error: 'POST only' });
  try { await L.ready(); } catch (e) { return L.send(res, 502, { ok: false, reason: 'pool offline' }); }
  const b = await L.body(req), t = L.open(b.token);
  if (!t) return L.send(res, 400, { ok: false, reason: 'unknown challenge' });
  if (Date.now() > t.e) return L.send(res, 200, { ok: false, reason: 'expired' });
  const bits = t.m, wb = L.b58(t.w);
  let nonce; try { nonce = BigInt(String(b.nonce)); } catch (e) { return L.send(res, 200, { ok: false, reason: 'malformed' }); }
  if (nonce < 0n || nonce >= 1n << 64n) return L.send(res, 200, { ok: false, reason: 'malformed' });
  const h = L.digest(t.seed, wb, nonce), z = L.lz(h);
  if (z < bits) return L.send(res, 200, { ok: false, reason: 'below target', zeros: z, hash: h.toString('hex') });
  const work = Math.pow(2, bits);
  const c = await L.credit(t.id + ':' + nonce.toString(), t.w, work, bits, h.toString('hex'));
  if (c.dup) return L.send(res, 200, { ok: false, reason: 'duplicate' });
  L.send(res, 200, { ok: true, hash: h.toString('hex'), zeros: z, bits, credit: work, window: c.window, launched: L.CFG.launched });
};
