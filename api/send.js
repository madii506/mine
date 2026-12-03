// POST {tx} -> forward a transaction your wallet already signed to Solana (for wallets that sign but do not send)
const L = require('./_lib');
const { rpc } = require('./_rpc');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return L.send(res, 405, { error: 'POST only' });
  const b = await L.body(req);
  if (!/^[A-Za-z0-9+/=]{100,8000}$/.test(b.tx || '')) return L.send(res, 400, { error: 'signed transaction required' });
  try { const sig = await rpc('sendTransaction', [b.tx, { encoding: 'base64', skipPreflight: false, maxRetries: 3 }], 12000); L.send(res, 200, { signature: sig }); }
  catch (e) { L.send(res, 502, { error: String(e.message || e) }); }
};
