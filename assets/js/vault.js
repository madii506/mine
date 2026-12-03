// MINE vault page: make a checksummed Winternitz key in this tab, derive the vault's program address from its root,
// save it as a key file, read the vault's balance, sign a one-time close, and self-test the whole scheme.
(function () {
  const M = window.MINE, { $, $$, esc, short, fmtN } = M, C = M.CONFIG, PQ = window.PQ;
  let key = null, vault = null, saved = true, signed = null;
  const view = { done: 0, p: null, dig: null, t: 0, mode: 'idle' };

  // ---------- the chains canvas ----------
  const cv = $('#vChains'), LV = 22;
  function draw(now) {
    requestAnimationFrame(draw);
    if (document.hidden) return;
    const d = Math.min(devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
    const N = PQ.N, dx = W / N, top = 14, bot = H - 30, dy = (bot - top) / (LV - 1), ph = (now - view.t) / 1000;
    g.font = `500 ${Math.min(10, dx * .5)}px JBM`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < N; i++) {
      const x = dx * (i + .5), built = i < view.done;
      g.strokeStyle = built ? 'rgba(190,196,190,.18)' : 'rgba(190,196,190,.06)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, top); g.lineTo(x, bot); g.stroke();
      const r = view.dig ? Math.round((256 - view.dig[i]) / 256 * (LV - 1)) : -1;
      for (let j = 0; j < LV; j++) {
        const y = top + dy * j; let col = built ? 'rgba(190,196,190,.32)' : 'rgba(85,92,86,.35)', s = 2.2;
        if (i === view.done && view.mode === 'build') { const k = ((now / 18) % LV) | 0; if (j <= k) col = 'rgba(226,176,58,.75)'; }
        if (j === 0 && built) col = 'rgba(226,176,58,.55)';
        if (view.dig) {
          if (j < r) col = 'rgba(85,92,86,.5)';
          if (j === r && ph > .3) { col = '#e2b03a'; s = 3.6; }
          if (j > r && ph > .55 + (j - r) * .05) col = 'rgba(64,214,112,.85)';
        }
        if (j === LV - 1 && built) { s = 3.4; col = view.dig ? (ph > .6 + (LV - 1 - r) * .05 ? '#40d670' : col) : '#40d670'; }
        g.fillStyle = col; g.fillRect(x - s / 2, y - s / 2, s, s);
      }
      if (built && view.p) { g.fillStyle = i >= 32 ? 'rgba(226,176,58,.8)' : 'rgba(64,214,112,.75)'; g.fillText(PQ.hex(view.p[i].slice(0, 1)), x, bot + 16); }
    }
  }
  requestAnimationFrame(draw);

  // ---------- making and loading a vault ----------
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function build(seed, expect) {
    $('#vMake').disabled = true; view.dig = null; view.done = 0; view.p = []; view.mode = 'build'; $('#vChState').textContent = 'hashing chains…';
    // the whole key takes ~70 ms to hash; the canvas then lays the finished chains down one by one
    const t0 = performance.now(), p = [];
    const all = PQ.keygen(seed, (i, pi) => { p[i] = pi; }), ms0 = performance.now() - t0;
    for (let i = 0; i < PQ.N; i++) { view.p[i] = p[i]; view.done = i + 1; await sleep(26); }
    view.mode = 'idle';
    const pda = await PQ.findPda([all.root], C.vaultProgram), ms = Math.round(ms0);
    if (expect && (expect.vault !== pda.address || expect.root !== PQ.hex(all.root))) { $('#vMake').disabled = false; $('#vChState').textContent = 'key file does not match its vault'; M.toast('That key file does not match its own vault address'); return false; }
    key = all; vault = pda; signed = expect && expect.signed || null;
    $('#vChState').textContent = '8,704 Keccak links · ' + ms + ' ms';
    $('#vAddr').textContent = pda.address; $('#vAddr').classList.remove('dim');
    $('#vRoot').textContent = PQ.hex(all.root).slice(0, 8) + '…' + PQ.hex(all.root).slice(-8); $('#vRoot').title = PQ.hex(all.root);
    $('#vBump').textContent = pda.bump;
    ['#vSave', '#vCopy', '#vRead'].forEach(s => { $(s).disabled = false; });
    $('#vScan').href = 'https://solscan.io/account/' + pda.address; $('#vScan').removeAttribute('aria-disabled');
    $('#vState').innerHTML = '<span class="dot on"></span>' + (expect ? 'loaded' : 'new · not saved');
    $('#vMake').disabled = false; $('#vMake').textContent = 'Make another';
    $('#cSign').disabled = false; $('#cState').textContent = signed ? 'already signed once' : 'ready';
    readBal();
    return true;
  }
  $('#vMake').addEventListener('click', async () => {
    if (key && !saved && !confirmTwice()) return;
    saved = false; await build(crypto.getRandomValues(new Uint8Array(32)));
  });
  let armed = 0;
  function confirmTwice() { if (Date.now() - armed < 4000) return true; armed = Date.now(); M.toast('This vault is not saved. Click again to replace it.'); return false; }
  $('#vSave').addEventListener('click', () => {
    if (!key) return;
    const file = { app: 'MINE', kind: 'winternitz-vault', v: 1, scheme: 'keccak-256 links cut to 28 bytes · 34 chains (32 + 2 checksum) · 256 steps', program: C.vaultProgram, seed: PQ.hex(key.seed), root: PQ.hex(key.root), vault: vault.address, bump: vault.bump, created: new Date().toISOString(), signed };
    const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = 'mine-vault-' + vault.address.slice(0, 6) + '.json'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    saved = true; $('#vState').innerHTML = '<span class="dot on"></span>saved'; M.toast('Key file saved. Keep it offline.');
  });
  $('#vFile').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (j.kind !== 'winternitz-vault' || !/^[0-9a-f]{64}$/.test(j.seed || '')) throw new Error('not a MINE vault key file');
      if (j.program && j.program !== C.vaultProgram) throw new Error('made for another program');
      saved = true; await build(PQ.unhex(j.seed), j);
    } catch (err) { M.toast(String(err.message || err)); }
  });
  $('label[for="vFile"]').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#vFile').click(); } });
  $('#vCopy').addEventListener('click', () => vault && M.copy(vault.address, 'Vault address copied'));
  addEventListener('beforeunload', e => { if (key && !saved) { e.preventDefault(); e.returnValue = ''; } });

  // ---------- balance, read from mainnet through /api/vault ----------
  async function readBal() {
    if (!vault) return;
    $('#vBal').textContent = 'reading…'; $('#vOn').textContent = '…';
    try {
      const j = await M.api('/api/vault?address=' + encodeURIComponent(vault.address), {}, 10000);
      $('#vBal').textContent = fmtN(j.sol, 4) + ' SOL';
      $('#vOn').textContent = !j.exists ? 'not opened yet' : j.owner === C.vaultProgram ? 'open · vault program' : 'holds SOL · not opened';
    } catch (e) { $('#vBal').textContent = 'chain read failed'; $('#vOn').textContent = 'try again'; }
  }
  $('#vRead').addEventListener('click', readBal);

  // ---------- one-time close signature ----------
  M.wallet.on(() => { $('#cMine').hidden = !M.wallet.address; });
  $('#cMine').addEventListener('click', () => { if (M.wallet.address) $('#cTo').value = M.wallet.address; });
  $('#cForm').addEventListener('submit', e => {
    e.preventDefault(); if (!key) return M.toast('Make or load a vault first');
    const to = $('#cTo').value.trim(), msg = PQ.b58dec(to);
    if (!msg) return M.toast('That is not a Solana address');
    if (signed && signed.msg !== to) return M.toast('This key already signed for ' + short(signed.msg) + '. A Winternitz key signs once.');
    const { sig } = PQ.sign(key, msg);
    if (!PQ.verify(sig, msg, key.root)) return M.toast('Signature failed its own check');
    const data = PQ.cat([2], sig, [vault.bump]);
    signed = { msg: to, at: new Date().toISOString() }; saved = false;
    $('#cOut').hidden = false; $('#cMsg').textContent = short(to) + ' (32 bytes)'; $('#cLen').textContent = sig.length + ' bytes · verified'; $('#cData').textContent = data.length + ' bytes';
    $('#cCopy').onclick = () => M.copy(PQ.hex(data), 'Instruction data copied');
    $('#cState').textContent = 'signed · save the key file again';
    $('#vState').innerHTML = '<span class="dot au"></span>signed · not saved';
    view.dig = PQ.digits(msg); view.t = performance.now(); $('#vChState').textContent = 'close signature · gold = revealed link';
  });

  // ---------- self-test with a throwaway key ----------
  $('#tRun').addEventListener('click', async () => {
    const out = $('#tOut'), rows = [], add = (ok, t) => { rows.push(`<div class="${ok ? 'ok' : 'no'}"><i>${ok ? '✓' : '✗'}</i>${esc(t)}</div>`); out.innerHTML = rows.join(''); };
    $('#tRun').disabled = true; out.innerHTML = ''; $('#tState').textContent = 'running';
    await new Promise(r => setTimeout(r, 30));
    const kz = PQ.hex(PQ.keccak256(new Uint8Array(0)));
    add(kz === 'c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470', 'Keccak-256 matches the empty-input test vector');
    let t = performance.now(); const k = PQ.keygen(crypto.getRandomValues(new Uint8Array(32))); const tk = performance.now() - t;
    add(k.p.length === 34 && k.root.length === 32, `throwaway key: 34 chains in ${tk.toFixed(0)} ms`);
    const msg = crypto.getRandomValues(new Uint8Array(32)); t = performance.now(); const { sig, d } = PQ.sign(k, msg); const ts = performance.now() - t;
    add(sig.length === 952, `signed a random message: ${sig.length} bytes in ${ts.toFixed(0)} ms`);
    add(d[32] * 256 + d[33] === d.slice(0, 32).reduce((a, x) => a + 255 - x, 0), 'checksum digits match the message digits');
    t = performance.now(); const ok = PQ.verify(sig, msg, k.root); add(ok, `signature verifies against the root (${(performance.now() - t).toFixed(0)} ms)`);
    const m2 = msg.slice(); m2[0] ^= 1; add(!PQ.verify(sig, m2, k.root), 'one changed bit in the message is rejected');
    const s2 = sig.slice(); s2[500] ^= 1; add(!PQ.verify(s2, msg, k.root), 'one changed byte in the signature is rejected');
    const pda = await PQ.findPda([k.root], C.vaultProgram); add(!PQ.onCurve(pda.bytes), 'vault address is off the ed25519 curve (no private key exists)');
    const all = rows.every(r => r.startsWith('<div class="ok"'));
    $('#tState').innerHTML = all ? '<span class="g">all passed</span>' : '<span class="rd">failed</span>'; $('#tRun').disabled = false;
    if (!key) { view.p = k.p; view.done = 34; view.dig = d; view.t = performance.now(); $('#vChState').textContent = 'self-test key · gold = revealed link'; }
  });
})();
