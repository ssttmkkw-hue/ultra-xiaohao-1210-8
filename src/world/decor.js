// Living set dressing: plants scattered along terrain surfaces, swaying in wind and reacting to the hero.
import { hash2, fbm, clamp, lerp, TAU } from '../core/util.js';
import { CELL } from './terrain.js';
import { zoneWeights } from './level.js';

export const wind = (x, t) => Math.sin(t * 0.9 + x * 0.0061) * 0.45 + Math.sin(t * 2.1 + x * 0.019) * 0.22 + Math.pow(Math.max(0, Math.sin(t * 0.31 - x * 0.0017)), 5) * 1.3;

const BUCKET = 256;
export class Decor {
  constructor(terrain) { this.t = terrain; this.items = []; this.back = []; this.mid = []; this.front = []; this.n = 0; }
  _push(list, d) { const b = Math.max(0, Math.floor(d.x / BUCKET)); (list[b] || (list[b] = [])).push(d); this.n++; }
  // kind: 0 ground (pivot at base), 1 hanging (pivot at top), 2 rigid
  add(layer, reg, x, y, o = {}) {
    const d = { x, y, reg, sc: o.sc ?? 1, rot: o.rot ?? 0, flip: !!o.flip, kind: o.kind ?? 0, amp: o.amp ?? 0.1, ph: o.ph ?? (x * 0.37) % 6.28, bend: 0, bv: 0,
      tint: o.tint ?? 1, glowLit: 0.3, zone: o.zone ?? 0, segs: o.segs ?? 1, grow: o.grow ?? 1, awaken: o.awaken ?? 0, a: o.a ?? 1 };
    this._push(layer === 0 ? this.back : layer === 1 ? this.mid : this.front, d); return d;
  }
  // scatter rule callback decides what grows where
  scatter(rules, water) {
    const t = this.t, { gw, gh, solid } = t;
    for (let cy = 2; cy < gh - 2; cy++) for (let cx = 2; cx < gw - 2; cx++) {
      const i = cy * gw + cx;
      if (!solid[i]) continue;
      if (solid[i - 1] && solid[i + 1] && solid[i - gw] && solid[i + gw]) continue;
      let x = (cx + 0.5) * CELL, y = (cy + 0.5) * CELL;
      const n = t.normalAt(x, y, 8), d = t.sdfAt(x, y);
      x += n[0] * d; y += n[1] * d;
      const zw = zoneWeights(x, y), zone = zw[0] > 0.5 ? 0 : zw[1] > 0.5 ? 1 : 2;
      let wet = false;
      for (const w of water) if (x > w.x0 && x < w.x1 && y > w.y - 2 && y < w.bottom) wet = true;
      rules(this, { x, y, nx: n[0], ny: n[1], zone, mat: t.mat[i], h: hash2(cx, cy), h2: hash2(cx + 911, cy + 57), h3: hash2(cx + 31, cy + 977), wet, cx, cy });
    }
  }
  update(dt, time, hero, view) {
    const b0 = Math.max(0, Math.floor((view.x - view.hw - 200) / BUCKET)), b1 = Math.floor((view.x + view.hw + 200) / BUCKET);
    const hx = hero.x, hy = hero.y - 18, hv = hero.vx;
    for (const list of [this.back, this.mid, this.front]) for (let b = b0; b <= b1; b++) {
      const arr = list[b]; if (!arr) continue;
      for (let k = 0; k < arr.length; k++) {
        const d = arr[k];
        if (d.kind !== 2) {
          let des = 0; const dx = d.x - hx, dy = (d.kind === 1 ? d.y + d.reg.h * d.sc * 0.6 : d.y - d.reg.h * d.sc * 0.4) - hy;
          const R = 44 + d.reg.w * d.sc * 0.18;
          if (Math.abs(dx) < R && Math.abs(dy) < 52) { const f = 1 - Math.abs(dx) / R; des = (dx >= 0 ? 1 : -1) * f * 0.75 + clamp(hv * 0.0016, -0.6, 0.6) * f; }
          d.bv += ((des - d.bend) * 110 - d.bv * 6.5) * dt; d.bend += d.bv * dt;
        }
        if (d.reg.glows) { const near = Math.abs(d.x - hx) < 190 && Math.abs(d.y - hy) < 170; d.glowLit += ((near ? 1 : 0.28) - d.glowLit) * Math.min(1, dt * (near ? 3.2 : 0.9)); }
      }
    }
  }
  draw(R, list, time, view, awaken = 0) {
    const b = R.batch, b0 = Math.max(0, Math.floor((view.x - view.hw - 200) / BUCKET)), b1 = Math.floor((view.x + view.hw + 200) / BUCKET);
    const top = view.y - view.hh - 320, bot = view.y + view.hh + 320;
    this._aw = awaken;
    for (let bk = b0; bk <= b1; bk++) {
      const arr = list[bk]; if (!arr) continue;
      for (let k = 0; k < arr.length; k++) {
        const d = arr[k]; if (d.y < top || d.y > bot) continue;
        let g = d.grow; if (d.awaken) { g = clamp((awaken - d.awaken * 0.6) * 3, 0, 1); if (g <= 0) continue; g = 1 - (1 - g) * (1 - g); }
        const reg = d.reg, sc = d.sc * g, w = reg.w * sc, h = reg.h * sc, px = reg.px * sc, py = reg.py * sc;
        const sw = d.kind === 2 ? 0 : wind(d.x, time + d.ph * 0.15) * d.amp + d.bend;
        const c = Math.cos(d.rot), s = Math.sin(d.rot), t = d.tint;
        b.setTex(reg.tex);
        const u0 = d.flip ? reg.u1 : reg.u0, u1 = d.flip ? reg.u0 : reg.u1;
        const n = d.segs;
        for (let j = 0; j < n; j++) {
          const ta = j / n, tb = (j + 1) / n;
          const ya = -py + h * ta, yb = -py + h * tb;
          // displacement grows with distance from the pivot; long hanging things lag along their length
          const fa = d.kind === 1 ? Math.pow(ta, 1.4) : 1 - ta, fb = d.kind === 1 ? Math.pow(tb, 1.4) : 1 - tb;
          const swa = n > 1 ? (wind(d.x, time + d.ph * 0.15 - ta * 0.7) * d.amp + d.bend) : sw, swb = n > 1 ? (wind(d.x, time + d.ph * 0.15 - tb * 0.7) * d.amp + d.bend) : sw;
          const oa = swa * fa * h, ob = swb * fb * h;
          const xl = -px, xr = w - px;
          const va = lerp(reg.v0, reg.v1, ta), vb = lerp(reg.v0, reg.v1, tb);
          b.quad(d.x + (xl + oa) * c - ya * s, d.y + (xl + oa) * s + ya * c, d.x + (xr + oa) * c - ya * s, d.y + (xr + oa) * s + ya * c,
            d.x + (xr + ob) * c - yb * s, d.y + (xr + ob) * s + yb * c, d.x + (xl + ob) * c - yb * s, d.y + (xl + ob) * s + yb * c,
            u0, va, u1, vb, t, t, t, d.a, reg.lit ?? 1, 0);
        }
      }
    }
  }
  // additive halos of luminous plants + collect their lights
  drawGlow(R, glowReg, time, view, lights) {
    const b = R.batch, b0 = Math.max(0, Math.floor((view.x - view.hw - 100) / BUCKET)), b1 = Math.floor((view.x + view.hw + 100) / BUCKET);
    let nl = 0;
    for (const list of [this.back, this.mid, this.front]) for (let bk = b0; bk <= b1; bk++) {
      const arr = list[bk]; if (!arr) continue;
      for (let k = 0; k < arr.length; k++) {
        const d = arr[k], gl = d.reg.glows; if (!gl || !gl.length || d.grow <= 0) continue;
        if (d.awaken && (this._aw || 0) - d.awaken * 0.6 < 0.2) continue;
        if (Math.abs(d.y - view.y) > view.hh + 120) continue;
        const col = d.reg.glowCol, lit = d.glowLit, pulse = 0.85 + 0.15 * Math.sin(time * 1.7 + d.ph * 3);
        const sw = (wind(d.x, time + d.ph * 0.15) * d.amp + d.bend);
        const c = Math.cos(d.rot), s = Math.sin(d.rot);
        for (const [gx, gy, gr] of gl) {
          const lx = (d.flip ? -gx : gx) * d.sc + sw * Math.abs(gy) * d.sc, ly = gy * d.sc;
          const X = d.x + lx * c - ly * s, Y = d.y + lx * s + ly * c, rr = gr * d.sc * (0.9 + lit * 0.9);
          const a = (0.22 + 0.78 * lit) * pulse;
          b.rect(glowReg, X - rr, Y - rr, rr * 2, rr * 2, col[0], col[1], col[2], a * 0.9, 0, 1);
        }
        if (lit > 0.34 && nl < 12 && lights) { nl++; lights.push({ x: d.x, y: d.y - 40 * d.sc * (d.kind === 1 ? -1 : 1), r: 120 + 60 * lit, c: col, i: 0.55 * lit * pulse, pen: 22 }); }
      }
    }
  }
}

