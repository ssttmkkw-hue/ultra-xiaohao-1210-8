// 失落的生命神殿 — ashen colonnades that the ending turns green and gold.
import { RNG, TAU, lerp, fbm, hsl } from '../core/util.js';
import { mk, blur, poly, blobPath, curve, organic, leaf, taper, wobble, dabs, linear, radial, leafClump, PC } from './paint.js';
import { Atlas } from './atlas.js';

const many = (n, f) => { const a = []; for (let i = 0; i < n; i++) a.push(f(i)); return a; };
const ST = { dark: [252, 18, 11], mid: [248, 15, 24], lite: [242, 15, 40], rim: [232, 26, 66] };
const SF = { dark: [250, 20, 15], mid: [246, 18, 25], lite: [240, 18, 36], rim: [232, 24, 54] };       // further away
const GREEN = { dark: [150, 40, 13], mid: [124, 44, 27], lite: [88, 52, 44] };

function column(g, cx, top, bot, w, r, pal, o = {}) {
  const x0 = cx - w / 2, x1 = cx + w / 2;
  g.save(); g.beginPath();
  if (o.broken) { g.moveTo(x0, bot); g.lineTo(x0, top + r() * w * 0.5); for (let k = 1; k < 6; k++) g.lineTo(x0 + w * k / 6, top + (r() - 0.35) * w * 0.8); g.lineTo(x1, top + r() * w * 0.6); g.lineTo(x1, bot); }
  else g.rect(x0, top, w, bot - top);
  g.clip();
  g.fillStyle = linear(g, x0, 0, x1, 0, [[0, PC(pal.mid)], [0.2, PC(pal.lite)], [0.5, PC(pal.mid)], [1, PC(pal.dark)]]); g.fillRect(x0, top - w, w, bot - top + w * 2);
  const nf = o.flutes ?? 7;
  for (let i = 0; i < nf; i++) { const fx = x0 + w * (i + 0.5) / nf; g.strokeStyle = PC(pal.dark, 0.34); g.lineWidth = w * 0.035; g.beginPath(); g.moveTo(fx, top); g.lineTo(fx, bot); g.stroke(); g.strokeStyle = PC(pal.lite, 0.16); g.lineWidth = w * 0.02; g.beginPath(); g.moveTo(fx + w * 0.04, top); g.lineTo(fx + w * 0.04, bot); g.stroke(); }
  for (let y = top + 60 + r() * 160; y < bot; y += 150 + r() * 130) { g.strokeStyle = PC(pal.dark, 0.6); g.lineWidth = 2.2; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y + (r() - 0.5) * 3); g.stroke(); g.strokeStyle = PC(pal.lite, 0.24); g.lineWidth = 1.4; g.beginPath(); g.moveTo(x0, y + 3); g.lineTo(x1, y + 3); g.stroke(); }
  dabs(g, Math.round((bot - top) * w / 800), x0, top, x1, bot, r, 4, 28, (x, y, rr) => PC(rr() < 0.55 ? pal.dark : pal.lite, 1, (rr() - 0.5) * 6), 0.04, 0.15, 1.6);
  for (let i = 0; i < 4; i++) { g.strokeStyle = PC(pal.dark, 0.6, -4); g.lineWidth = 1 + r() * 1.4; const y = lerp(top, bot, r()); curve(g, wobble(lerp(x0, x1, r()), y, lerp(x0, x1, r()), y + 60 + r() * 160, r, 6, 0.2)); g.stroke(); }
  for (let i = 0; i < 3; i++) { g.fillStyle = PC(pal.dark, 0.55, -3); blobPath(g, organic(r() < 0.5 ? x0 : x1, lerp(top, bot, r()), w * (0.08 + r() * 0.12), w * (0.12 + r() * 0.2), r, 6, 0.3)); g.fill(); }
  g.fillStyle = linear(g, 0, top, 0, top + 220, [[0, PC(pal.dark, 0.75)], [1, PC(pal.dark, 0)]]); g.fillRect(x0, top, w, 220);
  g.restore();
  g.strokeStyle = PC(pal.rim, 0.34); g.lineWidth = Math.max(1.5, w * 0.018); g.beginPath(); g.moveTo(x0 + w * 0.012, top + (o.broken ? w * 0.5 : 0)); g.lineTo(x0 + w * 0.012, bot); g.stroke();
  if (!o.broken && o.capital !== false) {
    const cw = w * 1.55, ch = w * 0.5;
    g.fillStyle = linear(g, cx - cw / 2, 0, cx + cw / 2, 0, [[0, PC(pal.lite)], [0.5, PC(pal.mid)], [1, PC(pal.dark)]]);
    poly(g, [[x0 - w * 0.04, top + ch], [cx - cw / 2, top + ch * 0.3], [cx - cw / 2, top - ch * 0.12], [cx + cw / 2, top - ch * 0.12], [cx + cw / 2, top + ch * 0.3], [x1 + w * 0.04, top + ch]]); g.fill();
    g.strokeStyle = PC(pal.dark, 0.6); g.lineWidth = 1.6; g.beginPath(); g.moveTo(cx - cw / 2, top + ch * 0.3); g.lineTo(cx + cw / 2, top + ch * 0.3); g.stroke();
    for (const s of [-1, 1]) for (const [k, l] of [[0.95, 0.6], [0.45, 0.5]]) { g.fillStyle = PC(pal.lite, 0.9, k * 4); leaf(g, cx + s * w * 0.1, top + ch * 1.02, w * l, w * 0.15, -Math.PI / 2 + s * k * 1.25, s * 0.3); g.fill(); g.strokeStyle = PC(pal.dark, 0.5); g.lineWidth = 1; g.stroke(); }
  }
  if (o.base !== false) { g.fillStyle = linear(g, x0, 0, x1, 0, [[0, PC(pal.lite)], [0.5, PC(pal.mid)], [1, PC(pal.dark)]]); g.fillRect(cx - w * 0.64, bot - w * 0.26, w * 1.28, w * 0.26); g.fillRect(cx - w * 0.78, bot - w * 0.1, w * 1.56, w * 0.12); g.strokeStyle = PC(pal.dark, 0.6); g.lineWidth = 1.5; g.strokeRect(cx - w * 0.64, bot - w * 0.26, w * 1.28, w * 0.16); }
}
// what the awakening grows over a column
function growth(g, cx, top, bot, w, r, sz = 1) {
  for (let k = 0; k < 3; k++) {
    const pts = [], ph = r() * 6, turns = 2 + r() * 2.5, y0 = bot - r() * 60, y1 = top + r() * (bot - top) * 0.3;
    for (let i = 0; i <= 44; i++) { const t = i / 44; pts.push([cx + Math.sin(ph + t * turns * TAU) * w * 0.54, lerp(y0, y1, t)]); }
    taper(g, pts, 5 * sz, 2 * sz, PC(GREEN.dark, 1, 2));
    for (let i = 1; i < pts.length; i++) {
      if (r() < 0.12) continue; const s = r() < 0.5 ? -1 : 1, ll = (10 + r() * 14) * sz;
      g.fillStyle = PC(r() < 0.35 ? GREEN.lite : GREEN.mid, 1, (r() - 0.5) * 10); leaf(g, pts[i][0], pts[i][1], ll, ll * 0.42, -Math.PI / 2 + s * (0.5 + r() * 1.3), s * 0.2); g.fill();
      if (r() < 0.13) { const fx = pts[i][0] + (r() - 0.5) * 14, fy = pts[i][1] + (r() - 0.5) * 14, fs = (3 + r() * 3) * sz, hue = r() < 0.5 ? 46 : 300; for (let p = 0; p < 5; p++) { g.fillStyle = hsl(hue, 70, 86); leaf(g, fx, fy, fs * 1.6, fs * 0.7, p * TAU / 5, 0); g.fill(); } g.fillStyle = hsl(44, 90, 60); g.beginPath(); g.arc(fx, fy, fs * 0.5, 0, TAU); g.fill(); }
    }
  }
  for (let k = 0; k < 6; k++) leafClump(g, cx + (r() - 0.5) * w * 1.2, lerp(top, bot, r()), (20 + r() * 26) * sz, r, GREEN, 0.7, -2.3, sz * 0.9);
}
function statue(g, cx, base, s, r, pal, broken) {
  const sil = () => {
    g.beginPath(); g.moveTo(cx - 150 * s, base - 70 * s);
    g.bezierCurveTo(cx - 140 * s, base - 300 * s, cx - 128 * s, base - 480 * s, cx - 104 * s, base - 574 * s);
    g.bezierCurveTo(cx - 96 * s, base - 620 * s, cx - 78 * s, base - 720 * s, cx - 6 * s, base - 740 * s);
    g.bezierCurveTo(cx + 62 * s, base - 730 * s, cx + 88 * s, base - 640 * s, cx + 100 * s, base - 574 * s);
    g.bezierCurveTo(cx + 126 * s, base - 480 * s, cx + 140 * s, base - 300 * s, cx + 152 * s, base - 70 * s); g.closePath();
  };
  g.fillStyle = linear(g, cx - 180 * s, 0, cx + 180 * s, 0, [[0, PC(pal.lite)], [0.5, PC(pal.mid)], [1, PC(pal.dark)]]);
  g.fillRect(cx - 185 * s, base - 76 * s, 370 * s, 76 * s); g.fillRect(cx - 205 * s, base - 30 * s, 410 * s, 30 * s);
  g.save(); sil(); g.clip();
  g.fillStyle = linear(g, cx - 150 * s, 0, cx + 150 * s, 0, [[0, PC(pal.lite, 1, 3)], [0.42, PC(pal.mid)], [1, PC(pal.dark)]]); g.fillRect(cx - 200 * s, base - 760 * s, 400 * s, 760 * s);
  for (let i = 0; i < 11; i++) { const u = (i / 10 - 0.5) * 2; g.strokeStyle = PC(pal.dark, 0.34); g.lineWidth = (3 + r() * 5) * s; g.beginPath(); g.moveTo(cx + u * 60 * s, base - 420 * s + r() * 60 * s); g.quadraticCurveTo(cx + u * 100 * s, base - 240 * s, cx + u * 140 * s, base - 70 * s); g.stroke(); }
  g.fillStyle = PC(pal.dark, 0.92, -4); g.beginPath(); g.ellipse(cx - 4 * s, base - 648 * s, 40 * s, 54 * s, 0.06, 0, TAU); g.fill();   // the hood holds only shadow
  for (const sd of [-1, 1]) { g.strokeStyle = PC(pal.mid, 1, 4); g.lineWidth = 36 * s; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx + sd * 96 * s, base - 540 * s); g.quadraticCurveTo(cx + sd * 110 * s, base - 420 * s, cx + sd * 30 * s, base - 404 * s); g.stroke(); g.strokeStyle = PC(pal.dark, 0.5); g.lineWidth = 2 * s; g.beginPath(); g.moveTo(cx + sd * 110 * s, base - 500 * s); g.quadraticCurveTo(cx + sd * 122 * s, base - 396 * s, cx + sd * 36 * s, base - 384 * s); g.stroke(); }
  g.fillStyle = radial(g, cx - 10 * s, base - 440 * s, 2, 44 * s, [[0, PC(pal.lite, 1, 12)], [1, PC(pal.mid)]]); g.beginPath(); g.moveTo(cx, base - 476 * s); g.bezierCurveTo(cx + 40 * s, base - 446 * s, cx + 34 * s, base - 396 * s, cx, base - 384 * s); g.bezierCurveTo(cx - 34 * s, base - 396 * s, cx - 40 * s, base - 446 * s, cx, base - 476 * s); g.fill();
  dabs(g, 260, cx - 160 * s, base - 740 * s, cx + 160 * s, base, r, 4 * s, 26 * s, (x, y, rr) => PC(rr() < 0.55 ? pal.dark : pal.lite, 1, (rr() - 0.5) * 6), 0.04, 0.14, 1.5);
  for (let i = 0; i < 7; i++) { g.strokeStyle = PC(pal.dark, 0.6, -4); g.lineWidth = (1 + r() * 1.6) * s; const x = cx + (r() - 0.5) * 220 * s, y = base - 100 * s - r() * 560 * s; curve(g, wobble(x, y, x + (r() - 0.5) * 80 * s, y + (60 + r() * 150) * s, r, 6, 0.22)); g.stroke(); }
  g.restore();
  if (broken) { g.globalCompositeOperation = 'destination-out'; blobPath(g, organic(cx + 108 * s, base - 590 * s, 60 * s, 74 * s, r, 9, 0.3)); g.fill(); g.globalCompositeOperation = 'source-over'; }
  g.save(); sil(); g.clip(); g.strokeStyle = PC(pal.rim, 0.42); g.lineWidth = 7 * s; g.translate(3 * s, 2 * s); sil(); g.stroke(); g.restore();
}
function floorBand(w, h, res, pal, seed) {
  const [c, g] = mk(w, h, res), r = RNG(seed);
  g.fillStyle = linear(g, 0, 0, 0, h, [[0, PC(pal.mid)], [0.12, PC(pal.dark, 1, 3)], [1, PC(pal.dark, 1, -5)]]); g.beginPath(); g.moveTo(0, h);
  for (let x = 0; x <= w; x += 20) g.lineTo(x, 12 + (fbm(x * 0.01, seed, 2, 3) - 0.5) * 8); g.lineTo(w, h); g.fill();
  g.fillStyle = PC(pal.lite, 0.5); for (let x = 0; x < w; x += 20) g.fillRect(x, 11 + (fbm(x * 0.01, seed, 2, 3) - 0.5) * 8, 21, 2.5);
  for (let x = r() * 120; x < w; x += 90 + r() * 120) { g.strokeStyle = PC(pal.dark, 0.6, -5); g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, 14); g.lineTo(x + (r() - 0.5) * 12, 60); g.stroke(); }
  for (let i = 0; i < w / 70; i++) { const x = r() * w, s = 5 + r() * 14; g.fillStyle = PC(pal.mid, 1, (r() - 0.5) * 8); blobPath(g, organic(x, 12 - s * 0.3, s, s * 0.6, r, 6, 0.3)); g.fill(); }
  return c;
}

