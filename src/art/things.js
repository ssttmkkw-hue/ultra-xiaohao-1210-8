// Painted parts for everything that moves or reacts: mechanisms, creatures, the Umbra and the Heart.
import { RNG, TAU, lerp, hsl } from '../core/util.js';
import { poly, blobPath, curve, organic, leaf, taper, wobble, dabs, linear, radial, PC } from './paint.js';
import { Atlas } from './atlas.js';
import { shard } from './cave.js';

const many = (n, f) => { const a = []; for (let i = 0; i < n; i++) a.push(f(i)); return a; };
export const TONE_HUE = [[172, 70, 58], [268, 58, 66], [30, 82, 62]];
export const TONE_RGB = [[0.45, 1.0, 0.88], [0.74, 0.56, 1.0], [1.0, 0.74, 0.42]];
const STONE = { dark: [246, 14, 13], mid: [244, 12, 27], lite: [240, 12, 44], rim: [230, 20, 62] };

function stoneBlock(g, pts, r, pal = STONE, lightX = -1) {
  g.save(); poly(g, pts); g.clip();
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  g.fillStyle = linear(g, lightX < 0 ? x0 : x1, y0, lightX < 0 ? x1 : x0, y1, [[0, PC(pal.lite)], [0.45, PC(pal.mid)], [1, PC(pal.dark)]]); g.fillRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
  dabs(g, Math.round((x1 - x0) * (y1 - y0) / 90), x0, y0, x1, y1, r, 1.5, 7, (x, y, rr) => PC(rr() < 0.5 ? pal.dark : pal.lite, 1, (rr() - 0.5) * 8), 0.05, 0.2);
  for (let i = 0; i < 3; i++) { g.strokeStyle = PC(pal.dark, 0.55, -5); g.lineWidth = 0.8; curve(g, wobble(lerp(x0, x1, r()), y0, lerp(x0, x1, r()), lerp(y0, y1, 0.4 + r() * 0.6), r, 5, 0.18)); g.stroke(); }
  g.strokeStyle = PC(pal.rim, 0.5); g.lineWidth = 2; poly(g, pts.map((p) => [p[0] + 1, p[1] + 1.4])); g.stroke();
  g.restore();
}
// six small original glyphs: arcs, stems and seed-dots
function glyph(g, i, s) {
  g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = s * 0.11; g.strokeStyle = '#fff'; g.fillStyle = '#fff';
  const dot = (x, y, r = 0.07) => { g.beginPath(); g.arc(x * s, y * s, r * s, 0, TAU); g.fill(); };
  const L = (...p) => { g.beginPath(); g.moveTo(p[0] * s, p[1] * s); for (let k = 2; k < p.length; k += 2) g.lineTo(p[k] * s, p[k + 1] * s); g.stroke(); };
  const arc = (x, y, r, a0, a1) => { g.beginPath(); g.arc(x * s, y * s, r * s, a0, a1); g.stroke(); };
  switch (i % 6) {
    case 0: arc(0, 0.05, 0.3, Math.PI, TAU); L(0, -0.25, 0, 0.36); dot(0, -0.4); break;
    case 1: arc(0, 0, 0.32, 0.6, TAU - 0.6); dot(0, 0, 0.09); break;
    case 2: L(-0.3, 0.3, 0, -0.34, 0.3, 0.3); dot(0, 0.2); break;
    case 3: arc(-0.14, 0, 0.22, -1.2, 1.2); arc(0.14, 0, 0.22, Math.PI - 1.2, Math.PI + 1.2); dot(0, -0.4); dot(0, 0.4); break;
    case 4: L(-0.32, -0.2, 0.32, -0.2); L(0, -0.2, 0, 0.36); arc(0, 0.12, 0.2, 0.2, Math.PI - 0.2); break;
    default: arc(0, 0.1, 0.3, Math.PI * 1.1, Math.PI * 1.9); L(-0.2, 0.34, 0.2, 0.34); dot(-0.24, -0.34); dot(0.24, -0.34); dot(0, -0.42);
  }
}
function petal(g, cx, by, len, wid, pal, r, veins = 7) {
  const pts = (k) => { g.beginPath(); g.moveTo(cx, by); g.bezierCurveTo(cx - wid * k, by - len * 0.28, cx - wid * 0.9 * k, by - len * 0.78, cx, by - len); g.bezierCurveTo(cx + wid * 0.9 * k, by - len * 0.78, cx + wid * k, by - len * 0.28, cx, by); };
  g.save(); pts(1); g.clip();
  g.fillStyle = linear(g, 0, by, 0, by - len, pal); g.fillRect(cx - wid * 1.2, by - len - 2, wid * 2.4, len + 4);
  g.fillStyle = linear(g, cx - wid, 0, cx + wid, 0, [[0, 'rgba(255,255,255,0.22)'], [0.5, 'rgba(255,255,255,0)'], [1, 'rgba(20,10,40,0.3)']]); g.fillRect(cx - wid * 1.2, by - len, wid * 2.4, len);
  for (let i = 0; i < veins; i++) { const u = (i / (veins - 1) - 0.5) * 2; g.strokeStyle = `rgba(255,255,255,${0.1 + r() * 0.1})`; g.lineWidth = 0.8; g.beginPath(); g.moveTo(cx, by); g.quadraticCurveTo(cx + u * wid * 0.75, by - len * 0.5, cx + u * wid * 0.25, by - len * 0.94); g.stroke(); }
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1; pts(1); g.stroke();
}
function thornArc(g, x0, y0, x1, y1, lift, r, w = 5, col = hsl(268, 22, 9)) {
  const pts = [], n = 12;
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([lerp(x0, x1, t) + (r() - 0.5) * 3, lerp(y0, y1, t) - Math.sin(t * Math.PI) * lift + (r() - 0.5) * 3]); }
  taper(g, pts, w, w * 0.45, col);
  g.strokeStyle = hsl(280, 30, 30, 0.5); g.lineWidth = 0.8; curve(g, pts.map((p) => [p[0] - 0.6, p[1] - w * 0.3])); g.stroke();
  for (let i = 1; i < n; i++) {
    if (r() < 0.25) continue; const a = pts[i], b = pts[i + 1] || a, ang = Math.atan2(b[1] - a[1], b[0] - a[0]) + (r() < 0.5 ? -1 : 1) * (1.2 + r() * 0.5), len = 6 + r() * 9;
    g.fillStyle = linear(g, a[0], a[1], a[0] + Math.cos(ang) * len, a[1] + Math.sin(ang) * len, [[0, col], [1, hsl(330, 46, 46)]]);
    leaf(g, a[0], a[1], len, 2.2, ang, 0.1); g.fill();
  }
}