// ---------------- scatter rules ----------------
export function forestRules(S) {
  return (D, c) => {
    if (c.zone !== 0) return;
    const { x, y, nx, ny, h, h2, h3 } = c, pick = (a) => a[(h3 * a.length) | 0];
    const rot = Math.atan2(nx, -ny), lush = fbm(x * 0.0035, 3.1, 2, 4), flowers = fbm(x * 0.011, 9.7, 2, 8);
    const wood = c.mat === 1;
    if (ny < -0.72) {
      if (c.wet) { if (h < 0.05) D.add(1, pick(S.pebble), x, y + 3, { kind: 2, rot: rot * 0.5, sc: 0.7 + h2 * 0.6, flip: h2 < 0.5 }); return; }
      const r = rot * 0.7;
      if (h < 0.20) D.add(1, pick(S.grass), x, y + 3, { rot: r, sc: 0.75 + h2 * 0.7, flip: h2 < 0.5, amp: 0.12 + h2 * 0.08, tint: 0.82 + h3 * 0.2 });
      else if (h < 0.235) D.add(2, pick(S.grass), x, y + 5, { rot: r, sc: 0.9 + h2 * 0.5, flip: h2 < 0.5, amp: 0.14, tint: 0.7 });
      else if (h < 0.235 + 0.03 * lush) D.add(1, pick(S.tall), x, y + 3, { rot: r, sc: 0.7 + h2 * 0.6, flip: h2 < 0.5, amp: 0.1 });
      else if (h < 0.275 + 0.03 * lush * lush && !wood) D.add(h2 < 0.3 ? 2 : 1, pick(S.fern), x, y + 5, { rot: r, sc: 0.55 + h2 * 0.6, flip: h3 < 0.5, amp: 0.05, tint: h2 < 0.3 ? 0.62 : 0.95 });
      else if (h < 0.312 && h > 0.305) D.add(1, pick(S.broad), x, y + 4, { rot: r, sc: 0.6 + h2 * 0.5, flip: h3 < 0.5, amp: 0.05 });
      else if (h > 0.4 && h < 0.4 + (flowers > 0.6 ? 0.075 : 0.004)) D.add(1, pick(S.bell), x, y + 3, { rot: r * 0.5, sc: 0.75 + h2 * 0.55, flip: h3 < 0.5, amp: 0.09 });
      else if (h > 0.5 && h < 0.512) D.add(1, pick(S.daisy), x, y + 3, { rot: r, sc: 0.8 + h2 * 0.5, amp: 0.1 });
      else if (h > 0.6 && h < (wood ? 0.618 : 0.606)) D.add(1, S.shroom[(h3 * (h2 < 0.2 ? 4 : 3)) | 0], x, y + 3, { kind: 2, rot: r, sc: 0.6 + h2 * 0.6, flip: h3 < 0.5 });
      else if (h > 0.7 && h < 0.71) D.add(1, pick(S.pebble), x, y + 4, { kind: 2, rot: r, sc: 0.7 + h2 * 0.9, flip: h3 < 0.5 });
      else if (h > 0.8 && h < 0.8065) D.add(0, pick(S.bush), x, y + 30, { sc: 0.8 + h2 * 0.7, flip: h3 < 0.5, amp: 0.025, tint: 0.8 });
    } else if (ny > 0.6) {
      if (h < 0.035) D.add(1, pick(S.hangroot), x, y - 4, { kind: 1, sc: 0.6 + h2 * 0.8, flip: h3 < 0.5, amp: 0.05 });
      else if (h < 0.09) D.add(1, pick(S.hangmoss), x, y - 3, { kind: 1, sc: 0.6 + h2 * 0.7, flip: h3 < 0.5, amp: 0.1 });
      else if (h < 0.102) D.add(h2 < 0.5 ? 2 : 1, pick(S.vine), x, y - 4, { kind: 1, sc: 0.6 + h2 * 0.6, flip: h3 < 0.5, amp: 0.1, segs: 5 });
    } else if (Math.abs(nx) > 0.75) {
      if (h < 0.02) D.add(1, pick(S.ivy), x - nx * 6, y, { kind: 2, sc: 0.6 + h2 * 0.6, rot: h3 * TAU });
      else if (h < 0.028) D.add(1, pick(S.fern), x - nx * 4, y, { rot: rot, sc: 0.35 + h2 * 0.3, amp: 0.05, flip: h3 < 0.5 });
      else if (h < 0.034 && ny < 0.2) D.add(1, pick(S.vine), x + nx * 2, y, { kind: 1, sc: 0.5 + h2 * 0.5, amp: 0.08, segs: 5, flip: h3 < 0.5 });
    }
  };
}