export function templeSprites(R, q) {
  const A = new Atlas(R, 1.5 * q.art, 1024), S = {};
  S.dry = many(5, (i) => A.add(64, 52, 32, 49, (g) => { const r = RNG(1100 + i); for (let k = 0; k < 9 + i; k++) { const x = 32 + (r() - 0.5) * 34, h = 14 + r() * 30, tx = x + (r() - 0.5) * 26; g.strokeStyle = hsl(250 + r() * 30, 12, 26 + r() * 22); g.lineWidth = 0.9 + r() * 0.8; g.beginPath(); g.moveTo(x, 50); g.quadraticCurveTo(x + (tx - x) * 0.3, 50 - h * 0.7, tx, 50 - h); g.stroke(); } }));
  S.deadvine = many(3, (i) => A.add(60, 240, 30, 3, (g) => { const r = RNG(1120 + i); for (let k = 0; k < 2 + i; k++) { const pts = []; let px = 14 + r() * 32, py = 0, a = Math.PI / 2; const len = 90 + r() * 140; for (let s = 0; s <= 12; s++) { pts.push([px, py]); a += (r() - 0.5) * 0.5; a = lerp(a, Math.PI / 2, 0.3); px += Math.cos(a) * len / 12; py += Math.sin(a) * len / 12; } taper(g, pts, 2.6, 0.6, hsl(262, 14, 16 + r() * 8)); for (let s = 2; s < 12; s += 2) if (r() < 0.5) { g.strokeStyle = hsl(262, 12, 20); g.lineWidth = 0.7; g.beginPath(); g.moveTo(pts[s][0], pts[s][1]); g.lineTo(pts[s][0] + (r() - 0.5) * 14, pts[s][1] + 5 + r() * 8); g.stroke(); } } }));
  S.rubble = many(5, (i) => A.add(90, 56, 45, 50, (g) => {
    const r = RNG(1140 + i);
    for (let k = 0; k < 2 + (i % 3); k++) { const x = 20 + r() * 50, s = 9 + r() * 14, pts = organic(x, 50 - s * 0.6, s, s * 0.66, r, 6, 0.3); g.save(); blobPath(g, pts); g.clip(); g.fillStyle = linear(g, x - s, 50 - s * 1.4, x + s, 52, [[0, PC(ST.lite)], [0.5, PC(ST.mid)], [1, PC(ST.dark)]]); g.fillRect(x - s * 1.5, 0, s * 3, 56); g.strokeStyle = PC(ST.rim, 0.5); g.lineWidth = 2; blobPath(g, pts.map((p) => [p[0] + 1, p[1] + 1.5])); g.stroke(); g.restore(); }
  }));
  S.urn = many(2, (i) => A.add(60, 74, 30, 70, (g) => {
    const r = RNG(1160 + i); g.save(); g.beginPath(); g.moveTo(18, 72); g.bezierCurveTo(2, 50, 6, 26, 22, 18); g.lineTo(20, 8); g.lineTo(40, 8); g.lineTo(38, 18); g.bezierCurveTo(54, 26, 58, 50, 42, 72); g.closePath(); g.clip();
    g.fillStyle = linear(g, 6, 0, 54, 0, [[0, PC(ST.lite)], [0.45, PC(ST.mid)], [1, PC(ST.dark)]]); g.fillRect(0, 0, 60, 74);
    g.strokeStyle = PC(ST.dark, 0.7); g.lineWidth = 1.4; for (const y of [30, 36, 58]) { g.beginPath(); g.moveTo(4, y); g.quadraticCurveTo(30, y + 5, 56, y); g.stroke(); } dabs(g, 20, 4, 8, 56, 72, r, 2, 7, () => PC(ST.dark), 0.1, 0.3); g.restore();
    if (i) { g.globalCompositeOperation = 'destination-out'; poly(g, [[30, 0], [62, 0], [62, 40], [44, 30], [36, 14]]); g.fill(); g.globalCompositeOperation = 'source-over'; }
  }));
  A.finish(); return S;
}

