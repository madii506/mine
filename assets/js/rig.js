// MINE rig test: runs the real miner worker at 1, 2, 4 … N threads (1.2 s each), then the WebGPU shader (2 s), and
// charts what it measured. The best setting is saved so the miner starts with it.
(function () {
  const M = window.MINE, { $, fmtH, fmtN } = M, G = M.GPU;
  const MAXT = Math.max(1, Math.min(navigator.hardwareConcurrency || 4, 16));
  const counts = [...new Set([1, 2, 4, 8, 16].filter(n => n < MAXT).concat([MAXT]))];
  const bars = counts.map(n => ({ label: n + (n === 1 ? ' thread' : ' threads'), short: String(n), n, rate: 0, state: 'wait' }));
  const gbar = { label: 'GPU', short: 'GPU', rate: 0, state: navigator.gpu ? 'wait' : 'none' };
  let running = false, poolRate = null, best = null;
  $('#gThreads').textContent = MAXT + ' threads';
  $('#gGpu').textContent = navigator.gpu ? 'WebGPU yes' : 'no WebGPU'; if (navigator.gpu) $('#gGpu').classList.add('g');
  const stage = (cls, t) => { $('#gStage').innerHTML = `<span class="dot ${cls}"></span>${t}`; };

  function cpu(n, ms, onTick) {
    return new Promise((ok, no) => {
      const ws = [], res = []; let done = 0;
      for (let i = 0; i < n; i++) {
        const w = new Worker('/assets/js/miner-worker.js'); ws.push(w);
        w.onmessage = e => { if (e.data && e.data.cmd === 'bench') { res[i] = e.data.n / (e.data.ms / 1000); if (++done === n) { ws.forEach(x => x.terminate()); ok(res.reduce((a, b) => a + b, 0)); } } };
        w.onerror = e => { ws.forEach(x => x.terminate()); no(e); };
        w.postMessage({ cmd: 'bench', ms });
      }
      const t0 = performance.now(), iv = setInterval(() => { if (done === n) return clearInterval(iv); onTick && onTick((performance.now() - t0) / ms); }, 100);
    });
  }
  async function run() {
    if (running) return; running = true; $('#gRun').disabled = true; $('#gRun').textContent = 'Testing…';
    bars.forEach(b => { b.rate = 0; b.state = 'wait'; }); if (gbar.state !== 'none') { gbar.rate = 0; gbar.state = 'wait'; }
    try {
      for (const b of bars) {
        b.state = 'run'; stage('au', 'testing ' + b.label); $('#gNowS').textContent = b.label;
        b.rate = await cpu(b.n, 1200, k => { $('#gNow').textContent = Math.round(k * 100) + '%'; });
        b.state = 'done'; $('#gNow').textContent = fmtH(b.rate);
      }
      if (gbar.state !== 'none') {
        gbar.state = 'run'; stage('au', 'testing the GPU'); $('#gNowS').textContent = 'GPU · self-test first';
        const r = await G.bench(2000, rate => { gbar.rate = rate; $('#gNow').textContent = fmtH(rate); });
        gbar.rate = r.rate; gbar.state = r.rate > 0 ? 'done' : 'none'; gbar.note = r.note;
      }
      const top = bars.reduce((a, b) => b.rate > a.rate ? b : a, bars[0]), one = bars[0].rate, total = top.rate + (gbar.rate || 0);
      best = { threads: top.n, total, one, gpu: gbar.rate || 0 };
      $('#rOne').textContent = fmtH(one); $('#rBest').textContent = fmtH(top.rate) + ' · ' + top.label;
      $('#rScale').textContent = top.n > 1 ? (top.rate / (one * top.n) * 100).toFixed(0) + '% per extra thread' : 'single thread';
      $('#rGpu').textContent = gbar.rate > 0 ? fmtH(gbar.rate) : (gbar.note || 'not available');
      $('#rTotal').textContent = fmtH(total);
      const every = Math.pow(2, 24) / total; $('#rEvery').textContent = every < 1 ? 'under a second' : every < 120 ? every.toFixed(1) + ' s' : (every / 60).toFixed(1) + ' min';
      $('#gWhen').textContent = 'measured ' + new Date().toISOString().slice(11, 16) + ' UTC';
      $('#gNow').textContent = fmtH(total); $('#gNowS').textContent = 'best CPU setting' + (gbar.rate > 0 ? ' + GPU' : '');
      try { localStorage.setItem('mine:bench', JSON.stringify({ total: top.rate, one, threads: top.n, gpu: gbar.rate || 0, at: Date.now() })); localStorage.setItem('mine:threads', String(top.n)); if (gbar.rate > 0) localStorage.setItem('mine:gpu', '1'); } catch (e) {}
      $('#rGo').textContent = 'Mine with ' + top.n + (top.n === 1 ? ' thread' : ' threads') + (gbar.rate > 0 ? ' + GPU' : '');
      share(); stage('on', 'done');
    } catch (e) { stage('rd', 'test failed'); $('#gNowS').textContent = String(e.message || e).slice(0, 60); }
    finally { running = false; $('#gRun').disabled = false; $('#gRun').textContent = 'Run again'; }
  }
  $('#gRun').addEventListener('click', run);
  function share() {
    if (!best || poolRate == null) return;
    const s = best.total / (poolRate + best.total);
    $('#rShare').textContent = (s * 100).toFixed(s > .1 ? 1 : 3) + '% of a window';
  }
  (async () => {
    try { const j = await M.api('/api/pool', {}, 9000); poolRate = j.rate || 0; $('#rPool').textContent = poolRate > 0 ? fmtH(poolRate) : '0 H/s · empty window'; share(); }
    catch (e) { $('#rPoolS').textContent = 'pool offline'; }
  })();

  // chart
  const cv = $('#gChart');
  function draw(now) {
    requestAnimationFrame(draw);
    if (document.hidden) return;
    const d = Math.min(devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
    const all = gbar.state === 'none' && !gbar.rate ? bars : bars.concat([gbar]), n = all.length;
    const x0 = 24, x1 = W - 24, y0 = 140, y1 = H - 40, slot = (x1 - x0) / n, bw = Math.min(90, slot * .62);
    const mx = Math.max(1, ...all.map(b => b.rate));
    g.font = '500 11px JBM'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let k = 1; k <= 4; k++) { const y = y1 - (y1 - y0) * k / 4; g.fillStyle = 'rgba(190,196,190,.06)'; g.fillRect(x0, y, x1 - x0, 1); }
    all.forEach((b, i) => {
      const cx = x0 + slot * (i + .5), h = b.rate / mx * (y1 - y0);
      b.h = b.h == null ? 0 : b.h + (h - b.h) * .12;
      const isG = b === gbar, run = b.state === 'run';
      g.fillStyle = 'rgba(190,196,190,.05)'; g.fillRect(cx - bw / 2, y0, bw, y1 - y0);
      g.fillStyle = run ? `rgba(226,176,58,${.55 + .35 * Math.sin(now / 160)})` : isG ? 'rgba(226,176,58,.85)' : 'rgba(64,214,112,.85)';
      g.fillRect(cx - bw / 2, y1 - b.h, bw, b.h);
      // hash texture inside the bar
      g.fillStyle = 'rgba(7,8,7,.35)'; for (let y = y1 - 6; y > y1 - b.h; y -= 7) g.fillRect(cx - bw / 2, y, bw, 1);
      g.fillStyle = b.state === 'done' ? '#ecece4' : 'rgba(122,130,123,.9)'; g.fillText(b.rate > 0 ? fmtH(b.rate) : b.state === 'none' ? 'n/a' : '', cx, y1 - b.h - 14);
      g.fillStyle = run ? '#e2b03a' : 'rgba(184,190,183,.9)'; g.fillText(b.short, cx, y1 + 18);
    });
  }
  requestAnimationFrame(draw);
})();
