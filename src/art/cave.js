// 幽蓝水晶洞穴 — crystals, wet stone, deep blue distance.
import { RNG, TAU, lerp, fbm, hsl, clamp } from '../core/util.js';
import { mk, blur, poly, blobPath, curve, organic, taper, wobble, dabs, linear, radial, PC } from './paint.js';
import { Atlas } from './atlas.js';

export const CRY = [[192, 74, 56], [208, 72, 58], [246, 56, 62], [180, 66, 58]];
const ROCK = { dark: [226, 40, 7], mid: [222, 36, 13], lite: [212, 34, 24], rim: [196, 70, 62] };

// one faceted shard pointing along -y from (x,y)
export function shard(g, x, y, len, w, ang, hue, r, lum = 1) {
  g.save(); g.translate(x, y); g.rotate(ang);
  const [h, s, l] = hue, tip = -len, sh = len * (0.7 + r() * 0.14), k = 0.3 + r() * 0.4, ridge = (k - 0.5) * w;
  const P = [[-w * 0.5, 0], [-w * 0.56, -sh * 0.5], [-w * 0.3, -sh], [0, tip], [w * 0.34, -sh * 0.96], [w * 0.56, -sh * 0.45], [w * 0.5, 0]];
  g.save(); poly(g, P); g.clip();
  // body: a dark root rising into a luminous upper third — light lives inside the stone, not on it
  g.fillStyle = linear(g, 0, 0, 0, tip, [[0, hsl(h + 14, s * 0.75, l * 0.15 * lum)], [0.45, hsl(h + 6, s * 0.9, l * 0.4 * lum)], [0.85, hsl(h - 4, s, l * 0.78 * lum)], [1, hsl(h - 12, s * 0.8, Math.min(88, l * 1.2 * lum))]]);
  g.fillRect(-w, tip - 2, w * 2, len + 4);
  g.fillStyle = hsl(h + 20, s, l * 0.13 * lum, 0.5); poly(g, [[ridge * 0.8, 0], [ridge, -sh * 0.9], [0, tip], [w * 0.34, -sh * 0.96], [w * 0.56, -sh * 0.45], [w * 0.5, 0]]); g.fill();
  g.fillStyle = linear(g, -w * 0.56, 0, ridge, 0, [[0, hsl(h - 10, s * 0.7, Math.min(90, l * 1.3 * lum), 0.36)], [1, hsl(h - 10, s * 0.7, l * lum, 0)]]);
  poly(g, [[-w * 0.5, 0], [-w * 0.56, -sh * 0.5], [-w * 0.3, -sh], [0, tip], [ridge, -sh * 0.9], [ridge * 0.8, 0]]); g.fill();
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = radial(g, ridge * 0.5, -sh * 0.62, 0, len * 0.42, [[0, hsl(h - 8, 90, 66, 0.3 * lum)], [1, hsl(h, 90, 50, 0)]]); g.fillRect(-w, tip, w * 2, len);
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 3 + len / 40; i++) { const sx = (r() - 0.5) * w * 0.8; g.strokeStyle = hsl(h - 10, 60, 88, 0.06 + r() * 0.1); g.lineWidth = 0.5 + r(); g.beginPath(); g.moveTo(sx, -r() * sh * 0.2); g.lineTo(sx * 0.6, -sh * (0.5 + r() * 0.45)); g.stroke(); }
  for (let i = 0; i < 2; i++) { const yy = -sh * (0.2 + r() * 0.6); g.strokeStyle = hsl(h + 20, s, 8, 0.28); g.lineWidth = 0.7; g.beginPath(); g.moveTo(-w * 0.6, yy); g.lineTo(w * 0.6, yy + (r() - 0.5) * w * 0.5); g.stroke(); }
  g.restore();
  g.strokeStyle = hsl(h - 10, 60, 90, 0.5 * lum); g.lineWidth = Math.max(0.6, w * 0.022); g.beginPath(); g.moveTo(ridge * 0.8, 0); g.lineTo(ridge, -sh * 0.9); g.lineTo(0, tip); g.stroke();
  g.strokeStyle = hsl(h - 10, 60, 88, 0.32 * lum); g.lineWidth = Math.max(0.5, w * 0.02); g.beginPath(); g.moveTo(-w * 0.56, -sh * 0.5); g.lineTo(-w * 0.3, -sh); g.lineTo(0, tip); g.stroke();
  g.restore();
}
export function cluster(g, x, y, size, r, hueIdx, n = 6, spread = 1.1, lum = 1) {
  // one dominant prism with lesser ones leaning off it: reads as mineral growth, not foliage
  const items = [], sp = spread * 0.62, lead = (r() - 0.5) * 0.5;
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0.5 : i / (n - 1), a = lead + (u - 0.5) * 2 * sp + (r() - 0.5) * 0.22, c = 1 - Math.abs(u - 0.5) * 2;
    items.push([a, size * (0.3 + 0.7 * c * c) * (0.7 + r() * 0.45), r(), (u - 0.5) * size * 0.42]);
  }
  items.sort((p, q) => p[1] - q[1]);
  for (const [a, len, k, off] of items) shard(g, x + off, y + 2, len, len * (0.2 + k * 0.13) + 5, a, CRY[(hueIdx + (k > 0.86 ? 1 : 0)) % CRY.length], r, lum);
}
export function spike(g, x, y, len, w, dir, r, pal = ROCK) { // dir -1 up (stalagmite), +1 down (stalactite)
  const pts = [], n = 9;
  for (let i = 0; i <= n; i++) { const t = i / n, ww = w * 0.5 * Math.pow(1 - t, 1.25) + 0.6; pts.push([x - ww + (r() - 0.5) * w * 0.08, y + dir * len * t]); }
  for (let i = n; i >= 0; i--) { const t = i / n, ww = w * 0.5 * Math.pow(1 - t, 1.25) + 0.6; pts.push([x + ww + (r() - 0.5) * w * 0.08, y + dir * len * t]); }
  g.save(); poly(g, pts); g.clip();
  g.fillStyle = linear(g, x - w / 2, 0, x + w / 2, 0, [[0, PC(pal.lite)], [0.35, PC(pal.mid)], [1, PC(pal.dark)]]); g.fillRect(x - w, y - len - 2, w * 2, len * 2 + 4);
  for (let i = 0; i < len / 9; i++) { const yy = y + dir * (i * 9 + r() * 6); g.strokeStyle = PC(pal.dark, 0.5); g.lineWidth = 1 + r() * 2; g.beginPath(); g.moveTo(x - w, yy + (r() - 0.5) * 6); g.lineTo(x + w, yy + (r() - 0.5) * 6); g.stroke(); }
  g.strokeStyle = PC(pal.rim, 0.5); g.lineWidth = 2.5; g.beginPath(); g.moveTo(x - w * 0.5 + 1, y); g.lineTo(x - 0.5, y + dir * len); g.stroke();
  g.restore();
}

