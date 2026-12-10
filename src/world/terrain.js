// Terrain: authored organic shapes -> raster mask -> signed distance field.
// The SDF is the single source of truth for collision, lighting occlusion and the terrain shader.
import { fbm, clamp } from '../core/util.js';

export const CELL = 4;
export const MAT = { earth: 0, wood: 1, cave: 2, temple: 3 };
const MATCOL = ['#000000', '#ff0000', '#00ff00', '#0000ff'];

// ---- path helpers -------------------------------------------------------------------------
export function smoothPath(pts, closed = false, step = 10) {
  const n = pts.length, out = [];
  const P = (i) => (closed ? pts[((i % n) + n) % n] : pts[clamp(i, 0, n - 1)]);
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const k = Math.max(1, Math.ceil(len / step));
    for (let j = 0; j < k; j++) {
      const t = j / k, t2 = t * t, t3 = t2 * t;
      out.push([
        0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  if (!closed) out.push(pts[n - 1].slice());
  return out;
}
export function densify(pts, closed = false, step = 10) {
  const out = [], n = pts.length, segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let j = 0; j < k; j++) out.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]);
  }
  if (!closed) out.push(pts[n - 1].slice());
  return out;
}
export function roughen(pts, closed, amp, seed = 1, freq = 0.012) {
  if (!amp) return pts;
  const n = pts.length, out = [];
  let s = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    if (i > 0) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const nz = (fbm(s * freq, seed * 7.3, 3, seed) - 0.5) * 2 + (fbm(s * freq * 5, seed * 3.1, 2, seed + 9) - 0.5) * 0.5;
    out.push([pts[i][0] - ty * nz * amp, pts[i][1] + tx * nz * amp]);
  }
  return out;
}
// Thick organic stroke -> outline polygon. rad: number | array(per point) | fn(t 0..1)
export function strokePoly(pts, rad) {
  const n = pts.length, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const t = i / (n - 1);
    const r = typeof rad === 'function' ? rad(t) : Array.isArray(rad) ? rad[Math.min(rad.length - 1, Math.round(t * (rad.length - 1)))] : rad;
    L.push([pts[i][0] - ty * r, pts[i][1] + tx * r]);
    R.push([pts[i][0] + ty * r, pts[i][1] - tx * r]);
  }
  // round caps
  const cap = (p, q, r, flip) => {
    const o = []; let tx = p[0] - q[0], ty = p[1] - q[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    for (let k = 1; k < 6; k++) { const a = (k / 6) * Math.PI; const c = Math.cos(a), s = Math.sin(a); const nx = -ty * (flip ? -1 : 1), ny = tx * (flip ? -1 : 1); o.push([p[0] + (nx * c + tx * s) * r, p[1] + (ny * c + ty * s) * r]); }
    return o;
  };
  const r0 = typeof rad === 'function' ? rad(0) : Array.isArray(rad) ? rad[0] : rad;
  const r1 = typeof rad === 'function' ? rad(1) : Array.isArray(rad) ? rad[rad.length - 1] : rad;
  return [...L, ...cap(pts[n - 1], pts[n - 2], r1, false), ...R.reverse(), ...cap(pts[0], pts[1], r0, false)];
}

// ---- distance transform (Felzenszwalb) -----------------------------------------------------
function edt(feature, w, h) {
  const INF = 1e12, f = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) f[i] = feature[i] ? 0 : INF;
  const m = Math.max(w, h), d = new Float64Array(m), v = new Int32Array(m), z = new Float64Array(m + 1), tmp = new Float64Array(m);
  const run = (off, stride, n) => {
    for (let q = 0; q < n; q++) tmp[q] = f[off + q * stride];
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s;
      for (;;) { const p = v[k]; s = ((tmp[q] + q * q) - (tmp[p] + p * p)) / (2 * q - 2 * p); if (s <= z[k] && k > 0) k--; else break; }
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[q] = (q - p) * (q - p) + tmp[p]; }
    for (let q = 0; q < n; q++) f[off + q * stride] = d[q];
  };
  for (let x = 0; x < w; x++) run(x, w, h);
  for (let y = 0; y < h; y++) run(y * w, 1, w);
  return f;
}

