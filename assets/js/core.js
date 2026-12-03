// MINE core: config, helpers, the top bar, scroll reveals, count-ups, a toast. Every page loads this first.
(function () {
  const M = window.MINE = window.MINE || {};
  // Launch settings: fill ca (token mint) and x (handle) at launch. Empty values keep their UI hidden.
  M.CONFIG = {
    name: 'MINE', ca: '', x: '',
    vaultProgram: 'EvB3Ssbh15KNTH6rsE3qQnidimUBNvT8hypfxfZakZDn',   // checksummed Winternitz vault program on mainnet (open source, unaudited)
    holdUnit: 100000,             // $MINE a wallet must hold to mine (0.01% of a 1B supply)
    minBits: 24,                  // easiest proof the pool accepts: 24 leading zero bits
    windowSec: 60,                // rewards settle every 60 s window
    split: { miners: 80, burn: 10, infra: 10 },
    vaultCap: 0.1,                // SOL per vault while the vault program is unaudited
    qday: '2027-03-31T00:00:00Z', // Solana's date for post-quantum asset security on mainnet
  };
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtH = h => !isFinite(h) || h <= 0 ? '—' : h >= 1e9 ? (h / 1e9).toFixed(2) + ' GH/s' : h >= 1e6 ? (h / 1e6).toFixed(2) + ' MH/s' : h >= 1e3 ? (h / 1e3).toFixed(1) + ' kH/s' : Math.round(h) + ' H/s';
  const fmtN = (n, d = 0) => n == null || !isFinite(n) ? '—' : (+n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const short = a => a ? a.slice(0, 4) + '…' + a.slice(-4) : '';
  const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  const unhex = h => new Uint8Array((h.match(/../g) || []).map(x => parseInt(x, 16)));
  async function api(path, opt = {}, ms = 12000) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
    try {
      const r = await fetch(path, { ...opt, signal: c.signal, headers: { 'content-type': 'application/json', ...(opt.headers || {}) } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'http ' + r.status);
      return j;
    } finally { clearTimeout(t); }
  }
  Object.assign(M, { $, $$, esc, fmtH, fmtN, short, hex, unhex, api });
  M.RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- top bar ----------
  const here = location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
  const LINKS = [['/mine', 'Mine'], ['/rig', 'Rig'], ['/vault', 'Vault'], ['/pool', 'Pool'], ['/proofs', 'Proofs'], ['/descent#qday', 'Q-Day'], ['/docs', 'Docs']];
  const C0 = M.CONFIG, ext = (h, t, cls) => `<a class="btn sm ${cls}" href="${h}" target="_blank" rel="noopener">${t}</a>`;
  const BARE = document.body.hasAttribute('data-bare');
  const top = document.createElement('header'); top.className = 'top';
  top.innerHTML = `<a class="brand" href="/descent" aria-label="MINE home">mine<i></i></a>` +
    `<nav class="links" aria-label="Pages">${LINKS.map(([h, t]) => `<a href="${h}"${here === h ? ' class="on" aria-current="page"' : ''}>${t}</a>`).join('')}</nav>` +
    `<div class="right"><span class="clock" id="clock">--:--:-- UTC</span>` +
    (here !== '/mine' ? `<a class="btn pri sm nb-go" href="/mine"><i class="nb-dot"></i>Start mining</a>` : '') +
    (C0.ca ? ext('https://pump.fun/coin/' + C0.ca, 'Buy $MINE', 'au nb-buy') + ext('https://dexscreener.com/solana/' + C0.ca, 'Chart', 'sec nb-chart') : '') +
    (C0.x ? ext('https://x.com/' + C0.x, '𝕏', 'sec nb-x') : '') +
    `<button type="button" class="btn sec sm wbtn" data-wallet data-label="Connect">Connect</button>` +
    `<button type="button" class="nb-menu" aria-label="Menu" aria-expanded="false"><i></i><i></i></button></div>`;
  const sheet = document.createElement('nav'); sheet.className = 'sheet'; sheet.setAttribute('aria-label', 'Menu');
  sheet.innerHTML = LINKS.map(([h, t], i) => `<a href="${h}"${here === h ? ' class="on"' : ''}><span>${String(i + 1).padStart(2, '0')}</span>${t}</a>`).join('') +
    `<div class="sheet-b"><a class="btn pri" href="/mine">Start mining</a>${C0.ca ? `<a class="btn au" href="https://pump.fun/coin/${C0.ca}" target="_blank" rel="noopener">Buy $MINE</a>` : ''}${C0.x ? `<a class="btn sec" href="https://x.com/${C0.x}" target="_blank" rel="noopener">𝕏</a>` : ''}</div>`;
  if (!BARE) { document.body.prepend(top); document.body.appendChild(sheet); }
  const mb = top.querySelector('.nb-menu');
  const menu = on => { sheet.classList.toggle('on', on); mb.classList.toggle('on', on); mb.setAttribute('aria-expanded', on ? 'true' : 'false'); };
  mb.addEventListener('click', () => menu(!sheet.classList.contains('on')));
  sheet.addEventListener('click', e => { if (e.target.closest('a')) menu(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape') menu(false); });
  const clk = $('#clock'); const tick = () => { if (clk) clk.textContent = new Date().toISOString().slice(11, 19) + ' UTC'; };
  tick(); setInterval(tick, 1000);

  // ---------- reveals and count-ups ----------
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; e.target.classList.add('vis'); io.unobserve(e.target);
    if (e.target.dataset.count != null) countUp(e.target);
  }), { rootMargin: '0px 0px -8% 0px' }) : null;
  M.reveal = (root = document) => $$('.rv, [data-count]', root).forEach(el => io ? io.observe(el) : el.classList.add('vis'));
  function countUp(el) {
    const to = +el.dataset.count, d = +(el.dataset.dec || 0), suf = el.dataset.suf || '', t0 = performance.now(), dur = 1300;
    if (M.RM) { el.textContent = fmtN(to, d) + suf; return; }
    const step = now => { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = fmtN(to * e, d) + suf; if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  // live activity feed (home + pool + proofs): accepted proofs, plus a row for every cart (60 s window) that left
  // with work in it when the caller passes the pool's lastWindows. New rows slide in, times tick on their own.
  const seenFeed = new Set();
  M.feed = (el, list, cnt, wins) => {
    if (!el) return;
    const ago = t => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 60 ? s + 's ago' : s < 3600 ? Math.round(s / 60) + 'm ago' : Math.round(s / 3600) + 'h ago'; };
    const ev = (list || []).map(r => ({ t: r.t, r })).concat((wins || []).filter(w => w.work > 0).slice(0, 6).map(w => ({ t: (w.window + 1) * 60000, w }))).sort((a, b) => b.t - a.t).slice(0, 26);
    if (!ev.length) { el.innerHTML = '<div class="empty">No proofs yet. Every accepted proof lands here the second the pool checks it.</div>'; if (cnt) cnt.textContent = 'empty'; return; }
    if (cnt) cnt.textContent = (list || []).length + ' newest';
    const pl = (n, w) => fmtN(n) + ' ' + w + (n === 1 ? '' : 's');
    el.innerHTML = ev.map(({ t, r, w }) => {
      const k = r ? r.t + r.w + r.h : 'c' + w.window, fresh = !seenFeed.has(k); seenFeed.add(k);
      if (w) return `<div class="fr cart${fresh ? ' new' : ''}"><span data-t="${t}">${ago(t)}</span><span>cart left</span><span class="au">${pl(w.proofs, 'proof')}</span><span class="hx">${pl(w.miners, 'miner')} · ${fmtH(w.work / 60)}</span></div>`;
      let z = 0; while (z < r.h.length && r.h[z] === '0') z++;
      return `<div class="fr${fresh ? ' new' : ''}"><span data-t="${t}">${ago(t)}</span><span>${esc(short(r.w))}</span><span class="au">${r.b} bits</span><span class="hx"><z>${esc(r.h.slice(0, z))}</z>${esc(r.h.slice(z))}…</span></div>`;
    }).join('');
  };
  setInterval(() => $$('.fr span[data-t]').forEach(s => { const t = +s.dataset.t, x = Math.max(0, Math.round((Date.now() - t) / 1000)); s.textContent = x < 60 ? x + 's ago' : x < 3600 ? Math.round(x / 60) + 'm ago' : Math.round(x / 3600) + 'h ago'; }), 1000);
  M.toast = msg => {
    let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 2400);
  };
  M.copy = async (text, label = 'Copied') => { try { await navigator.clipboard.writeText(text); M.toast(label); } catch (e) { M.toast('Copy failed'); } };
  // ---------- living background: sparse hash trails falling behind every page (off under reduced motion) ----------
  if (!M.RM && !BARE) {
    const cv = document.createElement('canvas'); cv.className = 'bgfx'; cv.setAttribute('aria-hidden', 'true'); document.body.prepend(cv);
    const g = cv.getContext('2d'), HX = '0123456789abcdef', cw = 8, lh = 16; let W = 0, H = 0, cols = 0, trails = [], last = 0;
    const size = () => { const d = Math.min(devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight; cv.width = Math.round(W * d); cv.height = Math.round(H * d); g.setTransform(d, 0, 0, d, 0, 0); g.font = '500 12px JBM'; g.textBaseline = 'top'; cols = Math.floor(W / cw); };
    size(); addEventListener('resize', size);
    for (let k = 0; k < Math.min(18, W / 70); k++) trails.push({ c: (Math.random() * cols) | 0, y: Math.random() * H, v: 26 + Math.random() * 64, len: 4 + ((Math.random() * 10) | 0), s: (Math.random() * 999) | 0 });
    const frame = now => {
      requestAnimationFrame(frame);
      if (document.hidden || now - last < 42) return; const dt = Math.min(.1, (now - last) / 1000); last = now;
      g.clearRect(0, 0, W, H);
      if (trails.length < Math.min(34, W / 42) && Math.random() < .3) trails.push({ c: (Math.random() * cols) | 0, y: -30, v: 26 + Math.random() * 64, len: 4 + ((Math.random() * 10) | 0), s: (Math.random() * 999) | 0 });
      trails = trails.filter(t => t.y - t.len * lh < H);
      for (const t of trails) {
        t.y += t.v * dt;
        for (let i = 0; i < t.len; i++) {
          const y = Math.floor((t.y - i * lh) / lh) * lh; if (y < -lh || y > H) continue;
          g.fillStyle = i === 0 ? 'rgba(236,236,228,.24)' : `rgba(64,214,112,${.15 * (1 - i / t.len)})`;
          g.fillText(HX[(t.s + i * 7 + ((now / 110) | 0)) % 16], t.c * cw, y);
        }
      }
    };
    requestAnimationFrame(frame);
  }
  addEventListener('DOMContentLoaded', () => M.reveal());
  if (document.readyState !== 'loading') M.reveal();
})();
