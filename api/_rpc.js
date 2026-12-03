// one JSON-RPC helper for Solana mainnet: your own RPC_URL first if set, then the public endpoints
const L = require('./_lib');
const RPCS = () => [process.env.RPC_URL, 'https://api.mainnet-beta.solana.com', 'https://solana-rpc.publicnode.com'].filter(Boolean);
async function rpc(method, params = [], ms = 7000) {
  let last;
  for (const url of RPCS()) {
    try {
      const r = await L.fetchT(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }, ms);
      const j = await r.json(); if (j.error) throw new Error(j.error.message || 'rpc error'); return j.result;
    } catch (e) { last = e; }
  }
  throw last || new Error('no rpc');
}
module.exports = { rpc };
