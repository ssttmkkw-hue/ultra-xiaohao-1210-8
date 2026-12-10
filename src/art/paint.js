// Procedural painting toolkit (Canvas2D). Everything here is original, generated at runtime.
import { RNG, TAU, lerp, clamp, fbm, vnoise, hsl } from '../core/util.js';

export function mk(w, h, res = 1) {
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.ceil(w * res)); c.height = Math.max(2, Math.ceil(h * res));
  const g = c.getContext('2d'); g.scale(res, res);
  c.dw = w; c.dh = h; c.res = res;
  return [c, g];
}
// cheap gaussian-ish blur by down/up sampling (works everywhere, no ctx.filter)
export function blur(src, radius) {
  if (radius < 0.5) return src;
  const k = Math.max(1, radius / 1.2);
  const w = Math.max(2, Math.round(src.width / k)), h = Math.max(2, Math.round(src.height / k));
  const a = document.createElement('canvas'); a.width = w; a.height = h;
  const ag = a.getContext('2d'); ag.imageSmoothingQuality = 'high';
  // step down in halves for quality
  let cur = src, cw = src.width, ch = src.height;
  while (cw / 2 > w) {
    const t = document.createElement('canvas'); t.width = Math.ceil(cw / 2); t.height = Math.ceil(ch / 2);
    t.getContext('2d').drawImage(cur, 0, 0, t.width, t.height); cur = t; cw = t.width; ch = t.height;
  }
  ag.drawImage(cur, 0, 0, w, h);
  const o = document.createElement('canvas'); o.width = src.width; o.height = src.height;
  const og = o.getContext('2d'); og.imageSmoothingQuality = 'high'; og.drawImage(a, 0, 0, o.width, o.height);
  o.dw = src.dw; o.dh = src.dh; o.res = src.res;
  return o;
}
export function poly(g, pts, close = true) {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  if (close) g.closePath();
}
// smooth closed curve through points
export function blobPath(g, pts) {
  const n = pts.length; g.beginPath();
  g.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
  g.closePath();
}
export function curve(g, pts) {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
  const l = pts[pts.length - 1]; g.lineTo(l[0], l[1]);
}
export function organic(cx, cy, rx, ry, r, n = 12, jit = 0.22) {
  const pts = []; const ph = r() * TAU;
  for (let i = 0; i < n; i++) { const a = ph + (i / n) * TAU, k = 1 + (r() - 0.5) * 2 * jit; pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); }
  return pts;
}
// pointed leaf
export function leaf(g, x, y, len, wid, ang, bend = 0) {
  const c = Math.cos(ang), s = Math.sin(ang), nx = -s, ny = c;
  const tx = x + c * len + nx * bend * len, ty = y + s * len + ny * bend * len;
  const mx = x + c * len * 0.45, my = y + s * len * 0.45;
  g.beginPath(); g.moveTo(x, y);
  g.quadraticCurveTo(mx + nx * wid, my + ny * wid, tx, ty);
  g.quadraticCurveTo(mx - nx * wid, my - ny * wid, x, y);
}
// tapered blade from base to tip through a control point
export function blade(g, x, y, cx, cy, tx, ty, w) {
  const dx = tx - x, dy = ty - y, l = Math.hypot(dx, dy) || 1, nx = -dy / l * w, ny = dx / l * w;
  g.beginPath(); g.moveTo(x - nx, y - ny);
  g.quadraticCurveTo(cx - nx * 0.7, cy - ny * 0.7, tx, ty);
  g.quadraticCurveTo(cx + nx * 0.7, cy + ny * 0.7, x + nx, y + ny);
  g.closePath();
}
// variable width stroke along points (root / vine / branch)
export function taper(g, pts, w0, w1, col) {
  const n = pts.length, L = [], Rr = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const w = lerp(w0, w1, i / (n - 1)) / 2;
    L.push([pts[i][0] - ty * w, pts[i][1] + tx * w]); Rr.push([pts[i][0] + ty * w, pts[i][1] - tx * w]);
  }
  poly(g, [...L, ...Rr.reverse()]); if (col) { g.fillStyle = col; g.fill(); }
}
export function wobble(x0, y0, x1, y1, r, n = 8, amp = 0.12) {
  const pts = [], dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l; const ph = r() * 10;
  for (let i = 0; i <= n; i++) { const t = i / n, o = (vnoise(t * 2.3 + ph, ph) - 0.5) * 2 * amp * l * Math.sin(t * Math.PI * 0.9 + 0.15); pts.push([x0 + dx * t + nx * o, y0 + dy * t + ny * o]); }
  return pts;
}
// scatter soft dabs within the current clip
export function dabs(g, n, x0, y0, x1, y1, r, sz0, sz1, colFn, a0 = 0.05, a1 = 0.15, stretch = 1) {
  for (let i = 0; i < n; i++) {
    const x = lerp(x0, x1, r()), y = lerp(y0, y1, r()), s = lerp(sz0, sz1, r() * r());
    g.globalAlpha = lerp(a0, a1, r()); g.fillStyle = colFn(x, y, r);
    g.beginPath(); g.ellipse(x, y, s, s * stretch, r() * TAU, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
}
export function radial(g, x, y, r0, r1, stops) {
  const gr = g.createRadialGradient(x, y, r0, x, y, r1);
  for (const [t, c] of stops) gr.addColorStop(t, c); return gr;
}
export function linear(g, x0, y0, x1, y1, stops) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  for (const [t, c] of stops) gr.addColorStop(t, c); return gr;
}

// ---------- foliage primitives shared by zones ----------
// pal: {dark, mid, lite, rim} as [h,s,l]
const C = (c, a = 1, dl = 0, dh = 0) => hsl(c[0] + dh, c[1], c[2] + dl, a);

export function leafClump(g, x, y, rad, r, pal, dens = 1, lightAng = -2.2, sz = 1) {
  const n = Math.round(rad * 1.1 * dens);
  for (let pass = 0; pass < 3; pass++) {
    const col = pass === 0 ? pal.dark : pass === 1 ? pal.mid : pal.lite;
    const cnt = pass === 0 ? n : pass === 1 ? n * 0.6 : n * 0.28;
    const ox = pass ? Math.cos(lightAng) * rad * 0.22 * pass : 0, oy = pass ? Math.sin(lightAng) * rad * 0.22 * pass : 0;
    const rr = rad * (pass === 0 ? 1 : pass === 1 ? 0.85 : 0.7);
    for (let i = 0; i < cnt; i++) {
      const a = r() * TAU, d = Math.sqrt(r()) * rr;
      const px = x + ox + Math.cos(a) * d, py = y + oy + Math.sin(a) * d * 0.8;
      const la = a * 0.5 + Math.PI * 0.5 + (r() - 0.5) * 1.6;
      const len = (6 + r() * 11) * sz;
      g.fillStyle = C(col, 1, (r() - 0.5) * 6, (r() - 0.5) * 10);
      leaf(g, px, py, len, len * 0.34, la, (r() - 0.5) * 0.4); g.fill();
    }
  }
}

export function fern(g, x, y, size, r, pal, fronds = 7, spread = 1.25) {
  for (let f = 0; f < fronds; f++) {
    const u = fronds === 1 ? 0.5 : f / (fronds - 1);
    const ang = -Math.PI / 2 + (u - 0.5) * 2 * spread + (r() - 0.5) * 0.25;
    const len = size * (0.62 + 0.38 * Math.sin(u * Math.PI)) * (0.85 + r() * 0.3);
    const droop = (u - 0.5) * 1.5 + (r() - 0.5) * 0.3;
    const pts = [], steps = 12;
    let px = x, py = y, a = ang;
    for (let i = 0; i <= steps; i++) { pts.push([px, py, a]); a += droop / steps * 1.5; px += Math.cos(a) * len / steps; py += Math.sin(a) * len / steps; }
    const back = Math.abs(u - 0.5) > 0.3;
    const col = back ? pal.dark : (r() < 0.5 ? pal.mid : pal.lite);
    g.strokeStyle = C(pal.dark, 1, -3); g.lineWidth = Math.max(0.8, size * 0.014); g.lineCap = 'round';
    curve(g, pts); g.stroke();
    for (let i = 1; i < steps; i++) {
      const t = i / steps, [qx, qy, qa] = pts[i];
      const ll = len * 0.2 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.08)), 0.75) + 1;
      for (const sgn of [-1, 1]) {
        g.fillStyle = C(col, 1, (r() - 0.5) * 5 + (sgn < 0 ? 2 : -2), (r() - 0.5) * 8);
        leaf(g, qx, qy, ll, ll * 0.26, qa + sgn * 1.05, sgn * 0.12); g.fill();
      }
    }
  }
}

