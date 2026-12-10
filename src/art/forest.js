// 沉睡之森 — painted parallax layers. Composition is authored per vista; seeds only vary the brushwork.
import { RNG, TAU, lerp, fbm, vnoise, hsl, clamp } from '../core/util.js';
import { mk, blur, poly, blobPath, curve, organic, leaf, taper, wobble, dabs, linear, radial, leafClump, fern, grassTuft, trunk, vine, rock, PC } from './paint.js';

export const FP = {
  trunk: { dark: [174, 36, 6], mid: [166, 28, 11], lite: [110, 20, 20], rim: [48, 70, 66], moss: [128, 38, 22] },
  leaf: { dark: [166, 40, 8], mid: [152, 38, 16], lite: [104, 40, 30], rim: [66, 60, 55] },
  fern: { dark: [160, 42, 10], mid: [140, 40, 20], lite: [100, 44, 34] },
  rock: { dark: [185, 18, 9], mid: [170, 14, 19], lite: [90, 14, 32], rim: [52, 50, 60], moss: [124, 40, 28] },
};

// continuous painted band, painted per segment with a deterministic paint function
function strip(bd, key, W, H, res, paint, ax, ay, ox, oy, o = {}) {
  const seg = Math.min(W, Math.floor(3600 / res));
  for (let x = 0; x < W; x += seg) {
    const w = Math.min(seg, W - x);
    let [c, g] = mk(w, H, res);
    g.translate(-x, 0); paint(g, x - 200, x + w + 200);
    if (o.blur) c = blur(c, o.blur * res);
    bd.add(key, c, ax, ay, ox + x, oy, o);
  }
}

function canopy(g, x0, x1, top, depthFn, r, pal, o = {}) {
  const step = o.step ?? 52, dens = o.dens ?? 0.75, sz = o.sz ?? 1;
  // solid mass
  g.fillStyle = PC(pal.dark, 1, -2);
  g.beginPath(); g.moveTo(x0, top - 40);
  for (let x = x0; x <= x1; x += 20) g.lineTo(x, top + depthFn(x) * 0.72);
  g.lineTo(x1, top - 40); g.closePath(); g.fill();
  for (let x = x0; x <= x1; x += step) {
    const d = depthFn(x), rows = Math.max(1, Math.round(d / (70 * sz)));
    for (let k = 0; k < rows; k++) {
      const u = (k + 0.6 + r() * 0.5) / rows;
      leafClump(g, x + (r() - 0.5) * step, top + d * u, (36 + r() * 46) * sz * (0.7 + u * 0.4), r, pal, dens * (0.6 + u * 0.5), -2.3, sz);
    }
  }
}

function ruinTower(g, x, base, s, col, r) {
  const w = 86 * s, h = 430 * s;
  g.fillStyle = col;
  poly(g, [[x - w * 0.56, base], [x - w * 0.46, base - h * 0.8], [x - w * 0.5, base - h * 0.82], [x - w * 0.44, base - h * 0.88], [x - w * 0.2, base - h * 1.0], [x + w * 0.05, base - h * 1.04],
    [x + w * 0.2, base - h * 0.93], [x + w * 0.3, base - h * 0.95], [x + w * 0.46, base - h * 0.8], [x + w * 0.52, base - h * 0.8], [x + w * 0.56, base]]); g.fill();
  g.globalCompositeOperation = 'destination-out';
  for (const [wy, ww] of [[0.72, 0.16], [0.5, 0.13], [0.3, 0.13]]) { g.beginPath(); g.moveTo(x - w * ww, base - h * wy + 30 * s); g.lineTo(x - w * ww, base - h * wy); g.arc(x, base - h * wy, w * ww, Math.PI, 0); g.lineTo(x + w * ww, base - h * wy + 30 * s); g.closePath(); g.globalAlpha = 0.75; g.fill(); }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}
