// POST {wallet, bits?} -> a signed challenge tied to that wallet at a fixed target (24..40 bits, the client asks for
// one that lands a proof every few seconds). The browser hashes SHA-256(seed || wallet || nonce).
const L = require('./_lib');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return L.send(res, 405, { error: 'POST only' });
  const b = await L.body(req), wallet = String(b.wallet || '');
  if (!L.b58(wallet)) return L.send(res, 400, { error: 'a Solana wallet address is required' });
  try { await L.ready(); } catch (e) { return L.send(res, 502, { error: 'pool store offline' }); }
  L.send(res, 200, { ...L.issue(wallet, b.bits), launched: L.CFG.launched, store: L.store });
};
