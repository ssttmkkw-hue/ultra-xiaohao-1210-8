// Decor + particle sprites, painted into atlases.
import { RNG, TAU, lerp, hsl, fbm, vnoise } from '../core/util.js';
import { poly, blobPath, curve, organic, leaf, blade, taper, wobble, dabs, linear, radial, leafClump, fern, grassTuft, vine, rock, PC } from './paint.js';
import { Atlas } from './atlas.js';
import { FP } from './forest.js';

const many = (n, f) => { const a = []; for (let i = 0; i < n; i++) a.push(f(i)); return a; };

export function commonSprites(R, q) {
  const A = new Atlas(R, 1, 1024), S = {};
  S.dot = A.add(64, 64, 32, 32, (g) => { g.fillStyle = radial(g, 32, 32, 0, 32, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.75)'], [0.6, 'rgba(255,255,255,0.18)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(0, 0, 64, 64); });
  S.glow = A.add(128, 128, 64, 64, (g) => { g.fillStyle = radial(g, 64, 64, 0, 64, [[0, 'rgba(255,255,255,0.9)'], [0.12, 'rgba(255,255,255,0.5)'], [0.35, 'rgba(255,255,255,0.2)'], [0.7, 'rgba(255,255,255,0.05)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(0, 0, 128, 128); });
  S.soft = A.add(128, 128, 64, 64, (g) => { g.fillStyle = radial(g, 64, 64, 0, 64, [[0, 'rgba(255,255,255,0.55)'], [0.5, 'rgba(255,255,255,0.22)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(0, 0, 128, 128); });
  S.spark = A.add(64, 64, 32, 32, (g) => {
    g.translate(32, 32);
    for (let k = 0; k < 2; k++) { g.rotate(k * Math.PI / 2); const gr = g.createLinearGradient(-30, 0, 30, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, 30, 2.2, 0, 0, TAU); g.fill(); }
    g.fillStyle = radial(g, 0, 0, 0, 12, [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(-12, -12, 24, 24);
  });
  S.ring = A.add(128, 128, 64, 64, (g) => { g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3; g.beginPath(); g.arc(64, 64, 56, 0, TAU); g.stroke(); g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 9; g.stroke(); });
  S.puff = many(3, (i) => A.add(96, 96, 48, 48, (g) => { const r = RNG(40 + i); for (let k = 0; k < 9; k++) { const x = 48 + (r() - 0.5) * 44, y = 48 + (r() - 0.5) * 44, rr = 14 + r() * 20; g.fillStyle = radial(g, x, y, 0, rr, [[0, 'rgba(255,255,255,0.32)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(x - rr, y - rr, rr * 2, rr * 2); } }));
  S.fog = many(2, (i) => A.add(256, 128, 128, 64, (g) => { const r = RNG(60 + i); for (let k = 0; k < 16; k++) { const x = 128 + (r() - 0.5) * 170, y = 64 + (r() - 0.5) * 50, rr = 26 + r() * 40; g.fillStyle = radial(g, x, y, 0, rr, [[0, 'rgba(255,255,255,0.16)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(x - rr, y - rr, rr * 2, rr * 2); } }));
  S.drop = A.add(16, 32, 8, 16, (g) => { g.fillStyle = linear(g, 0, 0, 0, 32, [[0, 'rgba(255,255,255,0)'], [0.7, 'rgba(255,255,255,0.8)'], [1, 'rgba(255,255,255,0.9)']]); g.beginPath(); g.moveTo(8, 0); g.quadraticCurveTo(12, 22, 8, 31); g.quadraticCurveTo(4, 22, 8, 0); g.fill(); });
  S.leafp = many(3, (i) => A.add(24, 16, 12, 8, (g) => { g.fillStyle = hsl([78, 96, 40][i], 46, [44, 34, 46][i]); leaf(g, 1, 8, 22, 6, 0, 0.1); g.fill(); g.strokeStyle = 'rgba(20,40,20,0.5)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(1, 8); g.lineTo(21, 8.5); g.stroke(); }));
  S.petal = A.add(20, 14, 10, 7, (g) => { g.fillStyle = linear(g, 0, 0, 20, 0, [[0, '#fff6dc'], [1, '#ffd9a8']]); leaf(g, 1, 7, 18, 6.5, 0, 0.2); g.fill(); });
  S.chip = many(3, (i) => A.add(16, 16, 8, 8, (g) => { const r = RNG(80 + i); g.fillStyle = '#fff'; poly(g, organic(8, 8, 6, 5, r, 5, 0.35)); g.fill(); }));
  // crescent slash arc (hero attack)
  S.slash = A.add(160, 160, 80, 80, (g) => {
    g.translate(80, 80);
    for (let k = 0; k < 3; k++) {
      const r0 = 62 - k * 7, gr = g.createConicGradient ? null : null;
      g.beginPath(); g.arc(0, 0, r0, -1.25, 1.25); g.arc(-18 - k * 4, 0, r0 - 6 + k * 2, 1.15, -1.15, true); g.closePath();
      g.fillStyle = radial(g, 20, 0, 20, 74, [[0, 'rgba(255,255,255,0)'], [0.75, `rgba(255,255,255,${0.35 + k * 0.25})`], [1, 'rgba(255,255,255,0)']]); g.fill();
    }
  });
  S.shaft = A.add(96, 256, 48, 0, (g) => {
    const gr = g.createLinearGradient(0, 0, 96, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 96, 256);
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = linear(g, 0, 0, 0, 256, [[0, 'rgba(0,0,0,0.85)'], [0.3, 'rgba(0,0,0,1)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(0, 0, 96, 256);
  });
  A.finish(); return S;
}

const GP = { dark: [150, 44, 9], mid: [118, 42, 24], lite: [84, 52, 42] };
const GP2 = { dark: [160, 44, 9], mid: [140, 40, 22], lite: [104, 46, 38] };

export function forestSprites(R, q) {
  const A = new Atlas(R, 1.5 * q.art), S = {};
  S.grass = many(8, (i) => A.add(64, 52, 32, 49, (g) => grassTuft(g, 32, 50, 24 + (i % 4) * 6, RNG(100 + i), i % 2 ? GP : GP2, 7 + i % 4, 0.75)));
  S.tall = many(4, (i) => A.add(84, 96, 42, 93, (g) => {
    const r = RNG(120 + i); grassTuft(g, 42, 94, 62 + i * 8, r, i % 2 ? GP : GP2, 8, 0.6);
    for (let k = 0; k < 3; k++) { const x = 30 + r() * 24, h = 60 + r() * 30; g.strokeStyle = PC(GP.mid, 1, 4); g.lineWidth = 1; g.beginPath(); g.moveTo(x, 94); g.quadraticCurveTo(x + 4, 94 - h * 0.6, x + (r() - 0.5) * 16, 94 - h); g.stroke(); g.fillStyle = hsl(52, 48, 58); g.beginPath(); g.ellipse(x + (r() - 0.5) * 2, 94 - h, 2, 5.5, 0.2, 0, TAU); g.fill(); }
  }));
  S.fern = many(5, (i) => A.add(190, 130, 95, 126, (g) => fern(g, 95, 128, 70 + i * 9, RNG(140 + i), i % 2 ? FP.fern : { dark: [150, 44, 10], mid: [124, 44, 22], lite: [90, 50, 38] }, 6 + i % 3, 1.25)));
  S.broad = many(3, (i) => A.add(130, 100, 65, 96, (g) => {
    const r = RNG(160 + i);
    for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + (k / 6 - 0.5) * 2.5 + (r() - 0.5) * 0.2, len = 44 + r() * 26; g.fillStyle = linear(g, 65, 96, 65 + Math.cos(a) * len, 96 + Math.sin(a) * len, [[0, PC(GP2.dark)], [0.6, PC(GP2.mid, 1, (r() - 0.5) * 6)], [1, PC(GP2.lite)]]); leaf(g, 65, 97, len, len * 0.3, a, (k / 6 - 0.5) * 0.5); g.fill(); g.strokeStyle = PC(GP2.dark, 0.5); g.lineWidth = 0.8; g.beginPath(); g.moveTo(65, 97); g.lineTo(65 + Math.cos(a) * len * 0.9, 97 + Math.sin(a) * len * 0.9); g.stroke(); }
  }));
  // luminous bell-flowers: the forest's blue lights
  S.bell = many(4, (i) => {
    const glows = [];
    return A.add(80, 104, 40, 100, (g) => {
      const r = RNG(180 + i), n = 1 + (i % 3);
      for (let k = 0; k < n; k++) {
        const bx = 40 + (k - (n - 1) / 2) * 9, h = 56 + r() * 34, lean = (r() - 0.5) * 30 + (k - (n - 1) / 2) * 14;
        const tx = bx + lean, ty = 100 - h, hx = tx + (lean > 0 ? 9 : -9), hy = ty + 10;
        g.strokeStyle = hsl(150, 34, 20); g.lineWidth = 1.8; g.lineCap = 'round';
        g.beginPath(); g.moveTo(bx, 101); g.bezierCurveTo(bx, 100 - h * 0.5, tx - (hx - tx) * 0.6, ty - 6, tx, ty); g.quadraticCurveTo(hx, ty - 2, hx, hy); g.stroke();
        g.fillStyle = hsl(140, 40, 22); leaf(g, bx, 96, 20, 5, -Math.PI / 2 - 0.9, 0.2); g.fill(); leaf(g, bx, 97, 16, 4.5, -Math.PI / 2 + 1.0, -0.2); g.fill();
        const s = 7 + r() * 3;
        g.fillStyle = linear(g, hx, hy, hx, hy + s * 2.2, [[0, hsl(214, 62, 44)], [0.55, hsl(200, 78, 62)], [1, hsl(186, 90, 84)]]);
        g.beginPath(); g.moveTo(hx - s * 0.45, hy); g.bezierCurveTo(hx - s * 1.25, hy + s * 0.8, hx - s * 1.0, hy + s * 1.6, hx - s * 1.15, hy + s * 2.1);
        g.quadraticCurveTo(hx - s * 0.55, hy + s * 1.75, hx, hy + s * 2.25); g.quadraticCurveTo(hx + s * 0.55, hy + s * 1.75, hx + s * 1.15, hy + s * 2.1);
        g.bezierCurveTo(hx + s * 1.0, hy + s * 1.6, hx + s * 1.25, hy + s * 0.8, hx + s * 0.45, hy); g.closePath(); g.fill();
        g.fillStyle = 'rgba(235,255,255,0.9)'; g.beginPath(); g.ellipse(hx, hy + s * 1.75, s * 0.28, s * 0.4, 0, 0, TAU); g.fill();
        glows.push([hx - 40, hy + s * 1.3 - 100, s * 3.2]);
      }
    }, { glows, glowCol: [0.45, 0.82, 1.0] });
  });
  S.daisy = many(3, (i) => A.add(56, 60, 28, 57, (g) => {
    const r = RNG(200 + i);
    for (let k = 0; k < 3 + i; k++) { const x = 12 + r() * 32, h = 20 + r() * 30, tx = x + (r() - 0.5) * 10; g.strokeStyle = hsl(130, 36, 24); g.lineWidth = 1; g.beginPath(); g.moveTo(x, 58); g.quadraticCurveTo(x, 58 - h * 0.6, tx, 58 - h); g.stroke(); for (let p = 0; p < 5; p++) { g.fillStyle = hsl(48, 60, 86 + r() * 8); leaf(g, tx, 58 - h, 4.5, 1.8, p * TAU / 5 + r(), 0); g.fill(); } g.fillStyle = hsl(44, 80, 62); g.beginPath(); g.arc(tx, 58 - h, 1.3, 0, TAU); g.fill(); }
  }));
  S.shroom = many(4, (i) => {
    const glows = []; const lum = i === 3;
    return A.add(84, 70, 42, 67, (g) => {
      const r = RNG(220 + i);
      for (let k = 0; k < 2 + (i % 3); k++) {
        const x = 20 + r() * 44, h = 16 + r() * 30, cw = 9 + r() * 12, lean = (r() - 0.5) * 8;
        g.fillStyle = linear(g, x - 3, 0, x + 3, 0, [[0, hsl(40, 24, lum ? 78 : 70)], [1, hsl(30, 20, lum ? 52 : 40)]]);
        g.beginPath(); g.moveTo(x - 2.4, 68); g.quadraticCurveTo(x - 1 + lean * 0.4, 68 - h * 0.5, x + lean - 1.6, 68 - h); g.lineTo(x + lean + 1.6, 68 - h); g.quadraticCurveTo(x + 1.6 + lean * 0.4, 68 - h * 0.5, x + 2.8, 68); g.fill();
        const cy = 68 - h;
        g.fillStyle = lum ? linear(g, 0, cy - cw * 0.8, 0, cy + 2, [[0, hsl(176, 70, 74)], [1, hsl(190, 60, 44)]]) : linear(g, 0, cy - cw * 0.8, 0, cy + 2, [[0, hsl(18 + i * 9, 52, 50)], [1, hsl(10 + i * 9, 46, 26)]]);
        g.beginPath(); g.moveTo(x + lean - cw, cy + 1); g.bezierCurveTo(x + lean - cw, cy - cw * 1.1, x + lean + cw, cy - cw * 1.1, x + lean + cw, cy + 1); g.quadraticCurveTo(x + lean, cy + 4, x + lean - cw, cy + 1); g.fill();
        g.fillStyle = lum ? 'rgba(240,255,255,0.8)' : 'rgba(255,236,200,0.75)';
        for (let d = 0; d < 4; d++) { g.beginPath(); g.ellipse(x + lean + (r() - 0.5) * cw * 1.3, cy - cw * (0.2 + r() * 0.45), 1 + r() * 1.5, 0.8 + r(), 0, 0, TAU); g.fill(); }
        if (lum) glows.push([x + lean - 42, cy - 4 - 67, cw * 2.6]);
      }
    }, { glows, glowCol: [0.5, 1.0, 0.9] });
  });
  S.pebble = many(5, (i) => A.add(56, 36, 28, 31, (g) => rock(g, 28, 22, 12 + i * 2.6, 8 + i * 1.3, RNG(240 + i), FP.rock, 0.6)));
  S.hangroot = many(5, (i) => A.add(70, 170, 35, 3, (g) => {
    const r = RNG(260 + i);
    for (let k = 0; k < 2 + (i % 3); k++) {
      const x = 22 + r() * 26, len = 60 + r() * 100, pts = []; let px = x, py = 0, a = Math.PI / 2;
      for (let s = 0; s <= 10; s++) { pts.push([px, py]); a += (r() - 0.5) * 0.5; a = lerp(a, Math.PI / 2, 0.3); px += Math.cos(a) * len / 10; py += Math.sin(a) * len / 10; }
      taper(g, pts, 4.5 + r() * 3, 0.7, hsl(28, 24, 13 + r() * 6));
      for (let s = 2; s < 9; s++) if (r() < 0.5) { g.strokeStyle = hsl(28, 22, 14); g.lineWidth = 0.8; g.beginPath(); g.moveTo(pts[s][0], pts[s][1]); g.lineTo(pts[s][0] + (r() - 0.5) * 16, pts[s][1] + 6 + r() * 10); g.stroke(); }
    }
  }));
  S.hangmoss = many(4, (i) => A.add(76, 110, 38, 3, (g) => {
    const r = RNG(280 + i);
    for (let k = 0; k < 22; k++) { const x = 8 + r() * 60, len = (20 + r() * 80) * (1 - Math.abs(x - 38) / 46); g.strokeStyle = hsl(118 + r() * 30, 36, 16 + r() * 16, 0.85); g.lineWidth = 0.8 + r() * 1.2; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + (r() - 0.5) * 8, len * 0.5, x + (r() - 0.5) * 10, len); g.stroke(); }
  }));
  S.vine = many(4, (i) => A.add(60, 300, 30, 3, (g) => vine(g, 30, 0, 180 + i * 34, RNG(300 + i), FP.leaf.lite ? { dark: [150, 40, 12], mid: [130, 40, 22], lite: [100, 44, 34] } : FP.leaf, true, 0.28, 2.6)));
  S.ivy = many(3, (i) => A.add(90, 90, 45, 45, (g) => leafClump(g, 45, 45, 30, RNG(320 + i), { dark: [150, 40, 10], mid: [128, 40, 20], lite: [98, 46, 34] }, 0.5, -2.3, 0.8)));
  // big leafy bush and root arcs that tie the ground into the backdrop (drawn behind terrain)
  S.bush = many(4, (i) => A.add(240, 170, 120, 160, (g) => {
    const r = RNG(340 + i), pal = { dark: [164, 42, 7], mid: [150, 40, 13], lite: [112, 40, 24] };
    for (let k = 0; k < 6; k++) leafClump(g, 50 + r() * 140, 60 + r() * 80, 34 + r() * 26, r, pal, 0.75, -2.3, 1.15);
    for (let k = 0; k < 3; k++) fern(g, 40 + r() * 160, 166, 70 + r() * 50, r, pal, 5, 1.2);
  }));
  A.finish(); return S;
}