function ruinArches(g, x, base, s, col, n = 4, broken = true) {
  const sp = 96 * s, pw = 26 * s, h = 230 * s;
  g.fillStyle = col;
  g.beginPath(); g.moveTo(x - pw, base);
  g.lineTo(x - pw, base - h - 34 * s);
  const endx = x + sp * n + pw;
  g.lineTo(endx - (broken ? sp * 0.7 : 0), base - h - 34 * s);
  if (broken) { g.lineTo(endx - sp * 0.55, base - h - 10 * s); g.lineTo(endx - sp * 0.3, base - h + 20 * s); g.lineTo(endx - sp * 0.1, base - h * 0.6); }
  g.lineTo(endx, base - h * (broken ? 0.55 : 1)); g.lineTo(endx, base); g.closePath(); g.fill();
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < n; i++) {
    const ax = x + sp * i + pw * 0.5, aw = sp - pw;
    g.beginPath(); g.moveTo(ax, base + 2); g.lineTo(ax, base - h + aw / 2); g.arc(ax + aw / 2, base - h + aw / 2, aw / 2, Math.PI, 0); g.lineTo(ax + aw, base + 2); g.closePath(); g.fill();
  }
  g.globalCompositeOperation = 'source-over';
}

function bushLine(g, x0, x1, base, r, pal, h = 80, dens = 1) {
  for (let x = x0; x < x1; x += 46 / dens) {
    const k = r();
    if (k < 0.45) leafClump(g, x, base - h * (0.2 + r() * 0.5), 26 + r() * 34, r, pal, 0.8, -2.3);
    else if (k < 0.8) fern(g, x, base, h * (0.7 + r() * 0.7), r, pal, 5 + (r() * 4 | 0), 1.2);
    else grassTuft(g, x, base, h * (0.5 + r() * 0.5), r, pal, 9, 0.8);
  }
}

