// Frame compositor: light buffer -> layered scene -> water -> glow/foreground -> bloom + grade.
import { createGL, program, texture, fbo, freeFbo, Batch, Quad } from '../core/gl.js';
import * as S from './shaders.js';
import { RNG, lerp, clamp } from '../core/util.js';

function makeNoise(size = 256) {
  const data = new Uint8Array(size * size * 4);
  const lattice = (cells, seed) => { const r = RNG(seed), a = new Float32Array(cells * cells); for (let i = 0; i < a.length; i++) a[i] = r(); return a; };
  const sample = (lat, cells, x, y) => {
    const fx = x * cells / size, fy = y * cells / size, xi = Math.floor(fx), yi = Math.floor(fy);
    let tx = fx - xi, ty = fy - yi; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const x0 = xi % cells, x1 = (xi + 1) % cells, y0 = yi % cells, y1 = (yi + 1) % cells;
    const a = lat[y0 * cells + x0], b = lat[y0 * cells + x1], c = lat[y1 * cells + x0], d = lat[y1 * cells + x1];
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  };
  const oct = (cellsList, seed) => cellsList.map((c, i) => [lattice(c, seed + i * 31), c, Math.pow(0.5, i)]);
  const R = oct([4, 8, 16, 32, 64], 11), G = oct([6, 12, 24, 48], 23), B = oct([64, 128], 37);
  const fb = (o, x, y) => { let s = 0, n = 0; for (const [lat, c, a] of o) { s += sample(lat, c, x, y) * a; n += a; } return s / n; };
  const r = RNG(99), pts = [];
  for (let i = 0; i < 46; i++) pts.push([r() * size, r() * size]);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let f1 = 1e9, f2 = 1e9;
    for (const p of pts) {
      let dx = Math.abs(x - p[0]), dy = Math.abs(y - p[1]); if (dx > size / 2) dx = size - dx; if (dy > size / 2) dy = size - dy;
      const d = Math.hypot(dx, dy); if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
    const i = (y * size + x) * 4;
    data[i] = clamp((fb(R, x, y) - 0.5) * 1.9 + 0.5, 0, 1) * 255;
    data[i + 1] = clamp((fb(G, x, y) - 0.5) * 1.9 + 0.5, 0, 1) * 255;
    data[i + 2] = clamp((fb(B, x, y) - 0.5) * 1.6 + 0.5, 0, 1) * 255;
    data[i + 3] = clamp(1 - (f2 - f1) / 14, 0, 1) * 255;
  }
  return data;
}

