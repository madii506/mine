// MINE vault crypto, all in this tab: Keccak-256 (32-bit lanes), a checksummed Winternitz one-time signature over
// Keccak chains (34 chains x 256 links, links cut to 28 bytes), base58 and Solana PDA derivation with an ed25519
// on-curve check. No keys or seeds ever leave the page.
(function (G) {
  // ---------- Keccak-256 (original padding 0x01, as Solana's keccak syscall) ----------
  const RC = new Uint32Array([1, 0, 0x8082, 0, 0x808a, 0x80000000, 0x80008000, 0x80000000, 0x808b, 0, 0x80000001, 0, 0x80008081, 0x80000000, 0x8009, 0x80000000, 0x8a, 0, 0x88, 0, 0x80008009, 0, 0x8000000a, 0, 0x8000808b, 0, 0x8b, 0x80000000, 0x8089, 0x80000000, 0x8003, 0x80000000, 0x8002, 0x80000000, 0x80, 0x80000000, 0x800a, 0, 0x8000000a, 0x80000000, 0x80008081, 0x80000000, 0x8080, 0x80000000, 0x80000001, 0, 0x80008008, 0x80000000]);
  const ROT = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14];
  const S = new Uint32Array(50), B = new Uint32Array(50), Cc = new Uint32Array(10);
  function f1600(A) {
    for (let r = 0; r < 24; r++) {
      for (let x = 0; x < 5; x++) { Cc[2 * x] = A[2 * x] ^ A[2 * x + 10] ^ A[2 * x + 20] ^ A[2 * x + 30] ^ A[2 * x + 40]; Cc[2 * x + 1] = A[2 * x + 1] ^ A[2 * x + 11] ^ A[2 * x + 21] ^ A[2 * x + 31] ^ A[2 * x + 41]; }
      for (let x = 0; x < 5; x++) {
        const a = (x + 4) % 5, b = (x + 1) % 5, bl = Cc[2 * b], bh = Cc[2 * b + 1];
        const dl = Cc[2 * a] ^ ((bl << 1) | (bh >>> 31)), dh = Cc[2 * a + 1] ^ ((bh << 1) | (bl >>> 31));
        for (let y = 0; y < 25; y += 5) { A[2 * (x + y)] ^= dl; A[2 * (x + y) + 1] ^= dh; }
      }
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) {
        const i = x + 5 * y, n = ROT[i], lo = A[2 * i], hi = A[2 * i + 1], j = y + 5 * ((2 * x + 3 * y) % 5);
        let rl, rh;
        if (n === 0) { rl = lo; rh = hi; } else if (n < 32) { rl = (lo << n) | (hi >>> (32 - n)); rh = (hi << n) | (lo >>> (32 - n)); }
        else if (n === 32) { rl = hi; rh = lo; } else { const m = n - 32; rl = (hi << m) | (lo >>> (32 - m)); rh = (lo << m) | (hi >>> (32 - m)); }
        B[2 * j] = rl; B[2 * j + 1] = rh;
      }
      for (let y = 0; y < 25; y += 5) for (let x = 0; x < 5; x++) {
        const i = x + y, b1 = (x + 1) % 5 + y, b2 = (x + 2) % 5 + y;
        A[2 * i] = B[2 * i] ^ (~B[2 * b1] & B[2 * b2]); A[2 * i + 1] = B[2 * i + 1] ^ (~B[2 * b1 + 1] & B[2 * b2 + 1]);
      }
      A[0] ^= RC[2 * r]; A[1] ^= RC[2 * r + 1];
    }
  }
  function keccak256(msg, pad = 0x01) {
    const rate = 136; S.fill(0);
    const n = msg.length, blocks = Math.floor(n / rate) + 1, buf = new Uint8Array(blocks * rate);
    buf.set(msg); buf[n] ^= pad; buf[buf.length - 1] ^= 0x80;
    for (let o = 0; o < buf.length; o += rate) {
      for (let k = 0; k < rate / 4; k++) S[k] ^= buf[o + 4 * k] | (buf[o + 4 * k + 1] << 8) | (buf[o + 4 * k + 2] << 16) | (buf[o + 4 * k + 3] << 24);
      f1600(S);
    }
    const out = new Uint8Array(32);
    for (let k = 0; k < 8; k++) { const v = S[k]; out[4 * k] = v; out[4 * k + 1] = v >>> 8; out[4 * k + 2] = v >>> 16; out[4 * k + 3] = v >>> 24; }
    return out;
  }
  const cat = (...a) => { const n = a.reduce((s, x) => s + x.length, 0), o = new Uint8Array(n); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
  const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  const unhex = h => new Uint8Array((String(h).match(/../g) || []).map(x => parseInt(x, 16)));
  const eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

  // ---------- Winternitz, checksummed: 32 message digits + 2 checksum digits, base 256 ----------
  const N = 34, LINK = 28, STEPS = 256, TAG = new TextEncoder().encode('MINE/wots/v1');
  const H = x => keccak256(x).slice(0, LINK);
  const walk = (x, n, onStep) => { for (let i = 0; i < n; i++) { x = H(x); if (onStep) onStep(i); } return x; };
  const secrets = seed => Array.from({ length: N }, (_, i) => H(cat(TAG, seed, [i])));
  function digits(msg) {
    const d = Array.from(keccak256(msg)); let c = 0; for (const x of d) c += 255 - x;
    d.push(c >> 8, c & 255); return d;
  }
  function keygen(seed, onChain) {
    const s = secrets(seed), p = [];
    for (let i = 0; i < N; i++) { p.push(walk(s[i], STEPS)); if (onChain) onChain(i, p[i]); }
    return { seed, s, p, root: keccak256(cat(...p)) };
  }
  const sign = (k, msg) => { const d = digits(msg); return { sig: cat(...k.s.map((x, i) => walk(x, STEPS - d[i]))), d }; };
  function recover(sig, msg) {
    if (sig.length !== N * LINK) return null;
    const d = digits(msg), p = [];
    for (let i = 0; i < N; i++) p.push(walk(sig.slice(i * LINK, (i + 1) * LINK), d[i]));
    return keccak256(cat(...p));
  }
  const verify = (sig, msg, root) => { const r = recover(sig, msg); return !!r && eq(r, root); };

  // ---------- base58 ----------
  const A58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  function b58enc(b) {
    let n = 0n; for (const x of b) n = n * 256n + BigInt(x);
    let s = ''; while (n > 0n) { s = A58[Number(n % 58n)] + s; n /= 58n; }
    for (const x of b) { if (x !== 0) break; s = '1' + s; }
    return s;
  }
  function b58dec(s) {
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s || '')) return null;
    let n = 0n; for (const c of s) n = n * 58n + BigInt(A58.indexOf(c));
    const out = new Uint8Array(32); for (let i = 31; i >= 0; i--) { out[i] = Number(n & 255n); n >>= 8n; }
    return n === 0n ? out : null;
  }

  // ---------- ed25519 on-curve test and Solana program addresses ----------
  const P = (1n << 255n) - 19n;
  const md = (a) => ((a % P) + P) % P;
  const pw = (b, e) => { let r = 1n; b = md(b); while (e > 0n) { if (e & 1n) r = r * b % P; b = b * b % P; e >>= 1n; } return r; };
  const D = md(-121665n * pw(121666n, P - 2n));
  function onCurve(b32) {
    let y = 0n; for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(i === 31 ? b32[i] & 0x7f : b32[i]);
    if (y >= P) return false;
    const y2 = y * y % P, u = md(y2 - 1n), v = md(D * y2 + 1n);
    const w = u * pw(v, P - 2n) % P;
    return w === 0n || pw(w, (P - 1n) / 2n) === 1n;
  }
  const PDA_TAG = new TextEncoder().encode('ProgramDerivedAddress');
  async function sha256(b) { return new Uint8Array(await crypto.subtle.digest('SHA-256', b)); }
  async function findPda(seeds, programB58) {
    const prog = b58dec(programB58);
    for (let bump = 255; bump >= 0; bump--) {
      const h = await sha256(cat(...seeds, [bump], prog, PDA_TAG));
      if (!onCurve(h)) return { address: b58enc(h), bytes: h, bump };
    }
    throw new Error('no program address');
  }

  G.PQ = { keccak256, cat, hex, unhex, eq, N, LINK, STEPS, H, walk, digits, keygen, sign, recover, verify, b58enc, b58dec, onCurve, findPda, sha256 };
})(typeof self !== 'undefined' ? self : this);
