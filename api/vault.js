// GET ?address= -> a vault's SOL balance and owner program, read from mainnet
const L = require('./_lib');
const { rpc } = require('./_rpc');
module.exports = async (req, res) => {
  const a = new URL(req.url, 'http://x').searchParams.get('address') || '';
  if (!L.b58(a)) return L.send(res, 400, { error: 'address required' });
  try {
    const info = await rpc('getAccountInfo', [a, { encoding: 'base64', commitment: 'confirmed' }]);
    const v = info && info.value;
    L.send(res, 200, { address: a, exists: !!v, lamports: v ? v.lamports : 0, sol: v ? v.lamports / 1e9 : 0, owner: v ? v.owner : null, at: Date.now() });
  } catch (e) { L.send(res, 502, { error: String(e.message || e) }); }
};