// dormant: dust, dry stalks, rubble. With the awakening (d.awaken) the forest's own plants grow over the stone.
export function templeRules(S, F) {
  return (D, c) => {
    if (c.zone !== 2) return;
    const { x, y, nx, ny, h, h2, h3 } = c, pick = (a) => a[(h3 * a.length) | 0], rot = Math.atan2(nx, -ny), aw = 0.12 + h2 * 0.88;
    if (ny < -0.72) {
      const r = rot * 0.7;
      if (h < 0.07) D.add(1, pick(S.dry), x, y + 3, { rot: r, sc: 0.7 + h2 * 0.7, flip: h3 < 0.5, amp: 0.08 });
      else if (h < 0.085) D.add(1, pick(S.rubble), x, y + 5, { kind: 2, rot: r, sc: 0.6 + h2 * 0.8, flip: h3 < 0.5 });
      else if (h < 0.088) D.add(1, pick(S.urn), x, y + 4, { kind: 2, rot: r + (h2 - 0.5) * 0.3, sc: 0.7 + h2 * 0.5, flip: h3 < 0.5 });
      else if (h > 0.2 && h < 0.4) D.add(1, pick(F.grass), x, y + 3, { rot: r, sc: 0.7 + h2 * 0.6, flip: h3 < 0.5, amp: 0.13, awaken: aw });
      else if (h > 0.4 && h < 0.43) D.add(1, pick(F.tall), x, y + 3, { rot: r, sc: 0.7 + h2 * 0.5, flip: h3 < 0.5, amp: 0.1, awaken: aw });
      else if (h > 0.5 && h < 0.545) D.add(1, pick(F.bell), x, y + 3, { rot: r * 0.5, sc: 0.75 + h2 * 0.5, flip: h3 < 0.5, amp: 0.09, awaken: aw });
      else if (h > 0.6 && h < 0.625) D.add(h2 < 0.3 ? 2 : 1, pick(F.fern), x, y + 5, { rot: r, sc: 0.5 + h2 * 0.5, flip: h3 < 0.5, amp: 0.05, awaken: aw });
      else if (h > 0.7 && h < 0.74) D.add(1, pick(F.daisy), x, y + 3, { rot: r, sc: 0.8 + h2 * 0.6, amp: 0.1, awaken: aw });
    } else if (ny > 0.6) {
      if (h < 0.03) D.add(1, pick(S.deadvine), x, y - 3, { kind: 1, sc: 0.6 + h2 * 0.7, flip: h3 < 0.5, amp: 0.05, segs: 4 });
      else if (h > 0.1 && h < 0.135) D.add(h2 < 0.5 ? 2 : 1, pick(F.vine), x, y - 4, { kind: 1, sc: 0.6 + h2 * 0.6, flip: h3 < 0.5, amp: 0.1, segs: 5, awaken: aw });
      else if (h > 0.2 && h < 0.26) D.add(1, pick(F.hangmoss), x, y - 3, { kind: 1, sc: 0.6 + h2 * 0.7, flip: h3 < 0.5, amp: 0.1, awaken: aw });
    } else if (Math.abs(nx) > 0.75) {
      if (h < 0.03) D.add(1, pick(F.ivy), x - nx * 6, y, { kind: 2, sc: 0.6 + h2 * 0.7, rot: h3 * TAU, awaken: aw });
      else if (h < 0.04) D.add(1, pick(F.fern), x - nx * 4, y, { rot, sc: 0.35 + h2 * 0.3, amp: 0.05, flip: h3 < 0.5, awaken: aw });
    }
  };
}