const many = (n, f) => { const a = []; for (let i = 0; i < n; i++) a.push(f(i)); return a; };
export function caveSprites(R, q) {
  const A = new Atlas(R, 1.5 * q.art), S = {};
  S.crystal = many(8, (i) => {
    const glows = [], h = 60 + (i % 4) * 26, w = 110;
    return A.add(w, h + 12, w / 2, h + 8, (g) => { const r = RNG(900 + i); cluster(g, w / 2, h + 8, h, r, i % 3, 2 + (i % 4), 0.9); glows.push([0, -h * 0.5, h * 0.75]); }, { glows, glowCol: [[0.35, 0.9, 1.0], [0.4, 0.62, 1.0], [0.72, 0.5, 1.0]][i % 3], lit: 0.3, hue: i % 3 });
  });
  S.bigcrystal = many(4, (i) => {
    const glows = [];
    return A.add(300, 330, 150, 322, (g) => { const r = RNG(940 + i); cluster(g, 150, 322, 300, r, i % 3, 7 + i, 1.0); glows.push([0, -150, 190]); }, { glows, glowCol: [[0.35, 0.9, 1.0], [0.4, 0.62, 1.0], [0.72, 0.5, 1.0]][i % 3], lit: 0.34 });
  });
  S.stalactite = many(5, (i) => A.add(70, 190, 35, 2, (g) => { const r = RNG(960 + i); for (let k = 0; k < 1 + (i % 3); k++) spike(g, 20 + r() * 30, 0, 70 + r() * 110, 14 + r() * 16, 1, r); }));
  S.stalagmite = many(4, (i) => A.add(80, 150, 40, 146, (g) => { const r = RNG(980 + i); for (let k = 0; k < 1 + (i % 3); k++) spike(g, 22 + r() * 36, 148, 50 + r() * 90, 16 + r() * 20, -1, r); }));
  S.glowshroom = many(4, (i) => {
    const glows = [];
    return A.add(70, 50, 35, 47, (g) => {
      const r = RNG(1000 + i);
      for (let k = 0; k < 3 + i; k++) { const x = 12 + r() * 46, h = 8 + r() * 24, cw = 4 + r() * 7; g.strokeStyle = hsl(190, 30, 56); g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, 48); g.quadraticCurveTo(x + 2, 48 - h * 0.5, x + (r() - 0.5) * 4, 48 - h); g.stroke();
        g.fillStyle = linear(g, 0, 48 - h - cw * 0.7, 0, 48 - h + 2, [[0, hsl(176, 90, 82)], [1, hsl(196, 80, 52)]]); g.beginPath(); g.ellipse(x, 48 - h, cw, cw * 0.62, 0, Math.PI, 0); g.fill(); glows.push([x - 35, 48 - h - 47, cw * 2.6]); }
    }, { glows, glowCol: [0.4, 1.0, 0.92], lit: 0.3 });
  });
  S.sprout = many(4, (i) => {
    const glows = [];
    return A.add(60, 56, 30, 53, (g) => {
      const r = RNG(1020 + i);
      for (let k = 0; k < 6 + i; k++) { const x = 30 + (r() - 0.5) * 30, h = 16 + r() * 32, tx = x + (r() - 0.5) * 22; const gr = g.createLinearGradient(0, 54, 0, 54 - h); gr.addColorStop(0, hsl(205, 40, 16)); gr.addColorStop(1, hsl(178, 70, 66)); g.strokeStyle = gr; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, 54); g.quadraticCurveTo(x, 54 - h * 0.6, tx, 54 - h); g.stroke(); g.fillStyle = hsl(172, 90, 82); g.beginPath(); g.arc(tx, 54 - h, 1.5, 0, TAU); g.fill(); if (k % 3 === 0) glows.push([tx - 30, 54 - h - 53, 9]); }
    }, { glows, glowCol: [0.45, 1.0, 0.95], lit: 0.45 });
  });
  S.threads = many(3, (i) => {
    const glows = [];
    return A.add(60, 200, 30, 2, (g) => {
      const r = RNG(1040 + i);
      for (let k = 0; k < 5 + i * 2; k++) { const x = 8 + r() * 44, len = 50 + r() * 140; g.strokeStyle = 'rgba(170,230,255,0.42)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (r() - 0.5) * 3, len); g.stroke(); for (let b = 0; b < len / 16; b++) { const by = 8 + b * 16 + r() * 6; g.fillStyle = 'rgba(190,245,255,0.95)'; g.beginPath(); g.arc(x, by, 1 + r() * 0.8, 0, TAU); g.fill(); } glows.push([x - 30, len * 0.6, 14]); }
    }, { glows, glowCol: [0.45, 0.85, 1.0], lit: 0.25 });
  });
  S.pebble = many(4, (i) => A.add(56, 36, 28, 31, (g) => { const r = RNG(1060 + i), pts = organic(28, 22, 12 + i * 3, 8 + i * 1.5, r, 8, 0.2); g.save(); blobPath(g, pts); g.clip(); g.fillStyle = linear(g, 10, 8, 40, 34, [[0, PC(ROCK.lite, 1, 6)], [0.5, PC(ROCK.mid)], [1, PC(ROCK.dark)]]); g.fillRect(0, 0, 56, 36); g.strokeStyle = PC(ROCK.rim, 0.5); g.lineWidth = 2; blobPath(g, pts.map((p) => [p[0] + 1, p[1] + 2])); g.stroke(); g.restore(); }));
  A.finish(); return S;
}

