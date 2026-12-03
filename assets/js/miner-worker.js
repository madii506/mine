// One CPU thread of the miner. Hashes nonces for one challenge in ~50 ms slices (so a stop lands at once), posts a
// tick with the hash count after every slice and a proof whenever a hash meets the target. Also runs the benchmark.
importScripts('/assets/js/sha.js');
let job = null, gen = 0;
const out = new Int32Array(8);
onmessage = e => {
  const m = e.data || {};
  if (m.cmd === 'job') { job = { mid: Int32Array.from(m.mid), hi: m.hi >>> 0, lo: m.lo >>> 0, bits: m.bits | 0, id: m.id }; const g = ++gen; setTimeout(() => slice(g), 0); }
  else if (m.cmd === 'stop') { job = null; gen++; }
  else if (m.cmd === 'bench') bench(m.ms || 1000);
};
function slice(g) {
  if (g !== gen || !job) return;
  const j = job, lim = j.bits >= 32 ? 1 : Math.pow(2, 32 - j.bits), t0 = performance.now();
  let n = 0;
  do {
    for (let k = 0; k < 8192; k++) {
      SHA.hashNonce(j.mid, j.lo | 0, j.hi | 0, out);
      if ((out[0] >>> 0) < lim) {
        const z = SHA.lz(out);
        if (z >= j.bits) postMessage({ cmd: 'proof', id: j.id, lo: j.lo, hi: j.hi, zeros: z, hash: SHA.hexOf(out) });
      }
      j.lo = (j.lo + 1) >>> 0; if (j.lo === 0) j.hi = (j.hi + 1) >>> 0;
    }
    n += 8192;
  } while (performance.now() - t0 < 50);
  postMessage({ cmd: 'tick', id: j.id, n, best: 0 });
  setTimeout(() => slice(g), 0);
}
function bench(ms) {
  const seed = new Uint8Array(64); crypto.getRandomValues(seed);
  const mid = SHA.midstate(seed); let lo = 0, n = 0, best = 0; const t0 = performance.now();
  while (performance.now() - t0 < ms) {
    for (let k = 0; k < 8192; k++) { SHA.hashNonce(mid, lo++, 7, out); const a = out[0] >>> 0; if (a < 65536) { const z = SHA.lz(out); if (z > best) best = z; } }
    n += 8192;
  }
  postMessage({ cmd: 'bench', n, ms: performance.now() - t0, best });
}
