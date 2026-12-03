// MINE WebGPU: SHA-256 of the miner's second block on thousands of GPU threads. One module for the miner, the rig
// test and the home page. It self-tests against the CPU before it is trusted: one dispatch with the limit wide open
// must return a hash that matches sha.js bit for bit.
(function () {
  const M = window.MINE = window.MINE || {};
  const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  const WGSL = `
@group(0) @binding(0) var<storage, read> P: array<u32, 12>;
@group(0) @binding(1) var<storage, read_write> R: array<atomic<u32>, 4>;
var<private> K: array<u32, 64> = array<u32, 64>(${K.map(k => '0x' + (k >>> 0).toString(16) + 'u').join(',')});
fn rotr(x: u32, n: u32) -> u32 { return (x >> n) | (x << (32u - n)); }
fn bswap(x: u32) -> u32 { return ((x & 0xffu) << 24u) | ((x & 0xff00u) << 8u) | ((x >> 8u) & 0xff00u) | (x >> 24u); }
@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let iters = P[11];
  var w: array<u32, 64>;
  for (var it = 0u; it < iters; it = it + 1u) {
    let lo = P[9] + gid.x * iters + it;
    w[0] = bswap(lo); w[1] = bswap(P[8]); w[2] = 0x80000000u;
    for (var i = 3u; i < 15u; i = i + 1u) { w[i] = 0u; }
    w[15] = 576u;
    for (var i = 16u; i < 64u; i = i + 1u) {
      let a15 = w[i - 15u]; let a2 = w[i - 2u];
      let s0 = rotr(a15, 7u) ^ rotr(a15, 18u) ^ (a15 >> 3u);
      let s1 = rotr(a2, 17u) ^ rotr(a2, 19u) ^ (a2 >> 10u);
      w[i] = w[i - 16u] + s0 + w[i - 7u] + s1;
    }
    var a = P[0]; var b = P[1]; var c = P[2]; var d = P[3]; var e = P[4]; var f = P[5]; var g = P[6]; var h = P[7];
    for (var i = 0u; i < 64u; i = i + 1u) {
      let S1 = rotr(e, 6u) ^ rotr(e, 11u) ^ rotr(e, 25u);
      let t1 = h + S1 + ((e & f) ^ (~e & g)) + K[i] + w[i];
      let S0 = rotr(a, 2u) ^ rotr(a, 13u) ^ rotr(a, 22u);
      let t2 = S0 + ((a & b) ^ (a & c) ^ (b & c));
      h = g; g = f; f = e; e = d + t1; d = c; c = b; b = a; a = t1 + t2;
    }
    let h0 = P[0] + a;
    if (h0 < P[10]) {
      if (atomicAdd(&R[0], 1u) == 0u) { atomicStore(&R[1], lo); atomicStore(&R[2], h0); atomicStore(&R[3], P[1] + b); }
    }
  }
}`;
  const G = M.GPU = { dev: null, note: navigator.gpu ? '' : 'no WebGPU in this browser', name: '' };
  let pending = null;
  G.init = () => pending || (pending = (async () => {
    if (!navigator.gpu) { G.note = 'no WebGPU in this browser'; return false; }
    try {
      const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); if (!ad) { G.note = 'no GPU adapter'; return false; }
      const device = await ad.requestDevice();
      const module = device.createShaderModule({ code: WGSL });
      const pipeline = await device.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint: 'main' } });
      const U = GPUBufferUsage;
      const params = device.createBuffer({ size: 48, usage: U.STORAGE | U.COPY_DST });
      const result = device.createBuffer({ size: 16, usage: U.STORAGE | U.COPY_SRC | U.COPY_DST });
      const readback = device.createBuffer({ size: 16, usage: U.MAP_READ | U.COPY_DST });
      const bind = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: params } }, { binding: 1, resource: { buffer: result } }] });
      G.dev = { device, pipeline, params, result, readback, bind, wg: 32, iters: 16, n: 0 };
      device.lost.then(i => { G.dev = null; pending = null; G.note = 'GPU lost: ' + (i && i.message || 'reset'); });
      const mid = SHA.midstate(crypto.getRandomValues(new Uint8Array(64))), hi = crypto.getRandomValues(new Uint32Array(1))[0];
      const r = await G.dispatch(mid, hi, 12345, 0xffffffff, 1, 1), out = new Int32Array(8); SHA.hashNonce(mid, r[1] | 0, hi | 0, out);
      if (r[0] < 1 || (out[0] >>> 0) !== r[2] || (out[1] >>> 0) !== r[3]) { G.dev = null; G.note = 'GPU self-test failed, CPU only'; return false; }
      G.name = ((ad.info && (ad.info.description || ad.info.vendor || ad.info.architecture)) || 'GPU').slice(0, 40);
      G.note = G.name + ' · self-test passed';
      return true;
    } catch (e) { G.dev = null; G.note = 'WebGPU error: ' + String(e.message || e).slice(0, 60); return false; }
  })().then(ok => { if (!ok) pending = null; return ok; }));
  G.dispatch = async (mid, hi, lo, limit, wg, iters) => {
    const g = G.dev, P = new Uint32Array(12);
    for (let i = 0; i < 8; i++) P[i] = mid[i] >>> 0;
    P[8] = hi >>> 0; P[9] = lo >>> 0; P[10] = limit >>> 0; P[11] = iters;
    g.device.queue.writeBuffer(g.params, 0, P); g.device.queue.writeBuffer(g.result, 0, new Uint32Array(4));
    const enc = g.device.createCommandEncoder(), pass = enc.beginComputePass();
    pass.setPipeline(g.pipeline); pass.setBindGroup(0, g.bind); pass.dispatchWorkgroups(wg); pass.end();
    enc.copyBufferToBuffer(g.result, 0, g.readback, 0, 16); g.device.queue.submit([enc.finish()]);
    await g.readback.mapAsync(GPUMapMode.READ); const R = new Uint32Array(g.readback.getMappedRange().slice(0)); g.readback.unmap();
    return R;
  };
  // measured GPU rate: dispatches sized to ~80 ms each, nothing can "win" (limit 0), for `ms` milliseconds
  G.bench = async (ms = 1500, onTick) => {
    if (!(await G.init())) return { rate: 0, note: G.note };
    const mid = SHA.midstate(crypto.getRandomValues(new Uint8Array(64))), hi = crypto.getRandomValues(new Uint32Array(1))[0];
    let lo = 0, n = 0, wg = 32; const t0 = performance.now();
    while (performance.now() - t0 < ms && G.dev) {
      const s = performance.now(); await G.dispatch(mid, hi, lo, 0, wg, 16); const dt = performance.now() - s, k = wg * 256 * 16;
      n += k; lo += k; if (onTick) onTick(n / ((performance.now() - t0) / 1000));
      if (dt < 45 && wg < 65535) wg = Math.min(65535, Math.ceil(wg * 1.6)); else if (dt > 140 && wg > 8) wg = Math.max(8, Math.floor(wg / 1.6));
    }
    return { rate: n / ((performance.now() - t0) / 1000), note: G.note };
  };
})();