export function caveRules(S) {
  return (D, c) => {
    if (c.zone !== 1) return;
    const { x, y, nx, ny, h, h2, h3 } = c, pick = (a) => a[(h3 * a.length) | 0], rot = Math.atan2(nx, -ny);
    const cz = fbm(x * 0.0042, y * 0.0042, 2, 12) + (c.mat === 3 ? -0.3 : 0);
    if (c.wet) { if (cz > 0.5 && h < 0.03) D.add(1, pick(S.crystal), x, y + 4, { kind: 2, rot, sc: 0.5 + h2 * 0.5, tint: 0.7 }); return; }
    if (ny < -0.7) {
      if (h < 0.085) D.add(1, pick(S.sprout), x, y + 2, { rot: rot * 0.6, sc: 0.7 + h2 * 0.7, flip: h3 < 0.5, amp: 0.1 });
      else if (h < 0.105) D.add(1, pick(S.pebble), x, y + 4, { kind: 2, rot: rot * 0.5, sc: 0.6 + h2 * 0.9, flip: h3 < 0.5 });
      else if (h < 0.105 + (cz > 0.56 ? 0.05 : 0.004)) D.add(h2 < 0.3 ? 2 : 1, pick(S.crystal), x, y + 5, { kind: 2, rot: rot + (h2 - 0.5) * 0.5, sc: 0.5 + h2 * 0.9, flip: h3 < 0.5 });
      else if (h > 0.3 && h < 0.309) D.add(1, pick(S.stalagmite), x, y + 5, { kind: 2, sc: 0.6 + h2 * 0.8, flip: h3 < 0.5 });
      else if (h > 0.4 && h < 0.416) D.add(1, pick(S.glowshroom), x, y + 2, { kind: 2, rot: rot * 0.6, sc: 0.7 + h2 * 0.7, flip: h3 < 0.5 });
      else if (h > 0.5 && h < 0.5 + (cz > 0.62 ? 0.006 : 0)) D.add(0, pick(S.bigcrystal), x, y + 24, { kind: 2, rot: (h2 - 0.5) * 0.5, sc: 0.5 + h2 * 0.6, tint: 0.8 });
    } else if (ny > 0.6) {
      if (h < 0.028) D.add(1, pick(S.stalactite), x, y - 4, { kind: 2, sc: 0.6 + h2 * 0.9, flip: h3 < 0.5 });
      else if (h < 0.046) D.add(1, pick(S.threads), x, y - 2, { kind: 1, sc: 0.6 + h2 * 0.6, amp: 0.035, segs: 3 });
      else if (h < 0.046 + (cz > 0.56 ? 0.035 : 0.002)) D.add(1, pick(S.crystal), x, y - 5, { kind: 2, rot: Math.PI + (h2 - 0.5) * 0.6, sc: 0.5 + h2 * 0.8 });
    } else if (Math.abs(nx) > 0.7) {
      if (h < (cz > 0.56 ? 0.035 : 0.003)) D.add(1, pick(S.crystal), x - nx * 5, y, { kind: 2, rot: rot + (h2 - 0.5) * 0.5, sc: 0.45 + h2 * 0.7 });
      else if (h > 0.5 && h < 0.512) D.add(1, pick(S.glowshroom), x - nx * 3, y, { kind: 2, rot, sc: 0.6 + h2 * 0.5 });
    }
  };
}

