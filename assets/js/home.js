// MINE home: the descent. Depth rail, a live SHA-256 stream, the device test, thread lanes, the fee carts, curve vs
// hash chains, the Q-Day countdown and the pool's own numbers. Every figure is computed in this tab or read from /api.
(function () {
  const M = window.MINE, { $, $$, fmtH, fmtN, short, esc } = M, C = M.CONFIG, RM = M.RM;
  const watch = (el, cb) => { if (!el) return; if (!('IntersectionObserver' in window)) return cb(true); new IntersectionObserver(es => cb(es[0].isIntersecting), { rootMargin: '80px' }).observe(el); };
  const fit = cv => {
    const d = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); return { g, w, h };
  };
  const rnd = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const HEX = '0123456789abcdef';
  const fmtWork = w => !(w > 0) ? '0' : w >= 1e12 ? (w / 1e12).toFixed(2) + 'T' : w >= 1e9 ? (w / 1e9).toFixed(2) + 'G' : w >= 1e6 ? (w / 1e6).toFixed(1) + 'M' : w >= 1e3 ? (w / 1e3).toFixed(1) + 'k' : String(Math.round(w));

  // ---------- hero shaft ----------
  // the tunnel runs deep; the cells behind the hero's text dim (the calm zone) so the type always reads,
  // and scrolling kicks the shaft forward: you descend
  const heroIn = $('.hero .in'), heroCv = $('#shaft');
  let calmR = null;
  const calmMeasure = () => { if (!heroIn || !heroCv) return; const a = heroIn.getBoundingClientRect(), b = heroCv.getBoundingClientRect(); calmR = { x0: a.left - b.left - 16, y0: a.top - b.top - 12, x1: a.right - b.left + 16, y1: a.bottom - b.top + 12 }; };
  const darkFor = () => innerWidth < 700 ? [0.2, 0.1] : [0.17, 0.13];
  const shaft = heroCv && M.Shaft ? M.Shaft(heroCv, { dark: darkFor(), calm: () => calmR }) : null;
  calmMeasure(); addEventListener('load', calmMeasure); setTimeout(calmMeasure, 1700);
  if (shaft) addEventListener('resize', () => { shaft.dark = darkFor(); calmMeasure(); });
  let lastY = scrollY;
  addEventListener('scroll', () => { const dy = Math.abs(scrollY - lastY); lastY = scrollY; if (shaft && scrollY < innerHeight * 1.2) shaft.boost = dy * .035; }, { passive: true });

  // headings: each word rises out of its own mask when the heading scrolls in
  $$('h2.h').forEach(h => {
    let i = 0; const out = document.createDocumentFragment();
    const wrap = node => { const w = document.createElement('span'); w.className = 'w'; const inner = document.createElement('span'); inner.style.setProperty('--wi', i++); inner.appendChild(node); w.appendChild(inner); out.appendChild(w); };
    [...h.childNodes].forEach(n => {
      if (n.nodeType === 3) n.textContent.split(/(\s+)/).forEach(part => { if (!part) return; if (/^\s+$/.test(part)) out.appendChild(document.createTextNode(' ')); else wrap(document.createTextNode(part)); });
      else wrap(n.cloneNode(true));
    });
    h.textContent = ''; h.appendChild(out); h.classList.add('wsplit');
  });

  // ---------- depth rail ----------
  const lv = $$('.lvl[data-depth]'), MAXD = 512;
  const rail = document.createElement('aside'); rail.className = 'rail'; rail.setAttribute('aria-hidden', 'true');
  let rh = '<div class="scale">';
  for (let d = 0; d <= MAXD; d += 16) rh += `<i class="tk ${d % 64 ? 'sm' : 'lg'}" style="top:${d / MAXD * 100}%"></i>`;
  lv.forEach(s => { rh += `<div class="lb" style="top:${s.dataset.depth / MAXD * 100}%"><b>${s.dataset.name}</b><span class="dv">${s.dataset.depth === '0' ? '0 m' : '−' + s.dataset.depth + ' m'}</span></div>`; });
  rh += '<i class="cable"></i><div class="cage"><i></i></div></div>';
  rail.innerHTML = rh; document.body.appendChild(rail);
  const cage = $('.cage', rail), cable = $('.cable', rail), lbs = $$('.lb', rail), dvs = lbs.map(l => $('.dv', l)), own = dvs.map(d => d.textContent);
  let tops = [];
  const measure = () => { tops = lv.map(s => s.getBoundingClientRect().top + scrollY); };
  const onScroll = () => {
    if (!tops.length) measure();
    const lead = innerHeight * .35, y = scrollY + Math.min(lead, scrollY); let i = 0;
    while (i < lv.length - 1 && y >= tops[i + 1]) i++;
    const last = i === lv.length - 1, d0 = +lv[i].dataset.depth;
    const k = last ? 0 : Math.max(0, Math.min(1, (y - tops[i]) / (tops[i + 1] - tops[i])));
    const d = last ? d0 : d0 + (+lv[i + 1].dataset.depth - d0) * k, pct = d / MAXD * 100;
    cage.style.top = pct + '%'; cable.style.height = pct + '%';
    lbs.forEach((l, j) => { l.classList.toggle('on', j === i); const tx = j === i ? (d < .5 ? '0' : '−' + Math.round(d)) + ' m' : own[j]; if (dvs[j].textContent !== tx) dvs[j].textContent = tx; });
  };
  let swT = 0, swY = scrollY; const cageI = $('.cage i', rail);
  addEventListener('scroll', () => { onScroll(); const v = scrollY - swY; swY = scrollY; cageI.style.transform = `rotate(${Math.max(-14, Math.min(14, v * .35))}deg)`; clearTimeout(swT); swT = setTimeout(() => { cageI.style.transform = ''; }, 140); }, { passive: true });
  addEventListener('resize', () => { measure(); onScroll(); });
  addEventListener('load', () => { measure(); onScroll(); });
  measure(); onScroll();

  // ---------- 01: live SHA-256 stream (real hashes, random seed, this tab) ----------
  const stream = $('#stream'), sCount = $('#sCount');
  if (stream && window.SHA) {
    const pre = new Uint8Array(64); crypto.getRandomValues(pre);
    const mid = SHA.midstate(pre), out = new Int32Array(8);
    let lo = (Math.random() * 4294967296) >>> 0, total = 0, on = false;
    watch(stream, v => { on = v; });
    const hx = hex => { let z = 0; while (z < hex.length && hex[z] === '0') z++; return `<z>${hex.slice(0, z)}</z>${hex.slice(z)}`; };
    const row = (nonce, hex, bits, hit) => {
      const d = document.createElement('div'); d.className = 'hr' + (hit ? ' hit' : '');
      d.innerHTML = `<span>${String(nonce).padStart(10, '0')}</span><span class="hx">${hx(hex)}</span><span class="bits">${hit ? '★ ' : ''}${bits}</span>`;
      stream.prepend(d); while (stream.children.length > 24) stream.lastChild.remove();
    };
    const tick = () => {
      if (on && !document.hidden) {
        let best = -1, bLo = 0, bHex = '';
        for (let k = 0; k < 6000; k++) {
          SHA.hashNonce(mid, lo | 0, 0, out);
          if ((out[0] >>> 0) < 65536) { const z = SHA.lz(out); if (z > best) { best = z; bLo = lo; bHex = SHA.hexOf(out); } }
          lo = (lo + 1) >>> 0;
        }
        total += 6000;
        SHA.hashNonce(mid, (lo - 1) | 0, 0, out);
        row((lo - 1) >>> 0, SHA.hexOf(out), SHA.lz(out), false);
        if (best >= 16) row(bLo, bHex, best, true);
        sCount.textContent = fmtN(total);
      }
      setTimeout(tick, RM ? 900 : 170);
    };
    tick();
  }
  const steps = $$('#steps .s4'); let si = 0;
  if (steps.length && !RM) setInterval(() => { steps.forEach((s, i) => s.classList.toggle('on', i === si)); si = (si + 1) % steps.length; }, 2200);

  // ---------- 02: the rig (device probe + benchmark in real workers) ----------
  const threads = Math.max(1, Math.min(navigator.hardwareConcurrency || 4, 16));
  $('#rThreads').textContent = threads;
  (async () => {
    const el = $('#rGpu'), note = $('#rGpuNote');
    if (!navigator.gpu) { el.textContent = 'no'; note.textContent = 'CPU threads only'; return; }
    try {
      const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); if (!ad) throw new Error('none');
      el.textContent = 'yes'; el.classList.add('g');
      const info = ad.info || (ad.requestAdapterInfo ? await ad.requestAdapterInfo().catch(() => null) : null);
      note.textContent = ((info && (info.description || info.vendor || info.architecture)) || 'adapter ready').slice(0, 30);
    } catch (e) { el.textContent = 'no'; note.textContent = 'no GPU adapter'; }
  })();
  let benching = false, laneRates = [], lanesRun = false;
  const lanesState = v => { lanesRun = v; const s = $('#lanesState'); if (s) s.innerHTML = v ? '<span class="dot on"></span>hashing' : '<span class="dot"></span>' + (laneRates.length ? 'measured' : 'idle'); };
  async function bench() {
    if (benching) return; benching = true; lanesState(true);
    const btn = [$('#tTest'), $('#rTest')]; btn.forEach(b => b && (b.disabled = true));
    $('#tRate').textContent = 'testing…'; $('#tDot').className = 'dot au'; $('#rTest').textContent = 'Testing…';
    const ws = [], res = [];
    try {
      await Promise.all(Array.from({ length: threads }, (_, i) => new Promise((ok, no) => {
        const w = new Worker('/assets/js/miner-worker.js'); ws.push(w);
        w.onmessage = e => { if (e.data && e.data.cmd === 'bench') { res[i] = e.data; ok(); } };
        w.onerror = e => no(e); w.postMessage({ cmd: 'bench', ms: 1500 });
      })));
      laneRates = res.map(r => r.n / (r.ms / 1000));
      const total = laneRates.reduce((a, b) => a + b, 0), one = laneRates[0], every = Math.pow(2, 24) / total;
      $('#tRate').textContent = fmtH(total); $('#tDot').className = 'dot on';
      $('#rOne').textContent = fmtH(one); $('#rAll').textContent = fmtH(total);
      $('#rEvery').textContent = 'a 24-bit proof every ' + (every < 1 ? '<1 s' : every < 120 ? every.toFixed(1) + ' s' : (every / 60).toFixed(1) + ' min');
      if (navigator.gpu && M.GPU) {
        $('#tRate').textContent = fmtH(total) + ' + GPU…'; $('#rGpuNote').textContent = 'measuring…';
        const r = await M.GPU.bench(1400);
        if (r.rate > 0) { $('#rGpu').textContent = fmtH(r.rate); $('#rGpu').classList.add('g'); $('#rGpuNote').textContent = 'measured · ' + (M.GPU.name || 'GPU'); $('#tRate').textContent = fmtH(total + r.rate); const ev2 = Math.pow(2, 24) / (total + r.rate); $('#rEvery').textContent = 'with GPU: a 24-bit proof every ' + (ev2 < 1 ? '<1 s' : ev2.toFixed(1) + ' s'); }
        else { $('#tRate').textContent = fmtH(total); $('#rGpuNote').textContent = (r.note || 'GPU unavailable').slice(0, 30); }
      }
      try { localStorage.setItem('mine:bench', JSON.stringify({ total, one, threads, at: Date.now() })); } catch (e) {}
    } catch (e) { $('#tRate').textContent = 'test failed'; $('#tDot').className = 'dot'; }
    finally { ws.forEach(w => w.terminate()); benching = false; lanesState(false); btn.forEach(b => b && (b.disabled = false)); $('#rTest').textContent = 'Test again'; }
  }
  $('#tTest').addEventListener('click', bench); $('#rTest').addEventListener('click', bench);

  const lanes = $('#lanes');
  if (lanes) {
    let on = false, off = 0; watch(lanes, v => { on = v; });
    const draw = () => {
      requestAnimationFrame(draw);
      if (!on || document.hidden) return;
      const { g, w, h } = fit(lanes);
      g.fillStyle = '#070807'; g.fillRect(0, 0, w, h);
      const n = threads, lh = (h - 16) / n, fs = n > 12 ? 10 : 11.5, rh = fs * 1.5, per = Math.max(1, Math.floor(lh / rh)), cw = fs * .62;
      g.font = `500 ${fs}px JBM`; g.textBaseline = 'middle';
      off += RM ? 0 : lanesRun ? 1.6 : .12;
      const x0 = 46, x1 = w - 96, cols = Math.max(4, Math.floor((x1 - x0) / cw));
      for (let i = 0; i < n; i++) {
        const yTop = 8 + lh * i, ya = yTop + (lh - per * rh) / 2 + rh / 2, sp = 1 + (i % 4) * .18, sh = Math.floor(off * sp);
        g.fillStyle = lanesRun ? 'rgba(64,214,112,.9)' : 'rgba(122,130,123,.8)'; g.fillText('t' + String(i).padStart(2, '0'), 12, ya);
        for (let q = 0; q < per; q++) {
          const y = ya + q * rh;
          for (let c = 0; c < cols; c++) {
            const r = rnd(i * 977 + q * 131 + 13, c - sh), a = lanesRun ? .16 + .62 * Math.pow(c / cols, 1.6) : .07 + .1 * (c / cols);
            g.fillStyle = r < .035 ? `rgba(64,214,112,${Math.min(1, a + .25)})` : r > .992 ? `rgba(226,176,58,${Math.min(1, a + .3)})` : `rgba(190,196,190,${a})`;
            g.fillText(HEX[(r * 16) | 0], x0 + c * cw, y);
          }
        }
        if (laneRates[i]) { g.fillStyle = 'rgba(236,236,228,.85)'; g.textAlign = 'right'; g.fillText(fmtH(laneRates[i]), w - 12, ya); g.textAlign = 'left'; }
        if (i < n - 1) { g.fillStyle = 'rgba(190,196,190,.07)'; g.fillRect(12, yTop + lh - .5, w - 24, 1); }
      }
    };
    requestAnimationFrame(draw);
  }

  // ---------- 03: carts (fees in, 8 of 10 carts to miners, 1 to the burn, 1 to infra) ----------
  const carts = $('#carts');
  if (carts) {
    let on = false, last = 0, spawn = 0, seq = 0; const list = [], parts = [], flash = [0, 0, 0];
    const ORDER = [0, 0, 0, 1, 0, 0, 0, 0, 2, 0];
    watch(carts, v => { on = v; });
    const geo = (w, h) => {
      const J = { x: Math.max(150, w * .36), y: h * .52 }, end = w - 150, ys = [h * .52, h * .2, h * .84];
      const paths = ys.map(y => [{ x: 18, y: J.y }, J, { x: J.x + Math.min(110, w * .1), y }, { x: end, y }]);
      return { J, end, ys, paths };
    };
    const at = (p, s) => {
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1], L = Math.hypot(b.x - a.x, b.y - a.y);
        if (s <= L) return { x: a.x + (b.x - a.x) * s / L, y: a.y + (b.y - a.y) * s / L, ang: Math.atan2(b.y - a.y, b.x - a.x), done: false };
        s -= L;
      }
      const b = p[p.length - 1]; return { x: b.x, y: b.y, ang: 0, done: true };
    };
    const stroke = (g, p, lw, col, dash) => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)); g.lineWidth = lw; g.strokeStyle = col; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); };
    const draw = now => {
      requestAnimationFrame(draw);
      if (!on || document.hidden) { last = now; return; }
      const dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
      const { g, w, h } = fit(carts), G = geo(w, h), t = now / 1000;
      g.fillStyle = '#070807'; g.fillRect(0, 0, w, h);
      // rock texture
      g.font = '500 11px JBM'; g.textBaseline = 'middle';
      for (let y = 8; y < h; y += 16) for (let x = 6; x < w; x += 9) { const r = rnd(x * 3 + 1, y * 7 + Math.floor(t * .5 + rnd(x, y) * 4)); if (r < .09) { g.fillStyle = `rgba(190,196,190,${.04 + r * .5})`; g.fillText(r < .012 ? '*' : HEX[((r * 160) | 0) % 16], x, y); } }
      // track
      G.paths.forEach(p => stroke(g, p, 14, 'rgba(120,96,60,.28)', [2, 8]));
      G.paths.forEach(p => stroke(g, p, 8, 'rgba(190,196,190,.42)'));
      G.paths.forEach(p => stroke(g, p, 5, '#070807'));
      // hopper over the start of the line
      const hx = 64, hy = G.J.y - 72;
      g.strokeStyle = 'rgba(226,176,58,.7)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(hx - 22, hy - 16); g.lineTo(hx - 5, hy + 8); g.lineTo(hx + 5, hy + 8); g.lineTo(hx + 22, hy - 16); g.stroke();
      g.fillStyle = 'rgba(226,176,58,.9)'; g.font = '600 10px JBM'; g.textAlign = 'center'; g.fillText('FEES', hx, hy - 26); g.textAlign = 'left';
      for (let k = 0; k < 5; k++) { const ph = (t * 1.4 + k / 5) % 1; g.fillStyle = `rgba(226,176,58,${1 - ph})`; g.fillRect(hx - 2 + Math.sin(k * 9) * 2, hy + 10 + ph * 52, 3, 3); }
      // destinations
      const dx = G.end + 26;
      [['80% MINERS', 0], ['10% BURN', 1], ['10% INFRA', 2]].forEach(([lab, b]) => {
        const y = G.ys[b], fl = Math.max(0, flash[b] -= dt * 1.6);
        g.fillStyle = b === 0 ? `rgba(64,214,112,${.55 + fl * .45})` : b === 1 ? `rgba(226,176,58,${.55 + fl * .45})` : `rgba(184,190,183,${.55 + fl * .45})`;
        g.font = '600 10px JBM'; g.fillText(lab, dx - 4, y - 22);
        if (b === 0) for (let k = 0; k < 5; k++) { g.strokeStyle = `rgba(64,214,112,${.35 + fl * .6})`; g.lineWidth = 1; g.strokeRect(dx + k * 20, y - 7, 14, 14); g.fillStyle = `rgba(64,214,112,${.12 + fl * .5 * rnd(k, Math.floor(t * 8))})`; g.fillRect(dx + k * 20 + 2, y - 5, 10, 10); }
        if (b === 1) { g.font = '600 13px JBM'; for (let k = 0; k < 7; k++) { const r = rnd(k, Math.floor(t * 10)); g.fillStyle = r < .5 ? `rgba(226,176,58,${.5 + fl * .5})` : `rgba(255,107,107,${.45 + fl * .5})`; g.fillText(r < .3 ? '^' : r < .6 ? '*' : '\'', dx + k * 13, y + 2 - r * 6); } g.fillStyle = 'rgba(190,196,190,.3)'; g.fillRect(dx - 2, y + 10, 96, 2); }
        if (b === 2) for (let k = 0; k < 3; k++) { g.strokeStyle = 'rgba(190,196,190,.45)'; g.lineWidth = 1; g.strokeRect(dx, y - 12 + k * 9, 70, 7); for (let l = 0; l < 4; l++) { const on2 = rnd(k * 4 + l, Math.floor(t * 6)) < .5 + fl * .5; g.fillStyle = on2 ? 'rgba(64,214,112,.9)' : 'rgba(85,92,86,.8)'; g.fillRect(dx + 48 + l * 5, y - 10 + k * 9, 3, 3); } }
      });
      // carts
      if (!RM) { spawn -= dt; if (spawn <= 0) { spawn = 1.05; list.push({ s: 0, b: ORDER[seq++ % ORDER.length], v: 120 + Math.random() * 20 }); } }
      for (let i = list.length - 1; i >= 0; i--) {
        const c = list[i]; c.s += c.v * dt; const p = at(G.paths[c.b], c.s);
        if (p.done) {
          flash[c.b] = 1; list.splice(i, 1);
          for (let k = 0; k < 9; k++) parts.push({ x: p.x, y: p.y - 8, tx: c.b === 0 ? dx + 7 + (k % 5) * 20 : dx + 30 + Math.random() * 40, ty: G.ys[c.b] + (Math.random() - .5) * 8, life: 1, col: c.b === 1 ? '255,107,107' : c.b === 2 ? '190,196,190' : '226,176,58' });
          continue;
        }
        g.save(); g.translate(p.x, p.y - 7); g.rotate(p.ang);
        g.fillStyle = '#101310'; g.strokeStyle = 'rgba(190,196,190,.85)'; g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(-13, -7); g.lineTo(13, -7); g.lineTo(9, 5); g.lineTo(-9, 5); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#e2b03a'; [[-8, -11], [-3, -12], [2, -11], [7, -12], [-1, -15]].forEach(([x, y]) => g.fillRect(x, y, 4, 4));
        g.fillStyle = 'rgba(190,196,190,.9)'; g.fillRect(-8, 5, 3, 3); g.fillRect(5, 5, 3, 3);
        g.restore();
      }
      for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.x += (q.tx - q.x) * .12; q.y += (q.ty - q.y) * .12; q.life -= dt * 1.3; if (q.life <= 0) { parts.splice(i, 1); continue; } g.fillStyle = `rgba(${q.col},${q.life})`; g.fillRect(q.x - 1.5, q.y - 1.5, 3, 3); }
    };
    requestAnimationFrame(draw);
  }
  const split = $('.split');
  if (split) watch(split, v => { if (v) $$('.bar i', split).forEach(i => { i.style.width = i.dataset.w + '%'; }); });

  // ---------- 04: an elliptic curve being walked vs a Winternitz signature ----------
  const curve = $('#curve');
  if (curve) {
    let on = false, pts = [], solved = 0, lastStep = 0; watch(curve, v => { on = v; });
    const KEY = Array.from({ length: 24 }, () => HEX[(Math.random() * 16) | 0]);
    const f = x => x * x * x - 2 * x + 2;
    const pick = () => { const x = -1.76 + Math.random() * 3.7, y = Math.sqrt(Math.max(0, f(x))) * (Math.random() < .5 ? -1 : 1); return { x, y }; };
    const draw = now => {
      requestAnimationFrame(draw);
      if (!on || document.hidden) return;
      const { g, w, h } = fit(curve), cx = w * .46, cy = h * .42, sx = w / 5.4, sy = h / 9.5;
      const P = q => ({ x: cx + q.x * sx, y: cy - q.y * sy });
      g.clearRect(0, 0, w, h);
      g.strokeStyle = 'rgba(190,196,190,.08)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, cy); g.lineTo(w, cy); g.moveTo(cx, 0); g.lineTo(cx, h - 34); g.stroke();
      g.fillStyle = 'rgba(190,196,190,.5)';
      for (let s = -1; s <= 1; s += 2) for (let x = -1.769; x < 2.3; x += .012) { const y = Math.sqrt(Math.max(0, f(x))) * s, p = P({ x, y }); if (p.y > 2 && p.y < h - 38) g.fillRect(p.x, p.y, 1.4, 1.4); }
      if (!RM && now - lastStep > 520) {
        lastStep = now; pts.push(pick()); if (pts.length > 7) pts.shift();
        solved++; if (solved > KEY.length + 6) { solved = 0; KEY.forEach((_, i) => { KEY[i] = HEX[(Math.random() * 16) | 0]; }); }
      }
      for (let i = 1; i < pts.length; i++) { const a = P(pts[i - 1]), b = P(pts[i]), al = i / pts.length; g.strokeStyle = `rgba(255,107,107,${al * .7})`; g.lineWidth = 1; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
      pts.forEach((q, i) => { const p = P(q), last = i === pts.length - 1; g.fillStyle = last ? '#ff6b6b' : `rgba(255,107,107,${.25 + i * .08})`; g.fillRect(p.x - (last ? 3 : 2), p.y - (last ? 3 : 2), last ? 6 : 4, last ? 6 : 4); });
      g.font = '500 12px JBM'; g.textBaseline = 'middle'; const y = h - 14;
      g.fillStyle = 'rgba(122,130,123,.9)'; g.fillText('private key', 0, y);
      const x0 = 96, cw = Math.min(9.4, (w - x0) / KEY.length);
      KEY.forEach((c, i) => { const done = i < solved; g.fillStyle = done ? '#ff6b6b' : 'rgba(85,92,86,.9)'; g.fillText(done ? c : HEX[(rnd(i, Math.floor(now / 90)) * 16) | 0], x0 + i * cw, y); });
    };
    requestAnimationFrame(draw);
  }
  const chains = $('#chains');
  if (chains) {
    let on = false, t0 = 0, dig = []; watch(chains, v => { on = v; });
    const N = 34, L = 13, roll = () => { dig = Array.from({ length: N }, () => (Math.random() * 256) | 0); };
    roll();
    const draw = now => {
      requestAnimationFrame(draw);
      if (!on || document.hidden) return;
      if (!t0) t0 = now; let ph = RM ? 2.2 : (now - t0) / 1000; if (ph > 3.4) { t0 = now; ph = 0; roll(); }
      const { g, w, h } = fit(chains), top = 10, bot = h - 16, dx = (w - 8) / N, dy = (bot - top) / (L - 1);
      g.clearRect(0, 0, w, h);
      for (let i = 0; i < N; i++) {
        const x = 4 + dx * (i + .5), r = Math.round((256 - dig[i]) / 256 * (L - 1)), cks = i >= 32;
        g.strokeStyle = 'rgba(190,196,190,.12)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, top); g.lineTo(x, bot); g.stroke();
        for (let j = 0; j < L; j++) {
          const y = top + dy * j; let col = 'rgba(85,92,86,.7)', s = 2.4;
          if (j < r) col = ph * 9 > j ? 'rgba(190,196,190,.28)' : 'rgba(85,92,86,.55)';
          if (j === r && ph > 1.05) { col = '#e2b03a'; s = 3.4; }
          if (j > r && ph > 1.25 + (j - r) * .09) col = 'rgba(64,214,112,.85)';
          if (j === L - 1) { s = 3; if (ph > 1.25 + (L - 1 - r) * .09 + .05) col = '#40d670'; }
          g.fillStyle = col; g.fillRect(x - s / 2, y - s / 2, s, s);
        }
        if (cks) { g.fillStyle = 'rgba(226,176,58,.5)'; g.fillRect(x - 3, bot + 7, 6, 2); }
      }
    };
    requestAnimationFrame(draw);
  }

  // ---------- 05: Q-Day countdown ----------
  const qd = Date.parse(C.qday);
  const odo = (el, str) => {
    if (el.dataset.len !== String(str.length)) { el.innerHTML = [...str].map(() => '<span class="od"><span class="od-c">' + [...'0123456789'].map(d => '<i>' + d + '</i>').join('') + '</span></span>').join(''); el.dataset.len = str.length; el.setAttribute('aria-label', str); }
    [...el.children].forEach((od, i) => { od.firstChild.style.transform = 'translateY(' + (-(+str[i]) * 10) + '%)'; });
    el.setAttribute('aria-label', str);
  };
  const cd = () => {
    let s = Math.max(0, Math.floor((qd - Date.now()) / 1000));
    const D = Math.floor(s / 86400); s -= D * 86400; const H = Math.floor(s / 3600); s -= H * 3600; const Mi = Math.floor(s / 60); s -= Mi * 60;
    odo($('#cdD'), String(D)); odo($('#cdH'), String(H).padStart(2, '0')); odo($('#cdM'), String(Mi).padStart(2, '0')); odo($('#cdS'), String(s).padStart(2, '0'));
  };
  cd(); setInterval(cd, 1000);

  // ---------- 06: the pool, read from /api/pool ----------
  let skew = 0, winMs = 60000, poolOn = false, launched = false;
  const st = (cls, txt) => { $('#pState').innerHTML = `<span class="dot ${cls}"></span>${txt}`; };
  async function pool() {
    try {
      const j = await M.api('/api/pool', {}, 9000);
      skew = (j.at || Date.now()) - Date.now(); launched = !!j.launched;
      $('#pRate').textContent = j.rate > 0 ? fmtH(j.rate) : '0 H/s';
      $('#pMiners').textContent = fmtN(j.miners); $('#pProofs').textContent = fmtN(j.proofsPerMin);
      $('#pWinN').textContent = 'this one: ' + fmtN(j.window.proofs) + ' proofs';
      st('on', launched ? 'live' : 'live · pre-launch');
      const L = j.leaders || [];
      $('#pLead').innerHTML = L.length ? `<table class="lb-t"><thead><tr><th>#</th><th>Wallet</th><th>Work</th><th>Share</th></tr></thead><tbody>${L.slice(0, 8).map((r, i) => `<tr><td>${i + 1}</td><td class="mono">${esc(short(r.wallet))}</td><td>${fmtWork(r.work)}</td><td class="g">${(r.share * 100).toFixed(1)}%</td></tr>`).join('')}</tbody></table>`
        : `<div class="empty">No proofs in the last hour.<br>The first one could be yours. <a class="g" href="/mine">Start mining →</a></div>`;
      const W = (j.lastWindows || []).slice(0, 7).reverse().concat([{ work: j.window.work, miners: j.window.miners, proofs: j.window.proofs, now: true }]), mx = Math.max(1, ...W.map(x => x.work));
      M.feed($('#pFeed'), j.recent, $('#pFeedN'), j.lastWindows);
      $('#pWins').innerHTML = W.map(x => `<div class="wb${x.now ? ' now' : ''}" title="${x.now ? 'this window · ' : ''}${fmtN(x.proofs)} proofs"><i style="height:${Math.max(2, x.work / mx * 100)}%"></i><span>${x.now ? 'now' : x.miners}</span></div>`).join('');
    } catch (e) {
      st('', 'offline'); $('#pLead').innerHTML = `<div class="empty">The pool didn't answer.<br><button type="button" class="g" id="pRetry">Retry ↻</button></div>`;
      const r = $('#pRetry'); if (r) r.onclick = pool;
    }
  }
  watch($('#core'), v => { poolOn = v; if (v) pool(); });
  setInterval(() => { if (poolOn && !document.hidden) pool(); }, 10000);
  setInterval(() => { const left = winMs - ((Date.now() + skew) % winMs); $('#pWin').textContent = Math.ceil(left / 1000) + ' s'; }, 250);

  // ---------- CA pill (renders only once the mint is set in CONFIG) ----------
  if (C.ca) {
    $('#caSlot').innerHTML = `<div class="ca"><code>${esc(short(C.ca))}</code><button type="button" id="caCopy">Copy</button><a href="https://pump.fun/coin/${esc(C.ca)}" target="_blank" rel="noopener">Buy</a><a href="https://dexscreener.com/solana/${esc(C.ca)}" target="_blank" rel="noopener">Chart</a>${C.x ? `<a href="https://x.com/${esc(C.x)}" target="_blank" rel="noopener">X</a>` : ''}</div>`;
    $('#caCopy').onclick = () => M.copy(C.ca, 'CA copied');
  }
})();
