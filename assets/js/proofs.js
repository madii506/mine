// MINE proofs page: the pool's latest accepted proofs, and an independent checker. The checker rebuilds the 72-byte
// preimage (seed || wallet || nonce LE) and hashes it with WebCrypto, so it shares no code with the miner.
(function () {
  const M = window.MINE, { $, esc } = M;
  const A58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  function b58(s) {
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s || '')) return null;
    let n = 0n; for (const c of s) n = n * 58n + BigInt(A58.indexOf(c));
    const out = new Uint8Array(32); for (let i = 31; i >= 0; i--) { out[i] = Number(n & 255n); n >>= 8n; }
    return n === 0n ? out : null;
  }
  const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  const zeros = h => { let z = 0; for (const b of h) { if (b === 0) { z += 8; continue; } z += Math.clz32(b) - 24; break; } return z; };

  // feed
  async function load() {
    try { const j = await M.api('/api/pool', {}, 9000); M.feed($('#pFeed'), j.recent, $('#pFeedN')); $('#fState').innerHTML = '<span class="dot on"></span>live · ' + (j.launched ? 'launched' : 'pre-launch'); }
    catch (e) { $('#fState').innerHTML = '<span class="dot"></span>pool offline'; }
  }
  load(); setInterval(() => { if (!document.hidden) load(); }, 5000);

  // checker (fields can arrive in the URL fragment from the miner's log, never in the query string)
  const q = new URLSearchParams(location.hash.slice(1));
  [['seed', '#kSeed'], ['wallet', '#kWallet'], ['nonce', '#kNonce'], ['bits', '#kBits']].forEach(([k, s]) => { if (q.get(k)) $(s).value = q.get(k); });
  async function check(e) {
    if (e) e.preventDefault();
    const seed = $('#kSeed').value.trim().toLowerCase(), wallet = $('#kWallet').value.trim(), nonceS = $('#kNonce').value.trim(), bits = parseInt($('#kBits').value, 10);
    if (!/^[0-9a-f]{64}$/.test(seed)) return M.toast('Seed must be 64 hex characters');
    const wb = b58(wallet); if (!wb) return M.toast('That is not a Solana address');
    let nonce; try { nonce = BigInt(nonceS); if (nonce < 0n || nonce >= 1n << 64n) throw 0; } catch (x) { return M.toast('Nonce must be a whole number below 2^64'); }
    const pre = new Uint8Array(72); pre.set(seed.match(/../g).map(x => parseInt(x, 16)), 0); pre.set(wb, 32);
    new DataView(pre.buffer).setBigUint64(64, nonce, true);
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', pre)), z = zeros(h), hx = hex(h);
    $('#kOut').hidden = false;
    $('#kPre').innerHTML = `<span class="s">${hex(pre.slice(0, 32))}</span><span class="w">${hex(pre.slice(32, 64))}</span><span class="n">${hex(pre.slice(64))}</span>`;
    let lead = 0; while (lead < hx.length && hx[lead] === '0') lead++;
    $('#kHash').innerHTML = `<z class="g">${hx.slice(0, lead)}</z>${hx.slice(lead, 24)}…`; $('#kHash').title = hx;
    $('#kZeros').textContent = z;
    const ok = isFinite(bits) ? z >= bits : null;
    $('#kVerdict').innerHTML = ok == null ? 'no target given' : ok ? `<span class="g">valid · meets ${bits} bits</span>` : `<span class="rd">not a proof at ${bits} bits</span>`;
    $('#kState').textContent = ok ? 'valid proof' : ok === false ? 'below target' : 'hashed';
  }
  $('#kForm').addEventListener('submit', check);
  if (q.get('seed') && q.get('wallet') && q.get('nonce')) check();
})();