export function* templeArt(bd, q) {
  const A = q.art, AX = 13320, AY = 1475;
  bd.layer('t0', 2, 0.07, 0.5); bd.layer('t1', 2, 0.18, 0.4); bd.layer('t2', 2, 0.36, 0.24, { lit: 0.3 }); bd.layer('t3', 2, 0.62, 0.08, { lit: 0.7 }); bd.layer('tf', 2, 1.35, 0);
  // ---- t0: the far wall, pierced by tall windows; the sky does the rest
  { const W = 2400, H = 1900; let [c, g] = mk(W, H, 0.3 * A); const r = RNG(2001);
    g.fillStyle = linear(g, 0, 0, 0, H, [[0, PC(SF.dark, 1, -4)], [0.5, PC(SF.mid, 1, -4)], [1, PC(SF.dark, 1, -5)]]); g.fillRect(0, 0, W, H);
    dabs(g, 500, 0, 0, W, H, r, 20, 90, (x, y, rr) => PC(rr() < 0.5 ? SF.dark : SF.mid, 1, (rr() - 0.5) * 6), 0.04, 0.12, 2);
    for (let i = 0; i < 9; i++) { const x = 130 + i * 268 + (r() - 0.5) * 20, ww = 70 + (i % 3) * 14, y0 = 430 + (i % 2) * 60, y1 = 1180; g.fillStyle = PC(SF.lite, 0.24); g.beginPath(); g.moveTo(x - ww - 26, y1 + 30); g.lineTo(x - ww - 26, y0); g.arc(x, y0, ww + 26, Math.PI, 0); g.lineTo(x + ww + 26, y1 + 30); g.fill();
      g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(x - ww, y1); g.lineTo(x - ww, y0); g.arc(x, y0, ww, Math.PI, 0); g.lineTo(x + ww, y1); g.fill(); g.globalCompositeOperation = 'source-over';
      g.fillStyle = PC(SF.dark); g.fillRect(x - 5, y0 - ww, 10, y1 - y0 + ww); for (let y = y0 + 90; y < y1; y += 170) g.fillRect(x - ww, y, ww * 2, 9);
      if (i % 4 === 2) { g.globalCompositeOperation = 'destination-out'; blobPath(g, organic(x + ww, y0 - 30, 90, 120, r, 8, 0.35)); g.fill(); g.globalCompositeOperation = 'source-over'; } }
    c = blur(c, 2.4); bd.add('t0', c, AX, AY, -W / 2, -840);
    const [gc, gg] = mk(W, H, 0.08); for (let i = 0; i < 9; i++) { const x = 130 + i * 268; gg.fillStyle = radial(gg, x, 800, 0, 420, [[0, 'rgba(255,214,140,0.5)'], [1, 'rgba(255,200,120,0)']]); gg.fillRect(x - 420, 380, 840, 840); }
    bd.add('t0', gc, AX, AY, -W / 2, -840, { add: 1, awaken: 1, alpha: 0.45 }); }
  yield;
  // ---- t1: a far colonnade carrying arches
  { const cols = many(3, (i) => { let [c, g] = mk(260, 1020, 0.45 * A); column(g, 130, 150, 1010, 96 + i * 10, RNG(2010 + i), SF, { flutes: 6 }); return blur(c, 1.2 * A); });
    const grow = many(3, (i) => { let [c, g] = mk(260, 1020, 0.45 * A); growth(g, 130, 150, 1010, 96 + i * 10, RNG(2020 + i), 1.1); return blur(c, 1.2 * A); });
    let [ar, ag] = mk(300, 330, 0.45 * A); ag.fillStyle = linear(ag, 0, 0, 0, 330, [[0, PC(SF.dark)], [1, PC(SF.mid)]]); ag.fillRect(0, 0, 300, 330); ag.globalCompositeOperation = 'destination-out'; ag.beginPath(); ag.moveTo(40, 330); ag.lineTo(40, 250); ag.bezierCurveTo(40, 80, 260, 80, 260, 250); ag.lineTo(260, 330); ag.fill(); ag.globalCompositeOperation = 'source-over';
    ag.strokeStyle = PC(SF.lite, 0.5); ag.lineWidth = 5; ag.beginPath(); ag.moveTo(40, 330); ag.lineTo(40, 250); ag.bezierCurveTo(40, 80, 260, 80, 260, 250); ag.lineTo(260, 330); ag.stroke(); ar = blur(ar, 1.2 * A);
    const band = blur(floorBand(900, 460, 0.4 * A, SF, 31), 1.2 * A);
    for (let x = -1500; x < 1500; x += 890) bd.add('t1', band, AX, AY, x, 122);
    let k = 0; for (let x = -1350; x <= 1350; x += 300, k++) { bd.add('t1', ar, AX, AY, x, -640); if (k % 5 === 3) continue; bd.add('t1', cols[k % 3], AX, AY, x - 130, -480, { flip: k % 2 === 0 }); bd.add('t1', grow[k % 3], AX, AY, x - 130, -480, { awaken: 1 }); } }
  yield;
  // ---- t2: the guardian under the broken dome, the rose window behind the Heart, nearer columns
  { const r = RNG(2030), band = floorBand(1000, 460, 0.6 * A, ST, 37);
    for (let x = -1900; x < 1900; x += 990) bd.add('t2', band, AX, AY, x, 166);
    const cols = many(3, (i) => { const [c, g] = mk(360, 1180, 0.6 * A); column(g, 180, i === 2 ? 640 : -60, 1170, 150 + i * 14, RNG(2040 + i), ST, { flutes: 7, broken: i === 2, capital: false }); return c; });
    const grow = many(3, (i) => { const [c, g] = mk(360, 1180, 0.6 * A); growth(g, 180, i === 2 ? 660 : 0, 1170, 150 + i * 14, RNG(2050 + i), 1.5); return c; });
    for (const [ox, v] of [[-1640, 0], [-1210, 1], [-900, 2], [-90, 0], [-1420, 2], [1190, 1], [1560, 0]]) { bd.add('t2', cols[v], AX, AY, ox - 180, 172 - 1170, { flip: ox % 3 === 0 }); bd.add('t2', grow[v], AX, AY, ox - 180, 172 - 1170, { awaken: 1 }); }
    yield;
    { const [c, g] = mk(600, 960, 0.7 * A); statue(g, 300, 950, 0.8, r, ST, true); bd.add('t2', c, AX, AY, -479 - 300, 178 - 950);
      const [c2, g2] = mk(600, 960, 0.7 * A), rr = RNG(2060); growth(g2, 300, 420, 950, 170, rr, 1.5); for (let i = 0; i < 5; i++) leafClump(g2, 200 + rr() * 200, 380 + rr() * 120, 34 + rr() * 26, rr, GREEN, 0.8, -2.3, 1.3);
      bd.add('t2', c2, AX, AY, -479 - 300, 178 - 950, { awaken: 1 });
      const [gc, gg] = mk(64, 64, 1); gg.fillStyle = radial(gg, 32, 32, 0, 32, [[0, 'rgba(255,226,150,0.9)'], [1, 'rgba(255,200,120,0)']]); gg.fillRect(0, 0, 64, 64);
      bd.add('t2', gc, AX, AY, -479 - 130, 178 - 950 + 950 - 345 - 130, { add: 1, awaken: 1, w: 260, h: 260, pulse: [1.3, 0.3, 0] }); }
    yield;
    { const W = 1200, H = 1560; const [c, g] = mk(W, H, 0.6 * A), cx = 600, cy = 560, RR = 330;
      g.fillStyle = linear(g, 0, 0, W, 0, [[0, PC(ST.mid, 1, -6)], [0.5, PC(ST.mid, 1, -2)], [1, PC(ST.dark)]]);
      g.beginPath(); g.moveTo(40, H); for (let y = H; y >= 0; y -= 40) g.lineTo(60 + (fbm(y * 0.01, 3, 2, 4) - 0.5) * 120, y); for (let y = 0; y <= H; y += 40) g.lineTo(W - 60 + (fbm(y * 0.01, 9, 2, 4) - 0.5) * 120, y); g.fill();
      g.globalCompositeOperation = 'source-atop';
      for (let y = 30; y < H; y += 66) { g.strokeStyle = PC(ST.dark, 0.5); g.lineWidth = 2; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + (r() - 0.5) * 4); g.stroke(); for (let x = (y / 66 % 2) * 70 + r() * 20; x < W; x += 140) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 66); g.stroke(); } }
      dabs(g, 500, 0, 0, W, H, r, 8, 50, (x, y, rr) => PC(rr() < 0.55 ? ST.dark : ST.lite, 1, (rr() - 0.5) * 6), 0.04, 0.13, 1.5);
      g.fillStyle = radial(g, cx, cy, RR, RR + 170, [[0, PC(ST.lite, 0.5, 6)], [1, PC(ST.lite, 0)]]); g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(cx, cy, RR, 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over';
      // tracery: a seed at the centre, twelve leaves around it
      const tr = PC(ST.mid, 1, 2); g.strokeStyle = tr; g.lineWidth = 26; g.beginPath(); g.arc(cx, cy, RR, 0, TAU); g.stroke(); g.strokeStyle = PC(ST.lite, 0.5); g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, RR + 12, 0, TAU); g.stroke();
      g.strokeStyle = tr; g.lineWidth = 15; g.beginPath(); g.arc(cx, cy, RR * 0.34, 0, TAU); g.stroke(); g.beginPath(); g.arc(cx, cy, RR * 0.7, 0, TAU); g.lineWidth = 9; g.stroke();
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.lineWidth = 11; g.beginPath(); g.moveTo(cx + Math.cos(a) * RR * 0.34, cy + Math.sin(a) * RR * 0.34); g.lineTo(cx + Math.cos(a) * RR, cy + Math.sin(a) * RR); g.stroke(); leaf(g, cx + Math.cos(a + 0.26) * RR * 0.4, cy + Math.sin(a + 0.26) * RR * 0.4, RR * 0.28, RR * 0.085, a + 0.26, 0); g.lineWidth = 7; g.stroke(); }
      g.fillStyle = tr; g.beginPath(); g.moveTo(cx, cy - 44); g.bezierCurveTo(cx + 40, cy - 10, cx + 32, cy + 34, cx, cy + 46); g.bezierCurveTo(cx - 32, cy + 34, cx - 40, cy - 10, cx, cy - 44); g.fill();
      if (true) { g.globalCompositeOperation = 'destination-out'; blobPath(g, organic(cx + RR * 0.86, cy - RR * 0.72, 110, 150, r, 9, 0.35)); g.fill(); g.globalCompositeOperation = 'source-over'; }
      bd.add('t2', c, AX, AY, 486 - cx, -20 - cy);
      const [c2, g2] = mk(W, H, 0.6 * A), rr = RNG(2070); for (let i = 0; i < 26; i++) { const a = rr() * TAU, d = RR + 10 + rr() * 60; leafClump(g2, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 30 + rr() * 34, rr, GREEN, 0.8, -2.3, 1.3); }
      growth(g2, 200, 300, 1500, 120, rr, 1.6); growth(g2, 1000, 200, 1500, 120, rr, 1.6);
      bd.add('t2', c2, AX, AY, 486 - cx, -20 - cy, { awaken: 1 });
      const [gc, gg] = mk(64, 64, 1); gg.fillStyle = radial(gg, 32, 32, 0, 32, [[0, 'rgba(255,226,160,0.34)'], [0.5, 'rgba(255,208,132,0.13)'], [1, 'rgba(255,200,120,0)']]); gg.fillRect(0, 0, 64, 64);
      bd.add('t2', gc, AX, AY, 486 - 700, -20 - 700, { add: 1, awaken: 1, w: 1400, h: 1400, pulse: [0.7, 0.15, 1] }); }
  }
  yield;
  // ---- t3: near columns that frame each hall
  { const cols = many(2, (i) => { const [c, g] = mk(520, 1700, 0.9 * A); column(g, 260, -80, 1690, 230 + i * 30, RNG(2080 + i), ST, { flutes: 8, capital: false }); return c; });
    const grow = many(2, (i) => { const [c, g] = mk(520, 1700, 0.9 * A); growth(g, 260, 0, 1690, 230 + i * 30, RNG(2090 + i), 2.2); return c; });
    let k = 0; for (const ox of [-825 - 620, -825 + 640, 837 - 700, 837 + 690]) { bd.add('t3', cols[k % 2], AX, AY, ox - 260, 440 - 1690, { flip: k > 1 }); bd.add('t3', grow[k % 2], AX, AY, ox - 260, 440 - 1690, { awaken: 1 }); k++; yield; }
    const [c, g] = mk(520, 700, 0.9 * A); column(g, 260, 330, 690, 240, RNG(2099), ST, { flutes: 8, broken: true }); bd.add('t3', c, AX, AY, -825 + 60 - 260, 440 - 690); bd.add('t3', c, AX, AY, 80 - 260, 470 - 690, { flip: true });
  }
  yield;
  // ---- foreground: soft dark masonry and hanging roots at the edges of the frame
  { const r = RNG(2100), dk = { dark: [256, 26, 3], mid: [254, 22, 5.5], lite: [248, 18, 9], rim: [240, 20, 16] };
    for (const [cx, side] of [[-2856, 1], [2862, -1]]) {   // only at the far ends: a foreground column in a doorway would hide the hero
      let [c, g] = mk(460, 1500, 0.35 * A); column(g, 230, -40, 1500, 250, r, dk, { flutes: 5, capital: false, base: false });
      for (let i = 0; i < 6; i++) { const pts = []; let px = 60 + r() * 340, py = 0; for (let s = 0; s <= 10; s++) { pts.push([px, py]); px += (r() - 0.5) * 30; py += 30 + r() * 30; } taper(g, pts, 6, 1.5, PC(dk.dark)); }
      c = blur(c, 5 * A); bd.add('tf', c, AX, AY, cx - 230, -880, { flip: side < 0, alpha: 0.96 });
    }
  }
}
