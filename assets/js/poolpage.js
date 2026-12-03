// MINE pool page: /api/pool every 5 s. Rate, miners, proofs, a chart of the last 60 windows, leaders, your rank.
(function () {
  const M = window.MINE, { $, esc, short, fmtH, fmtN } = M;
  const fmtWork = w => !(w > 0) ? '0' : w >= 1e12 ? (w / 1e12).toFixed(2) + 'T' : w >= 1e9 ? (w / 1e9).toFixed(2) + 'G' : w >= 1e6 ? (w / 1e6).toFixed(1) + 'M' : w >= 1e3 ? (w / 1e3).toFixed(1) + 'k' : String(Math.round(w));
  let data = null, skew = 0, hover = -1;
  const me = () => M.wallet.address || (() => { try { return localStorage.getItem('mine:addr'); } catch (e) { return null; } })();
  async function load() {
    try {
      data = await M.api('/api/pool', {}, 9000); skew = (data.at || Date.now()) - Date.now();
      $('#qState').innerHTML = '<span class="dot on"></span>live · ' + (data.store === 'redis' ? 'shared store' : 'local store');
      $('#qPhase').textContent = data.launched ? 'live' : 'pre-launch'; $('#qPhase').className = 'chip ' + (data.launched ? 'g' : 'au');
      $('#qRate').textContent = data.rate > 0 ? fmtH(data.rate) : '0 H/s';
      $('#qMiners').textContent = fmtN(data.miners); $('#qProofs').textContent = fmtN(data.proofsPerMin);
      $('#qWin').textContent = fmtN(data.window.proofs) + (data.window.proofs === 1 ? ' proof' : ' proofs');
      const L = data.leaders || [], you = me();
      $('#qLeadN').textContent = L.length ? L.length + ' wallets' : 'empty';
      $('#qLead').innerHTML = L.length ? `<table class="lb-t"><thead><tr><th>#</th><th>Wallet</th><th>Work</th><th>Share</th></tr></thead><tbody>${L.map((r, i) => `<tr${r.wallet === you ? ' class="you"' : ''}><td>${i + 1}</td><td class="mono"><a href="https://solscan.io/account/${esc(r.wallet)}" target="_blank" rel="noopener">${esc(short(r.wallet))}</a></td><td>${fmtWork(r.work)}</td><td class="g">${(r.share * 100).toFixed(2)}%</td></tr>`).join('')}</tbody></table>`
        : '<div class="empty">No proofs in the last hour.<br>The board fills the moment someone mines. <a class="g" href="/mine">Start mining →</a></div>';
      const i = you ? L.findIndex(r => r.wallet === you) : -1;
      $('#qYouA').textContent = you ? short(you) : 'connect or mine first';
      $('#qYouW').textContent = i >= 0 ? fmtWork(L[i].work) + ' hashes' : you ? 'no proofs this hour' : '—';
      $('#qYouP').textContent = i >= 0 ? (L[i].share * 100).toFixed(2) + '%' : '—';
      $('#qYouR').textContent = i >= 0 ? '#' + (i + 1) + ' of ' + L.length : '—';
      $('#qYouS').textContent = you ? (i >= 0 ? 'mining' : 'idle') : 'not connected';
      M.feed($('#pFeed'), data.recent, $('#pFeedN'), data.lastWindows);
      const ws = (data.lastWindows || []).concat([data.window]), peak = Math.max(0, ...ws.map(w => w.work));
      $('#qPeak').textContent = peak ? 'peak ' + fmtWork(peak) : 'quiet';
    } catch (e) {
      $('#qState').innerHTML = '<span class="dot"></span>offline';
      if (!data) $('#qLead').innerHTML = '<div class="empty">The pool did not answer.<br><button type="button" class="g" id="qRetry">Retry ↻</button></div>';
      const r = $('#qRetry'); if (r) r.onclick = load;
    }
  }
  load(); setInterval(() => { if (!document.hidden) load(); }, 5000);
  M.wallet.on(() => { if (data) load(); });
  setInterval(() => { const left = 60000 - ((Date.now() + skew) % 60000); $('#qWinS').textContent = 'closes in ' + Math.ceil(left / 1000) + ' s'; }, 250);

  // chart: 60 windows, oldest on the left; bars = work, dots = miners
  const cv = $('#qChart');
  cv.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); hover = Math.floor((e.clientX - r.left - 40) / ((r.width - 52) / 60)); });
  cv.addEventListener('pointerleave', () => { hover = -1; });
  function draw() {
    requestAnimationFrame(draw);
    if (document.hidden) return;
    const d = Math.min(devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
    const ws = data ? (data.lastWindows || []).slice(0, 59).reverse().concat([{ ...data.window, now: true }]) : [], n = 60, x0 = 40, x1 = W - 12, y0 = 16, y1 = H - 30, bw = (x1 - x0) / n;
    const mx = Math.max(1, ...ws.map(w => w.work));
    g.font = '500 10px JBM'; g.textBaseline = 'middle';
    for (let k = 0; k <= 4; k++) { const y = y1 - (y1 - y0) * k / 4; g.strokeStyle = 'rgba(190,196,190,.07)'; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); g.fillStyle = 'rgba(122,130,123,.8)'; g.textAlign = 'right'; g.fillText(k ? fmtWork(mx * k / 4) : '0', x0 - 6, y); }
    for (let i = 0; i < n; i++) {
      const w = ws[i - (n - ws.length)], x = x0 + i * bw;
      if (!w) { g.fillStyle = 'rgba(85,92,86,.25)'; g.fillRect(x + 1, y1 - 1, bw - 2, 1); continue; }
      const h = w.work / mx * (y1 - y0), on = i === hover;
      g.fillStyle = on ? '#e2b03a' : w.now ? 'rgba(226,176,58,.75)' : w.work ? 'rgba(64,214,112,.8)' : 'rgba(85,92,86,.35)'; g.fillRect(x + 1, y1 - Math.max(1, h), Math.max(1, bw - 2), Math.max(1, h));
    }
    g.textAlign = 'left'; g.fillStyle = 'rgba(122,130,123,.8)'; g.fillText('60 min ago', x0, y1 + 16); g.textAlign = 'right'; g.fillText('now', x1, y1 + 16);
    if (hover >= 0 && hover < n) {
      const w = ws[hover - (n - ws.length)];
      if (w) { const txt = `${w.now ? 'this window · ' : ''}${fmtWork(w.work)} hashes · ${w.proofs} proofs · ${w.miners} miners`; g.font = '600 11px JBM'; const tw = g.measureText(txt).width + 16, x = Math.min(x1 - tw, Math.max(x0, x0 + hover * bw - tw / 2)); g.fillStyle = '#101310'; g.fillRect(x, y0, tw, 22); g.strokeStyle = 'rgba(226,176,58,.6)'; g.strokeRect(x + .5, y0 + .5, tw - 1, 21); g.fillStyle = '#efe4c4'; g.textAlign = 'left'; g.fillText(txt, x + 8, y0 + 11); }
    }
  }
  requestAnimationFrame(draw);
})();