export class Terrain {
  constructor(W, H) {
    this.W = W; this.H = H; this.gw = Math.ceil(W / CELL); this.gh = Math.ceil(H / CELL);
    this.boxes = [];    // dynamic blockers {x0,y0,x1,y1,on}
    this.oneways = [];  // jump-through {x0,x1,y,on}
  }
  build(ops) {
    const { gw, gh } = this;
    const mk = () => { const c = document.createElement('canvas'); c.width = gw; c.height = gh; return c; };
    const mc = mk(), tc = mk(), wc = mk();
    const m = mc.getContext('2d', { willReadFrequently: true }), t = tc.getContext('2d', { willReadFrequently: true });
    const wg = wc.getContext('2d', { willReadFrequently: true });
    m.scale(1 / CELL, 1 / CELL); t.scale(1 / CELL, 1 / CELL);
    t.fillStyle = '#000'; t.fillRect(0, 0, this.W, this.H);
    t.lineJoin = 'round';
    const trace = (c, pts) => { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); };
    for (const op of ops) {
      if (op.carve) {
        if (!op.nowall) { // back wall wherever the carve actually removed solid
          wg.save(); wg.beginPath(); wg.moveTo(op.pts[0][0] / CELL, op.pts[0][1] / CELL); for (let i = 1; i < op.pts.length; i++) wg.lineTo(op.pts[i][0] / CELL, op.pts[i][1] / CELL); wg.closePath(); wg.clip();
          wg.drawImage(mc, 0, 0); wg.restore();
        }
        m.globalCompositeOperation = 'destination-out'; m.fillStyle = '#fff'; trace(m, op.pts); m.fill(); m.globalCompositeOperation = 'source-over';
      }
      else {
        m.fillStyle = '#fff'; trace(m, op.pts); m.fill();
        t.fillStyle = t.strokeStyle = MATCOL[op.mat]; t.lineWidth = 14; trace(t, op.pts); t.fill(); t.stroke();
      }
    }
    const md = m.getImageData(0, 0, gw, gh).data;
    const N = gw * gh, solid = new Uint8Array(N), air = new Uint8Array(N);
    for (let i = 0; i < N; i++) { const s = md[i * 4 + 3] > 127 ? 1 : 0; solid[i] = s; air[i] = 1 - s; }
    const dIn = edt(air, gw, gh), dOut = edt(solid, gw, gh); // squared cell distances
    let sdf = new Float32Array(N);
    for (let i = 0; i < N; i++) sdf[i] = (solid[i] ? Math.sqrt(dIn[i]) - 0.5 : -(Math.sqrt(dOut[i]) - 0.5)) * CELL;
    // light blur to recover smooth sub-cell edges
    const tmp = new Float32Array(N);
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
        const i = y * gw + x; tmp[i] = (sdf[i - (x > 0 ? 1 : 0)] + sdf[i] * 2 + sdf[i + (x < gw - 1 ? 1 : 0)]) * 0.25;
      }
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
        const i = y * gw + x; sdf[i] = (tmp[i - (y > 0 ? gw : 0)] + tmp[i] * 2 + tmp[i + (y < gh - 1 ? gw : 0)]) * 0.25;
      }
    }
    for (let i = 0; i < N; i++) { solid[i] = sdf[i] > 0 ? 1 : 0; sdf[i] = clamp(sdf[i], -400, 400); }
    this.solid = solid; this.sdf = sdf;
    const td = t.getImageData(0, 0, gw, gh).data;
    // wall mask -> alpha channel (feathered)
    const wd = wg.getImageData(0, 0, gw, gh).data; const wa = new Float32Array(N), wb = new Float32Array(N);
    for (let i = 0; i < N; i++) wa[i] = wd[i * 4 + 3];
    const RAD = 3;
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < gh; y++) { let acc = 0; const row = y * gw; for (let x = -RAD; x < gw + RAD; x++) { const xa = x + RAD, xr = x - RAD - 1; if (xa < gw) acc += wa[row + xa]; if (xr >= 0) acc -= wa[row + xr]; if (x >= 0 && x < gw) wb[row + x] = acc / (2 * RAD + 1); } }
      for (let x = 0; x < gw; x++) { let acc = 0; for (let y = -RAD; y < gh + RAD; y++) { const ya = y + RAD, yr = y - RAD - 1; if (ya < gh) acc += wb[ya * gw + x]; if (yr >= 0) acc -= wb[yr * gw + x]; if (y >= 0 && y < gh) wa[y * gw + x] = acc / (2 * RAD + 1); } }
    }
    for (let i = 0; i < N; i++) td[i * 4 + 3] = wa[i];
    this.matData = td;
    const mat = new Uint8Array(N);
    for (let i = 0; i < N; i++) { const r = td[i * 4], g = td[i * 4 + 1], b = td[i * 4 + 2]; mat[i] = r > 127 ? 1 : g > 127 ? 2 : b > 127 ? 3 : 0; }
    this.mat = mat;
  }
  // ---- queries (world units) ----
  solidAt(x, y) {
    const cx = (x / CELL) | 0, cy = (y / CELL) | 0;
    if (cx < 0 || cx >= this.gw || cy >= this.gh) return 1;
    if (cy < 0) return 0;
    return this.solid[cy * this.gw + cx];
  }
  matAt(x, y) {
    const cx = clamp((x / CELL) | 0, 0, this.gw - 1), cy = clamp((y / CELL) | 0, 0, this.gh - 1);
    return this.mat[cy * this.gw + cx];
  }
  boxHits(x0, y0, x1, y1) {
    const gw = this.gw, gh = this.gh;
    let cx0 = Math.floor(x0 / CELL), cx1 = Math.floor((x1 - 0.001) / CELL), cy0 = Math.floor(y0 / CELL), cy1 = Math.floor((y1 - 0.001) / CELL);
    if (cx0 < 0 || cx1 >= gw || cy1 >= gh) return true;
    if (cy0 < 0) cy0 = 0;
    const s = this.solid;
    for (let cy = cy0; cy <= cy1; cy++) { const row = cy * gw; for (let cx = cx0; cx <= cx1; cx++) if (s[row + cx]) return true; }
    const bx = this.boxes;
    for (let i = 0; i < bx.length; i++) { const b = bx[i]; if (b.on && x1 > b.x0 && x0 < b.x1 && y1 > b.y0 && y0 < b.y1) return true; }
    return false;
  }
  sdfAt(x, y) {
    const gw = this.gw, gh = this.gh;
    const fx = clamp(x / CELL - 0.5, 0, gw - 1.001), fy = clamp(y / CELL - 0.5, 0, gh - 1.001);
    const ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy, i = iy * gw + ix, s = this.sdf;
    return (s[i] * (1 - tx) + s[i + 1] * tx) * (1 - ty) + (s[i + gw] * (1 - tx) + s[i + gw + 1] * tx) * ty;
  }
  // outward normal (points to air)
  normalAt(x, y, e = 5) {
    const gx = this.sdfAt(x + e, y) - this.sdfAt(x - e, y), gy = this.sdfAt(x, y + e) - this.sdfAt(x, y - e);
    const l = Math.hypot(gx, gy) || 1;
    return [-gx / l, -gy / l];
  }
  // first solid surface below (x,y); returns exact SDF zero crossing or null
  groundBelow(x, y, max = 600) {
    let py = y, pd = this.sdfAt(x, py);
    if (pd > 0) { // start inside: walk up to find air first
      for (let k = 0; k < 60 && pd > 0; k++) { py -= 4; pd = this.sdfAt(x, py); }
      if (pd > 0) return null;
    }
    for (let yy = py + 4; yy <= y + max; yy += 4) {
      const d = this.sdfAt(x, yy);
      if (d > 0) return yy - 4 + 4 * (-pd / (d - pd));
      pd = d;
    }
    return null;
  }
  ceilingAbove(x, y, max = 600) {
    let pd = this.sdfAt(x, y);
    for (let yy = y - 4; yy >= y - max; yy -= 4) {
      const d = this.sdfAt(x, yy);
      if (d > 0) return yy + 4 - 4 * (-pd / (d - pd));
      pd = d;
    }
    return null;
  }
}
