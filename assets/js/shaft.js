// The home page shaft: the banner's ASCII mine, moving. Timber frames rush toward you, the rails' ties run under
// you, rock characters churn, green hash trails fall through the rock and gold sparks pop. The far end stays dark
// for the wordmark. One canvas, a pre-rendered glyph atlas, about 30 fps, paused when hidden or off screen.
(function () {
  const M = window.MINE;
  function Shaft(canvas, opt = {}) {
    const g = canvas.getContext('2d');
    const RM = M.RM, HEX = '0123456789abcdef', ROCK = '#*x+=%:.-', GLY = HEX + ROCK + '|\\/_=-·#';
    const COLS = { grey: [190, 196, 190], white: [236, 236, 228], green: [64, 214, 112], gold: [226, 176, 58] };
    const LV = 12, BG = [7, 8, 7];
    let W = 0, H = 0, dpr = 1, cw = 8, ch = 15, cols = 0, rows = 0, atlas = null, aw = 0, ah = 0, glyphIx = {}, colIx = {};
    let t0 = performance.now(), last = 0, mx = 0, my = 0, tx = 0, ty = 0, visible = true, trails = [], sparks = [], runAcc = 0, boost = 0, ck = 1;
    const speed = opt.speed || 0.22, dark = opt.dark || [0.26, 0.2];
    function build() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      const fs = W < 700 ? 11 : 13; ch = Math.round(fs * 1.18);
      const tmp = document.createElement('canvas').getContext('2d'); tmp.font = `500 ${fs}px JBM`; cw = Math.ceil(tmp.measureText('M').width);
      cols = Math.ceil(W / cw) + 1; rows = Math.ceil(H / ch) + 1;
      // atlas: one row per colour x brightness level, one column per glyph
      const names = Object.keys(COLS); aw = cw * dpr; ah = ch * dpr;
      atlas = document.createElement('canvas'); atlas.width = Math.ceil(aw * GLY.length); atlas.height = Math.ceil(ah * names.length * LV);
      const a = atlas.getContext('2d'); a.scale(dpr, dpr); a.font = `500 ${fs}px JBM`; a.textBaseline = 'middle';
      names.forEach((n, ci) => { colIx[n] = ci; for (let l = 0; l < LV; l++) {
        const k = (l + 1) / LV, c = COLS[n].map((v, i) => Math.round(BG[i] + (v - BG[i]) * k));
        a.fillStyle = `rgb(${c})`; for (let gi = 0; gi < GLY.length; gi++) a.fillText(GLY[gi], gi * cw, (ci * LV + l) * ch + ch / 2);
      } });
      for (let gi = 0; gi < GLY.length; gi++) glyphIx[GLY[gi]] = gi;
    }
    const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    function put(c, r, glyph, col, k) {
      const l = Math.max(0, Math.min(LV - 1, Math.round(k * ck * (LV - 1)))), gi = glyphIx[glyph]; if (gi == null) return;
      g.drawImage(atlas, gi * aw, (colIx[col] * LV + l) * ah, aw, ah, c * cw * dpr, r * ch * dpr, aw, ah);
    }
    function frame(now) {
      requestAnimationFrame(frame);
      if (!visible || document.hidden || !atlas) return;
      if (now - last < 33) return; const dt = Math.min(.1, (now - last) / 1000); last = now;
      const t = (now - t0) / 1000;
      mx += (tx - mx) * .06; my += (ty - my) * .06;
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = 'rgb(7,8,7)'; g.fillRect(0, 0, canvas.width, canvas.height);
      const VX = W / 2 + mx * W * .04, VY = H * .5 + my * H * .04, HW0 = W * .6, HH0 = H * .62;
      const zmaxX = HW0 / (W * dark[0]), zmaxY = HH0 / (H * dark[1]), ZM = Math.min(zmaxX, zmaxY);
      runAcc += dt * (speed + boost); boost *= Math.pow(.08, dt);
      const run = RM ? 0 : runAcc;
      // calm zone: cells behind the hero text dim to ~18%, ramping back to full over ~60 px, so the type always reads
      const cr = opt.calm ? opt.calm() : null;
      const calmAt = (px, py) => { if (!cr) return 1; const ddx = Math.max(cr.x0 - px, 0, px - cr.x1), ddy = Math.max(cr.y0 - py, 0, py - cr.y1), dd = Math.max(ddx, ddy); return dd <= 0 ? .18 : Math.min(1, .18 + dd / 64 * .82); };
      for (let r = 0; r < rows; r++) {
        const py = r * ch + ch / 2, dy = py - VY;
        for (let c = 0; c < cols; c++) {
          const px = c * cw + cw / 2, dx = px - VX; ck = calmAt(px, py);
          const z = Math.max(1, Math.min(HW0 / Math.max(Math.abs(dx), 1e-3), HH0 / Math.max(Math.abs(dy), 1e-3)));
          if (z > ZM) { if (hash(c, r, Math.floor(t * 1.5)) < .004) put(c, r, HEX[Math.floor(hash(r, c, Math.floor(t * 4)) * 16)], 'green', .5); continue; }
          const near = (ZM - z) / (ZM - 1);
          const wall = Math.abs(dx) * HH0 >= Math.abs(dy) * HW0;
          const u = wall ? dy * z / HH0 : dx * z / HW0;
          const ph = (z * 1.35 - run * 1.35 * 2.2) % 1, step = (wall ? cw / Math.max(Math.abs(dx), 1) : ch / Math.max(Math.abs(dy), 1)) * z * 1.35;
          const phase = ph < 0 ? ph + 1 : ph;
          if (phase < step * .9) { put(c, r, wall ? (z < 1.8 ? '#' : '|') : (dy < 0 ? '=' : '-'), 'white', .22 + .6 * near); continue; }
          const tol = Math.min(.05, (wall ? ch : cw) * z / (wall ? HH0 : HW0) * .6);
          if (Math.abs(Math.abs(u) - 1) < tol * 1.6) { put(c, r, (dx > 0) === (dy > 0) ? '\\' : '/', 'white', .25 + .55 * near); continue; }
          if (!wall && dy > 0) {
            if (Math.abs(Math.abs(u) - .2) < tol) { put(c, r, dx < 0 ? '/' : '\\', 'green', .45 + .55 * near); continue; }
            if (Math.abs(u) < .2) { const tp = ((z * 2.7 - run * 6) % 1 + 1) % 1; if (tp < step / 1.35 * 2.7 * .9) put(c, r, '=', 'green', .3 + .55 * near); continue; }
          }
          // rock: sparse, churning, brighter near the mouth
          const s = hash(c, r, 7); if (s > .5 * Math.pow(near, 1.5)) continue;
          const churn = Math.floor(t * (2 + s * 6) + s * 50);
          const v = hash(c, r, churn);
          if (v < .34) put(c, r, HEX[Math.floor(v * 47) % 16], v < .05 ? 'gold' : v < .17 ? 'green' : 'grey', .18 + .42 * near);
          else put(c, r, ROCK[Math.floor(v * 31) % ROCK.length], 'grey', .12 + .38 * near);
        }
      }
      // falling hash trails and gold sparks in the rock
      if (!RM) {
        if (Math.random() < .5 && trails.length < 26) trails.push({ c: Math.floor(Math.random() * cols), r: -2, v: 8 + Math.random() * 18, len: 5 + Math.floor(Math.random() * 10) });
        trails = trails.filter(tr => tr.r - tr.len < rows);
        for (const tr of trails) {
          tr.r += tr.v * dt;
          for (let i = 0; i < tr.len; i++) {
            const r = Math.floor(tr.r) - i; if (r < 0 || r >= rows) continue;
            const px = tr.c * cw, py = r * ch, dx = px - VX, dy = py - VY;
            if (Math.abs(dx) < W * dark[0] * 1.15 && Math.abs(dy) < H * dark[1] * 1.15) continue;
            if (cr && px > cr.x0 - 24 && px < cr.x1 + 24 && py > cr.y0 - 24 && py < cr.y1 + 24) continue;
            ck = 1;
            g.fillStyle = 'rgb(7,8,7)'; g.fillRect(tr.c * cw * dpr, r * ch * dpr, aw, ah);
            put(tr.c, r, HEX[(tr.c * 7 + r * 3 + Math.floor(t * 12)) % 16], i === 0 ? 'white' : 'green', i === 0 ? .95 : .8 - i / tr.len * .7);
          }
        }
        if (Math.random() < .25) sparks.push({ c: Math.floor(Math.random() * cols), r: Math.floor(Math.random() * rows), life: 0 });
        sparks = sparks.filter(s => (s.life += dt) < .6);
        for (const s of sparks) { const px = s.c * cw - VX, py = s.r * ch - VY; if (Math.abs(px) < W * dark[0] * 1.1 && Math.abs(py) < H * dark[1] * 1.1) continue; ck = calmAt(s.c * cw, s.r * ch); if (ck < 1) continue; put(s.c, s.r, '*', 'gold', 1 - s.life / .6); }
      }
    }
    addEventListener('pointermove', e => { tx = e.clientX / innerWidth - .5; ty = e.clientY / innerHeight - .5; }, { passive: true });
    if ('IntersectionObserver' in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(canvas);
    const go = () => { build(); requestAnimationFrame(frame); };
    (document.fonts && document.fonts.load ? document.fonts.load('500 13px JBM').catch(() => {}) : Promise.resolve()).then(go);
    let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(build, 150); });
    return { set dark(v) { dark[0] = v[0]; dark[1] = v[1]; }, set boost(v) { boost = Math.min(4, Math.max(boost, v)); } };
  }
  M.Shaft = Shaft;
})();