// a far leviathan: only ever a suggestion in the haze
function creature(w, h) {
  let [c, g] = mk(w, h, 0.5);
  g.fillStyle = hsl(218, 46, 13, 0.92);
  g.beginPath(); g.moveTo(w * 0.04, h * 0.52); g.bezierCurveTo(w * 0.2, h * 0.16, w * 0.52, h * 0.1, w * 0.82, h * 0.4); g.bezierCurveTo(w * 0.9, h * 0.46, w * 0.97, h * 0.36, w * 0.99, h * 0.3);
  g.bezierCurveTo(w * 0.97, h * 0.5, w * 0.98, h * 0.62, w * 0.99, h * 0.72); g.bezierCurveTo(w * 0.94, h * 0.6, w * 0.88, h * 0.56, w * 0.8, h * 0.6); g.bezierCurveTo(w * 0.55, h * 0.86, w * 0.22, h * 0.84, w * 0.04, h * 0.52); g.fill();
  g.beginPath(); g.moveTo(w * 0.36, h * 0.3); g.bezierCurveTo(w * 0.42, h * 0.02, w * 0.5, 0, w * 0.56, h * 0.06); g.bezierCurveTo(w * 0.52, h * 0.16, w * 0.5, h * 0.24, w * 0.5, h * 0.3); g.fill();
  g.beginPath(); g.moveTo(w * 0.3, h * 0.72); g.bezierCurveTo(w * 0.34, h * 0.92, w * 0.42, h, w * 0.5, h * 0.98); g.bezierCurveTo(w * 0.46, h * 0.86, w * 0.44, h * 0.8, w * 0.44, h * 0.76); g.fill();
  const r = RNG(77);
  for (let i = 0; i < 26; i++) { const t = i / 25, x = w * (0.1 + t * 0.7), y = h * (0.5 + Math.sin(t * 3.1) * 0.06 + 0.1); g.fillStyle = hsl(186, 90, 78, 0.8); g.beginPath(); g.arc(x, y, 1.2 + r() * 1.6, 0, TAU); g.fill(); }
  g.fillStyle = hsl(186, 90, 85, 0.9); g.beginPath(); g.arc(w * 0.1, h * 0.47, 3, 0, TAU); g.fill();
  return blur(c, 2.2);
}

