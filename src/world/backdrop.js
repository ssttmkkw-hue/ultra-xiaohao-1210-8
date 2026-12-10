// Parallax backdrop: painted canvases placed in layer space, drawn back-to-front with per-layer fog.
// A sprite anchored at (ax,ay) with offset (ox,oy) sits at screen-centre + (ox,oy) when the camera is at (ax,ay).
import { lerp } from '../core/util.js';

const MAXT = 2048;
export class Backdrop {
  constructor(R) { this.R = R; this.layers = []; this.byKey = {}; this.time = 0; }
  layer(key, zone, p, fog, o = {}) {
    const l = { key, zone, p, fog, sprites: [], falls: [], lit: o.lit ?? 0, dark: o.dark ?? 0 };
    this.layers.push(l); this.byKey[key] = l; this.layers.sort((a, b) => a.p - b.p); return l;
  }
  // add a painted canvas (auto-tiled). o: {alpha, add, pulse:[speed,amp,phase], w,h (design size override)}
  add(key, cvs, ax, ay, ox, oy, o = {}) {
    const L = this.byKey[key], dw = o.w ?? cvs.dw ?? cvs.width, dh = o.h ?? cvs.dh ?? cvs.height;
    // a painted canvas may be placed many times (columns, arches): its textures are uploaded once
    if (!cvs._tiles) {
      const nx = Math.ceil(cvs.width / MAXT), ny = Math.ceil(cvs.height / MAXT); cvs._tiles = [];
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        let src = cvs; const px = i * MAXT, py = j * MAXT, pw = Math.min(MAXT, cvs.width - px), ph = Math.min(MAXT, cvs.height - py);
        if (nx > 1 || ny > 1) { src = document.createElement('canvas'); src.width = pw; src.height = ph; src.getContext('2d').drawImage(cvs, -px, -py); }
        cvs._tiles.push({ t: this.R.tex(src).t, px, py, pw, ph });
      }
    }
    const sx = dw / cvs.width, sy = dh / cvs.height;
    for (const T of cvs._tiles) L.sprites.push({ tex: T.t, u0: 0, v0: 0, u1: 1, v1: 1, ax, ay, ox: ox + (o.flip ? cvs.width - T.px - T.pw : T.px) * sx, oy: oy + T.py * sy, w: T.pw * sx, h: T.ph * sy, alpha: o.alpha ?? 1, add: o.add ? 1 : 0, pulse: o.pulse, flip: !!o.flip, glide: o.glide, awaken: o.awaken || 0 });
  }
  fall(key, ax, ay, ox, oy, w, h, col, speed = 1, alpha = 1) { this.byKey[key].falls.push({ ax, ay, ox, oy, w, h, col, speed, alpha }); }
  free(zone) {
    const gl = this.R.gl;
    const dead = new Set();
    for (const l of this.layers) if (l.zone === zone) { for (const s of l.sprites) dead.add(s.tex); l.sprites.length = 0; l.falls.length = 0; }
    for (const t of dead) gl.deleteTexture(t);
  }
  // draw layers with parallax in [p0,p1)
  draw(R, zw, p0, p1, dt = 0, awaken = 0) {
    const cam = R.cam, env = R.env, b = R.batch; this.time += dt;
    for (const L of this.layers) {
      if (L.p < p0 || L.p >= p1) continue;
      const w = zw[L.zone]; if (w <= 0.003 || (!L.sprites.length && !L.falls.length)) continue;
      const k = Math.min(1, L.p), fc = [lerp(env.fog[0], env.fogNear[0], k * k), lerp(env.fog[1], env.fogNear[1], k * k), lerp(env.fog[2], env.fogNear[2], k * k)];
      R.layer(L.p, [fc[0], fc[1], fc[2], L.fog]);
      const hw = R.halfW(L.p), hh = R.halfH(L.p), p = L.p, lit = L.lit ? -L.lit : 0;
      for (const s of L.sprites) {
        let x = (s.ax - cam.x) * p + s.ox, y = (s.ay - cam.y) * p + s.oy, a = s.alpha * w;
        if (s.glide) { const gl = s.glide, u = (this.time / gl.period) % 1; x += lerp(gl.from, gl.to, u); y += Math.sin(this.time * 0.4) * gl.bob; a *= Math.min(1, u * 6) * Math.min(1, (1 - u) * 6); }
        if (s.awaken) { a *= Math.max(0, Math.min(1, (awaken - (s.awaken - 1)) * 1.6)); if (a <= 0.003) continue; }
        if (x > hw || x + s.w < -hw || y > hh || y + s.h < -hh) continue;
        if (s.pulse) a *= 1 - s.pulse[1] + s.pulse[1] * (0.5 + 0.5 * Math.sin(this.time * s.pulse[0] + s.pulse[2])) * (0.75 + 0.25 * Math.sin(this.time * s.pulse[0] * 2.7 + s.pulse[2] * 3));
        b.rect(s, x, y, s.w, s.h, 1, 1, 1, a, lit, s.add, s.flip);
      }
      if (L.falls.length) {
        R.use(R.pFall); R.layer(L.p);
        b.setTex(R.noise.t);
        for (const f of L.falls) {
          const x = (f.ax - cam.x) * p + f.ox, y = (f.ay - cam.y) * p + f.oy;
          if (x > hw || x + f.w < -hw || y > hh || y + f.h < -hh) continue;
          b.quad(x, y, x + f.w, y, x + f.w, y + f.h, x, y + f.h, 0, 0, 1, f.h * (60 / f.w), f.col[0], f.col[1], f.col[2], f.alpha * w, f.speed, 0);
        }
        b.flush(); R.use(R.pSprite);
      }
    }
    b.flush();
  }
}
