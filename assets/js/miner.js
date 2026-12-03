// MINE miner: real proof of work in the browser. One Web Worker per CPU thread plus an optional WebGPU compute shader,
// both hashing SHA-256(seed || wallet || nonce) from the same midstate. Challenges and proofs go to the pool's API,
// which re-hashes every proof before it credits a single unit of work.
(function () {
  const M = window.MINE, { $, $$, fmtH, fmtN, short, esc, api } = M, C = M.CONFIG;
  const MAXT = Math.max(1, Math.min(navigator.hardwareConcurrency || 4, 16));
  const get = k => { try { return localStorage.getItem('mine:' + k); } catch (e) { return null; } };
  const put = (k, v) => { try { v == null ? localStorage.removeItem('mine:' + k) : localStorage.setItem('mine:' + k, v); } catch (e) {} };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const rand32 = () => crypto.getRandomValues(new Uint32Array(1))[0];
  const A58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  function b58(s) {
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s || '')) return null;
    let n = 0n; for (const c of s) n = n * 58n + BigInt(A58.indexOf(c));
    const out = new Uint8Array(32); for (let i = 31; i >= 0; i--) { out[i] = Number(n & 255n); n >>= 8n; }
    return n === 0n ? out : null;
  }

  // ---------- state ----------
  let threads = Math.min(MAXT, Math.max(1, +get('threads') || Math.max(1, MAXT - 1)));
  let wantGpu = get('gpu') === '1', gpu = null, gpuNote = '';
  let walletAddr = null, pasted = get('addr') || null, running = false, runId = 0;
  let job = null; const jobs = new Map();          // id -> job, the last few, so late proofs still find their token
  let workers = [], hashes = 0, rate = 0, lastT = 0, lastH = 0, accepted = 0, rejected = 0, refresher = 0;
  const myWork = {}; let pool = null, skew = 0, launched = false;
  const addr = () => walletAddr || pasted;
  const fmtWork = w => !(w > 0) ? '0' : w >= 1e12 ? (w / 1e12).toFixed(2) + 'T' : w >= 1e9 ? (w / 1e9).toFixed(2) + 'G' : w >= 1e6 ? (w / 1e6).toFixed(1) + 'M' : w >= 1e3 ? (w / 1e3).toFixed(1) + 'k' : String(Math.round(w));
  const bench = (() => { try { return JSON.parse(get('bench') || 'null'); } catch (e) { return null; } })();

  // ---------- UI refs ----------
  const go = $('#mGo'), why = $('#mWhy'), thr = $('#mThr'), thrV = $('#mThrV'), tgt = $('#mTgt'), logEl = $('#mLog');
  thr.max = MAXT; thr.value = threads; thrV.textContent = threads;
  const state = (cls, t) => { $('#mState').innerHTML = `<span class="dot ${cls}"></span>${t}`; };
  const ck = (id, s, t) => { const el = $('#' + id); el.classList.remove('ok', 'wait'); if (s) el.classList.add(s); el.querySelector('i').textContent = s === 'ok' ? '✓' : ''; if (t != null) $('#' + id + 'T').textContent = t; gateN(); };
  const gateN = () => { $('#mGateN').textContent = $$('.gate .ck.ok').length + ' / 3'; };
  function paintAddr() {
    const a = addr();
    if (a) ck('gWallet', 'ok', (walletAddr ? (M.wallet.name || 'wallet') + ' · ' : 'pasted · ') + short(a)); else ck('gWallet', '', 'not connected');
    go.disabled = !a; why.textContent = a ? (running ? 'Hashing. Keep this tab open.' : 'Ready. Proofs credit ' + short(a) + '.') : 'Connect a wallet or paste an address first.';
    holdCheck();
  }
  async function holdCheck() {
    const a = addr();
    if (!C.ca) return ck('gHold', 'wait', 'checked at payout · opens at launch');
    if (!a) return ck('gHold', '', 'connect to check');
    try {
      const h = walletAddr && M.wallet.holdings && M.wallet.holdings.owner === a ? M.wallet.holdings : await api('/api/holdings?owner=' + encodeURIComponent(a), {}, 9000);
      const n = (h.tokens || {})[C.ca] || 0;
      ck('gHold', n >= C.holdUnit ? 'ok' : 'wait', fmtN(n) + ' $MINE' + (n >= C.holdUnit ? '' : ' · mining counts, payout needs ' + fmtN(C.holdUnit)));
    } catch (e) { ck('gHold', 'wait', 'balance unavailable right now'); }
  }
  M.wallet.on(() => { const a = M.wallet.address; if (a !== walletAddr) { walletAddr = a; if (running && a) restart(); paintAddr(); } });
  $('#mPaste').addEventListener('submit', e => {
    e.preventDefault(); const v = $('#mAddr').value.trim();
    if (!b58(v)) { M.toast('That is not a Solana address'); return; }
    pasted = v; put('addr', v); $('#mAddr').value = ''; paintAddr(); if (running) restart(); M.toast('Mining for ' + short(v));
  });
  if (pasted) $('#mAddr').placeholder = 'pasted: ' + short(pasted) + ' (paste another)';

  // ---------- target: one proof every ~6 s at the measured rate ----------
  const targetBits = () => { const r = rate > 0 ? rate : bench ? bench.total * threads / Math.max(1, bench.threads) : 2e6 * threads; return Math.max(C.minBits, Math.min(40, Math.round(Math.log2(r * 6)))); };
  const lim = b => b >= 32 ? 1 : Math.pow(2, 32 - b);

  // ---------- challenge ----------
  async function newJob() {
    const a = addr(), wb = b58(a); if (!wb) throw new Error('no address');
    const j = await api('/api/challenge', { method: 'POST', body: JSON.stringify({ wallet: a, bits: targetBits() }) }, 10000);
    const pre = new Uint8Array(64); pre.set(M.unhex(j.seed), 0); pre.set(wb, 32);
    const nj = { ...j, wallet: a, mid: SHA.midstate(pre), at: Date.now(), gHi: rand32(), gLo: 0 };
    jobs.set(nj.id, nj); if (jobs.size > 4) jobs.delete(jobs.keys().next().value);
    job = nj; launched = !!j.launched;
    tgt.textContent = j.bits + ' bits'; ck('gPool', 'ok', 'signed · ' + j.bits + '-bit target · ' + (j.store === 'redis' ? 'shared store' : 'local store'));
    workers.forEach(w => w.postMessage({ cmd: 'job', mid: Array.from(nj.mid), hi: rand32(), lo: 0, bits: j.bits, id: j.id }));
    return nj;
  }

  // ---------- CPU workers ----------
  function spawn(n) {
    while (workers.length < n) {
      const w = new Worker('/assets/js/miner-worker.js');
      w.onmessage = e => { const m = e.data || {}; if (m.cmd === 'tick') hashes += m.n; else if (m.cmd === 'proof') submit(m, 'cpu'); };
      w.onerror = () => { log('—', '', 'a worker crashed; restarting the rig', 'err', 'no'); };
      workers.push(w);
      if (job && running) w.postMessage({ cmd: 'job', mid: Array.from(job.mid), hi: rand32(), lo: 0, bits: job.bits, id: job.id });
    }
    while (workers.length > n) workers.pop().terminate();
  }

  // ---------- WebGPU: shared module (assets/js/gpu.js) ----------
  const G = M.GPU;
  async function initGpu() {
    const ok = await G.init(); gpu = ok ? G.dev : null; gpuNote = G.note;
    if (ok) G.dev.device.lost.then(() => { gpu = null; gpuNote = G.note; paintGpu(); });
    return ok;
  }
  const dispatch = (...a) => G.dispatch(...a);
  async function gpuLoop(my) {
    const out = new Int32Array(8);
    while (running && my === runId && wantGpu && gpu) {
      const j = job; if (!j) { await sleep(200); continue; }
      const hi = j.gHi, lo = j.gLo, n = gpu.wg * 256 * gpu.iters, t0 = performance.now();
      let R; try { R = await dispatch(j.mid, hi, lo, lim(j.bits), gpu.wg, gpu.iters); } catch (e) { gpuNote = 'GPU stopped: ' + String(e.message || e).slice(0, 50); gpu = null; paintGpu(); break; }
      const dt = performance.now() - t0; hashes += n; gpu.n += n;
      j.gLo = lo + n; if (j.gLo >= 4294967296) { j.gLo -= 4294967296; j.gHi = (j.gHi + 1) >>> 0; }
      if (R[0] > 0) { SHA.hashNonce(j.mid, R[1] | 0, hi | 0, out); const z = SHA.lz(out); if (z >= j.bits) submit({ id: j.id, lo: R[1], hi, zeros: z, hash: SHA.hexOf(out) }, 'gpu'); }
      if (dt < 45 && gpu.wg < 65535) gpu.wg = Math.min(65535, Math.ceil(gpu.wg * 1.6)); else if (dt > 140 && gpu.wg > 8) gpu.wg = Math.max(8, Math.floor(gpu.wg / 1.6));
    }
  }
  function paintGpu() {
    $$('#mGpu button').forEach(b => b.classList.toggle('on', (b.dataset.v === '1') === (wantGpu && !!gpu)));
    $('#mRateSub').textContent = wantGpu ? (gpu ? 'hashrate · CPU + GPU' : gpuNote || 'GPU off') : 'hashrate · CPU';
  }
  $$('#mGpu button').forEach(b => b.addEventListener('click', async () => {
    wantGpu = b.dataset.v === '1'; put('gpu', wantGpu ? '1' : '0');
    if (wantGpu) { M.toast('Starting the GPU…'); const ok = await initGpu(); if (!ok) { wantGpu = false; M.toast(gpuNote); } else M.toast(gpuNote); if (ok && running) gpuLoop(runId); }
    paintGpu();
  }));
  thr.addEventListener('input', () => { threads = +thr.value; thrV.textContent = threads; put('threads', threads); if (running) spawn(threads); });

  // ---------- proofs ----------
  async function submit(p, src) {
    const j = jobs.get(p.id); if (!j) return;
    const nonce = (BigInt(p.hi >>> 0) << 32n) | BigInt(p.lo >>> 0);
    try {
      const r = await api('/api/proof', { method: 'POST', body: JSON.stringify({ token: j.token, nonce: nonce.toString() }) }, 10000);
      if (r.ok) { accepted++; myWork[r.window] = (myWork[r.window] || 0) + r.credit; log(j.bits, p.hash, src.toUpperCase() + ' · ' + p.zeros + ' zero bits', 'accepted', 'ok', '/proofs#' + new URLSearchParams({ seed: j.seed, wallet: j.wallet, nonce: nonce.toString(), bits: j.bits })); burst(p.hash, true); }
      else { rejected++; log(j.bits, p.hash, src.toUpperCase(), r.reason || 'rejected', 'no'); burst(p.hash, false); if (r.reason === 'expired' && j === job) newJob().catch(() => {}); }
    } catch (e) { rejected++; log(j.bits, p.hash, src.toUpperCase(), 'pool offline', 'lo'); }
    $('#mProofs').textContent = fmtN(accepted); $('#kAR').textContent = fmtN(accepted) + ' · ' + fmtN(rejected);
  }
  let logged = 0;
  function log(bits, hash, note, status, cls, href) {
    if (!logged) logEl.innerHTML = '';
    logged++; $('#mLogN').textContent = logged + ' proof' + (logged > 1 ? 's' : '');
    const d = document.createElement('div'), t = new Date().toISOString().slice(11, 19);
    let z = 0; while (z < hash.length && hash[z] === '0') z++;
    d.innerHTML = `<span>${t}</span><span>${bits ? bits + ' bits' : ''}</span><span><z class="g">${esc(hash.slice(0, z))}</z>${esc(hash.slice(z, 40))}… · ${esc(note)}</span>${href ? `<a class="${cls}" href="${href}" target="_blank" rel="noopener" title="Re-check this proof with WebCrypto">${esc(status)} ↗</a>` : `<span class="${cls}">${esc(status)}</span>`}`;
    logEl.prepend(d); while (logEl.children.length > 120) logEl.lastChild.remove();
  }

  // ---------- run ----------
  async function start() {
    if (running || !addr()) return;
    running = true; const my = ++runId; go.textContent = 'Stop'; go.classList.remove('pri'); go.classList.add('sec');
    state('au', 'asking for a seed'); paintAddr();
    try { await newJob(); } catch (e) { running = false; go.textContent = 'Start mining'; go.classList.add('pri'); go.classList.remove('sec'); state('', 'pool offline'); ck('gPool', '', 'pool did not answer: ' + e.message); return; }
    spawn(threads); state('on', 'hashing'); lastT = performance.now(); lastH = hashes;
    if (wantGpu && (gpu || await initGpu())) gpuLoop(my); paintGpu();
    clearInterval(refresher);
    refresher = setInterval(() => {   // fresh seed before expiry, or when the measured rate wants a new target
      if (!running || !job) return;
      const age = Date.now() - job.at, want = targetBits();
      if (age > 4 * 60000 || (age > 30000 && Math.abs(want - job.bits) >= 1)) newJob().catch(() => state('rd', 'pool offline, retrying'));
    }, 5000);
  }
  function stop() {
    running = false; runId++; clearInterval(refresher); workers.forEach(w => w.postMessage({ cmd: 'stop' }));
    spawn(0); go.textContent = 'Start mining'; go.classList.add('pri'); go.classList.remove('sec'); state('', 'stopped'); paintAddr();
  }
  async function restart() { stop(); await sleep(50); start(); }
  go.addEventListener('click', () => running ? stop() : start());
  addEventListener('beforeunload', () => workers.forEach(w => w.terminate()));

  // ---------- rate, window and pool ----------
  setInterval(() => {
    const now = performance.now(), dt = (now - lastT) / 1000;
    if (dt > 0 && lastT) { const r = (hashes - lastH) / dt; rate = running ? (rate ? rate * .7 + r * .3 : r) : 0; }
    lastT = now; lastH = hashes;
    $('#mRate').textContent = rate > 0 ? fmtH(rate) : '0 H/s';
    const left = 60000 - ((Date.now() + skew) % 60000), w = Math.floor((Date.now() + skew) / 60000);
    $('#kClose').textContent = Math.ceil(left / 1000) + ' s'; $('#mWin').textContent = 'window closes ' + Math.ceil(left / 1000) + ' s';
    const mine = myWork[w] || 0; $('#kMine').textContent = fmtWork(mine) + ' hashes';
    if (pool && pool.window && pool.window.n === w) { const pw = Math.max(pool.window.work, mine); $('#kPool').textContent = fmtWork(pw) + ' hashes'; $('#kShare').textContent = pw ? (mine / pw * 100).toFixed(1) + '%' : '—'; }
  }, 1000);
  async function poolRead() {
    try {
      pool = await api('/api/pool', {}, 9000); skew = (pool.at || Date.now()) - Date.now(); launched = !!pool.launched;
      $('#mWinState').innerHTML = '<span class="dot on"></span>pool live';
      $('#mPhase').textContent = launched ? 'live' : 'pre-launch'; $('#mPhase').className = 'chip ' + (launched ? 'g' : 'au');
      $('#kPay').textContent = launched ? 'SOL each window · 100,000 $MINE held' : 'none before launch';
    } catch (e) { $('#mWinState').innerHTML = '<span class="dot"></span>pool offline'; }
  }
  poolRead(); setInterval(() => { if (!document.hidden) poolRead(); }, running ? 5000 : 12000);
  setInterval(() => { if (running && !document.hidden) poolRead(); }, 5000);

  // ---------- the rock face ----------
  const cv = $('#rig'), HEX = '0123456789abcdef', bursts = [];
  function burst(hash, ok) { bursts.push({ t: performance.now(), hash: hash.slice(0, 16), ok, c: Math.random(), r: Math.random() }); if (bursts.length > 14) bursts.shift(); }
  const rnd = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  let scan = 0, lastF = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || now - lastF < 33) return; const dt = Math.min(.1, (now - lastF) / 1000); lastF = now;
    const d = Math.min(devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#070807'; g.fillRect(0, 0, W, H);
    const fs = W < 600 ? 10 : 12, cw = fs * .62, lh = fs * 1.35, cols = Math.ceil(W / cw), rows = Math.ceil(H / lh);
    g.font = `500 ${fs}px JBM`; g.textBaseline = 'top';
    const speed = running ? Math.min(3, .4 + Math.log10(1 + rate) / 3) : 0;
    scan = (scan + speed * dt * cols * .5) % (cols + 20);
    const tick = Math.floor(now / (running ? 70 : 900));
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const s = rnd(c, r); if (s > .55) continue;
      const near = running ? Math.max(0, 1 - Math.abs(c - scan) / 6) : 0;
      const v = rnd(c * 7 + r, tick + (s * 9 | 0));
      const a = .07 + s * .12 + near * .75;
      g.fillStyle = near > .3 ? `rgba(64,214,112,${a})` : `rgba(190,196,190,${a})`;
      g.fillText(HEX[(v * 16) | 0], c * cw, r * lh);
    }
    for (const b of bursts) {
      const age = (now - b.t) / 1000; if (age > 5) continue;
      const x = 16 + b.c * Math.max(10, W - 220), y = 16 + b.r * Math.max(10, H - 150), al = Math.max(0, 1 - age / 5);
      g.fillStyle = '#070807'; g.fillRect(x - 4, y - 3, b.hash.length * cw + 8, lh + 6);
      g.fillStyle = b.ok ? `rgba(226,176,58,${al})` : `rgba(255,107,107,${al})`; g.fillText(b.hash, x, y);
      g.strokeStyle = b.ok ? `rgba(226,176,58,${al * .6})` : `rgba(255,107,107,${al * .6})`; g.lineWidth = 1; g.strokeRect(x - 4.5, y - 3.5, b.hash.length * cw + 9, lh + 7);
    }
  }
  requestAnimationFrame(frame);

  // first paint
  walletAddr = M.wallet.address; paintAddr(); paintGpu(); tgt.textContent = targetBits() + ' bits';
  if (wantGpu) initGpu().then(ok => { if (!ok) wantGpu = false; paintGpu(); });
})();
