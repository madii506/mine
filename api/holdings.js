// what a wallet holds: SOL and every token balance above zero (classic SPL and Token-2022, so xStocks count).
// Public chain data, read-only. MINE reads SOL and $MINE from it.
const L = require('./_lib');
const { rpc } = require('./_rpc');
const OK = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const PROGS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'];
module.exports = async (req, res) => {
  const owner = new URL(req.url, 'http://x').searchParams.get('owner');
  if (!OK.test(owner || '')) return L.send(res, 400, { error: 'owner address required' });
  try {
    const [bal, ...acc] = await Promise.all([rpc('getBalance', [owner, { commitment: 'confirmed' }]),
      ...PROGS.map(p => rpc('getTokenAccountsByOwner', [owner, { programId: p }, { encoding: 'jsonParsed', commitment: 'confirmed' }], 9000))]);
    const tokens = {};
    acc.forEach(r => (r && r.value || []).forEach(a => {
      const i = a.account && a.account.data && a.account.data.parsed && a.account.data.parsed.info; if (!i) return;
      const ui = +(i.tokenAmount && (i.tokenAmount.uiAmountString || i.tokenAmount.uiAmount)) || 0;
      if (ui > 0) tokens[i.mint] = (tokens[i.mint] || 0) + ui;
    }));
    L.send(res, 200, { owner, sol: bal.value / 1e9, tokens, at: Date.now() });
  } catch (e) { L.send(res, 502, { error: String(e.message || e) }); }
};