export function thingSprites(R, q, level) {
  const A = new Atlas(R, 1.5 * q.art), S = {};
  // ---------- birth cocoon ----------
  const cocoonShape = (g, open) => {
    g.strokeStyle = 'rgba(235,228,205,0.55)'; g.lineWidth = 1;
    for (const dx of [-16, -5, 6, 17]) { g.beginPath(); g.moveTo(45 + dx * 1.6, 0); g.quadraticCurveTo(45 + dx, 30, 45 + dx * 0.25, 52); g.stroke(); }
    const body = () => { g.beginPath(); g.moveTo(45, 44); g.bezierCurveTo(16, 62, 12, 118, 45, 146); g.bezierCurveTo(78, 118, 74, 62, 45, 44); };
    g.save(); body(); g.clip();
    g.fillStyle = linear(g, 20, 50, 74, 140, [[0, hsl(46, 46, 86)], [0.5, hsl(40, 40, 70)], [1, hsl(280, 20, 42)]]); g.fillRect(0, 40, 90, 110);
    const r = RNG(5); for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(255,255,255,${0.1 + r() * 0.2})`; g.lineWidth = 0.7 + r(); const y = 50 + r() * 92; g.beginPath(); g.moveTo(10, y); g.quadraticCurveTo(45, y + (r() - 0.5) * 26, 80, y + (r() - 0.5) * 12); g.stroke(); }
    g.fillStyle = radial(g, 45, 100, 0, 44, [[0, 'rgba(255,214,130,0.75)'], [1, 'rgba(255,200,120,0)']]); g.fillRect(0, 50, 90, 100);
    if (open) { g.fillStyle = hsl(270, 30, 10, 0.92); g.beginPath(); g.moveTo(45, 62); g.bezierCurveTo(30, 88, 32, 120, 45, 146); g.bezierCurveTo(60, 120, 62, 88, 45, 62); g.fill(); }
    g.restore();
    g.strokeStyle = 'rgba(255,250,230,0.5)'; g.lineWidth = 1.2; body(); g.stroke();
  };
  S.cocoon = A.add(90, 150, 45, 2, (g) => cocoonShape(g, false));
  S.cocoonOpen = A.add(90, 150, 45, 2, (g) => cocoonShape(g, true));
  // ---------- checkpoint: the lamp-lily ----------
  S.cpStem = A.add(70, 112, 35, 108, (g) => {
    const pts = [[35, 110], [33, 88], [38, 60], [34, 34], [35, 16]]; taper(g, pts, 4.4, 2.2, hsl(150, 30, 22)); g.strokeStyle = hsl(120, 36, 40, 0.6); g.lineWidth = 0.8; curve(g, pts.map((p) => [p[0] - 1, p[1]])); g.stroke();
    for (const [y, a, l] of [[92, -2.5, 30], [84, -0.6, 27], [62, -2.3, 20]]) { g.fillStyle = linear(g, 35, y, 35 + Math.cos(a) * l, y + Math.sin(a) * l, [[0, hsl(150, 34, 16)], [1, hsl(110, 40, 36)]]); leaf(g, 35, y, l, l * 0.3, a, a < -1.5 ? -0.25 : 0.25); g.fill(); }
  });
  S.cpBud = A.add(40, 54, 20, 50, (g) => { const r = RNG(8); for (const [dx, k] of [[-5, 0.8], [5, 0.8], [0, 1]]) petal(g, 20 + dx, 51, 44 * k, 11, [[0, hsl(150, 30, 26)], [0.4, hsl(60, 30, 62)], [1, hsl(46, 50, 84)]], r, 4); });
  S.cpPetal = A.add(30, 56, 15, 53, (g) => petal(g, 15, 54, 50, 12, [[0, hsl(40, 60, 56)], [0.35, hsl(46, 60, 82)], [1, hsl(50, 70, 96)]], RNG(9), 5));
  // ---------- light seed ----------
  S.seed = A.add(48, 56, 24, 30, (g) => {
    for (const s of [-1, 1]) { g.fillStyle = linear(g, 24, 20, 24 + s * 20, 6, [[0, 'rgba(255,240,200,0.75)'], [1, 'rgba(255,255,255,0.08)']]); leaf(g, 24, 22, 24, 7, -Math.PI / 2 + s * 0.75, s * 0.25); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 0.6; g.stroke(); }
    g.fillStyle = radial(g, 21, 30, 1, 15, [[0, '#fffbe6'], [0.45, hsl(44, 96, 68)], [1, hsl(28, 80, 44)]]);
    g.beginPath(); g.moveTo(24, 16); g.bezierCurveTo(36, 28, 34, 46, 24, 50); g.bezierCurveTo(14, 46, 12, 28, 24, 16); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.ellipse(20, 29, 2.4, 5, 0.3, 0, TAU); g.fill();
  });
  // ---------- bounce cap ----------
  S.bStem = A.add(60, 44, 30, 42, (g) => { g.fillStyle = linear(g, 14, 0, 46, 0, [[0, hsl(40, 24, 74)], [0.5, hsl(34, 22, 58)], [1, hsl(280, 16, 30)]]); g.beginPath(); g.moveTo(16, 43); g.bezierCurveTo(22, 30, 22, 14, 20, 2); g.lineTo(40, 2); g.bezierCurveTo(38, 14, 38, 30, 44, 43); g.fill(); });
  S.bCap = A.add(130, 64, 65, 54, (g) => {
    const r = RNG(12);
    g.fillStyle = hsl(30, 26, 62); g.beginPath(); g.ellipse(65, 52, 56, 9, 0, 0, TAU); g.fill();
    for (let i = 0; i < 24; i++) { g.strokeStyle = hsl(24, 26, 36, 0.6); g.lineWidth = 0.8; const x = 12 + i * 4.6; g.beginPath(); g.moveTo(65 + (x - 65) * 0.2, 46); g.lineTo(x, 55); g.stroke(); }
    g.save(); g.beginPath(); g.moveTo(5, 52); g.bezierCurveTo(4, 14, 44, 2, 65, 2); g.bezierCurveTo(86, 2, 126, 14, 125, 52); g.quadraticCurveTo(65, 42, 5, 52); g.clip();
    g.fillStyle = linear(g, 0, 2, 0, 54, [[0, hsl(286, 44, 62)], [0.5, hsl(268, 46, 42)], [1, hsl(250, 44, 22)]]); g.fillRect(0, 0, 130, 60);
    g.fillStyle = radial(g, 44, 14, 0, 50, [[0, 'rgba(255,230,240,0.45)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(0, 0, 130, 60);
    for (let i = 0; i < 13; i++) { const x = 16 + r() * 98, y = 8 + r() * 30, s = 2.5 + r() * 5; g.fillStyle = hsl(176, 70, 80, 0.85); g.beginPath(); g.ellipse(x, y, s, s * 0.7, 0, 0, TAU); g.fill(); }
    g.restore();
  });
  // ---------- resonance bloom ----------
  S.bloomBase = A.add(80, 60, 40, 56, (g) => {
    taper(g, [[40, 58], [41, 40], [40, 22]], 6, 4, hsl(150, 30, 20));
    for (const [a, l] of [[-2.7, 34], [-0.45, 34], [-2.2, 26], [-0.95, 26]]) { g.fillStyle = linear(g, 40, 50, 40 + Math.cos(a) * l, 50 + Math.sin(a) * l, [[0, hsl(156, 36, 14)], [1, hsl(120, 40, 34)]]); leaf(g, 40, 52, l, l * 0.3, a, a < -1.5 ? -0.3 : 0.3); g.fill(); }
  });
  S.bloomPetal = A.add(34, 76, 17, 72, (g) => petal(g, 17, 73, 68, 14, [[0, hsl(262, 46, 34)], [0.4, hsl(250, 60, 70)], [1, hsl(200, 80, 92)]], RNG(14), 6));
  S.vineSeg = A.add(72, 56, 0, 12, (g) => {
    const r = RNG(16);
    for (let k = 0; k < 4; k++) { const pts = []; for (let i = 0; i <= 8; i++) pts.push([i * 9, 12 + Math.sin(i * 0.9 + k * 1.7) * 3.2 + (k - 1.5) * 1.6]); taper(g, pts, 4.2, 4.2, hsl(110 + k * 12, 30, 15 + k * 4)); }
    g.fillStyle = hsl(96, 40, 30, 0.9); g.fillRect(0, 7.5, 72, 2.5);
    for (let i = 0; i < 9; i++) { const x = 4 + r() * 64, l = 9 + r() * 12; g.fillStyle = hsl(96 + r() * 40, 40, 22 + r() * 18); leaf(g, x, 14, l, l * 0.36, Math.PI / 2 + (r() - 0.5) * 1.3, 0.2); g.fill(); }
    for (let i = 0; i < 3; i++) { const x = 8 + r() * 56, l = 14 + r() * 24; g.strokeStyle = hsl(120, 30, 18); g.lineWidth = 1; g.beginPath(); g.moveTo(x, 15); g.quadraticCurveTo(x + 3, 15 + l * 0.6, x + (r() - 0.5) * 6, 15 + l); g.stroke(); }
    for (let i = 0; i < 2; i++) { const x = 10 + r() * 52; g.fillStyle = hsl(200, 80, 84); g.beginPath(); g.arc(x, 6, 1.6, 0, TAU); g.fill(); }
  });
  // ---------- thorns ----------
  S.thorn = many(3, (i) => A.add(160, 84, 80, 80, (g) => { const r = RNG(20 + i); for (let k = 0; k < 5; k++) { const x0 = 6 + r() * 60, x1 = x0 + 50 + r() * 60; thornArc(g, x0, 82, Math.min(154, x1), 82, 24 + r() * 46, r, 4 + r() * 3); } }));
  S.bramble = A.add(100, 240, 50, 236, (g) => { const r = RNG(26); for (let k = 0; k < 7; k++) { const x = 18 + r() * 64; thornArc(g, x, 238, 50 + (r() - 0.5) * 70, 6 + r() * 30, (r() - 0.5) * 60, r, 7 + r() * 5); } });
  // ---------- thornback beetle (two gait frames) ----------
  S.beetle = many(2, (f) => A.add(96, 64, 48, 59, (g) => {
    const r = RNG(30);
    g.strokeStyle = hsl(260, 20, 9); g.lineWidth = 2.4; g.lineCap = 'round';
    for (let i = 0; i < 3; i++) { const bx = 30 + i * 16, sw = ((i + f) % 2 ? 1 : -1) * 5; g.beginPath(); g.moveTo(bx, 44); g.quadraticCurveTo(bx - 4 + sw * 0.4, 50, bx - 3 + sw, 59); g.stroke(); }
    g.fillStyle = hsl(256, 22, 12); g.beginPath(); g.ellipse(76, 44, 11, 9, 0.2, 0, TAU); g.fill();
    g.strokeStyle = hsl(256, 22, 14); g.lineWidth = 1.2; g.beginPath(); g.moveTo(82, 38); g.quadraticCurveTo(90, 28, 93, 30 + f * 3); g.moveTo(80, 37); g.quadraticCurveTo(84, 26, 89, 24 + f * 3); g.stroke();
    g.save(); g.beginPath(); g.moveTo(14, 50); g.bezierCurveTo(10, 20, 42, 12, 56, 14); g.bezierCurveTo(74, 16, 80, 34, 76, 50); g.closePath(); g.clip();
    g.fillStyle = linear(g, 20, 12, 70, 52, [[0, hsl(188, 34, 36)], [0.5, hsl(232, 32, 20)], [1, hsl(262, 30, 9)]]); g.fillRect(0, 0, 96, 64);
    for (let i = 0; i < 5; i++) { g.strokeStyle = hsl(190, 40, 52, 0.22); g.lineWidth = 1; g.beginPath(); g.moveTo(20 + i * 12, 50); g.quadraticCurveTo(24 + i * 11, 26, 34 + i * 9, 14); g.stroke(); }
    dabs(g, 22, 16, 12, 70, 30, r, 2, 5, () => hsl(120, 36, 26), 0.4, 0.8);
    g.restore();
    for (const [x, a, l] of [[26, -2.0, 15], [40, -1.75, 20], [54, -1.45, 18], [66, -1.15, 13]]) { g.fillStyle = linear(g, x, 20, x + Math.cos(a) * l, 20 + Math.sin(a) * l, [[0, hsl(250, 26, 14)], [1, hsl(332, 50, 50)]]); leaf(g, x, 20 + Math.abs(x - 46) * 0.14, l, 3.2, a, 0); g.fill(); }
    g.fillStyle = hsl(40, 96, 66); g.beginPath(); g.arc(81, 42, 2.1, 0, TAU); g.fill();
  }, { eye: [33, -17] }));
  // ---------- blight wisp ----------
  S.wisp = A.add(110, 110, 55, 55, (g) => {
    const r = RNG(40);
    for (let i = 0; i < 16; i++) { const a = r() * TAU, d = r() * 22, rr = 14 + r() * 20; g.fillStyle = radial(g, 55 + Math.cos(a) * d, 55 + Math.sin(a) * d, 0, rr, [[0, 'rgba(20,10,34,0.62)'], [1, 'rgba(20,10,34,0)']]); g.fillRect(0, 0, 110, 110); }
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + r() * 0.5, l = 30 + r() * 20; g.fillStyle = 'rgba(16,8,30,0.7)'; leaf(g, 55 + Math.cos(a) * 12, 55 + Math.sin(a) * 12, l, 6, a, 0.35); g.fill(); }
    g.fillStyle = radial(g, 55, 55, 0, 20, [[0, 'rgba(8,4,16,0.95)'], [1, 'rgba(8,4,16,0)']]); g.fillRect(30, 30, 50, 50);
  });
  S.eye = A.add(28, 20, 14, 10, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(1, 12); g.quadraticCurveTo(13, -4, 27, 7); g.quadraticCurveTo(14, 20, 1, 12); g.fill(); });
  // ---------- crystal lurker ----------
  S.lurkShell = A.add(120, 96, 60, 90, (g) => {
    const r = RNG(46);
    for (const [x, len, a, hu] of [[38, 40, -0.5, 0], [56, 62, -0.1, 1], [74, 48, 0.36, 0], [88, 30, 0.7, 2]]) shard(g, x, 62, len, len * 0.3 + 4, a, [[192, 74, 56], [208, 72, 58], [246, 56, 62]][hu], r, 0.95);
    stoneBlock(g, organic(60, 72, 48, 20, r, 11, 0.16), r, { dark: [230, 38, 6], mid: [224, 34, 13], lite: [214, 34, 24], rim: [196, 70, 58] });
  });
  S.lurkLeg = A.add(14, 46, 7, 3, (g) => { taper(g, [[7, 2], [10, 20], [5, 44]], 5.5, 1.6, hsl(226, 36, 9)); g.strokeStyle = hsl(196, 60, 50, 0.5); g.lineWidth = 0.8; g.beginPath(); g.moveTo(5, 3); g.lineTo(8, 20); g.lineTo(4, 42); g.stroke(); });
  // ---------- tone crystals + mural ----------
  S.tone = many(3, (i) => A.add(84, 170, 42, 164, (g) => {
    const r = RNG(50 + i);
    shard(g, 28, 150, 70, 20, -0.22, TONE_HUE[i], r, 0.85); shard(g, 58, 150, 56, 18, 0.26, TONE_HUE[i], r, 0.85); shard(g, 42, 152, 132, 34, 0, TONE_HUE[i], r, 1.05);
    stoneBlock(g, [[8, 166], [14, 148], [70, 148], [76, 166]], r); g.strokeStyle = PC(STONE.dark, 0.7); g.lineWidth = 1; g.beginPath(); g.moveTo(11, 157); g.lineTo(73, 157); g.stroke();
  }));
  S.mural = A.add(300, 170, 150, 85, (g) => {
    const r = RNG(56), order = (level.ents.find((e) => e.type === 'mural') || { order: [0, 1, 2] }).order;
    stoneBlock(g, [[10, 26], [40, 8], [260, 8], [290, 26], [290, 150], [262, 164], [38, 164], [10, 150]], r);
    g.strokeStyle = PC(STONE.dark, 0.8, -4); g.lineWidth = 2; g.strokeRect(24, 24, 252, 124);
    const pos = [[80, 126], [150, 92], [220, 126]];
    pos.forEach(([x, y], i) => {
      g.save(); g.globalAlpha = 0.9; shard(g, x, y, 54, 18, 0, [TONE_HUE[i][0], TONE_HUE[i][1] * 0.6, TONE_HUE[i][2] * 0.7], r, 0.8); g.restore();
      const n = order.indexOf(i) + 1; for (let k = 0; k < n; k++) { const dx = x + (k - (n - 1) / 2) * 12; g.fillStyle = PC(STONE.dark, 1, -6); poly(g, [[dx, y + 8], [dx + 4.5, y + 14], [dx, y + 20], [dx - 4.5, y + 14]]); g.fill(); }
    });
    g.strokeStyle = PC(STONE.dark, 0.6, -4); g.lineWidth = 1.5; g.beginPath(); g.moveTo(40, 140); g.quadraticCurveTo(150, 152, 260, 140); g.stroke();
  }, { slots: [[-70, 55], [0, 21], [70, 55]] });
  S.pip = A.add(16, 20, 8, 10, (g) => { g.fillStyle = '#fff'; poly(g, [[8, 1], [14, 10], [8, 19], [2, 10]]); g.fill(); });
  S.gateCrystal = A.add(90, 140, 45, 134, (g) => { const r = RNG(60); for (const [x, len, a, h] of [[16, 84, -0.14, 0], [74, 92, 0.12, 1], [30, 118, -0.05, 1], [60, 126, 0.05, 0], [45, 132, 0, 2]]) shard(g, x, 136, len, 26, a, [[192, 74, 56], [208, 72, 58], [246, 56, 62]][h], r, 0.9); });
  S.gateStone = A.add(70, 190, 35, 184, (g) => {
    const r = RNG(62); stoneBlock(g, [[6, 186], [6, 14], [18, 4], [52, 4], [64, 14], [64, 186]], r);
    g.strokeStyle = PC(STONE.dark, 0.8, -4); g.lineWidth = 1.6; g.beginPath(); g.arc(35, 60, 15, 0, TAU); g.stroke();
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; g.beginPath(); g.moveTo(35 + Math.cos(a) * 19, 60 + Math.sin(a) * 19); g.lineTo(35 + Math.cos(a) * 25, 60 + Math.sin(a) * 25); g.stroke(); }
    for (let y = 104; y < 176; y += 22) { g.beginPath(); g.moveTo(16, y); g.lineTo(54, y); g.stroke(); }
  }, { emblem: [0, -124] });
  // ---------- mirrors, seal, beam ----------
  S.pedestal = A.add(64, 90, 32, 86, (g) => { const r = RNG(64); stoneBlock(g, [[10, 88], [14, 74], [24, 70], [26, 16], [20, 8], [44, 8], [38, 16], [40, 70], [50, 74], [54, 88]], r); });
  S.mirror = A.add(84, 26, 42, 13, (g) => {
    g.fillStyle = linear(g, 0, 4, 0, 22, [[0, hsl(40, 50, 72)], [0.5, hsl(36, 50, 40)], [1, hsl(24, 40, 18)]]); g.beginPath(); g.ellipse(42, 13, 40, 9, 0, 0, TAU); g.fill();
    g.fillStyle = linear(g, 6, 0, 78, 0, [[0, hsl(190, 40, 80)], [0.5, hsl(200, 30, 96)], [1, hsl(210, 40, 70)]]); g.beginPath(); g.ellipse(42, 10.5, 36, 5.5, 0, 0, TAU); g.fill();
    g.strokeStyle = hsl(40, 70, 82, 0.8); g.lineWidth = 1; g.beginPath(); g.ellipse(42, 13, 40, 9, 0, Math.PI, TAU); g.stroke();
  });
  S.seal = A.add(100, 100, 50, 50, (g) => {
    const r = RNG(66); stoneBlock(g, organic(50, 50, 46, 46, r, 18, 0.03), r);
    g.strokeStyle = PC(STONE.dark, 0.85, -5); g.lineWidth = 2; g.beginPath(); g.arc(50, 50, 18, 0, TAU); g.stroke(); g.beginPath(); g.arc(50, 50, 38, 0, TAU); g.stroke();
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.beginPath(); g.moveTo(50 + Math.cos(a) * 23, 50 + Math.sin(a) * 23); g.lineTo(50 + Math.cos(a) * (i % 2 ? 30 : 35), 50 + Math.sin(a) * (i % 2 ? 30 : 35)); g.stroke(); }
  });
  S.sun = A.add(100, 100, 50, 50, (g) => {
    g.strokeStyle = '#fff'; g.lineWidth = 2.4; g.lineCap = 'round'; g.beginPath(); g.arc(50, 50, 18, 0, TAU); g.stroke();
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.beginPath(); g.moveTo(50 + Math.cos(a) * 23, 50 + Math.sin(a) * 23); g.lineTo(50 + Math.cos(a) * (i % 2 ? 30 : 35), 50 + Math.sin(a) * (i % 2 ? 30 : 35)); g.stroke(); }
    g.fillStyle = radial(g, 50, 50, 0, 16, [[0, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(30, 30, 40, 40);
  });
  S.beam = A.add(64, 32, 0, 16, (g) => { g.fillStyle = linear(g, 0, 0, 0, 32, [[0, 'rgba(255,255,255,0)'], [0.36, 'rgba(255,255,255,0.22)'], [0.5, 'rgba(255,255,255,1)'], [0.64, 'rgba(255,255,255,0.22)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(0, 0, 64, 32); });
  // ---------- rune stones + glyphs ----------
  S.rune = many(3, (i) => A.add(150, 60, 75, 7, (g) => {
    const r = RNG(70 + i), pts = [[6, 7], [144, 7], [147, 16]];
    for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push([144 - t * 138, 20 + Math.sin(t * Math.PI) * (26 + r() * 12) + (r() - 0.5) * 6]); }
    pts.push([3, 16]); stoneBlock(g, pts, r);
    g.fillStyle = PC(STONE.lite, 0.55, 8); g.fillRect(8, 7, 134, 2.2);
    g.fillStyle = hsl(110, 30, 26, 0.7); for (let k = 0; k < 9; k++) { const x = 10 + r() * 130; g.beginPath(); g.ellipse(x, 8, 4 + r() * 7, 2, 0, 0, TAU); g.fill(); }
  }));
  S.glyph = many(6, (i) => A.add(32, 32, 16, 16, (g) => { g.translate(16, 16); glyph(g, i, 26); }));
  // ---------- the Heart ----------
  S.heartBase = A.add(300, 130, 150, 122, (g) => {
    const r = RNG(80);
    for (let k = 0; k < 9; k++) { const s = k % 2 ? 1 : -1, x1 = 150 + s * (40 + r() * 100); taper(g, wobble(150 + s * 10, 96, x1, 124, r, 7, 0.16), 12 - k * 0.6, 2, hsl(30, 20, 13 + r() * 6)); }
    for (const [a, l] of [[-2.75, 120], [-0.39, 120], [-2.3, 96], [-0.84, 96], [-1.95, 70], [-1.19, 70]]) { g.fillStyle = linear(g, 150, 110, 150 + Math.cos(a) * l, 110 + Math.sin(a) * l, [[0, hsl(150, 30, 12)], [1, hsl(112, 34, 30)]]); leaf(g, 150, 112, l, l * 0.2, a, a < -1.57 ? -0.22 : 0.22); g.fill(); }
  });
  S.heartPetal = A.add(120, 300, 60, 290, (g) => petal(g, 60, 292, 284, 52, [[0, hsl(36, 70, 46)], [0.3, hsl(44, 80, 76)], [0.75, hsl(50, 80, 93)], [1, hsl(340, 70, 86)]], RNG(82), 11));
  // ---------- rune lantern ----------
  S.lantern = A.add(70, 130, 35, 126, (g) => {
    const r = RNG(84); stoneBlock(g, [[14, 128], [18, 114], [28, 110], [29, 60], [41, 60], [42, 110], [52, 114], [56, 128]], r);
    stoneBlock(g, [[16, 60], [22, 52], [48, 52], [54, 60]], r); stoneBlock(g, [[18, 14], [35, 2], [52, 14], [50, 20], [20, 20]], r);
    g.strokeStyle = PC(STONE.mid); g.lineWidth = 2.4; for (const x of [22, 48]) { g.beginPath(); g.moveTo(x, 20); g.lineTo(x, 52); g.stroke(); }
    shard(g, 35, 52, 30, 13, 0, [44, 30, 50], r, 0.7);
  }, { flame: [0, -90] });
  // ---------- the Umbra ----------
  S.umbra = A.add(320, 320, 160, 160, (g) => {
    const r = RNG(90);
    for (let i = 0; i < 44; i++) { const a = r() * TAU, d = Math.pow(r(), 0.7) * 96, rr = 30 + r() * 52; g.fillStyle = radial(g, 160 + Math.cos(a) * d, 160 + Math.sin(a) * d, 0, rr, [[0, 'rgba(14,7,26,0.5)'], [1, 'rgba(14,7,26,0)']]); g.fillRect(0, 0, 320, 320); }
    for (let i = 0; i < 15; i++) { const a = (i / 15) * TAU + r() * 0.3, l = 80 + r() * 60; g.fillStyle = 'rgba(12,6,24,0.66)'; leaf(g, 160 + Math.cos(a) * 46, 160 + Math.sin(a) * 46, l, 13 + r() * 9, a + 0.3, 0.4); g.fill(); }
    g.fillStyle = radial(g, 160, 160, 0, 84, [[0, 'rgba(6,3,14,0.97)'], [0.7, 'rgba(8,4,18,0.8)'], [1, 'rgba(8,4,18,0)']]); g.fillRect(60, 60, 200, 200);
  });
  S.mask = A.add(100, 130, 50, 62, (g) => { // a dead leaf worn as a face
    const r = RNG(92), out = () => { g.beginPath(); g.moveTo(50, 2); g.bezierCurveTo(88, 22, 96, 78, 50, 128); g.bezierCurveTo(4, 78, 12, 22, 50, 2); };
    g.save(); out(); g.clip(); g.fillStyle = linear(g, 20, 0, 80, 130, [[0, hsl(44, 26, 88)], [0.55, hsl(36, 20, 70)], [1, hsl(280, 16, 44)]]); g.fillRect(0, 0, 100, 130);
    g.strokeStyle = 'rgba(70,50,60,0.4)'; g.lineWidth = 1; g.beginPath(); g.moveTo(50, 4); g.lineTo(50, 126); g.stroke();
    for (let i = 0; i < 6; i++) { const y = 26 + i * 15; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(50, y + 10); g.quadraticCurveTo(50 + s * 18, y + 4, 50 + s * 36, y - 6); g.stroke(); } }
    dabs(g, 40, 6, 6, 94, 124, r, 2, 8, () => hsl(30, 20, 40), 0.05, 0.2);
    g.restore();
    g.fillStyle = hsl(270, 40, 6); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(50 + s * 9, 62); g.quadraticCurveTo(50 + s * 22, 40, 50 + s * 35, 46); g.quadraticCurveTo(50 + s * 26, 66, 50 + s * 9, 62); g.fill(); }
    g.strokeStyle = hsl(270, 30, 10, 0.8); g.lineWidth = 1.4; g.beginPath(); g.moveTo(58, 4); g.lineTo(54, 22); g.lineTo(62, 34); g.stroke();
  }, { eyes: [[-21, -8], [21, -8]] });
  S.tendril = A.add(26, 70, 13, 4, (g) => { taper(g, [[13, 2], [15, 24], [11, 46], [13, 68]], 13, 6, hsl(268, 30, 7)); g.strokeStyle = hsl(282, 40, 34, 0.4); g.lineWidth = 1; g.beginPath(); g.moveTo(9, 4); g.quadraticCurveTo(12, 34, 9, 66); g.stroke(); });
  S.spine = A.add(26, 86, 13, 80, (g) => { g.fillStyle = linear(g, 0, 84, 0, 0, [[0, hsl(270, 34, 8)], [0.7, hsl(300, 40, 22)], [1, hsl(336, 60, 56)]]); poly(g, [[13, 0], [20, 60], [16, 84], [10, 84], [6, 60]]); g.fill(); g.strokeStyle = 'rgba(255,200,230,0.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(13, 2); g.lineTo(8, 60); g.stroke(); });
  S.core = A.add(64, 72, 32, 36, (g) => { g.fillStyle = radial(g, 28, 30, 2, 32, [[0, '#fff4f8'], [0.4, hsl(338, 90, 66)], [1, hsl(300, 60, 24)]]); g.beginPath(); g.moveTo(32, 4); g.bezierCurveTo(58, 22, 54, 58, 32, 68); g.bezierCurveTo(10, 58, 6, 22, 32, 4); g.fill(); g.strokeStyle = 'rgba(40,0,40,0.6)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(32, 6); g.lineTo(28, 30); g.lineTo(36, 44); g.lineTo(31, 66); g.stroke(); });
  // ---------- small life ----------
  S.moth = many(2, (f) => A.add(34, 26, 17, 13, (g) => {
    for (const s of [-1, 1]) { const a = -Math.PI / 2 + s * (f ? 1.25 : 0.4); g.fillStyle = linear(g, 17, 14, 17 + Math.cos(a) * 14, 14 + Math.sin(a) * 14, [[0, 'rgba(210,235,255,0.95)'], [1, 'rgba(255,255,255,0.5)']]); leaf(g, 17, 14, 15, 6.5, a, s * 0.2); g.fill(); }
    g.fillStyle = 'rgba(60,70,90,0.9)'; g.beginPath(); g.ellipse(17, 15, 1.6, 5, 0, 0, TAU); g.fill();
  }));
  A.finish(); return S;
}