// a soft light shaft sprite (additive)
export function shaftCanvas(w, h, seed, warm = [50, 80, 78]) {
  const [c, g] = mk(w, h, 0.5), r = RNG(seed), sk = -0.34;
  g.save(); g.transform(1, 0, sk, 1, -sk * h * 0.5 + 0, 0);
  for (let i = 0; i < 7; i++) {
    const x = w * (0.3 + r() * 0.42), sw = w * (0.05 + r() * 0.14);
    const gr = g.createLinearGradient(x - sw, 0, x + sw, 0);
    const a = 0.10 + r() * 0.16;
    gr.addColorStop(0, hsl(warm[0], warm[1], warm[2], 0)); gr.addColorStop(0.5, hsl(warm[0] + (r() - 0.5) * 10, warm[1], warm[2], a)); gr.addColorStop(1, hsl(warm[0], warm[1], warm[2], 0));
    g.fillStyle = gr; g.fillRect(x - sw, 0, sw * 2, h);
  }
  g.restore();
  g.globalCompositeOperation = 'destination-in';
  const m = g.createLinearGradient(0, 0, 0, h); m.addColorStop(0, 'rgba(0,0,0,0.9)'); m.addColorStop(0.35, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = m; g.fillRect(0, 0, w, h);
  return blur(c, 3);
}

export function* forestArt(bd, q) {
  const A = q.art; // resolution multiplier
  bd.layer('f0', 0, 0.06, 0.80); bd.layer('f1', 0, 0.14, 0.64); bd.layer('f2', 0, 0.28, 0.46);
  bd.layer('f3', 0, 0.5, 0.27, { lit: 0.25 }); bd.layer('f4', 0, 0.78, 0.10, { lit: 0.6 });
  bd.layer('ff1', 0, 1.3, 0); bd.layer('ff2', 0, 1.7, 0);
  const CX0 = 0, CY0 = 1010, HX = 1500, HY = 640;       // strips are placed for a camera at (0,1010)
  const tp = FP.trunk, lp = FP.leaf, fp = FP.fern;

  // ---------------- f0 · colossal trunks dissolving into light ----------------
  { const p = 0.06, W = 6700 * p + HX * 2, H = HY * 2 + 60;
    strip(bd, 'f0', W, H, 0.4 * A, (g) => {
      const r = RNG(101);
      for (let i = 0; i < 9; i++) {
        const x = (i + 0.2 + r() * 0.6) * W / 9, w = 130 + r() * 300;
        g.fillStyle = linear(g, x - w / 2, 0, x + w / 2, 0, [[0, hsl(150, 22, 26, 0.95)], [0.5, hsl(168, 30, 15, 0.95)], [1, hsl(172, 30, 12, 0.95)]]);
        const lean = (r() - 0.5) * 120;
        poly(g, [[x - w * 0.42 + lean, -10], [x + w * 0.42 + lean, -10], [x + w * 0.5, H * 0.6], [x + w * 0.85, H + 10], [x - w * 0.85, H + 10], [x - w * 0.5, H * 0.6]]); g.fill();
      }
      g.fillStyle = hsl(170, 30, 12, 1);
      g.beginPath(); g.moveTo(-10, -10);
      for (let x = -10; x <= W + 20; x += 30) g.lineTo(x, 90 + fbm(x * 0.004, 2, 3, 5) * 260);
      g.lineTo(W + 10, -10); g.fill();
      g.beginPath(); g.moveTo(-10, H + 10);
      for (let x = -10; x <= W + 20; x += 30) g.lineTo(x, H - 120 - fbm(x * 0.003, 9, 3, 8) * 150);
      g.lineTo(W + 10, H + 10); g.fill();
    }, CX0, CY0, -HX, -HY, { blur: 5 });
  }
  yield;
  // ---------------- f1 · far forest, ruins and the distant fall ----------------
  { const p = 0.14, W = 6700 * p + HX * 2, H = HY * 2 + 130;
    const sx = (cx, dx) => HX + cx * p + dx, sy = (cy, dy) => HY + (cy - CY0) * p + dy;
    strip(bd, 'f1', W, H, 0.5 * A, (g) => {
      const r = RNG(202), base = sy(1100, 250);
      // cliff with waterfall behind the reveal vista
      const fx = sx(1650, 470);
      g.fillStyle = hsl(172, 28, 11, 1);
      blobPath(g, [[fx - 330, base + 80], [fx - 300, base - 250], [fx - 190, base - 420], [fx - 60, base - 470], [fx - 30, base - 380], [fx + 40, base - 385], [fx + 70, base - 500], [fx + 200, base - 520], [fx + 330, base - 380], [fx + 400, base - 120], [fx + 420, base + 80]]); g.fill();
      // ruins
      const rc = hsl(170, 22, 15, 1);
      ruinArches(g, sx(1500, -330), base - 10, 1.0, rc, 4, true);
      ruinTower(g, sx(1500, 40), base - 20, 1.05, rc, r);
      ruinTower(g, sx(1500, 150), base - 10, 0.6, rc, r);
      ruinArches(g, sx(4800, -200), base + 20, 0.9, rc, 3, true);
      ruinTower(g, sx(4800, 260), base, 1.2, rc, r);
      ruinTower(g, sx(3000, -420), base + 10, 0.75, rc, r);
      for (let i = 0; i < 16; i++) {
        const x = (i + r()) * W / 16, w = 60 + r() * 150;
        if (Math.abs(x - sx(1500, 60)) < 330 || Math.abs(x - fx) < 150) continue;
        trunk(g, { x, top: -20, bottom: H + 20, wTop: w * 0.8, wBot: w * 1.2, lean: (r() - 0.5) * 80, seed: 300 + i, detail: 0.25, pal: tp, moss: 0, flare: w * 0.5 });
      }
      canopy(g, -50, W + 50, -10, (x) => 110 + fbm(x * 0.003, 4, 3, 21) * 300, r, lp, { step: 64, dens: 0.5, sz: 0.8 });
      g.fillStyle = hsl(170, 30, 9, 1);
      g.beginPath(); g.moveTo(-10, H + 10);
      for (let x = -10; x <= W + 20; x += 24) g.lineTo(x, base + 40 - fbm(x * 0.004, 7, 3, 13) * 110);
      g.lineTo(W + 10, H + 10); g.fill();
      bushLine(g, -20, W + 20, base + 30, r, fp, 60, 0.7);
    }, CX0, CY0, -HX, -HY, { blur: 2.2 });
    const base = sy(1100, 250), fx = sx(1650, 470);
    bd.fall('f1', CX0, CY0, -HX + fx - 22, -HY + base - 384, 54, 430, [0.95, 1.0, 0.95], 0.6, 0.85);
  }
  yield;
  // ---------------- f2 · mid-far trunks, hanging growth ----------------
  { const p = 0.28, W = 6700 * p + HX * 2, H = HY * 2 + 240;
    strip(bd, 'f2', W, H, 0.6 * A, (g) => {
      const r = RNG(303), base = HY + 300;
      for (let i = 0; i < 11; i++) {
        const x = (i + 0.15 + r() * 0.7) * W / 11, w = 80 + r() * 170;
        trunk(g, { x, top: -20, bottom: H + 20, wTop: w * 0.8, wBot: w * 1.15, lean: (r() - 0.5) * 110, seed: 400 + i, detail: 0.55, pal: tp, moss: 0.6, flare: w * 0.6 });
        if (r() < 0.7) { // a branch
          const by = 260 + r() * 300, dir = r() < 0.5 ? -1 : 1, bl = 160 + r() * 200;
          const pts = wobble(x, by, x + dir * bl, by - 40 - r() * 80, r, 6, 0.1);
          taper(g, pts, 22, 4, PC(tp.dark, 1, 1));
          for (let k = 2; k < pts.length; k++) leafClump(g, pts[k][0], pts[k][1] - 6, 26 + r() * 22, r, lp, 0.7, -2.3, 0.9);
        }
      }
      canopy(g, -50, W + 50, -10, (x) => 90 + fbm(x * 0.0026, 1, 3, 31) * 330, r, lp, { step: 58, dens: 0.62, sz: 0.95 });
      for (let i = 0; i < 46; i++) { const x = r() * W; vine(g, x, 60 + fbm(x * 0.0026, 1, 3, 31) * 230, 120 + r() * 330, r, lp, true, 0.3, 2.4); }
      g.fillStyle = linear(g, 0, base - 60, 0, H, [[0, hsl(168, 34, 8, 0)], [0.25, hsl(168, 34, 8, 1)], [1, hsl(170, 34, 6, 1)]]);
      g.beginPath(); g.moveTo(-10, H + 10);
      for (let x = -10; x <= W + 20; x += 24) g.lineTo(x, base - fbm(x * 0.0035, 3, 3, 17) * 120);
      g.lineTo(W + 10, H + 10); g.fill();
      for (let x = 0; x < W; x += 30) { const y = base - fbm(x * 0.0035, 3, 3, 17) * 120; if (r() < 0.7) fern(g, x, y + 14, 50 + r() * 70, r, fp, 5 + (r() * 3 | 0), 1.2); else leafClump(g, x, y - 10, 24 + r() * 30, r, lp, 0.7); }
    }, CX0, CY0, -HX, -HY, { blur: 1.1 });
  }
  yield;
  // ---------------- f3 · the middle wood: detailed trunks, undergrowth ----------------
  { const p = 0.5, H = 1560;
    const trunks = [[250, 240, -30], [1150, 300, 40], [2300, 210, -20], [3050, 330, 20], [3900, 250, 60], [4500, 290, -50], [5250, 220, 10], [6000, 320, -30], [6800, 260, 30]];
    let i = 0;
    for (const [cx, w, lean] of trunks) {
      const cw = w * 2.6 + Math.abs(lean) * 2;
      const [c, g] = mk(cw, H, 0.8 * A), r = RNG(500 + i);
      trunk(g, { x: cw / 2, top: -10, bottom: H + 10, wTop: w * 0.78, wBot: w * 1.1, lean, seed: 510 + i, detail: 0.85, pal: tp, moss: 1, flare: w * 0.75 });
      for (let k = 0; k < 3; k++) vine(g, cw / 2 + (r() - 0.5) * w * 0.8, r() * 300, 300 + r() * 500, r, lp, true, 0.25, 3);
      bd.add('f3', c, cx, 1010, -cw / 2, -H / 2 - 40);
      i++; yield;
    }
    const W = 6700 * p + HX * 2;
    strip(bd, 'f3', W, 520, 0.8 * A, (g) => {
      const r = RNG(555);
      canopy(g, -50, W + 50, -10, (x) => 110 + fbm(x * 0.0022, 6, 3, 41) * 330, r, lp, { step: 54, dens: 0.75, sz: 1.1 });
      for (let k = 0; k < 40; k++) { const x = r() * W; vine(g, x, 60 + fbm(x * 0.0022, 6, 3, 41) * 220, 100 + r() * 260, r, lp, true, 0.3, 2.6); }
    }, CX0, CY0, -HX, -HY - 130);
    yield;
    strip(bd, 'f3', W, 420, 0.8 * A, (g) => {
      const r = RNG(566), base = 250;
      const gy = (x) => base - fbm(x * 0.003, 2, 3, 19) * 110;
      g.fillStyle = linear(g, 0, 60, 0, 420, [[0, PC(fp.dark, 1, 0)], [1, PC(fp.dark, 1, -4)]]);
      g.beginPath(); g.moveTo(-10, 430); for (let x = -10; x <= W + 20; x += 20) g.lineTo(x, gy(x)); g.lineTo(W + 10, 430); g.fill();
      for (let x = 0; x < W; x += 26) {
        const y = gy(x) + 12, k = r();
        if (k < 0.5) fern(g, x, y, 70 + r() * 90, r, fp, 6 + (r() * 4 | 0), 1.25);
        else if (k < 0.75) leafClump(g, x, y - 26, 30 + r() * 36, r, lp, 0.8);
        else if (k < 0.9) grassTuft(g, x, y, 60 + r() * 50, r, fp, 11, 0.8);
        else rock(g, x, y - 6, 30 + r() * 40, 20 + r() * 22, r, FP.rock, 0.7);
      }
    }, CX0, CY0, -HX, 250);
  }
  yield;
  // ---------------- f4 · close trunks and roots, in shade with warm rims ----------------
  { const p = 0.78, H = 1700;
    const pal = { dark: [176, 40, 4], mid: [168, 30, 7.5], lite: [120, 20, 14], rim: [46, 78, 64], moss: [130, 40, 17] };
    const lpd = { dark: [168, 42, 6], mid: [156, 40, 12], lite: [108, 40, 24] };
    const trunks = [[1820, 430, 50], [3060, 560, -40], [3760, 300, 30], [4780, 520, 20], [5700, 380, -40], [6480, 460, 30]];
    let i = 0;
    for (const [cx, w, lean] of trunks) {
      const cw = w * 2.8 + Math.abs(lean) * 2;
      const [c, g] = mk(cw, H, 1.0 * A), r = RNG(700 + i);
      trunk(g, { x: cw / 2, top: -10, bottom: H + 10, wTop: w * 0.8, wBot: w * 1.05, lean, seed: 710 + i, detail: 1, pal, moss: 1.2, flare: w * 0.9 });
      for (let k = 0; k < 5; k++) vine(g, cw / 2 + (r() - 0.5) * w, r() * 400, 300 + r() * 600, r, lp, true, 0.25, 3.4);
      // shelf fungi
      for (let k = 0; k < 6; k++) { const fy = 500 + r() * 800, fx = cw / 2 - w * 0.45 + (r() - 0.5) * 30, fs = 12 + r() * 16; g.fillStyle = hsl(34, 40, 52 + r() * 14, 0.9); g.beginPath(); g.ellipse(fx, fy, fs, fs * 0.36, -0.1, Math.PI, 0); g.fill(); g.fillStyle = hsl(28, 30, 28, 0.9); g.beginPath(); g.ellipse(fx, fy, fs, fs * 0.2, -0.1, 0, Math.PI); g.fill(); }
      bd.add('f4', c, cx, 1060, -cw / 2, -H / 2 - 120);
      i++; yield;
    }
    const W = 6700 * p + HX * 2;
    strip(bd, 'f4', W, 430, 1.0 * A, (g) => {
      const r = RNG(777);
      canopy(g, -50, W + 50, -10, (x) => 60 + fbm(x * 0.0018, 3, 3, 51) * 320, r, lpd, { step: 50, dens: 0.85, sz: 1.3 });
      for (let k = 0; k < 44; k++) { const x = r() * W; vine(g, x, 40 + fbm(x * 0.0018, 3, 3, 51) * 220, 120 + r() * 240, r, lpd, true, 0.3, 3); }
    }, CX0, CY0, -HX, -HY - 190);
    yield;
    strip(bd, 'f4', W, 380, 1.0 * A, (g) => {
      const r = RNG(788), fpd = { dark: [164, 44, 7], mid: [146, 42, 14], lite: [104, 46, 26] }, base = 230;
      const gy = (x) => base - fbm(x * 0.0026, 5, 3, 29) * 120;
      g.fillStyle = PC(fpd.dark, 1, -1);
      g.beginPath(); g.moveTo(-10, 390); for (let x = -10; x <= W + 20; x += 20) g.lineTo(x, gy(x) + 14); g.lineTo(W + 10, 390); g.fill();
      for (let x = 0; x < W; x += 30) {
        const y = gy(x) + 16, k = r();
        if (k < 0.5) fern(g, x, y, 90 + r() * 110, r, fpd, 7 + (r() * 4 | 0), 1.3);
        else if (k < 0.72) leafClump(g, x, y - 34, 34 + r() * 44, r, lpd, 0.85, -2.3, 1.3);
        else if (k < 0.9) grassTuft(g, x, y, 80 + r() * 60, r, fpd, 12, 0.85);
        else rock(g, x, y - 10, 40 + r() * 50, 26 + r() * 26, r, FP.rock, 0.8);
      }
    }, CX0, CY0, -HX, 330);
  }
  yield;
  // ---------------- light shafts at several depths ----------------
  { const s1 = shaftCanvas(760, 1300, 1), s2 = shaftCanvas(600, 1100, 2), s3 = shaftCanvas(900, 1500, 3);
    const r = RNG(888);
    for (const cx of [900, 1500, 2100, 2950, 3600, 4300, 4900, 5500, 6100]) {
      bd.add('f2', s2, cx, 1010, -300 + (r() - 0.5) * 300, -HY - 60, { add: 1, alpha: 0.8, pulse: [0.25 + r() * 0.2, 0.3, r() * 6] });
      bd.add('f3', s1, cx + 200, 1010, -380 + (r() - 0.5) * 300, -HY - 80, { add: 1, alpha: 0.7, pulse: [0.2 + r() * 0.2, 0.35, r() * 6] });
      bd.add('f4', s3, cx - 240, 1010, -450 + (r() - 0.5) * 240, -HY - 120, { add: 1, alpha: 0.5, pulse: [0.17 + r() * 0.15, 0.35, r() * 6], flip: r() < 0.5 });
    }
  }
  yield;
  // ---------------- foreground: out-of-focus leaves and trunks ----------------
  { const dk = { dark: [170, 40, 3.5], mid: [165, 36, 5.5], lite: [150, 30, 9] };
    const r = RNG(999);
    const W = 6700 * 1.3 + 2400;
    for (let k = 0; k < 13; k++) {
      const cw = 700 + r() * 500, ch = 520 + r() * 120;
      let [c, g] = mk(cw, ch, 0.5 * A);
      const rr = RNG(1000 + k);
      for (let j = 0; j < 7; j++) leafClump(g, cw * (0.14 + rr() * 0.72), ch * (0.3 + rr() * 0.4), 70 + rr() * 80, rr, dk, 0.55, -2.3, 2.6);
      const b = taper; b(g, wobble(-20, ch * 0.42, cw + 20, ch * (0.35 + rr() * 0.3), rr, 6, 0.08), 26, 10, PC(dk.dark));
      { const gr = g.createLinearGradient(0, 0, 0, ch * 0.42); gr.addColorStop(0, PC(dk.dark)); gr.addColorStop(0.45, PC(dk.dark, 0.8)); gr.addColorStop(1, PC(dk.dark, 0)); g.fillStyle = gr; g.fillRect(0, 0, cw, ch * 0.42); }   // canopy shade melts downward, no hard band
      c = blur(c, 3.2 * A);
      bd.add('ff1', c, 300 + k * 520 + r() * 200, 1010, -cw / 2, -700 - r() * 50, { alpha: 0.97 });
      yield;
    }
    for (let k = 0; k < 9; k++) { // ferns / grasses low in frame
      const cw = 620, ch = 300; let [c, g] = mk(cw, ch, 0.5 * A); const rr = RNG(1100 + k);
      for (let j = 0; j < 4; j++) fern(g, cw * (0.2 + rr() * 0.6), ch + 30, 220 + rr() * 110, rr, dk, 7, 1.2);
      c = blur(c, 3.6 * A);
      bd.add('ff1', c, 700 + k * 720 + r() * 250, 1100, -cw / 2, 240 + r() * 30, { alpha: 0.96 });
    }
    yield;
    for (const cx of [1960, 5350]) { // very near trunks: slim, so they pass over the hero in a blink
      const cw = 420, ch = 1500; let [c, g] = mk(cw, ch, 0.35 * A); const rr = RNG(cx);
      trunk(g, { x: cw / 2, top: -10, bottom: ch + 10, wTop: 64, wBot: 92, lean: (rr() - 0.5) * 160, seed: cx, detail: 0.3, pal: { dark: [172, 40, 2.5], mid: [168, 36, 4], lite: [160, 30, 7], rim: [60, 40, 20], moss: [140, 40, 8] }, moss: 0.4, flare: 70 });
      c = blur(c, 5 * A);
      bd.add('ff2', c, cx, 1010, -cw / 2, -ch / 2, { alpha: 0.9 });
    }
  }
}