export function grassTuft(g, x, y, h, r, pal, n = 9, spread = 0.9) {
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0.5 : i / (n - 1);
    const lean = (u - 0.5) * 2 * spread + (r() - 0.5) * 0.3;
    const hh = h * (0.5 + 0.5 * r()) * (1 - Math.abs(u - 0.5) * 0.5);
    const bx = x + (u - 0.5) * h * 0.5, tx = bx + Math.sin(lean) * hh * 0.9 + (r() - 0.5) * 4, ty = y - Math.cos(lean) * hh;
    const cx = bx + Math.sin(lean) * hh * 0.25, cy = y - hh * 0.62;
    const gr = g.createLinearGradient(0, y, 0, ty);
    const c = r() < 0.4 ? pal.lite : pal.mid;
    gr.addColorStop(0, C(pal.dark)); gr.addColorStop(0.55, C(c, 1, (r() - 0.5) * 6)); gr.addColorStop(1, C(pal.lite, 1, 6));
    g.fillStyle = gr; blade(g, bx, y, cx, cy, tx, ty, Math.max(0.9, h * 0.045 * (0.7 + r() * 0.6))); g.fill();
  }
}

// trunk with bark, moss and warm rim. Returns nothing; draws into g.
export function trunk(g, o) {
  const r = RNG(o.seed), H = o.bottom - o.top, N = 36, Lp = [], Rp = [], cxs = [], hws = [];
  const det = o.detail ?? 1, pal = o.pal;
  for (let i = 0; i <= N; i++) {
    const t = i / N, y = o.top + H * t;
    const cx = o.x + (o.lean || 0) * (1 - t) + (fbm(t * 1.8, o.seed * 0.37, 2, o.seed) - 0.5) * o.wBot * 0.5;
    const hw = lerp(o.wTop, o.wBot, t * t * 0.7 + t * 0.3) / 2;
    const fl = Math.pow(t, 7) * (o.flare ?? o.wBot * 0.8);
    const nl = (fbm(t * 6, 3.3, 3, o.seed + 1) - 0.5) * hw * 0.3, nr = (fbm(t * 6, 8.1, 3, o.seed + 2) - 0.5) * hw * 0.3;
    Lp.push([cx - hw - fl * (0.6 + 0.8 * vnoise(i * 0.7, 1, o.seed)) + nl, y]);
    Rp.push([cx + hw + fl * (0.6 + 0.8 * vnoise(i * 0.7, 5, o.seed)) + nr, y]);
    cxs.push(cx); hws.push(hw);
  }
  g.save();
  poly(g, [...Lp, ...Rp.slice().reverse()]); g.clip();
  const x0 = o.x - o.wBot, x1 = o.x + o.wBot;
  g.fillStyle = linear(g, o.x - o.wBot * 0.55, 0, o.x + o.wBot * 0.6, 0, [[0, C(pal.lite)], [0.22, C(pal.mid)], [0.68, C(pal.dark)], [1, C(pal.dark, 1, 4, 12)]]);
  g.fillRect(x0 - 200, o.top - 5, (x1 - x0) + 400, H + 10);
  // broad value variation so the surface reads as volume, not a flat card
  for (let k = 0; k < 7 + det * 6; k++) {
    const t = r(), ii = Math.min(N - 1, Math.floor(t * N)), bx = cxs[ii] + (r() - 0.5) * hws[ii] * 2, by = o.top + H * t, br = 40 + r() * hws[ii] * 1.6;
    const lightish = r() < 0.4 && bx < cxs[ii];
    g.fillStyle = radial(g, bx, by, 0, br, [[0, lightish ? C(pal.lite, 0.22) : C(pal.dark, 0.34, -4)], [1, lightish ? C(pal.lite, 0) : C(pal.dark, 0, -4)]]);
    g.beginPath(); g.ellipse(bx, by, br * 0.6, br * 1.5, 0, 0, TAU); g.fill();
  }
  // bark: long tapered furrows with a lit lip, plus fine secondary lines
  const edgeX = (t, u, ph) => {
    const fi = clamp(t, 0, 1) * N, ii = Math.min(N - 1, Math.floor(fi)), ft = fi - ii;
    const cx = lerp(cxs[ii], cxs[ii + 1], ft), le = lerp(Lp[ii][0], Lp[ii + 1][0], ft), re = lerp(Rp[ii][0], Rp[ii + 1][0], ft);
    return (u < 0 ? lerp(cx, le, -u) : lerp(cx, re, u)) + (vnoise(t * 7 + ph, ph) - 0.5) * 16;
  };
  const nf = Math.round((10 + o.wBot * 0.11) * (0.5 + det * 0.5));
  for (let k = 0; k < nf; k++) {
    const u = r() * 2 - 1, t0 = r() * 0.9 - 0.05, len = 0.15 + r() * 0.5, steps = 12, pts = [], ph = r() * 20;
    for (let i = 0; i <= steps; i++) { const t = t0 + len * i / steps; pts.push([edgeX(t, u, ph), o.top + H * clamp(t, 0, 1)]); }
    const w = (3 + r() * 9) * (0.5 + det * 0.6) * (0.6 + o.wBot / 500);
    g.globalAlpha = 0.5 + r() * 0.35; taper(g, pts, w * 0.3, w, C(pal.dark, 1, -5)); g.globalAlpha = 1;
    if (u < 0.5) { g.strokeStyle = C(pal.rim, (0.05 + r() * 0.12) * (1 - (u + 1) / 2)); g.lineWidth = Math.max(0.8, w * 0.28); curve(g, pts.map((q) => [q[0] - w * 0.6, q[1]])); g.stroke(); }
  }
  g.lineCap = 'round';
  const ns = Math.round((14 + o.wBot * 0.16) * det);
  for (let k = 0; k < ns; k++) {
    const u = r() * 2 - 1, t0 = r() * 0.95, len = 0.05 + r() * 0.22, pts = [], ph = r() * 20;
    for (let i = 0; i <= 6; i++) { const t = t0 + len * i / 6; pts.push([edgeX(t, u, ph), o.top + H * clamp(t, 0, 1)]); }
    g.strokeStyle = C(pal.dark, 0.2 + r() * 0.25, -6); g.lineWidth = 0.8 + r() * 1.6; curve(g, pts); g.stroke();
  }
  // knots
  for (let k = 0; k < Math.round(2 * det + r()); k++) {
    const t = 0.15 + r() * 0.65, ii = Math.floor(t * N), kx = cxs[ii] + (r() - 0.5) * hws[ii] * 1.1, ky = o.top + H * t, kr = 8 + r() * hws[ii] * 0.2;
    g.fillStyle = C(pal.dark, 0.6, -5); g.beginPath(); g.ellipse(kx, ky, kr * 0.7, kr * 1.2, 0.1, 0, TAU); g.fill();
    for (let q = 0; q < 3; q++) { g.strokeStyle = C(pal.rim, 0.12); g.lineWidth = 1.2; g.beginPath(); g.ellipse(kx - 1, ky, kr * (1.1 + q * 0.35), kr * 1.7 * (1.1 + q * 0.35), 0.1, Math.PI * 0.6, Math.PI * 1.5); g.stroke(); }
  }
  // moss: soft organic patches, heavier toward the root flare and the lit side
  if (o.moss !== 0) {
    const mp = Math.round((4 + o.wBot * 0.03) * (o.moss ?? 1));
    for (let k = 0; k < mp; k++) {
      const t = Math.pow(r(), 0.55), ii = Math.min(N - 1, Math.floor(t * N));
      const mx = lerp(Lp[ii][0], cxs[ii] + hws[ii] * 0.3, r() * r()), my = o.top + H * t, ms = (18 + r() * 46) * (0.6 + t * 0.8);
      g.fillStyle = radial(g, mx - ms * 0.2, my - ms * 0.3, 0, ms * 1.3, [[0, C(pal.moss, 0.62, 2)], [0.55, C(pal.moss, 0.45, -4)], [1, C(pal.moss, 0, -6)]]);
      blobPath(g, organic(mx, my, ms * 0.55, ms * 1.3, r, 11, 0.5)); g.fill();
      for (let q = 0; q < 22 * det + 5; q++) {
        const a = r() * TAU, d = Math.sqrt(r()) * ms;
        g.globalAlpha = 0.3 + r() * 0.45; g.fillStyle = C(pal.moss, 1, 4 + r() * 12, (r() - 0.5) * 20);
        g.beginPath(); g.ellipse(mx + Math.cos(a) * d * 0.7, my + Math.sin(a) * d * 1.2, 1.5 + r() * 4, 1 + r() * 2.5, r() * 3, 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
    }
  }
  // canopy shade above, grounding below
  g.fillStyle = linear(g, 0, o.top, 0, o.top + H * 0.42, [[0, C(pal.dark, 0.6, -5)], [1, C(pal.dark, 0, -5)]]);
  g.fillRect(x0 - 200, o.top, (x1 - x0) + 400, H * 0.42);
  // rim light on the lit edge, cool bounce on the far edge
  g.lineJoin = 'round';
  const rg = linear(g, 0, o.top, 0, o.bottom, [[0, C(pal.rim, 0.1)], [0.3, C(pal.rim, 0.75)], [0.62, C(pal.rim, 0.5)], [0.9, C(pal.rim, 0.12)]]);
  g.strokeStyle = rg; g.lineWidth = 4.5 * (0.5 + det * 0.5); poly(g, Lp, false); g.stroke();
  g.globalAlpha = 0.35; g.lineWidth = 16 * (0.5 + det * 0.5); poly(g, Lp, false); g.stroke(); g.globalAlpha = 1;
  g.strokeStyle = C(pal.dark, 0.5, 9, 25); g.lineWidth = 6; poly(g, Rp, false); g.stroke();
  // grounding shadow
  g.fillStyle = linear(g, 0, o.bottom - H * 0.16, 0, o.bottom, [[0, C(pal.dark, 0, -8)], [1, C(pal.dark, 0.85, -8)]]);
  g.fillRect(x0 - 200, o.bottom - H * 0.16, (x1 - x0) + 400, H * 0.16 + 2);
  g.restore();
  return { Lp, Rp, cxs, hws };
}

export function vine(g, x, y, len, r, pal, leaves = true, sway = 0.25, w = 2.2) {
  const pts = []; let px = x, py = y, a = Math.PI / 2 + (r() - 0.5) * sway; const steps = Math.max(6, Math.round(len / 18));
  for (let i = 0; i <= steps; i++) { pts.push([px, py]); a += (r() - 0.5) * sway; a = lerp(a, Math.PI / 2, 0.25); px += Math.cos(a) * len / steps; py += Math.sin(a) * len / steps; }
  taper(g, pts, w, 0.6, C(pal.dark, 1, -2));
  if (leaves) for (let i = 1; i < pts.length; i++) {
    if (r() < 0.3) continue;
    const s = r() < 0.5 ? -1 : 1, ll = 5 + r() * 8;
    g.fillStyle = C(r() < 0.3 ? pal.lite : pal.mid, 1, (r() - 0.5) * 8);
    leaf(g, pts[i][0], pts[i][1], ll, ll * 0.4, Math.PI / 2 + s * (0.7 + r() * 0.6), s * 0.2); g.fill();
  }
  return pts;
}

export function rock(g, cx, cy, rx, ry, r, pal, moss = 0.5) {
  const pts = organic(cx, cy, rx, ry, r, 9, 0.2);
  g.save(); blobPath(g, pts); g.clip();
  g.fillStyle = linear(g, cx - rx, cy - ry, cx + rx * 0.6, cy + ry, [[0, C(pal.lite)], [0.45, C(pal.mid)], [1, C(pal.dark)]]);
  g.fillRect(cx - rx * 1.4, cy - ry * 1.4, rx * 2.8, ry * 2.8);
  for (let i = 0; i < 5; i++) { // facets
    const a = r() * TAU, fx = cx + Math.cos(a) * rx * 0.5, fy = cy + Math.sin(a) * ry * 0.5;
    g.fillStyle = C(a > Math.PI ? pal.lite : pal.dark, 0.22); blobPath(g, organic(fx, fy, rx * 0.5, ry * 0.45, r, 5, 0.3)); g.fill();
  }
  for (let i = 0; i < 4; i++) { g.strokeStyle = C(pal.dark, 0.5, -6); g.lineWidth = 1; curve(g, wobble(cx + (r() - 0.5) * rx, cy - ry, cx + (r() - 0.5) * rx * 1.4, cy + ry, r, 5, 0.2)); g.stroke(); }
  if (moss > 0) dabs(g, 60 * moss, cx - rx, cy - ry * 1.1, cx + rx, cy - ry * (1 - moss * 0.9), r, 2, 7, (x, y, rr) => C(pal.moss, 1, (rr() - 0.5) * 14), 0.4, 0.9);
  g.strokeStyle = C(pal.rim, 0.4); g.lineWidth = 3; blobPath(g, pts.map((p) => [p[0] + 1.5, p[1] + 2])); g.stroke();
  g.restore();
}
export { C as PC };