export const QUALITY = {
  high: { scale: 1, maxPx: 2560 * 1440, light: 3, bloom: 5, parts: 1 },
  medium: { scale: 0.8, maxPx: 1600 * 900, light: 4, bloom: 4, parts: 0.65 },
  low: { scale: 0.6, maxPx: 1100 * 620, light: 5, bloom: 3, parts: 0.35 },
};

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = this.gl = createGL(canvas);
    if (!gl) throw new Error('WebGL2 unavailable');
    this.batch = new Batch(gl); this.quad = new Quad(gl);
    const P = (vs, fs, n) => program(gl, vs, fs, n);
    this.pSprite = P(S.VS_SPRITE.replace('aPos*uScale', '(aPos-uOrigin)*uScale').replace('uniform vec2 uScale;', 'uniform vec2 uScale, uOrigin;'), S.FS_SPRITE, 'sprite');
    this.pFall = P(S.VS_SPRITE.replace('aPos*uScale', '(aPos-uOrigin)*uScale').replace('uniform vec2 uScale;', 'uniform vec2 uScale, uOrigin;'), S.FS_FALL, 'fall');
    this.pSky = P(S.VS_FULL, S.FS_SKY, 'sky');
    this.pTerrain = P(S.VS_FULL, S.FS_TERRAIN, 'terrain');
    this.pAmb = P(S.VS_FULL, S.FS_AMBIENT, 'ambient');
    this.pLight = P(S.VS_LIGHT, S.FS_LIGHT, 'light');
    this.pWater = P(S.VS_FULL, S.FS_WATER, 'water');
    this.pBright = P(S.VS_FULL, S.FS_BRIGHT, 'bright');
    this.pDown = P(S.VS_FULL, S.FS_DOWN, 'down');
    this.pUp = P(S.VS_FULL, S.FS_UP, 'up');
    this.pFinal = P(S.VS_FULL, S.FS_FINAL, 'final');
    this.noise = texture(gl, { w: 256, h: 256, data: makeNoise(256), wrap: gl.REPEAT, mip: true });
    this.white = texture(gl, { w: 1, h: 1, data: new Uint8Array([255, 255, 255, 255]) });
    this.whiteReg = { tex: this.white.t, u0: 0, v0: 0, u1: 1, v1: 1 };
    // unit quad for lights
    this.lvao = gl.createVertexArray(); gl.bindVertexArray(this.lvao);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    this.qname = 'high'; this.q = QUALITY.high; this.fbos = null; this.time = 0;
    this.stats = { draws: 0, quads: 0 };
  }
  setQuality(name) { this.qname = name; this.q = QUALITY[name]; this.resize(true); }
  resize(force) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = Math.round(this.canvas.clientWidth * dpr * this.q.scale), h = Math.round(this.canvas.clientHeight * dpr * this.q.scale);
    const px = w * h; if (px > this.q.maxPx) { const k = Math.sqrt(this.q.maxPx / px); w = Math.round(w * k); h = Math.round(h * k); }
    w = Math.max(64, w); h = Math.max(64, h);
    if (!force && this.fbos && w === this.W && h === this.H) return;
    this.W = w; this.H = h; this.canvas.width = w; this.canvas.height = h;
    const gl = this.gl;
    if (this.fbos) { for (const f of this.fbos.all) freeFbo(gl, f); }
    const A = fbo(gl, w, h, true), B = fbo(gl, w, h, true), L = fbo(gl, w / this.q.light, h / this.q.light, true);
    const bl = []; let bw = w >> 1, bh = h >> 1;
    for (let i = 0; i < this.q.bloom; i++) { bl.push(fbo(gl, bw, bh, true)); bw >>= 1; bh >>= 1; }
    this.fbos = { A, B, L, bl, all: [A, B, L, ...bl] };
    this.baseK = Math.min(h / 720, w / 1060);
  }
  setTerrain(t) {
    const gl = this.gl;
    this.level = [t.gw * 4, t.gh * 4];
    this.sdfTex = texture(gl, { w: t.gw, h: t.gh, data: t.sdf, internal: gl.R16F, format: gl.RED, type: gl.FLOAT });
    this.matTex = texture(gl, { w: t.gw, h: t.gh, data: new Uint8Array(t.matData.buffer, t.matData.byteOffset, t.matData.length) });
  }
  tex(canvas, mip = false) { return texture(this.gl, { source: canvas, mip }); }
  updateTex(t, canvas) {
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, t.t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  }
  // ---- view helpers ----
  zoomFor(p) { const z = this.cam.zoom; return p <= 1 ? 1 + (z - 1) * lerp(0.3, 1, p) : 1 + (z - 1) * Math.min(p, 1.6); }
  halfW(p = 1) { return this.W / (2 * this.baseK * this.zoomFor(p)); }
  halfH(p = 1) { return this.H / (2 * this.baseK * this.zoomFor(p)); }
  // begin a sprite layer. p = parallax (1 = gameplay plane, world coordinates)
  layer(p, fog, tint) {
    const gl = this.gl, pr = this.curProg; this.batch.flush();
    const k = this.baseK * this.zoomFor(p);
    gl.uniform2f(pr.u.uScale, 2 * k / this.W, -2 * k / this.H);
    if (p === 1) gl.uniform2f(pr.u.uOrigin, this.cam.x, this.cam.y); else gl.uniform2f(pr.u.uOrigin, 0, 0);
    if (pr.u.uFog) { if (fog) gl.uniform4f(pr.u.uFog, fog[0], fog[1], fog[2], fog[3]); else gl.uniform4f(pr.u.uFog, 0, 0, 0, 0); }
    if (pr.u.uTint) { if (tint) gl.uniform3f(pr.u.uTint, tint[0], tint[1], tint[2]); else gl.uniform3f(pr.u.uTint, 1, 1, 1); }
  }
  use(pr) {
    const gl = this.gl; this.batch.flush(); gl.useProgram(pr.p); this.curProg = pr;
    if (pr.u.uTex) gl.uniform1i(pr.u.uTex, 0);
    if (pr.u.uLight) { gl.uniform1i(pr.u.uLight, 1); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.fbos.L.t); gl.activeTexture(gl.TEXTURE0); }
    if (pr.u.uInvScreen) gl.uniform2f(pr.u.uInvScreen, 1 / this.W, 1 / this.H);
    if (pr.u.uAmb) gl.uniform3fv(pr.u.uAmb, this.env.amb);
    if (pr.u.uTime) gl.uniform1f(pr.u.uTime, this.time);
    this.batch.tex = null;
  }
  _bind(pr, slots) { // slots: {name: texture}
    const gl = this.gl; let i = 0;
    for (const k in slots) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, slots[k]); gl.uniform1i(pr.u[k], i); i++; }
    gl.activeTexture(gl.TEXTURE0);
  }
  _world(pr) {
    const gl = this.gl, c = this.cam;
    gl.uniform4f(pr.u.uCam, c.x, c.y, this.halfW() * 2, this.halfH() * 2);
    if (pr.u.uLevel) gl.uniform2f(pr.u.uLevel, this.level[0], this.level[1]);
  }

  render(scene, dt) {
    const gl = this.gl, F = this.fbos, env = this.env = scene.env, cam = this.cam = scene.cam;
    this.time += dt; this.batch.draws = 0; this.batch.quads = 0;
    const W = this.W, H = this.H;
    // ---------- light buffer ----------
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.L.f); gl.viewport(0, 0, F.L.w, F.L.h);
    gl.disable(gl.BLEND);
    gl.useProgram(this.pAmb.p); this._bind(this.pAmb, { uSdf: this.sdfTex.t }); this._world(this.pAmb);
    gl.uniform3fv(this.pAmb.u.uAmb, env.amb); gl.uniform3fv(this.pAmb.u.uSkyAmb, env.skyAmb); gl.uniform1f(this.pAmb.u.uAO, env.ao);
    this.quad.draw();
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    const pl = this.pLight; gl.useProgram(pl.p); this._bind(pl, { uSdf: this.sdfTex.t }); this._world(pl);
    gl.bindVertexArray(this.lvao);
    const hw = this.halfW(), hh = this.halfH(); let shadowed = 0;
    for (const l of scene.lights) {
      const sx = l.sx || 1, sy = l.sy || 1;
      if (Math.abs(l.x - cam.x) > hw + l.r * sx || Math.abs(l.y - cam.y) > hh + l.r * sy) continue;
      gl.uniform4f(pl.u.uL, l.x, l.y, l.r, l.i ?? 1); gl.uniform2f(pl.u.uLScale, sx, sy);
      gl.uniform3f(pl.u.uLCol, l.c[0], l.c[1], l.c[2]);
      const sh = l.shadow && shadowed < 7; if (sh) shadowed++;
      gl.uniform1f(pl.u.uShadow, sh ? 1 : 0); gl.uniform1f(pl.u.uPen, l.pen || 30);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    // ---------- scene ----------
    let cur = F.A;
    gl.bindFramebuffer(gl.FRAMEBUFFER, cur.f); gl.viewport(0, 0, W, H);
    gl.disable(gl.BLEND);
    const ps = this.pSky; gl.useProgram(ps.p); this._bind(ps, { uNoise: this.noise.t });
    gl.uniform1f(ps.u.uTime, this.time); gl.uniform3fv(ps.u.uTop, env.skyTop); gl.uniform3fv(ps.u.uMid, env.skyMid); gl.uniform3fv(ps.u.uBot, env.skyBot);
    gl.uniform3fv(ps.u.uGlowCol, env.glowCol); gl.uniform4fv(ps.u.uGlow, env.glow); gl.uniform1f(ps.u.uAspect, W / H);
    gl.uniform2f(ps.u.uScroll, cam.x * 0.00006, -cam.y * 0.00006);
    this.quad.draw();
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.use(this.pSprite);
    scene.drawBack(this);
    this.layer(1); scene.drawWorldBack(this); this.batch.flush();
    // terrain
    const pt = this.pTerrain; gl.useProgram(pt.p);
    this._bind(pt, { uSdf: this.sdfTex.t, uMat: this.matTex.t, uNoise: this.noise.t, uLight: F.L.t }); this._world(pt);
    gl.uniform1f(pt.u.uPx, 0.75 / (this.baseK * cam.zoom)); gl.uniform1f(pt.u.uTime, this.time);
    gl.uniform3fv(pt.u.uKey, env.key); gl.uniform3fv(pt.u.uKeyCol, env.keyCol);
    gl.uniform1f(pt.u.uAwaken, scene.awaken || 0); gl.uniform3fv(pt.u.uHeart, scene.heart || [0, 0, 1]);
    this.quad.draw();
    this.use(this.pSprite); this.layer(1); scene.drawWorld(this); this.batch.flush();
    if (scene.drawFalls) { this.use(this.pFall); this.layer(1); scene.drawFalls(this); this.batch.flush(); }
    // water
    const ws = scene.water.filter((w) => w.x1 > cam.x - hw && w.x0 < cam.x + hw && w.y < cam.y + hh && w.bottom > cam.y - hh).slice(0, 2);
    if (ws.length) {
      const pw = this.pWater; gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, F.B.f); gl.useProgram(pw.p);
      this._bind(pw, { uScene: cur.t, uNoise: this.noise.t, uSdf: this.sdfTex.t }); this._world(pw);
      gl.uniform1f(pw.u.uTime, this.time);
      const wv = new Float32Array(8), sc = new Float32Array(6), dc = new Float32Array(6);
      ws.forEach((w, i) => { wv.set([w.x0, w.x1, w.y, w.bottom], i * 4); sc.set(w.shallow, i * 3); dc.set(w.deepCol, i * 3); });
      gl.uniform4fv(pw.u.uW, wv); gl.uniform3fv(pw.u.uWShallow, sc); gl.uniform3fv(pw.u.uWDeep, dc);
      gl.uniform4fv(pw.u.uRip, scene.ripples);
      this.quad.draw(); cur = F.B;
      gl.enable(gl.BLEND);
    }
    this.use(this.pSprite); this.layer(1); scene.drawGlow(this); this.batch.flush();
    scene.drawFront(this); this.batch.flush();
    // ---------- bloom ----------
    gl.disable(gl.BLEND);
    const bl = F.bl; let src = cur;
    gl.useProgram(this.pBright.p); gl.bindFramebuffer(gl.FRAMEBUFFER, bl[0].f); gl.viewport(0, 0, bl[0].w, bl[0].h);
    this._bind(this.pBright, { uTex: src.t }); gl.uniform2f(this.pBright.u.uTexel, 1 / src.w, 1 / src.h); gl.uniform1f(this.pBright.u.uThresh, env.thresh);
    this.quad.draw();
    gl.useProgram(this.pDown.p);
    for (let i = 1; i < bl.length; i++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, bl[i].f); gl.viewport(0, 0, bl[i].w, bl[i].h);
      this._bind(this.pDown, { uTex: bl[i - 1].t }); gl.uniform2f(this.pDown.u.uTexel, 1 / bl[i - 1].w, 1 / bl[i - 1].h); this.quad.draw();
    }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.pUp.p);
    for (let i = bl.length - 1; i > 0; i--) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, bl[i - 1].f); gl.viewport(0, 0, bl[i - 1].w, bl[i - 1].h);
      this._bind(this.pUp, { uTex: bl[i].t }); gl.uniform2f(this.pUp.u.uTexel, 1 / bl[i].w, 1 / bl[i].h); gl.uniform1f(this.pUp.u.uGain, 0.9); this.quad.draw();
    }
    gl.disable(gl.BLEND);
    // ---------- final ----------
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    const pf = this.pFinal; gl.useProgram(pf.p);
    this._bind(pf, { uScene: cur.t, uBloom: bl[0].t, uNoise: this.noise.t });
    const g = env.grade;
    gl.uniform1f(pf.u.uBloomAmt, env.bloom); gl.uniform1f(pf.u.uTime, this.time); gl.uniform1f(pf.u.uSat, g.sat); gl.uniform1f(pf.u.uContrast, g.contrast);
    gl.uniform1f(pf.u.uVig, g.vig); gl.uniform1f(pf.u.uGrain, 0.028); gl.uniform3fv(pf.u.uShadowTint, g.shadow); gl.uniform3fv(pf.u.uHighTint, g.high);
    gl.uniform3fv(pf.u.uGain, g.gain); gl.uniform2f(pf.u.uRes, W, H);
    gl.uniform1f(pf.u.uFade, scene.fade || 0); gl.uniform3fv(pf.u.uFadeCol, scene.fadeCol || [0, 0, 0]); gl.uniform1f(pf.u.uFlash, scene.flash || 0);
    this.quad.draw();
    this.stats.draws = this.batch.draws; this.stats.quads = this.batch.quads;
  }
}
