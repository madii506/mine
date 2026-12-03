// MINE gate: "the drop". A raymarched mine rendered as live ASCII in WebGL2. Pass 1 raymarches one ray per
// character cell (tunnel, timber frames, rails, lanterns, gold veins, then a cavern with a turning gold geode)
// into a small texture; pass 2 draws every cell as a glyph from a font atlas. The intro rides a cart down the
// tunnel into the cavern; after that the camera orbits the geode and holding anywhere mines it for real:
// SHA-256 in Web Workers, every hit sends a shockwave through the glyphs.
(function () {
  const M = window.MINE, $ = s => document.querySelector(s), RM = M.RM;
  const cv = $('#drop'), ui = document.body;
  const gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) { ui.classList.add('nogl'); fallback(); return; }

  // ---------- glyph atlas ----------
  const RAMP = ' .:-=+*#%@', HEX = '0123456789abcdef', EXTRA = '|/\\_', GLYPHS = RAMP + HEX + EXTRA, NG = GLYPHS.length;
  const GW = 24, GH = 40;
  const atlas = document.createElement('canvas'); atlas.width = GW * NG; atlas.height = GH;
  function drawAtlas() {
    const a = atlas.getContext('2d'); a.clearRect(0, 0, atlas.width, atlas.height);
    a.fillStyle = '#fff'; a.font = '500 30px JBM, monospace'; a.textAlign = 'center'; a.textBaseline = 'middle';
    for (let i = 0; i < NG; i++) a.fillText(GLYPHS[i], i * GW + GW / 2, GH / 2 + 1);
  }

  // ---------- shaders ----------
  const VS = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
  const SCENE = `#version 300 es
precision highp float;
uniform vec2 uCells; uniform float uTime, uAspect, uRoll; uniform vec3 uCam, uTgt; uniform float uZC, uOpen;
out vec4 o;
#define ZC uZC
float h1(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h1(i), h1(i + vec3(1,0,0)), f.x), mix(h1(i + vec3(0,1,0)), h1(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h1(i + vec3(0,0,1)), h1(i + vec3(1,0,1)), f.x), mix(h1(i + vec3(0,1,1)), h1(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec2 path(float z){ return vec2(sin(z * .11) * 1.4 + sin(z * .037) * 2.0, cos(z * .09) * .45); }
float box(vec3 p, vec3 b){ vec3 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.); }
float octa(vec3 p, float s){ p = abs(p); return (p.x + p.y + p.z - s) * .57735; }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
vec3 C(){ float cz = ZC + 12.; return vec3(path(cz), cz); }
vec2 map(vec3 p){
  vec3 q = p; q.xy -= path(p.z);
  float rock = noise(p * 2.3) * .16 + noise(p * 5.1) * .06;
  float tun = min(1.6 - abs(q.x), 1.3 - abs(q.y)) - rock;
  vec3 c = C(); float cav = 10.5 - length((p - c) * vec3(1., 1.25, 1.)) - rock * 2.5;
  float air = max(tun, cav);
  float vein = noise(p * .9 + 13.1);
  vec2 r = vec2(air, vein > .74 ? 3. : 1.);
  if (p.z < ZC + 1.) {
    float zz = mod(q.z, 3.) - 1.5;
    float fr = min(box(vec3(abs(q.x) - 1.42, q.y, zz), vec3(.11, 1.3, .11)), box(vec3(q.x, q.y - 1.18, zz), vec3(1.6, .09, .11)));
    if (fr < r.x) r = vec2(fr, 2.);
    float rail = box(vec3(abs(q.x) - .45, q.y + 1.2, 0.), vec3(.035, .035, 1e3));
    if (rail < r.x) r = vec2(rail, 4.);
    float tie = box(vec3(q.x, q.y + 1.26, mod(q.z, .6) - .3), vec3(.62, .03, .07));
    if (tie < r.x) r = vec2(tie, 2.);
    float lz = mod(q.z + 1.5, 6.) - 3.;
    float lamp = length(vec3(q.x, q.y - 1.02, lz)) - .09;
    if (lamp < r.x) r = vec2(lamp, 5.);
  }
  vec3 g = p - c; g.y += 1.2; g.xz *= rot(uTime * .25); g.xy *= rot(.35);
  float geo = octa(g, 2.1 * (1. + .05 * sin(uTime * 2.2)));
  for (int i = 0; i < 6; i++) { float a = float(i) * 1.047; vec3 o2 = vec3(cos(a) * 2.5, -.9 + sin(a * 2.) * .4, sin(a) * 2.5); vec3 gg = g - o2; gg.xy *= rot(a); geo = min(geo, octa(gg, .7 + .35 * fract(float(i) * .37))); }
  if (geo < r.x) r = vec2(geo, 6.);
  // ore chunks orbiting the core on tilted rings
  vec3 pc = p - c; pc.y += 1.2;
  for (int i = 0; i < 9; i++) {
    float fi = float(i), a = uTime * (.45 + .12 * fi) + fi * 2.1, rr = 3.7 + .5 * mod(fi, 3.);
    vec3 o3 = vec3(cos(a) * rr, sin(a * .7 + fi) * 1.5, sin(a) * rr);
    float ch = length(pc - o3) - (.15 + .08 * mod(fi, 2.));
    if (ch < r.x) r = vec2(ch, 3.);
  }
  return r;
}
vec3 nrm(vec3 p){ vec2 e = vec2(.012, 0.); return normalize(vec3(map(p + e.xyy).x - map(p - e.xyy).x, map(p + e.yxy).x - map(p - e.yxy).x, map(p + e.yyx).x - map(p - e.yyx).x)); }
void main(){
  vec2 uv = (gl_FragCoord.xy / uCells) * 2. - 1.; uv.x *= uAspect;
  vec3 fw = normalize(uTgt - uCam), rt = normalize(cross(fw, vec3(0, 1, 0))), up = cross(rt, fw);
  uv = rot(uRoll) * uv;
  vec3 rd = normalize(fw * 1.35 + rt * uv.x + up * uv.y);
  float t = .05, m = 0.; vec2 h;
  for (int i = 0; i < 90; i++) { h = map(uCam + rd * t); if (abs(h.x) < .004 * t || t > 46.) break; t += h.x * .82; }
  float lum = 0.; m = 0.;
  if (t < 46.) {
    vec3 p = uCam + rd * t, n = nrm(p); m = h.y;
    float dif = max(dot(n, -rd), 0.), att = 1. / (1. + .05 * t * t);
    vec3 c = C(); float cav = smoothstep(ZC - 4., ZC + 3., p.z);
    float glow = cav * 1.5 / (1. + .07 * dot(p - c, p - c));
    lum = dif * att * 1.2 + glow * (.3 + .7 * dif);
    if (m == 1.) lum *= .5;
    if (m == 3.) lum = lum * 1.5 + .12;
    if (m == 5.) lum = 1.;
    if (m == 6.) lum = .55 + .8 * pow(dif, 1.5) + .2 * sin(uTime * 2.4 + p.y * 3.);
    lum *= exp(-.012 * t * t * (1. - cav * .8));
  }
  o = vec4(clamp(lum, 0., 1.), m / 8., clamp(t / 46., 0., 1.), 1.);
}`;
  const GLY = `#version 300 es
precision highp float;
uniform sampler2D uCellsT, uAtlas; uniform vec2 uCells, uCellPx, uScreen; uniform float uTime, uBoot, uNG, uHitT, uHeat, uFade, uPulseT, uRain;
uniform vec2 uHit, uPtr; uniform vec4 uCalm;
out vec4 o;
float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec2 fc = vec2(gl_FragCoord.x, uScreen.y - gl_FragCoord.y);
  vec2 cell = floor(fc / uCellPx), ic = fract(fc / uCellPx);
  if (cell.x >= uCells.x || cell.y >= uCells.y) { o = vec4(.027, .031, .027, 1.); return; }
  vec4 d = texelFetch(uCellsT, ivec2(cell.x, uCells.y - 1. - cell.y), 0);
  float lum = d.r; int m = int(d.g * 8. + .5);
  float r0 = hh(cell), rnd = hh(cell + floor(uTime * (1.5 + 7. * r0)) * 1.37);
  // boot: cells switch on in a random order
  if (r0 > uBoot * 1.15) { o = vec4(.027, .031, .027, 1.); return; }
  // calm zone behind the interface text
  vec2 cc = cell + .5; float cd = max(max(uCalm.x - cc.x, cc.x - uCalm.z), max(uCalm.y - cc.y, cc.y - uCalm.w));
  float calm = cd <= 0. ? (m == 6 || m == 3 ? .42 : .2) : min(1., .3 + cd / 6. * .7);
  // shockwave from the last hit, heat around a held pointer
  vec2 dv = (cell - uHit) * vec2(1., uCellPx.y / uCellPx.x); float dist = length(dv);
  float ring = uHitT < 2.5 ? exp(-pow((dist - uHitT * 70.) / 2.4, 2.)) * exp(-uHitT * 1.3) : 0.;
  vec2 dp = (cell - uPtr) * vec2(1., uCellPx.y / uCellPx.x); float heat = uHeat * exp(-dot(dp, dp) / 90.);
  float gi; vec3 col;
  if (m == 0) { gi = rnd < .02 ? 10. + floor(hh(cell + uTime) * 16.) : 0.; col = vec3(.25, .84, .44) * .55; }
  else if (m == 3 || m == 6) { gi = 10. + floor(rnd * 16.); col = mix(vec3(.886, .69, .227), vec3(1., .93, .7), smoothstep(.75, 1., lum)); }
  else if (m == 2) { gi = floor(clamp(lum, 0., .999) * 9.) + 1.; col = vec3(.937, .894, .769); }
  else if (m == 4) { gi = 4.; col = vec3(.75, .78, .76); }
  else if (m == 5) { gi = 9.; col = vec3(1., .86, .5); }
  else { bool hx = rnd < .24; gi = hx ? 10. + floor(fract(rnd * 91.) * 16.) : floor(clamp(pow(lum, 1.5), 0., .999) * 9.) + 1.; col = hx ? vec3(.25, .84, .44) : vec3(.62, .7, .64); }
  // edges: where depth or material jumps between neighbouring cells, draw a line glyph so shapes read crisply
  vec4 dr = texelFetch(uCellsT, ivec2(min(cell.x + 1., uCells.x - 1.), uCells.y - 1. - cell.y), 0);
  vec4 dn = texelFetch(uCellsT, ivec2(cell.x, max(uCells.y - 2. - cell.y, 0.)), 0);
  float ex = abs(dr.b - d.b) * 6. + (abs(dr.g - d.g) > .05 ? .6 : 0.), ey = abs(dn.b - d.b) * 6. + (abs(dn.g - d.g) > .05 ? .6 : 0.);
  if (max(ex, ey) > .5 && m >= 2 && m != 4 && lum > .05) { gi = ex > ey ? 26. : 29.; lum = max(lum, .75); }
  if (lum < .035 && m != 5 && m != 0) gi = 0.;
  float k = (m == 5 ? 1. : .22 + lum * 1.25) * calm;
  // the core beats: a soft green ring leaves the centre every few seconds
  float dc = length((cell - uCells * .5) * vec2(1., uCellPx.y / uCellPx.x));
  float pulse = uPulseT < 3. ? exp(-pow((dc - uPulseT * 46.) / 3.2, 2.)) * exp(-uPulseT * .8) * .8 : 0.;
  if (pulse > .06) { gi = mix(gi, 10. + floor(rnd * 16.), step(.3, pulse)); col = mix(col, vec3(.25, .84, .44), pulse); k = max(k, pulse * .9 * calm); }
  // hash rain falling through the dark parts of the frame
  float cr = hh(vec2(cell.x, 7.31));
  if (cr > .5 && (lum < .12 || m == 0)) {
    float spd = 7. + cr * 16., head = fract(uTime * spd / (uCells.y + 30.) + cr * 3.7) * (uCells.y + 30.) - 15., tl = head - cell.y;
    if (tl >= 0. && tl < 11.) { gi = 10. + floor(hh(cell + floor(uTime * 14.)) * 16.); col = tl < 1. ? vec3(.92, .95, .9) : vec3(.25, .84, .44); k = (1. - tl / 11.) * .85 * calm * uRain; }
  }
  if (ring > .02 || heat > .05) { float e = max(ring, heat); gi = mix(gi, 10. + floor(rnd * 16.), step(.25, e)); col = mix(col, vec3(1., .82, .35), e); k = max(k, e * 1.3); }
  float a = texture(uAtlas, vec2((gi + .05 + ic.x * .9) / uNG, ic.y)).a;
  vec3 c = col * a * k * uFade + vec3(.027, .031, .027);
  o = vec4(c, 1.);
}`;
  function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  function prog(fs) { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); } return { p, u }; }
  let P1, P2;
  try { P1 = prog(SCENE); P2 = prog(GLY); } catch (e) { console.warn('drop: shader', e.message); ui.classList.add('nogl'); fallback(); return; }
  const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const atlasT = gl.createTexture(), cellT = gl.createTexture(), fb = gl.createFramebuffer();
  function upAtlas() { drawAtlas(); gl.bindTexture(gl.TEXTURE_2D, atlasT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
  upAtlas(); if (document.fonts) document.fonts.load('500 30px JBM').then(upAtlas).catch(() => {});

  // ---------- size ----------
  let W = 0, H = 0, dpr = 1, cols = 0, rows = 0, cpx = 9, cpy = 16;
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const small = W < 700; cpx = (small ? 7.5 : 9) * dpr; cpy = (small ? 13 : 16) * dpr;
    cols = Math.ceil(cv.width / cpx); rows = Math.ceil(cv.height / cpy);
    gl.bindTexture(gl.TEXTURE_2D, cellT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, cellT, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    calm();
  }
  let calmR = [0, 0, 0, 0];
  function calm() {
    const el = $('.gate-ui'); if (!el || !cols) return;
    const r = el.getBoundingClientRect(); if (!r.width) return;
    calmR = [r.left * dpr / cpx - 2, r.top * dpr / cpy - 1, r.right * dpr / cpx + 2, r.bottom * dpr / cpy + 1];
  }
  addEventListener('resize', size); size();

  // ---------- timeline ----------
  const ZC = 64, A = .9, B = 5.4, Cph = 1.8, END = A + B + Cph;
  const path = z => [Math.sin(z * .11) * 1.4 + Math.sin(z * .037) * 2.0, Math.cos(z * .09) * .45];
  const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const cz = ZC + 12, cpos = [...path(cz), cz];
  let dive = null, start = performance.now(), skipTo = null, ptr = [-99, -99], ptrN = [0, 0], heat = 0, holding = false, hitT = 99, hitAt = [-99, -99], shown = false, last = 0;
  try { if (sessionStorage.getItem('mine:gate')) skipTo = A + B + .2; sessionStorage.setItem('mine:gate', '1'); } catch (e) {}
  if (RM) skipTo = END;
  const T = () => (performance.now() - start) / 1000 + (skipTo || 0);
  const skip = () => { if (T() < END - .3) { start = performance.now(); skipTo = END - .01; return true; } return false; };
  function camAt(t) {
    if (t < A + B) {
      const k = ease(Math.max(0, (t - A) / B)), z = -2 + (ZC + 2) * k, pz = path(z), pt = path(z + 4);
      const dx = .11 * 1.4 * Math.cos(z * .11) + .037 * 2 * Math.cos(z * .037);
      return { cam: [pz[0], pz[1] - .25 + Math.sin(t * 9) * .02 * k, z], tgt: [pt[0], pt[1] - .35, z + 4], z, roll: -dx * 1.1 * k };
    }
    const orb = Math.min(1, (t - A - B) / Cph), e = ease(orb), live = Math.max(0, t - END);
    const ang = live * .11 + ptrN[0] * .45, rad = 7.6 - e * .5 + Math.sin(live * .35) * .5;
    const oc = [cpos[0] + Math.sin(ang) * rad, cpos[1] + .4 + Math.sin(live * .4) * .7 + ptrN[1] * 1.2, cpos[2] - Math.cos(ang) * rad];
    const pz = path(ZC); const from = [pz[0], pz[1] - .25, ZC];
    const cam = from.map((v, i) => v + (oc[i] - v) * e);
    const tg = [cpos[0], cpos[1] - 1.2, cpos[2]];
    const pt = path(ZC + 4), t0 = [pt[0], pt[1] - .35, ZC + 4];
    return { cam, tgt: t0.map((v, i) => v + (tg[i] - v) * e), z: ZC + 5 * e, roll: Math.sin(live * .5) * .05 * e };
  }

  // film hooks for launch videos (no effect unless called)
  let fxHeat = 0, fxNoCalm = false;
  M.dropFx = {
    hit(x, y) { hitT = 0; hitAt = [x * dpr / cpx, y * dpr / cpy]; },
    heat(v, x, y) { fxHeat = v; if (x != null) ptr = [x * dpr / cpx, y * dpr / cpy]; },
    dive() { dive = { t0: performance.now(), href: null }; document.body.classList.add('diving'); },
    calm(v) { fxNoCalm = !v; },
  };

  // ---------- render loop ----------
  const barEl = $('#gBar'); let pulseT = 9, lastPulse = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    if (now - last < (window.__filmStep || 15)) return; const dt = Math.min(.1, (now - last) / 1000); last = now;
    const t = T(), c = camAt(t);
    if (dive) {   // the exit: dive into the geode, then load the next page
      const k = Math.min(1, (now - dive.t0) / 760), g = [cpos[0], cpos[1] - 1.2, cpos[2]], e = k * k;
      c.cam = c.cam.map((v, i) => v + (g[i] - v) * e * .9); c.tgt = g; heat = Math.max(heat, k);
      if (k >= 1 && !dive.gone) { dive.gone = true; if (dive.href) location.href = dive.href; }
    }
    heat += (Math.max(holding ? 1 : 0, fxHeat) - heat) * Math.min(1, dt * 6); hitT += dt;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, cols, rows); gl.useProgram(P1.p);
    gl.uniform2f(P1.u.uCells, cols, rows); gl.uniform1f(P1.u.uTime, t); gl.uniform1f(P1.u.uAspect, (cols * cpx) / (rows * cpy));
    gl.uniform3f(P1.u.uCam, ...c.cam); gl.uniform3f(P1.u.uTgt, ...c.tgt); gl.uniform1f(P1.u.uZC, ZC); gl.uniform1f(P1.u.uRoll, c.roll || 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(P2.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cellT); gl.uniform1i(P2.u.uCellsT, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, atlasT); gl.uniform1i(P2.u.uAtlas, 1);
    gl.uniform2f(P2.u.uCells, cols, rows); gl.uniform2f(P2.u.uCellPx, cpx, cpy); gl.uniform2f(P2.u.uScreen, cv.width, cv.height);
    gl.uniform1f(P2.u.uTime, t); gl.uniform1f(P2.u.uBoot, Math.min(1, t / A)); gl.uniform1f(P2.u.uNG, NG);
    gl.uniform1f(P2.u.uHitT, hitT); gl.uniform2f(P2.u.uHit, ...hitAt); gl.uniform2f(P2.u.uPtr, ...ptr); gl.uniform1f(P2.u.uHeat, heat);
    if (shown && t - lastPulse > 3.2) { lastPulse = t; pulseT = 0; } pulseT += dt;
    gl.uniform1f(P2.u.uFade, 1); gl.uniform4f(P2.u.uCalm, ...(shown && !fxNoCalm ? calmR : [-9, -9, -9, -9])); gl.uniform1f(P2.u.uPulseT, pulseT); gl.uniform1f(P2.u.uRain, Math.min(1, Math.max(0, t - A - B) / Cph));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    // depth gauge and the interface
    const dep = Math.max(0, Math.min(1, (c.z + 2) / (ZC + 7))); barEl.style.transform = `scaleY(${dep})`;
    if (!shown && t >= END - .25) { shown = true; hitT = 0; hitAt = [cols / 2, rows / 2]; lastPulse = t + 1; ui.classList.add('arrived'); setTimeout(calm, 60); setTimeout(calm, 900); setTimeout(calm, 1800); }
    if (t < END - .25) ui.classList.add('riding'); else ui.classList.remove('riding');
  }
  requestAnimationFrame(frame);

  // ---------- hold to mine: real SHA-256 in workers ----------
  const THREADS = Math.max(1, Math.min((navigator.hardwareConcurrency || 4) - 1, 6)), BITS = 22;
  let ws = [], total = 0, best = 0, bestHex = '', hits = 0, t0h = 0, lastN = 0, rateV = 0;
  const fmt = n => n.toLocaleString('en-US');
  function startMine() {
    if (holding || !window.SHA) return; holding = true; ui.classList.add('holding');
    const seed = crypto.getRandomValues(new Uint8Array(64)), mid = Array.from(SHA.midstate(seed));
    t0h = performance.now(); lastN = total;
    for (let i = 0; i < THREADS; i++) {
      const w = new Worker('/assets/js/miner-worker.js');
      w.onmessage = e => { const m = e.data || {}; if (m.cmd === 'tick') total += m.n; else if (m.cmd === 'proof') hit(m); };
      w.postMessage({ cmd: 'job', mid, hi: crypto.getRandomValues(new Uint32Array(1))[0], lo: 0, bits: BITS, id: 'gate' });
      ws.push(w);
    }
  }
  function stopMine() { holding = false; ui.classList.remove('holding'); ws.forEach(w => w.terminate()); ws = []; }
  function hit(m) {
    hits++; hitT = 0; hitAt = ptr.slice();
    if (m.zeros > best) { best = m.zeros; bestHex = m.hash; }
    if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) {}
  }
  setInterval(() => { if (holding) { const sx = (performance.now() - t0h) / 1000; rateV = sx > .3 ? (total - lastN) / sx : 0; } }, 250);
  const toCell = e => [e.clientX * dpr / cpx, e.clientY * dpr / cpy];
  const free = e => !e.target.closest('a, button, .gate-ui .cta, .wmodal, .wmenu');
  let lastClient = [innerWidth * .7, innerHeight * .5];
  addEventListener('pointermove', e => { ptr = toCell(e); lastClient = [e.clientX, e.clientY]; ptrN = [e.clientX / innerWidth - .5, e.clientY / innerHeight - .5]; }, { passive: true });
  addEventListener('pointerdown', e => { if (!free(e)) return; if (!shown) { skip(); return; } ptr = toCell(e); lastClient = [e.clientX, e.clientY]; startMine(); });
  addEventListener('pointerup', stopMine); addEventListener('pointercancel', stopMine); addEventListener('blur', stopMine);
  addEventListener('keydown', e => { if (!shown && e.key !== 'Tab') { skip(); return; } if (e.code === 'Space' && shown && !holding) { e.preventDefault(); ptr = [cols / 2, rows / 2]; startMine(); } if (e.key === 'Enter' && shown) location.href = '/descent'; });
  addEventListener('keyup', e => { if (e.code === 'Space') stopMine(); });

  document.querySelectorAll('.gate-ui .cta a').forEach(a => a.addEventListener('click', e => {
    if (RM || e.metaKey || e.ctrlKey || e.shiftKey || dive) return;
    e.preventDefault(); stopMine(); dive = { t0: performance.now(), href: a.getAttribute('href') }; hitT = 0; hitAt = [cols / 2, rows / 2];
    document.body.classList.add('diving');
  }));
  addEventListener('pageshow', e => { if (e.persisted) { dive = null; document.body.classList.remove('diving'); } });

  function fallback() {
    // no WebGL2: the 2D shaft from the main site carries the page
    const c2 = document.createElement('canvas'); c2.className = 'drop'; cv.replaceWith(c2);
    if (M.Shaft) M.Shaft(c2, { dark: [0.2, 0.14], calm: () => null });
    document.body.classList.add('arrived');
  }
})();