export function* caveArt(bd, q) {
  const A = q.art;
  bd.layer('c0', 1, 0.08, 0.72); bd.layer('c1', 1, 0.2, 0.52); bd.layer('c2', 1, 0.4, 0.32, { lit: 0.25 }); bd.layer('c3', 1, 0.7, 0.12, { lit: 0.7 });
  bd.layer('cf1', 1, 1.3, 0);
  const far = { dark: [224, 44, 6], mid: [220, 40, 11], lite: [212, 40, 20], rim: [196, 70, 60] };
  // two caverns share the same vista structure with different seeds
  const vistas = [[7900, 2150, 1300, 600, 1], [10620, 2240, 500, 500, 2]];
  for (const [cx, cy, spanX, spanY, seed] of vistas) {
    const HX = 1500, HY = 800;
    { const p = 0.08, W = spanX * p + HX * 2, H = spanY * p + HY * 2; let [c, g] = mk(W, H, 0.3 * A); const r = RNG(seed * 10 + 1);
      g.fillStyle = radial(g, W * 0.52, H * 0.5, 0, W * 0.5, [[0, hsl(200, 70, 34, 0.9)], [0.4, hsl(214, 64, 20, 0.6)], [1, hsl(224, 60, 8, 0)]]); g.fillRect(0, 0, W, H);
      for (let i = 0; i < 12; i++) { const x = r() * W, w = 60 + r() * 160; g.fillStyle = hsl(222, 44, 9, 0.85); poly(g, [[x - w * 0.5, -10], [x + w * 0.5, -10], [x + w * 0.22, H * 0.5], [x + w * 0.6, H + 10], [x - w * 0.6, H + 10], [x - w * 0.22, H * 0.5]]); g.fill(); }
      c = blur(c, 3); bd.add('c0', c, cx, cy, -W / 2, -H / 2); }
    yield;
    { const p = 0.2, W = spanX * p + HX * 2, H = spanY * p + HY * 2; let [c, g] = mk(W, H, 0.5 * A); const r = RNG(seed * 10 + 2);
      for (let i = 0; i < 9; i++) { // columns joining roof and floor
        const x = (i + r()) * W / 9, w = 70 + r() * 150; if (Math.abs(x - W * 0.52) < 170) continue;
        g.save(); g.beginPath(); g.moveTo(x - w * 1.3, -10); g.bezierCurveTo(x - w * 0.3, H * 0.3, x - w * 0.3, H * 0.7, x - w * 1.5, H + 10); g.lineTo(x + w * 1.5, H + 10); g.bezierCurveTo(x + w * 0.3, H * 0.7, x + w * 0.3, H * 0.3, x + w * 1.3, -10); g.closePath(); g.clip();
        g.fillStyle = linear(g, x - w, 0, x + w, 0, [[0, PC(far.lite)], [0.4, PC(far.mid)], [1, PC(far.dark)]]); g.fillRect(x - w * 2, 0, w * 4, H);
        for (let k = 0; k < 30; k++) { g.strokeStyle = PC(far.dark, 0.4); g.lineWidth = 2 + r() * 4; const yy = r() * H; g.beginPath(); g.moveTo(x - w * 2, yy); g.lineTo(x + w * 2, yy + (r() - 0.5) * 40); g.stroke(); }
        g.restore();
        if (r() < 0.8) cluster(g, x + (r() - 0.5) * w, H * (0.62 + r() * 0.2), 70 + r() * 90, r, i % 2, 6, 1.0, 0.6);
      }
      g.fillStyle = PC(far.dark); g.beginPath(); g.moveTo(-10, -10); for (let x = -10; x <= W + 20; x += 26) g.lineTo(x, 60 + fbm(x * 0.004, seed, 3, 5) * 280); g.lineTo(W + 10, -10); g.fill();
      for (let i = 0; i < 46; i++) { const x = r() * W; spike(g, x, 50 + fbm(x * 0.004, seed, 3, 5) * 270, 40 + r() * 150, 12 + r() * 26, 1, r, far); }
      g.fillStyle = PC(far.dark); g.beginPath(); g.moveTo(-10, H + 10); for (let x = -10; x <= W + 20; x += 26) g.lineTo(x, H - 150 - fbm(x * 0.0036, seed + 4, 3, 9) * 200); g.lineTo(W + 10, H + 10); g.fill();
      for (let i = 0; i < 30; i++) { const x = r() * W; spike(g, x, H - 140 - fbm(x * 0.0036, seed + 4, 3, 9) * 200, 30 + r() * 110, 14 + r() * 26, -1, r, far); }
      for (let i = 0; i < 90; i++) { g.fillStyle = hsl(r() < 0.3 ? 265 : 188, 90, 76, 0.5 + r() * 0.5); g.beginPath(); g.arc(r() * W, r() * H, 0.8 + r() * 1.8, 0, TAU); g.fill(); }
      c = blur(c, 1.6 * A); bd.add('c1', c, cx, cy, -W / 2, -H / 2);
      bd.fall('c1', cx, cy, W * 0.52 - W / 2 - 34, -H / 2 + 120, 78, H - 330, [0.6, 0.86, 1.0], 0.7, 0.8);
      if (seed === 1) bd.add('c1', creature(620, 230), cx, cy, 0, -150, { alpha: 0.75, glide: { from: -1300, to: 900, period: 54, bob: 26 } }); }
    yield;
    { const p = 0.4, W = spanX * p + HX * 2, H = spanY * p + HY * 2; let [c, g] = mk(W, H, 0.6 * A); const r = RNG(seed * 10 + 3);
      const mid = { dark: [226, 46, 4.5], mid: [222, 40, 8.5], lite: [214, 40, 16], rim: [194, 80, 62] };
      const roof = (x) => 40 + fbm(x * 0.003, seed + 2, 3, 15) * 300, floor = (x) => H - 90 - fbm(x * 0.0031, seed + 7, 3, 19) * 230;
      g.fillStyle = PC(mid.dark); g.beginPath(); g.moveTo(-10, -10); for (let x = -10; x <= W + 20; x += 22) g.lineTo(x, roof(x)); g.lineTo(W + 10, -10); g.fill();
      for (let i = 0; i < 40; i++) { const x = r() * W; spike(g, x, roof(x) - 8, 60 + r() * 220, 18 + r() * 40, 1, r, mid); }
      g.fillStyle = PC(mid.dark); g.beginPath(); g.moveTo(-10, H + 10); for (let x = -10; x <= W + 20; x += 22) g.lineTo(x, floor(x)); g.lineTo(W + 10, H + 10); g.fill();
      for (let i = 0; i < 26; i++) { const x = r() * W; spike(g, x, floor(x) + 8, 50 + r() * 160, 20 + r() * 40, -1, r, mid); }
      for (let i = 0; i < 12; i++) { const x = r() * W; cluster(g, x, floor(x) + 10, 80 + r() * 120, r, i % 4 === 3 ? 2 : i % 2, 7, 1.0, 0.72); }
      for (let i = 0; i < 7; i++) { const x = r() * W; g.save(); g.translate(x, roof(x) - 6); g.rotate(Math.PI); cluster(g, 0, 0, 70 + r() * 90, r, i % 2, 6, 0.9, 0.68); g.restore(); }
      c = blur(c, 0.8 * A); bd.add('c2', c, cx, cy, -W / 2, -H / 2); }
    yield;
    { // near crystals + rock, individually placed
      const r = RNG(seed * 10 + 4);
      const places = seed === 1 ? [[-760, 320, 0.8, 0], [-250, 380, 0.55, 1], [420, 390, 0.7, 2], [900, 330, 0.9, 0], [120, -560, 0.6, 1], [-620, -540, 0.7, 0]] : [[-520, 280, 0.75, 1], [480, 270, 0.85, 0], [0, -520, 0.65, 0]];
      for (const [ox, oy, sc, hue] of places) {
        const w = 460 * sc, h = 520 * sc; let [c, g] = mk(w, h, 0.9 * A);
        const up = oy < 0;
        if (up) { g.translate(w / 2, 0); g.rotate(Math.PI); g.translate(-w / 2, -h); }
        const pts = organic(w / 2, h * 0.93, w * 0.42, h * 0.16, r, 10, 0.25); g.fillStyle = linear(g, 0, h * 0.7, 0, h, [[0, hsl(222, 40, 10)], [1, hsl(226, 44, 4)]]); blobPath(g, pts); g.fill();
        cluster(g, w / 2, h * 0.86, h * 0.72, r, hue, 10, 1.0, 0.85);
        bd.add('c3', c, cx, cy, ox - w / 2, up ? oy - 40 : oy - h + 260);
        // soft halo behind each cluster
        const [gc, gg] = mk(64, 64, 1); gg.fillStyle = radial(gg, 32, 32, 0, 32, [[0, hsl(CRY[hue][0], 90, 70, 0.55)], [1, hsl(CRY[hue][0], 90, 60, 0)]]); gg.fillRect(0, 0, 64, 64);
        bd.add('c3', gc, cx, cy, ox - w * 0.8, (up ? oy - 40 : oy - h + 260) - h * 0.2, { add: 1, alpha: 0.28, w: w * 1.6, h: h * 1.4, pulse: [0.5 + r() * 0.4, 0.25, r() * 6] });
        yield;
      }
    }
  }
  // foreground: dark teeth of stone, out of focus
  { const r = RNG(1234), dk = { dark: [228, 50, 2.5], mid: [226, 46, 4], lite: [220, 40, 7], rim: [200, 60, 26] };
    for (let k = 0; k < 14; k++) {
      const top = k % 2 === 0, cw = 520 + r() * 300, ch = 420; let [c, g] = mk(cw, ch, 0.4 * A);
      g.fillStyle = PC(dk.dark); if (top) g.fillRect(0, 0, cw, 70); else g.fillRect(0, ch - 60, cw, 60);
      for (let i = 0; i < 6; i++) spike(g, cw * (0.1 + r() * 0.8), top ? 60 : ch - 50, 120 + r() * 220, 50 + r() * 70, top ? 1 : -1, r, dk);
      c = blur(c, 4 * A);
      bd.add('cf1', c, 6900 + k * 330 + r() * 120, top ? 2000 : 2350, -cw / 2, top ? -600 - r() * 40 : 230 + r() * 40, { alpha: 0.97 });
    }
  }
}
