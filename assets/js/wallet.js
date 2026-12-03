// MINE wallet: connect any Solana wallet through the Wallet Standard (Phantom, Solflare, Backpack and the rest).
// Connecting shares your public address with this page and nothing else. Every swap is shown and signed in your wallet.
(function () {
  const W = window.MINE || (window.MINE = {});
  const KEY = 'mine:wallet', CHAIN = 'solana:mainnet';
  const list = [], subs = new Set();
  let cur = null, acct = null, holdings = null, hAt = 0;
  const store = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
  const saved = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const short = a => a ? a.slice(0, 4) + '…' + a.slice(-4) : '';
  const emit = () => { subs.forEach(f => { try { f(); } catch (e) {} }); paint(); };

  // ---------- discovery (Wallet Standard) ----------
  function add(w) {
    try {
      if (!w || list.includes(w) || !w.features || !w.features['standard:connect']) return;
      if (!(w.chains || []).some(c => String(c).startsWith('solana:'))) return;
      if (list.some(x => x.name === w.name)) return;
      list.push(w); renderList();
      if (!cur && saved() === w.name) connect(w, true).catch(() => {});
    } catch (e) {}
  }
  const api = { register(...ws) { ws.forEach(add); return () => {}; } };
  addEventListener('wallet-standard:register-wallet', e => { try { e.detail(api); } catch (er) {} });
  try { dispatchEvent(new CustomEvent('wallet-standard:app-ready', { detail: api })); } catch (e) {}

  async function connect(w, silent) {
    const r = await w.features['standard:connect'].connect(silent ? { silent: true } : undefined);
    const a = (r && r.accounts && r.accounts[0]) || (w.accounts && w.accounts[0]);
    if (!a) throw new Error('The wallet returned no account');
    cur = w; acct = a; holdings = null; store(KEY, w.name);
    const ev = w.features['standard:events'];
    if (ev && !w._wrld) {
      w._wrld = true;
      ev.on('change', ch => { if (cur !== w || !ch || !('accounts' in ch)) return; if (ch.accounts && ch.accounts.length) { acct = ch.accounts[0]; holdings = null; } else { cur = acct = null; } emit(); });
    }
    emit(); refresh(); return a.address;
  }
  async function disconnect() {
    const w = cur; cur = acct = null; holdings = null; store(KEY, null); emit();
    try { w && w.features['standard:disconnect'] && await w.features['standard:disconnect'].disconnect(); } catch (e) {}
  }
  // what the wallet holds (SOL plus tokens), from our read-only API
  async function refresh(force) {
    if (!acct) return null;
    if (!force && holdings && Date.now() - hAt < 15000) return holdings;
    try {
      const r = await fetch('/api/holdings?owner=' + encodeURIComponent(acct.address), { cache: 'no-store' });
      const j = await r.json(); if (!r.ok) throw new Error(j.error || 'http ' + r.status);
      if (acct && j.owner === acct.address) { holdings = j; hAt = Date.now(); emit(); }
    } catch (e) { holdings = holdings || { error: String(e.message || e) }; emit(); }
    return holdings;
  }

  // ---------- signing ----------
  const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  function b58(bytes) {
    const d = [0]; for (const b of bytes) { let c = b; for (let i = 0; i < d.length; i++) { c += d[i] << 8; d[i] = c % 58; c = (c / 58) | 0; } while (c) { d.push(c % 58); c = (c / 58) | 0; } }
    let s = ''; for (const b of bytes) { if (b) break; s += '1'; } for (let i = d.length - 1; i >= 0; i--) s += B58[d[i]]; return s;
  }
  const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const toB64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
  async function signAndSend(b64) {
    if (!cur || !acct) throw new Error('Connect a wallet first');
    const tx = fromB64(b64), f = cur.features['solana:signAndSendTransaction'];
    if (f) { const [r] = await f.signAndSendTransaction({ account: acct, chain: CHAIN, transaction: tx }); return typeof r.signature === 'string' ? r.signature : b58(r.signature); }
    const s = cur.features['solana:signTransaction'];
    if (!s) throw new Error('This wallet cannot sign Solana transactions here');
    const [r] = await s.signTransaction({ account: acct, chain: CHAIN, transaction: tx });
    const res = await fetch('/api/send', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tx: toB64(r.signedTransaction) }) });
    const j = await res.json(); if (!res.ok || !j.sig) throw new Error(j.error || 'Could not send'); return j.sig;
  }

  // ---------- the picker ----------
  let modal = null;
  function renderList() {
    if (!modal) return;
    const box = modal.querySelector('.wm-list'), mob = matchMedia('(pointer: coarse)').matches, here = encodeURIComponent(location.href), ref = encodeURIComponent(location.origin);
    if (list.length) {
      box.innerHTML = list.map((w, i) => `<button type="button" class="wm-w" data-i="${i}">${w.icon ? `<img src="${esc(w.icon)}" alt="" width="28" height="28">` : '<i></i>'}<span>${esc(w.name)}</span><em>Detected</em></button>`).join('');
    } else {
      box.innerHTML = `<p class="wm-none">No Solana wallet found in this browser.</p>` + (mob
        ? `<a class="wm-w" href="https://phantom.app/ul/browse/${here}?ref=${ref}"><i></i><span>Open in Phantom</span><em>↗</em></a><a class="wm-w" href="https://solflare.com/ul/v1/browse/${here}?ref=${ref}"><i></i><span>Open in Solflare</span><em>↗</em></a>`
        : `<a class="wm-w" href="https://phantom.com/download" target="_blank" rel="noopener"><i></i><span>Get Phantom</span><em>↗</em></a><a class="wm-w" href="https://solflare.com/download" target="_blank" rel="noopener"><i></i><span>Get Solflare</span><em>↗</em></a><a class="wm-w" href="https://backpack.app/downloads" target="_blank" rel="noopener"><i></i><span>Get Backpack</span><em>↗</em></a>`);
    }
  }
  function open() {
    if (!modal) {
      modal = document.createElement('div'); modal.className = 'wmodal'; modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-label', 'Connect a wallet');
      modal.innerHTML = '<div class="wm-box"><div class="wm-h"><span>Connect a wallet</span><button type="button" class="wm-x" aria-label="Close">✕</button></div><div class="wm-list"></div><p class="wm-err" aria-live="polite"></p></div>';
      document.body.appendChild(modal);
      modal.addEventListener('click', async e => {
        if (e.target === modal || e.target.closest('.wm-x')) return close();
        const b = e.target.closest('button.wm-w'); if (!b) return;
        const w = list[+b.dataset.i], err = modal.querySelector('.wm-err');
        b.classList.add('busy'); err.textContent = '';
        try { await connect(w); close(); } catch (er) { err.textContent = (er && er.message) || 'Connection was cancelled'; } finally { b.classList.remove('busy'); }
      });
      addEventListener('keydown', e => { if (e.key === 'Escape' && modal.classList.contains('on')) close(); });
    }
    renderList(); modal.classList.add('on');
    const f = modal.querySelector('.wm-w'); f && setTimeout(() => f.focus(), 30);
  }
  function close() { modal && modal.classList.remove('on'); }

  // ---------- every [data-wallet] button on the page, and its small menu ----------
  let menu = null;
  function paint() {
    document.querySelectorAll('[data-wallet]').forEach(b => {
      b.classList.toggle('on', !!acct);
      b.innerHTML = acct ? `<i class="wd"></i>${esc(short(acct.address))}` : (b.dataset.label || 'Connect');
      b.setAttribute('aria-label', acct ? 'Wallet ' + acct.address : 'Connect a wallet');
    });
    if (menu && menu.classList.contains('on')) fillMenu();
  }
  function fillMenu() {
    if (!acct) { menu.classList.remove('on'); return; }
    const h = holdings, ca = (W.CONFIG || {}).ca;
    const rows = h && !h.error ? [['SOL', h.sol, null]].concat(ca ? [['$MINE', (h.tokens || {})[ca] || 0, null]] : []) : [];
    const f = v => v == null ? '—' : (+v).toLocaleString('en-US', { maximumFractionDigits: 4 });
    menu.innerHTML = `<div class="wmn-a"><span>${esc(cur ? cur.name : '')}</span><code>${esc(acct.address)}</code></div>` +
      `<div class="wmn-h">${!h ? '<p class="wmn-m">Reading the chain…</p>' : h.error ? '<p class="wmn-m">Balances unavailable right now.</p>' :
        rows.map(r => `<div class="wmn-r"><b>${esc(r[0])}</b><span>${f(r[1])}</span><em>${r[2] ? '$' + r[2].toLocaleString('en-US', { maximumFractionDigits: 2 }) : '—'}</em></div>`).join('')}</div>` +
      `<div class="wmn-b"><button type="button" data-wcopy>Copy address</button><a href="https://solscan.io/account/${esc(acct.address)}" target="_blank" rel="noopener">Solscan ↗</a><button type="button" data-wout>Disconnect</button></div>`;
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-wallet]');
    if (b) {
      e.preventDefault();
      if (!acct) return open();
      if (!menu) { menu = document.createElement('div'); menu.className = 'wmenu'; document.body.appendChild(menu); }
      if (menu.classList.contains('on')) { menu.classList.remove('on'); return; }
      fillMenu(); const r = b.getBoundingClientRect();
      menu.style.top = Math.round(r.bottom + 8) + 'px'; menu.style.right = Math.max(8, Math.round(innerWidth - r.right)) + 'px';
      menu.classList.add('on'); refresh();
      if (W.feed && !W._wfeed) { W._wfeed = true; W.feed.on(() => { if (menu && menu.classList.contains('on')) fillMenu(); }); }
      return;
    }
    if (e.target.closest('[data-wout]')) { menu && menu.classList.remove('on'); return disconnect(); }
    if (e.target.closest('[data-wcopy]') && acct) {
      const t = e.target.closest('[data-wcopy]'); const done = () => { t.textContent = 'Copied'; setTimeout(() => { t.textContent = 'Copy address'; }, 1300); };
      navigator.clipboard ? navigator.clipboard.writeText(acct.address).then(done, done) : done(); return;
    }
    if (menu && menu.classList.contains('on') && !e.target.closest('.wmenu')) menu.classList.remove('on');
  });
  document.addEventListener('DOMContentLoaded', paint);

  W.wallet = {
    list, open, connect, disconnect, refresh, signAndSend, short,
    get address() { return acct ? acct.address : null; }, get name() { return cur ? cur.name : null; }, get holdings() { return holdings; },
    on(f) { subs.add(f); try { f(); } catch (e) {} return () => subs.delete(f); },
  };
})();
