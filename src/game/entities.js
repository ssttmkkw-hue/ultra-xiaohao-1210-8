// Everything in the world that reacts: mechanisms, creatures, the Umbra, the Heart and the ending.
import { clamp, lerp, TAU, damp, smoothstep, RNG, Spring, easeInOut, dist } from '../core/util.js';
import { thingSprites, TONE_RGB } from '../art/things.js';
import { wind } from '../world/decor.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const sgn = (v) => (v < 0 ? -1 : 1);
const WHITE = [1, 1, 1];
// draw an atlas region about its painted pivot
function spr(b, reg, x, y, sc = 1, ang = 0, c = WHITE, a = 1, lit = 1, add = 0, flip = false, sy = sc) {
  const ox = reg.px / reg.w; b.rot(reg, x, y, reg.w * sc, reg.h * sy, ang, flip ? 1 - ox : ox, reg.py / reg.h, c[0], c[1], c[2], a, lit, add, flip);
}
const glow = (b, S, x, y, r, c, a) => b.rect(S.glow, x - r, y - r, r * 2, r * 2, c[0], c[1], c[2], a, 0, 1);
const segDist = (px, py, ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay, l = vx * vx + vy * vy || 1, t = clamp(((px - ax) * vx + (py - ay) * vy) / l, 0, 1); return Math.hypot(px - ax - vx * t, py - ay - vy * t); };

const ARENA = { x0: 14030, x1: 15380, floor: 1752, top: 1010 };
const GOLD = [1.0, 0.86, 0.55], ROSE = [1.0, 0.45, 0.68], CYAN = [0.45, 0.9, 1.0];

const TYPES = {
  // ------------------------------------------------------------------ birth
  cocoon: {
    init(e, G) { const cy = G.terrain.ceilingAbove(e.x, e.y, 300); e.top = cy ?? e.y - 60; e.open = 0; e.state = 'sleep'; e.st = 0; e.sw = new Spring(0, 26, 1.6); e.always = true; },
    update(e, dt, G, E) {
      const p = G.player; e.st += dt; e.sw.update(0, dt);
      if (e.state === 'sleep') { G.heroHidden = true; p.frozen = true; if (G.skipIntro) { e.state = 'done'; e.open = 1; G.heroHidden = false; p.frozen = false; } }
      else if (e.state === 'stir') {
        if (Math.random() < dt * 5) e.sw.kick(rnd(-0.5, 0.5));
        if (e.st > 2.6) {
          e.state = 'hatch'; e.st = 0; e.open = 1; G.heroHidden = false; p.place(e.x, e.top + 118); G.hero.inited = false; G.flash = 0.22; G.cam.shake(0.3); e.sw.kick(2.4);
          G.rings.push({ x: e.x, y: e.top + 100, t: 0, dur: 0.9, r0: 20, r1: 260, c: GOLD }); G.sparks(e.x, e.top + 100, 46, GOLD, 300, 1.3, 10, 120); G.sfx('burst'); G.sfx('bloom');
        }
      } else if (e.state === 'hatch' && e.st > 1.1) { e.state = 'done'; p.frozen = false; G.say('move'); }
    },
    draw(e, b, pass, G, E) {
      const T = E.T, beat = e.state === 'stir' ? 0.5 + 0.5 * Math.sin(e.st * (4 + e.st * 3)) : 0.5 + 0.5 * Math.sin(G.time * 1.6);
      const ang = e.sw.x * 0.1 + wind(e.x, G.time) * 0.012;
      if (pass === 1) spr(b, e.open ? T.cocoonOpen : T.cocoon, e.x, e.top, 1, ang, WHITE, 1, e.open ? 0.8 : 0.3);
      if (pass === 3 && !e.open) { glow(b, G.S, e.x - ang * 100, e.top + 100, 90 + beat * 40, GOLD, 0.12 + beat * 0.2); glow(b, G.S, e.x - ang * 100, e.top + 100, 26, GOLD, 0.1 + beat * 0.25); }
    },
    light(e, L, G) { if (!e.open) { const beat = e.state === 'stir' ? 0.5 + 0.5 * Math.sin(e.st * (4 + e.st * 3)) : 0.5 + 0.5 * Math.sin(G.time * 1.6); L.push({ x: e.x, y: e.top + 100, r: 250 + beat * 60, c: GOLD, i: 0.75 + beat * 0.5, shadow: true, pen: 30 }); } },
  },
  // ------------------------------------------------------------------ lamp-lily checkpoints
  checkpoint: {
    init(e) { e.active = false; e.o = new Spring(0, 70, 7.5); },
    update(e, dt, G) {
      const p = G.player, near = Math.abs(p.x - e.x) < 46 && Math.abs(p.y - e.y) < 64 && p.onGround && !p.dead;
      if (near && (!e.active || p.hp < p.maxHp)) {
        if (!e.active) { e.active = true; e.o.kick(3); G.sfx('checkpoint'); G.rings.push({ x: e.x, y: e.y - 92, t: 0, dur: 0.8, r0: 10, r1: 150, c: GOLD }); }
        if (p.hp < p.maxHp) G.sparks(p.x, p.y - 20, 12, GOLD, 90, 0.9, 7, -60);
        p.hp = p.maxHp; G.sparks(e.x, e.y - 92, 18, GOLD, 150, 0.9, 8, -40);
      }
      if (near) G.checkpoint = { x: e.x, y: e.y - 1 };
      e.o.update(e.active ? 1 : 0, dt);
    },
    draw(e, b, pass, G, E) {
      const T = E.T, o = clamp(e.o.x, 0, 1.25), sw = wind(e.x, G.time) * 0.035, fx = e.x + sw * 90, fy = e.y - 92;
      if (pass === 1) {
        spr(b, T.cpStem, e.x, e.y, 1, sw, WHITE, 1, 1);
        if (o < 0.5) spr(b, T.cpBud, fx, fy + 6, 1 - o, sw, WHITE, 1, 0.9);
        if (o > 0.02) for (let i = 0; i < 6; i++) spr(b, T.cpPetal, fx, fy + 4, 0.75 * Math.min(1, o + 0.2), sw + (i - 2.5) * 0.5 * o, WHITE, Math.min(1, o * 2), 0.45);
      }
      if (pass === 3) { const k = 0.1 + 0.9 * Math.min(1, o); glow(b, G.S, fx, fy - 14, 34 + 60 * k, GOLD, (0.14 + 0.5 * k) * (0.85 + 0.15 * Math.sin(G.time * 2.3 + e.ph))); }
    },
    light(e, L) { const k = Math.min(1, e.o.x); L.push({ x: e.x, y: e.y - 100, r: 150 + 110 * k, c: GOLD, i: 0.12 + 0.75 * k, pen: 24 }); },
  },
  // ------------------------------------------------------------------ light seeds
  seed: {
    init(e) { e.got = 0; },
    update(e, dt, G) {
      const p = G.player;
      if (!e.got && dist(p.x, p.y - 20, e.x, e.y) < 38 && !p.dead) {
        e.got = 0.001; G.stats.seeds++; p.energy = p.maxEnergy; G.sfx('seed'); G.say('seed');
        G.rings.push({ x: e.x, y: e.y, t: 0, dur: 0.7, r0: 8, r1: 120, c: GOLD }); G.sparks(e.x, e.y, 30, GOLD, 220, 1.1, 9, -30);
      }
      if (e.got) e.got = Math.min(1, e.got + dt * 1.4);
    },
    draw(e, b, pass, G, E) {
      if (e.got >= 1) return; const k = 1 - e.got, y = e.y + Math.sin(G.time * 1.7 + e.ph) * 5 - e.got * 60;
      if (pass === 2) spr(b, E.T.seed, e.x, y, 0.9 * k, Math.sin(G.time * 1.1 + e.ph) * 0.22, WHITE, k, 0.2);
      if (pass === 3) { glow(b, G.S, e.x, y, 46, GOLD, 0.5 * k * (0.8 + 0.2 * Math.sin(G.time * 3 + e.ph))); b.rot(G.S.spark, e.x, y, 60 * k, 60 * k, G.time * 0.6, 0.5, 0.5, 1, 0.92, 0.7, 0.5 * k, 0, 1); }
    },
    light(e, L) { if (!e.got) L.push({ x: e.x, y: e.y, r: 170, c: GOLD, i: 0.7, pen: 24 }); },
  },
  // ------------------------------------------------------------------ bounce cap
  bouncer: {
    init(e) { e.sq = new Spring(0, 240, 9); e.top = e.y - 80; },
    update(e, dt, G) {
      const p = G.player; e.sq.update(0, dt);
      if (!p.dead && p.vy > 30 && Math.abs(p.x - e.x) < 52 && p.y > e.top - 4 && p.y < e.top + 30) {
        p.y = e.top; p.bounce(985); e.sq.kick(-11); G.sfx('bounce'); G.hero.sq.kick(3);
        for (let i = 0; i < 12; i++) G.parts.spawn({ reg: G.S.dot, add: 1, x: e.x + rnd(-44, 44), y: e.top + 6, vx: rnd(-40, 40), vy: -rnd(40, 170), life: rnd(0.6, 1.4), s0: rnd(4, 8), s1: 2, r: 0.5, g: 1, b: 0.9, a: 0.8, drag: 1.5, fin: 0.02, fout: 0.6 });
      }
    },
    draw(e, b, pass, G, E) {
      const T = E.T, s = 0.9, k = e.sq.x * 0.028;
      if (pass === 1) { spr(b, T.bStem, e.x, e.y + 2, s, 0, WHITE, 1, 1, 0, false, s * (1 + k * 0.5)); spr(b, T.bCap, e.x, e.y - 33 * (1 + k * 0.5), s * (1 - k * 0.5), 0, WHITE, 1, 0.9, 0, false, s * (1 + k)); }
      if (pass === 3) glow(b, G.S, e.x, e.y - 60, 70, [0.5, 1, 0.9], 0.16 + Math.abs(e.sq.x) * 0.05);
    },
    light(e, L) { L.push({ x: e.x, y: e.y - 70, r: 150, c: [0.6, 0.9, 1], i: 0.3, pen: 20 }); },
  },
  // ------------------------------------------------------------------ resonance bloom + living bridge
  bloom: {
    init(e) { e.on = false; e.o = new Spring(0, 34, 6); },
    hb: (e) => [e.x - 34, e.y - 96, e.x + 34, e.y],
    hit(e, src, G, E) {
      if (e.on) return;
      if (src.kind !== 'burst') { e.o.kick(1.2); G.sparks(e.x, e.y - 60, 6, [0.7, 0.75, 1], 80, 0.5, 6); G.say('burst'); return; }
      e.on = true; e.o.kick(2); G.sfx('bloom'); G.rings.push({ x: e.x, y: e.y - 60, t: 0, dur: 0.9, r0: 20, r1: 220, c: [0.75, 0.8, 1] }); G.sparks(e.x, e.y - 60, 30, [0.8, 0.85, 1], 200, 1.1, 8, -40);
      for (const o of E.byType.bridge || []) if (o.id === e.id) { o.grow = true; E.glance(o.x, o.y - 40, 0.72, 3.4); }
    },
    update(e, dt, G) { e.o.update(e.on ? 1 : 0, dt); const p = G.player; if (!e.on && Math.abs(p.x - e.x) < 130 && Math.abs(p.y - e.y) < 90) G.say('burst'); },
    draw(e, b, pass, G, E) {
      const T = E.T, o = clamp(e.o.x, -0.1, 1.2), sw = wind(e.x, G.time) * 0.03, cx = e.x + sw * 40, cy = e.y - 34;
      if (pass === 1) { spr(b, T.bloomBase, e.x, e.y + 2, 1, sw * 0.5, WHITE, 1, 1); for (const i of [0, 6, 1, 5, 2, 4, 3]) spr(b, T.bloomPetal, cx, cy, 0.86, sw + (i - 3) * lerp(0.07, 0.44, o), WHITE, 1, lerp(0.8, 0.35, clamp(o, 0, 1))); }
      if (pass === 3) { const pulse = 0.5 + 0.5 * Math.sin(G.time * 2 + e.ph); glow(b, G.S, cx, cy - 40, 50 + 70 * clamp(o, 0, 1), [0.7, 0.75, 1], 0.16 + 0.12 * pulse + 0.4 * clamp(o, 0, 1)); }
    },
    light(e, L) { const o = clamp(e.o.x, 0, 1); L.push({ x: e.x, y: e.y - 70, r: 150 + 120 * o, c: [0.72, 0.78, 1], i: 0.3 + 0.6 * o, pen: 22 }); },
  },
  bridge: {
    init(e, G) { e.len = 0; e.full = e.x1 - e.x0; e.o = { x0: e.x0, x1: e.x0, y: e.y, on: false }; G.terrain.oneways.push(e.o); e.always = true; },
    update(e, dt, G) {
      if (!e.grow || e.len >= e.full) return;
      if (e.len === 0) G.sfx('bridge');
      e.len = Math.min(e.full, e.len + 250 * dt); e.o.on = true; e.o.x1 = e.x0 + e.len;
      if (Math.random() < dt * 40) G.parts.spawn({ reg: G.S.leafp[(Math.random() * 3) | 0], x: e.x0 + e.len, y: e.y, vx: rnd(-40, 80), vy: -rnd(20, 120), life: rnd(0.6, 1.2), s0: rnd(7, 12), s1: 6, ar: 0.6, grav: 380, vr: rnd(-8, 8), rot: rnd(0, 6), fin: 0.02, fout: 0.4 });
      if (Math.random() < dt * 30) G.sparks(e.x0 + e.len, e.y, 1, [0.75, 0.9, 1], 60, 0.7, 6);
    },
    draw(e, b, pass, G, E) {
      if (pass !== 1 || e.len <= 0) return; const reg = E.T.vineSeg, n = Math.ceil(e.len / 70);
      for (let i = 0; i < n; i++) { const x = e.x0 + i * 70, k = clamp((e.len - i * 70) / 70, 0, 1), t = (x - e.x0) / e.full; spr(b, reg, x, e.y + Math.sin(t * Math.PI) * 5 + Math.sin(G.time * 1.3 + i) * 0.8, 1, Math.cos(t * Math.PI) * 0.03, WHITE, k, 1, 0, false, k); }
    },
  },
  // ------------------------------------------------------------------ thorns
  thorns: {
    init(e, G, E) {
      e.pieces = []; const r = RNG((e.x0 * 7) | 0); e.top = 1e9;
      for (let x = e.x0; x <= e.x1; x += 46 + r() * 22) { const gy = G.terrain.groundBelow(x, e.y - 90, 300); if (gy === null) continue; e.top = Math.min(e.top, gy); e.pieces.push({ x, y: gy + 7, reg: E.T.thorn[(r() * 3) | 0], sc: 0.62 + r() * 0.5, flip: r() < 0.5, front: r() < 0.3 }); }
    },
    update(e, dt, G) { const p = G.player; if (p.dead || p.x < e.x0 - 14 || p.x > e.x1 + 14 || p.y < e.top - 60) return; const gy = G.terrain.groundBelow(p.x, p.y - 20, 80); if (gy !== null && gy - p.y < 30) G.hazard(); },
    draw(e, b, pass, G) { if (pass !== 1 && pass !== 2) return; for (const q of e.pieces) if (q.front === (pass === 2)) spr(b, q.reg, q.x, q.y, q.sc, 0, q.front ? [0.7, 0.7, 0.8] : WHITE, 1, 1, 0, q.flip); },
  },
  // ------------------------------------------------------------------ thornback beetle
  beetle: {
    enemy: true,
    init(e) { e.dir = 1; e.hp = 2; e.kx = 0; e.flash = 0; e.walk = 0; e.stun = 0; e.hx = e.x; e.hy = e.y; },
    hb: (e) => [e.x - 36, e.y - 48, e.x + 36, e.y + 2],
    hit(e, src, G, E) { e.hp -= src.kind === 'burst' ? 2 : 1; e.kx = src.dir * 300; e.flash = 0.16; e.stun = 0.4; E.hitFx(e.x, e.y - 22, [1, 0.8, 0.6]); if (e.hp <= 0) E.kill(e, e.x, e.y - 20, 0); },
    update(e, dt, G) {
      const p = G.player, chase = !p.dead && Math.abs(p.x - e.x) < 200 && Math.abs(p.y - e.y) < 70 && p.x > e.x0 - 30 && p.x < e.x1 + 30;
      if (chase && Math.abs(p.x - e.x) > 12) e.dir = p.x > e.x ? 1 : -1;
      let sp = chase ? 96 : 42; e.flash = Math.max(0, e.flash - dt); if (e.stun > 0) { e.stun -= dt; sp = 0; }
      e.x += (e.dir * sp + e.kx) * dt; e.kx = damp(e.kx, 0, 7, dt);
      if (e.x < e.x0) { e.x = e.x0; if (!chase) e.dir = 1; } if (e.x > e.x1) { e.x = e.x1; if (!chase) e.dir = -1; }
      const gy = G.terrain.groundBelow(e.x, e.y - 26, 90); if (gy !== null) e.y = damp(e.y, gy, 22, dt);
      e.walk += sp * dt / 10;
      if (!p.dead && Math.abs(p.x - e.x) < 32 && p.y > e.y - 46 && p.y - 38 < e.y) p.hurt(sgn(p.x - e.x));
    },
    draw(e, b, pass, G, E) {
      const reg = E.T.beetle[(e.walk | 0) % 2], y = e.y + 3 - Math.abs(Math.sin(e.walk * Math.PI)) * 1.6, fl = e.dir < 0;
      if (pass === 1) spr(b, reg, e.x, y, 1, 0, WHITE, 1, 1, 0, fl);
      if (pass === 3) { if (e.flash > 0) spr(b, reg, e.x, y, 1, 0, WHITE, e.flash * 5, 0, 1, fl); glow(b, G.S, e.x + (fl ? -33 : 33), y - 17, 10, [1, 0.8, 0.4], 0.7); }
    },
  },
  // ------------------------------------------------------------------ blight wisp
  wisp: {
    enemy: true,
    init(e) { e.hx = e.x; e.hy = e.y; e.vx = e.vy = 0; e.hp = 1; e.state = 'drift'; e.st = 0; e.cd = 1; e.tr = 0; },
    hb: (e) => [e.x - 28, e.y - 28, e.x + 28, e.y + 28],
    hit(e, src, G, E) { E.hitFx(e.x, e.y, ROSE); E.kill(e, e.x, e.y, 1); },
    update(e, dt, G) {
      const p = G.player, px = p.x, py = p.y - 20, d = dist(px, py, e.x, e.y), chase = !p.dead && d < 310 && dist(px, py, e.hx, e.hy) < 520;
      e.st += dt; e.cd -= dt;
      if (e.state === 'drift') {
        const tx = chase ? px : e.hx + Math.cos(G.time * 0.5 + e.ph) * 70, ty = chase ? py : e.hy + Math.sin(G.time * 0.8 + e.ph) * 34, sp = chase ? 78 : 40, l = Math.hypot(tx - e.x, ty - e.y) || 1;
        e.vx = damp(e.vx, (tx - e.x) / l * sp, 2.4, dt); e.vy = damp(e.vy, (ty - e.y) / l * sp, 2.4, dt);
        if (chase && d < 180 && e.cd <= 0) { e.state = 'wind'; e.st = 0; }
      } else if (e.state === 'wind') {
        e.vx = damp(e.vx, -(px - e.x) / (d || 1) * 30, 5, dt); e.vy = damp(e.vy, -(py - e.y) / (d || 1) * 30, 5, dt);
        if (e.st < 0.4) { e.ax = px; e.ay = py; }
        if (e.st > 0.58) { const l = Math.hypot(e.ax - e.x, e.ay - e.y) || 1; e.vx = (e.ax - e.x) / l * 400; e.vy = (e.ay - e.y) / l * 400; e.state = 'lunge'; e.st = 0; }
      } else if (e.st > 0.4) { e.state = 'drift'; e.cd = 1.9; }
      e.x += e.vx * dt; e.y += e.vy * dt;
      e.tr -= dt; if (e.tr <= 0) { e.tr = 0.05; G.parts.spawn({ reg: G.S.puff[(Math.random() * 3) | 0], x: e.x + rnd(-8, 8), y: e.y + rnd(-8, 8), vx: -e.vx * 0.2, vy: -e.vy * 0.2 - 8, life: rnd(0.5, 0.9), s0: 44, s1: 16, r: 0.07, g: 0.03, b: 0.13, a: 0.5, lit: 0.5, rot: rnd(0, 6), fin: 0.05, fout: 0.8 }); }
      if (!p.dead && d < 30) p.hurt(sgn(p.x - e.x));
    },
    draw(e, b, pass, G, E) {
      const T = E.T, t = G.time, w = e.state === 'wind' ? 1 - 0.25 * Math.min(1, e.st / 0.5) : 1, p = G.player, lx = clamp((p.x - e.x) * 0.03, -7, 7), ly = clamp((p.y - 20 - e.y) * 0.03, -5, 5);
      if (pass === 2) { spr(b, T.wisp, e.x, e.y, 0.95 * w, t * 0.7 + e.ph, WHITE, 0.9, 0.5); spr(b, T.wisp, e.x, e.y, 0.75 * w * (1 + 0.08 * Math.sin(t * 5 + e.ph)), -t * 0.5, WHITE, 0.8, 0.5); }
      if (pass === 3) { const hot = e.state === 'wind' ? Math.min(1, e.st / 0.5) : e.state === 'lunge' ? 1 : 0; spr(b, T.eye, e.x + lx, e.y + ly, 0.8 + hot * 0.3, 0, [1, lerp(0.5, 0.9, hot), lerp(0.72, 0.9, hot)], 1, 0, 1, lx < 0); glow(b, G.S, e.x + lx, e.y + ly, 26 + hot * 26, ROSE, 0.4 + hot * 0.5); }
    },
  },
  // ------------------------------------------------------------------ crystal lurker
  lurker: {
    enemy: true,
    init(e) { e.state = 'sleep'; e.st = 0; e.rise = 0; e.hp = 2; e.vx = e.vy = 0; e.hops = 0; e.flash = 0; e.hx = e.x; e.hy = e.y; e.nap = 0; },
    hb: (e) => [e.x - 44, e.y - 76 - e.rise * 16, e.x + 44, e.y + 2],
    hit(e, src, G, E) {
      e.flash = 0.16;
      if (e.state === 'sleep') { G.sparks(e.x, e.y - 30, 10, CYAN, 160, 0.5, 7); G.sfx('tone', { note: 4 }); e.state = 'wake'; e.st = 0; return; }
      e.hp -= src.kind === 'burst' ? 2 : 1; E.hitFx(e.x, e.y - 40, CYAN); e.vx = src.dir * 160; if (e.hp <= 0) E.kill(e, e.x, e.y - 40, 2);
    },
    update(e, dt, G) {
      const p = G.player, dx = p.x - e.x, dy = p.y - e.y, t = G.terrain; e.st += dt; e.flash = Math.max(0, e.flash - dt); e.nap -= dt;
      const want = e.state === 'sleep' || e.state === 'settle' ? 0 : 1; e.rise = damp(e.rise, want, 9, dt);
      if (e.state === 'sleep') { if (!p.dead && e.nap <= 0 && Math.abs(dx) < 190 && Math.abs(dy) < 120) { e.state = 'wake'; e.st = 0; G.sfx('crack'); G.sparks(e.x, e.y - 20, 8, CYAN, 120, 0.5, 6); } }
      else if (e.state === 'wake') { if (e.st > 0.55) { e.state = 'wait'; e.st = 0.2; } }
      else if (e.state === 'wait') {
        if (e.st > 0.62) {
          if (e.hops >= 5 || Math.abs(dx) > 470 || p.dead) { e.state = 'settle'; e.st = 0; }
          else { e.vx = sgn(dx) * clamp(Math.abs(dx) * 1.5, 110, 250); e.vy = -430; e.state = 'air'; e.hops++; }
        }
      } else if (e.state === 'air') {
        e.vy += 1500 * dt; e.x += e.vx * dt; e.y += e.vy * dt;
        if (t.solidAt(e.x + sgn(e.vx) * 34, e.y - 34)) { e.x -= e.vx * dt; e.vx *= -0.3; }
        if (e.vy < 0 && t.solidAt(e.x, e.y - 84)) e.vy = 0;
        if (e.vy > 0 && t.solidAt(e.x, e.y + 1)) { const gy = t.groundBelow(e.x, e.y - 30, 60); if (gy !== null) e.y = gy; e.state = 'wait'; e.st = 0; G.dust(e.x, e.y, 5, 2, 70, 30, 0.9); G.sfx('land', { mat: 2, v: 500 }); }
      } else if (e.state === 'settle' && e.st > 0.5) { e.state = 'sleep'; e.hops = 0; e.nap = 1.6; }
      if (e.state !== 'sleep' && !p.dead && Math.abs(dx) < 36 && p.y > e.y - 70 && p.y - 38 < e.y) p.hurt(sgn(dx));
    },
    draw(e, b, pass, G, E) {
      const T = E.T, up = e.rise * 16, t = G.time, air = e.state === 'air';
      if (pass === 1) {
        if (e.rise > 0.05) for (let i = 0; i < 4; i++) { const s = i < 2 ? -1 : 1, o = i % 2 ? 36 : 18, a = s * (0.5 + (i % 2) * 0.32) * e.rise + (air ? s * 0.5 : Math.sin(t * 9 + i * 1.7) * 0.06 * e.rise); spr(b, T.lurkLeg, e.x + s * o, e.y - 16 - up, 0.9, -a, WHITE, 1, 1, 0, s < 0, 0.4 + 0.5 * e.rise); }
        spr(b, T.lurkShell, e.x, e.y + 6 - up + (e.state === 'wake' ? Math.sin(e.st * 50) * 1.5 : 0), 1, 0, WHITE, 1, 0.6);
      }
      if (pass === 3) {
        glow(b, G.S, e.x, e.y - 56 - up, 60, CYAN, 0.14 + 0.36 * e.rise); if (e.flash > 0) spr(b, T.lurkShell, e.x, e.y + 6 - up, 1, 0, WHITE, e.flash * 5, 0, 1);
        if (e.rise > 0.3) for (const s of [-1, 1]) glow(b, G.S, e.x + s * 14, e.y - 12 - up, 7, ROSE, 0.9 * e.rise);
      }
    },
    light(e, L) { L.push({ x: e.x, y: e.y - 50, r: 150, c: CYAN, i: 0.25 + 0.4 * e.rise, pen: 20 }); },
  },
  // ------------------------------------------------------------------ tone crystals, mural, gates
  tone: {
    init(e) { e.ring = 0; e.sq = new Spring(0, 300, 5); },
    hb: (e) => [e.x - 26, e.y - 150, e.x + 26, e.y],
    hit(e, src, G, E) {
      if (e.ring > 0.75) return; e.ring = 1; e.sq.kick(src.dir * 5); G.sfx('tone', { note: e.note }); const c = TONE_RGB[e.idx];
      G.rings.push({ x: e.x, y: e.y - 90, t: 0, dur: 0.9, r0: 16, r1: 190, c }); G.sparks(e.x, e.y - 90, 14, c, 150, 0.8, 7); E.onTone(e.idx);
    },
    update(e, dt) { e.ring = Math.max(0, e.ring - dt * 0.9); e.sq.update(0, dt); },
    draw(e, b, pass, G, E) {
      const c = TONE_RGB[e.idx], idle = 0.5 + 0.5 * Math.sin(G.time * 1.3 + e.idx * 2.1), done = E.tones.solved ? 0.5 : 0;
      if (pass === 1) spr(b, E.T.tone[e.idx], e.x, e.y + 4, 1, e.sq.x * 0.012, WHITE, 1, 0.4);
      if (pass === 3) { glow(b, G.S, e.x, e.y - 90, 70 + e.ring * 70, c, 0.16 + 0.1 * idle + e.ring * 0.7 + done * 0.4); if (e.ring > 0) spr(b, E.T.tone[e.idx], e.x, e.y + 4, 1, e.sq.x * 0.012, c, e.ring * 0.6, 0, 1); }
    },
    light(e, L, G, E) { L.push({ x: e.x, y: e.y - 90, r: 180 + e.ring * 130, c: TONE_RGB[e.idx], i: 0.4 + e.ring * 1.0 + (E.tones.solved ? 0.4 : 0), pen: 26 }); },
  },
  mural: {
    init(e, G, E) { E.tones.order = e.order; e.shake = 0; },
    update(e, dt, G, E) { e.shake = Math.max(0, e.shake - dt * 3); if (E.tones.fail) { E.tones.fail = false; e.shake = 1; } },
    draw(e, b, pass, G, E) {
      const T = E.T, sx = Math.sin(G.time * 60) * 3 * e.shake;
      if (pass === 1) spr(b, T.mural, e.x + sx, e.y, 1, 0, WHITE, 1, 1);
      if (pass === 3) T.mural.slots.forEach(([ox, oy], i) => {
        const n = e.order.indexOf(i) + 1, lit = E.tones.seq.length >= n || E.tones.solved, c = TONE_RGB[i];
        for (let k = 0; k < n; k++) spr(b, T.pip, e.x + sx + ox + (k - (n - 1) / 2) * 12, e.y + oy - 12, 0.62, 0, c, lit ? 1 : 0.14 + 0.06 * Math.sin(G.time * 2 + i), 0, 1);
        glow(b, G.S, e.x + sx + ox, e.y + oy - 54, 34, c, lit ? 0.5 : 0.07);
      });
    },
    light(e, L) { L.push({ x: e.x, y: e.y, r: 210, c: [0.7, 0.8, 1], i: 0.35, pen: 10 }); },
  },
  gate: {
    init(e, G) { e.box = { x0: e.x0, y0: e.y0, x1: e.x1, y1: e.y1, on: true }; G.terrain.boxes.push(e.box); e.open = 0; e.opening = false; e.always = true; },
    openUp(e, G, E) {
      if (e.opening) return; e.opening = true; G.sfx(e.kind === 'crystal' ? 'crack' : 'gateOpen'); G.cam.shake(0.35);
      if (e.kind === 'crystal') { e.box.on = false; for (let i = 0; i < 44; i++) G.parts.spawn({ reg: G.S.chip[i % 3], add: 1, x: e.x + rnd(-20, 20), y: lerp(e.y0, e.y1, Math.random()), vx: rnd(-240, 240), vy: rnd(-300, 60), life: rnd(0.6, 1.3), s0: rnd(5, 12), s1: 2, grav: 900, vr: rnd(-12, 12), r: 0.5, g: 0.85, b: 1, a: 0.9, fin: 0.02, fout: 0.5 }); G.flash = 0.1; }
    },
    update(e, dt, G) {
      if (!e.opening || e.open >= 1) return;
      e.open = Math.min(1, e.open + dt / (e.kind === 'crystal' ? 0.5 : 2.4));
      if (e.kind === 'stone') { e.box.y0 = lerp(e.y0, e.y1, e.open); if (e.open >= 1) e.box.on = false; G.cam.shake(dt * 0.9); if (Math.random() < dt * 30) G.dust(e.x + rnd(-24, 24), e.y1, 1, 3, 40, 26, 0.9); }
    },
    draw(e, b, pass, G, E) {
      const T = E.T, h = e.y1 - e.y0;
      if (e.kind === 'crystal') {
        if (pass === 1 && e.open < 1) spr(b, T.gateCrystal, e.x, e.y1 + 6, (h + 14) / 132 * (1 - e.open * 0.3), 0, WHITE, 1 - e.open, 0.45);
        if (pass === 3 && e.open < 1) glow(b, G.S, e.x, (e.y0 + e.y1) / 2, 90, CYAN, 0.2 * (1 - e.open) + (e.opening ? 0.6 * (1 - e.open) : 0));
      } else {
        const reg = T.gateStone, sc = (h + 8) / 180, vis = 1 - e.open; if (vis <= 0.01) return;
        if (pass === 1) { // sinks into the floor: only the part still above ground is drawn
          const w = reg.w * sc, top = e.y1 - (reg.py * sc) * vis, vh = reg.py * sc * vis; b.setTex(reg.tex);
          b.quad(e.x - w / 2, top, e.x + w / 2, top, e.x + w / 2, top + vh, e.x - w / 2, top + vh, reg.u0, reg.v0, reg.u1, lerp(reg.v0, reg.v1, reg.py / reg.h * vis), 1, 1, 1, 1, 1, 0);
        }
        if (pass === 3 && e.lit && 60 * sc < reg.py * sc * vis) spr(b, T.sun, e.x, e.y1 - reg.py * sc * vis + 60 * sc, 0.34, 0, GOLD, e.lit, 0, 1);
      }
    },
  },
  // ------------------------------------------------------------------ light, mirrors and the sun seal
  mirror: {
    init(e, G, E) {
      e.inc = e.idx === 0 ? [0, 1] : [0.7071, -0.7071]; e.lit = 0; e.base = G.terrain.groundBelow(e.x, e.y, 400) ?? e.y + 70;
      for (const o of G.level.oneways) if (e.x > o.x0 && e.x < o.x1 && o.y > e.y && o.y < e.base) e.base = o.y;
      e.ang = TYPES.mirror.target(e); e.sq = new Spring(0, 200, 8); (E.mirrors ||= []).push(e);
    },
    target(e) { const d = e.dirs[e.state], l = Math.hypot(d[0], d[1]), nx = d[0] / l - e.inc[0], ny = d[1] / l - e.inc[1]; return Math.atan2(ny, nx) + Math.PI / 2; },
    hb: (e) => [e.x - 30, e.y - 34, e.x + 30, e.base],
    hit(e, src, G) { e.state = (e.state + 1) % e.dirs.length; e.sq.kick(4); G.sfx('mirror'); G.sparks(e.x, e.y, 8, GOLD, 120, 0.5, 6); },
    update(e, dt) { let t = TYPES.mirror.target(e), d = ((t - e.ang + Math.PI * 3) % TAU) - Math.PI; if (Math.abs(d) > Math.PI / 2) d -= Math.PI * sgn(d); e.ang += d * Math.min(1, dt * 9); e.sq.update(0, dt); e.lit = Math.max(0, e.lit - dt * 4); },
    draw(e, b, pass, G, E) {
      const T = E.T;
      if (pass === 1) { spr(b, T.pedestal, e.x, e.base + 2, 0.8, 0, WHITE, 1, 1, 0, false, (e.base - e.y - 4) / 78); spr(b, T.mirror, e.x, e.y, 0.9 + e.sq.x * 0.01, e.ang, WHITE, 1, 0.7); }
      if (pass === 3) glow(b, G.S, e.x, e.y, 30 + e.lit * 40, GOLD, 0.1 + e.lit * 0.6);
    },
  },
  beamsrc: {
    init(e, G, E) { e.segs = []; e.always = true; E.beam = e; },
    update(e, dt, G, E) {
      const t = G.terrain, segs = e.segs; segs.length = 0; let x = e.x, y = e.y, dx = 0, dy = 1; const seen = new Set(); e.seal = null;
      segs.push([e.x, e.y - 520, e.x, e.y]);
      for (let k = 0; k < 4; k++) {
        let tMax = 1500; for (let s = 16; s < 1500; s += 8) if (t.solidAt(x + dx * s, y + dy * s)) { tMax = s; break; }
        let best = null, isSeal = false;
        const test = (m, rad, seal) => { const vx = m.x - x, vy = m.y - y, tt = vx * dx + vy * dy; if (tt > 12 && tt < tMax && Math.hypot(vx - dx * tt, vy - dy * tt) < rad) { tMax = tt; best = m; isSeal = seal; } };
        for (const m of E.mirrors || []) if (!seen.has(m)) test(m, 14, false);
        for (const s of E.byType.seal || []) test(s, 28, true);
        segs.push([x, y, x + dx * tMax, y + dy * tMax]);
        if (!best) break; if (isSeal) { e.seal = best; break; }
        seen.add(best); best.lit = 1; x = best.x; y = best.y; const d = best.dirs[best.state], l = Math.hypot(d[0], d[1]); dx = d[0] / l; dy = d[1] / l;
      }
      if (Math.random() < dt * 14) { const s = segs[(Math.random() * segs.length) | 0], u = Math.random(); G.parts.spawn({ reg: G.S.dot, add: 1, x: lerp(s[0], s[2], u) + rnd(-8, 8), y: lerp(s[1], s[3], u) + rnd(-8, 8), vx: rnd(-6, 6), vy: rnd(-12, 4), life: rnd(1.5, 3), s0: rnd(2, 5), s1: 2, r: 1, g: 0.92, b: 0.7, a: 0.7, fin: 0.3, fout: 0.5 }); }
    },
    draw(e, b, pass, G, E) {
      if (pass !== 3) return; const reg = E.T.beam, fl = 0.85 + 0.15 * Math.sin(G.time * 9) * Math.sin(G.time * 3.3);
      for (const s of e.segs) { const len = Math.hypot(s[2] - s[0], s[3] - s[1]), a = Math.atan2(s[3] - s[1], s[2] - s[0]); b.rot(reg, s[0], s[1], len, 22, a, 0, 0.5, 1, 0.94, 0.76, 0.75 * fl, 0, 1); b.rot(reg, s[0], s[1], len, 90, a, 0, 0.5, 1, 0.85, 0.55, 0.16 * fl, 0, 1); }
      const l = e.segs[e.segs.length - 1]; glow(b, G.S, l[2], l[3], 46, GOLD, 0.5 * fl);
    },
    light(e, L) { for (let i = 1; i < e.segs.length; i++) { const s = e.segs[i]; L.push({ x: s[2], y: s[3], r: 190, c: GOLD, i: 0.55, pen: 26 }); L.push({ x: (s[0] + s[2]) / 2, y: (s[1] + s[3]) / 2, r: 150, c: GOLD, i: 0.3, pen: 20 }); } },
  },
  seal: {
    init(e, G) { e.k = 0; e.done = false; e.base = G.terrain.groundBelow(e.x, e.y, 300) ?? e.y + 72; },
    update(e, dt, G, E) {
      const on = E.beam && E.beam.seal === e; e.k = clamp(e.k + (on ? dt / 1.0 : -dt * 1.5), 0, 1);
      if (on && !e.done && Math.random() < dt * 30) G.sparks(e.x, e.y, 1, GOLD, 110, 0.6, 6);
      if (e.k >= 1 && !e.done) {
        e.done = true; G.sfx('beamLock'); G.flash = 0.12; G.rings.push({ x: e.x, y: e.y, t: 0, dur: 1, r0: 20, r1: 260, c: GOLD });
        for (const g of E.byType.gate) if (g.id === e.id) { setTimeout(() => TYPES.gate.openUp(g, G, E), 500); E.glance(g.x, g.y - 70, 0.95, 3.6); }
      }
      for (const g of E.byType.gate) if (g.id === e.id) g.lit = e.done ? 1 : e.k;
    },
    draw(e, b, pass, G, E) {
      const T = E.T, k = e.done ? 1 : e.k;
      if (pass === 1) { spr(b, T.pedestal, e.x, e.base + 2, 0.8, 0, WHITE, 1, 1, 0, false, (e.base - e.y - 30) / 78); spr(b, T.seal, e.x, e.y, 0.8, 0, WHITE, 1, 1); }
      if (pass === 3) { spr(b, T.sun, e.x, e.y, 0.8, G.time * 0.1 * k, GOLD, 0.1 + 0.9 * k, 0, 1); if (k > 0) glow(b, G.S, e.x, e.y, 60 + 40 * k, GOLD, 0.5 * k); }
    },
    light(e, L) { const k = e.done ? 1 : e.k; if (k > 0) L.push({ x: e.x, y: e.y, r: 240, c: GOLD, i: 0.9 * k, pen: 26 }); },
  },
  // ------------------------------------------------------------------ rune stones
  runestone: {
    init(e, G, E) { e.n = (E.runeN = (E.runeN || 0) + 1); e.g = 0; },
    update(e, dt, G) { const p = G.player, on = p.onGround && Math.abs(p.x - e.x) < e.w / 2 + 6 && Math.abs(p.y - e.y) < 3; e.g = damp(e.g, on ? 1 : 0, on ? 10 : 2, dt); },
    draw(e, b, pass, G, E) {
      const T = E.T, y = e.y + Math.sin(G.time * 0.8 + e.ph) * 1.3 + e.g * 1.5, aw = G.awaken;
      if (pass === 1) spr(b, T.rune[e.n % 3], e.x, y, e.w / 138, 0, WHITE, 1, 1, 0, e.n % 2 === 0, 1);
      if (pass === 3) { const c = [lerp(0.62, 1, aw), lerp(0.78, 0.86, aw), lerp(1, 0.5, aw)], a = 0.3 + 0.2 * Math.sin(G.time * 1.5 + e.ph) + e.g * 0.5; spr(b, T.glyph[e.n % 6], e.x, y + 22, 0.62, 0, c, a, 0, 1); glow(b, G.S, e.x, y + 22, 26 + e.g * 20, c, a * 0.5); }
    },
    light(e, L, G) { L.push({ x: e.x, y: e.y + 30, r: 110 + e.g * 50, c: [lerp(0.62, 1, G.awaken), 0.8, lerp(1, 0.5, G.awaken)], i: 0.3 + e.g * 0.4, pen: 14 }); },
  },
  // ------------------------------------------------------------------ rune lanterns
  lantern: {
    init(e, G, E) { e.fire = 0; e.sacred = false; e.cool = 0; e.k = 0; e.fy = e.y - 92; (E.lanterns ||= []).push(e); e.always = true; },
    hb: (e) => [e.x - 24, e.y - 128, e.x + 24, e.y],
    hit(e, src, G, E) {
      if (e.sacred || e.fire > 0 || e.cool > 0) { G.sparks(e.x, e.fy, 4, GOLD, 70, 0.4, 5); return; }
      e.fire = E.boss && E.boss.fight ? 7.5 : 4; G.sfx('lantern'); G.rings.push({ x: e.x, y: e.fy, t: 0, dur: 0.7, r0: 14, r1: 320, c: GOLD }); G.sparks(e.x, e.fy, 20, GOLD, 180, 0.8, 8, -60);
    },
    update(e, dt, G) {
      e.cool = Math.max(0, e.cool - dt); if (e.fire > 0) { e.fire -= dt; if (e.fire <= 0) e.cool = 1.5; }
      e.k = damp(e.k, e.sacred || e.fire > 0 ? 1 : 0, 7, dt);
      if (e.k > 0.3 && Math.random() < dt * 9) G.parts.spawn({ reg: G.S.dot, add: 1, x: e.x + rnd(-6, 6), y: e.fy, vx: rnd(-14, 14), vy: -rnd(20, 60), life: rnd(0.7, 1.5), s0: rnd(3, 6), s1: 1, r: 1, g: 0.85, b: 0.5, a: 0.8, fin: 0.05, fout: 0.6 });
    },
    draw(e, b, pass, G, E) {
      if (pass === 1) spr(b, E.T.lantern, e.x, e.y + 3, 1, 0, WHITE, 1, 1);
      if (pass === 3) {
        const fl = 0.85 + 0.15 * Math.sin(G.time * 11 + e.ph) * Math.sin(G.time * 4.7), warn = e.fire > 0 && e.fire < 2 ? 0.6 + 0.4 * Math.sin(G.time * 16) : 1;
        glow(b, G.S, e.x, e.fy, 20 + 70 * e.k, GOLD, (0.08 + 0.75 * e.k) * fl * warn); if (e.k > 0.05) { glow(b, G.S, e.x, e.fy, 12, WHITE, 0.8 * e.k * fl); b.rect(G.S.soft, e.x - 320, e.fy - 320, 640, 640, 1, 0.82, 0.5, 0.1 * e.k * warn, 0, 1); b.rect(G.S.ring, e.x - 300, e.fy - 300, 600, 600, 1, 0.85, 0.55, 0.1 * e.k * warn * (e.sacred ? 0.4 : 1), 0, 1); }
      }
    },
    light(e, L) { L.push({ x: e.x, y: e.fy, r: 120 + 280 * e.k, c: GOLD, i: 0.12 + 1.15 * e.k, shadow: e.k > 0.4, pen: 30 }); },
  },
  bossgate: {
    init(e, G) { e.box = { x0: e.x0, y0: e.y0, x1: e.x1, y1: e.y1, on: false }; G.terrain.boxes.push(e.box); e.k = 0; e.always = true; },
    update(e, dt, G, E) { const on = !!(E.boss && E.boss.fight); if (on && !e.box.on) G.sfx('gateOpen'); e.box.on = on; e.k = damp(e.k, on ? 1 : 0, on ? 5 : 2, dt); },
    draw(e, b, pass, G, E) { if (pass === 2 && e.k > 0.02) { spr(b, E.T.bramble, e.x - 12, e.y1 + 4, 1, 0, WHITE, 1, 1, 0, false, e.k); spr(b, E.T.bramble, e.x + 14, e.y1 + 4, 0.9, 0, [0.8, 0.8, 0.9], 1, 1, 0, true, 0.9 * e.k); } },
  },
  // ------------------------------------------------------------------ the Heart
  heart: {
    init(e, G, E) { e.open = 0; e.rad = 0; e.always = true; E.heart = e; e.beat = 0; },
    hb: (e) => [e.x - 80, e.y - 250, e.x + 80, e.y],
    hit(e, src, G, E) { if (src.kind === 'burst' && E.boss.defeated && !E.ritual) E.beginRitual(); else if (!E.ritual) G.sparks(e.x, e.y - 130, 6, GOLD, 80, 0.5, 6); },
    update(e, dt, G, E) {
      e.beat += dt * (E.boss.defeated ? 1.5 : 0.75); const p = G.player;
      if (E.boss.defeated && !E.ritual && Math.abs(p.x - e.x) < 170 && p.y > e.y - 120) G.say('ritual');
    },
    draw(e, b, pass, G, E) {
      const T = E.T, o = e.open, live = Math.max(o, G.awaken, E.boss.defeated ? 0.35 : 0), c = [lerp(0.33, 0.96, live), lerp(0.32, 0.87, live), lerp(0.46, 0.72, live)];
      const pulse = Math.pow(0.5 + 0.5 * Math.sin(e.beat * 2.6), 6), br = 1 + 0.012 * Math.sin(G.time * 1.2) + pulse * 0.012;
      if (pass === 1) {
        spr(b, T.heartBase, e.x, e.y + 6, 1, 0, c, 1, 0.9);
        for (const i of [0, 8, 1, 7, 2, 6, 3, 5, 4]) { const u = i - 4, a = u * lerp(0.05, 0.36, o) + Math.sin(G.time * 0.7 + i) * 0.012 * (1 + o * 2); spr(b, T.heartPetal, e.x + u * lerp(3, 10, o), e.y - 14, 0.86 * br * (1 - Math.abs(u) * 0.03), a, c, 1, lerp(0.85, 0.3, o)); }
      }
      if (pass === 3) {
        const k = E.boss.defeated ? 0.35 : 0.06, rd = e.rad, a = k + pulse * (0.1 + k) + rd * 0.55;   // rd: the bloom's radiance, which flares then settles
        glow(b, G.S, e.x, e.y - 130, 120 + rd * 190 + pulse * 30, GOLD, Math.min(1, a) * 0.7); if (rd > 0.03) { glow(b, G.S, e.x, e.y - 112, 46 + rd * 44, WHITE, rd * 0.55); b.rot(G.S.spark, e.x, e.y - 112, 440 * rd, 440 * rd, G.time * 0.1, 0.5, 0.5, 1, 0.92, 0.7, 0.34 * rd, 0, 1); }
      }
    },
    light(e, L, G, E) { const o = e.open, k = E.boss.defeated ? 0.5 : 0.12; L.push({ x: e.x, y: e.y - 130, r: 260 + o * 700, c: GOLD, i: k + e.rad * 0.9, shadow: o < 0.5, pen: 40 }); },
  },
  // ------------------------------------------------------------------ small fleeing lives
  moth: {
    init(e) { e.hx = e.x; e.hy = e.y; e.state = 'perch'; e.st = Math.random() * 5; e.a = 1; e.vx = e.vy = 0; },
    update(e, dt, G) {
      const p = G.player; e.st += dt;
      if (e.state === 'perch') { e.a = Math.min(1, e.a + dt); if (dist(p.x, p.y - 20, e.x, e.y) < 100 + Math.abs(p.vx) * 0.12) { e.state = 'fly'; e.st = 0; e.vx = sgn(e.x - p.x) * rnd(50, 120); e.vy = -rnd(70, 130); } }
      else if (e.state === 'fly') {
        e.vx += Math.sin(G.time * 7 + e.ph) * 260 * dt; e.vy += (-46 - e.vy) * 1.5 * dt; e.x += e.vx * dt; e.y += e.vy * dt + Math.sin(G.time * 19 + e.ph) * 0.7;
        if (e.st > 2.2) e.a = Math.max(0, e.a - dt * 1.2); if (e.st > 3.4) { e.state = 'gone'; e.st = 0; }
      } else if (e.st > 5 && dist(p.x, p.y, e.hx, e.hy) > 560) { e.state = 'perch'; e.x = e.hx; e.y = e.hy; e.a = 0; }
    },
    draw(e, b, pass, G, E) {
      if (e.state === 'gone' || e.a <= 0) return; const fly = e.state === 'fly', f = fly ? ((G.time * 15 + e.ph) | 0) % 2 : (Math.sin(G.time * 1.1 + e.ph * 3) > 0.86 ? 1 : 0);
      if (pass === 2) spr(b, E.T.moth[f], e.x, e.y, 0.8, fly ? clamp(e.vx * 0.004, -0.5, 0.5) : 0, e.c, e.a, 0.45);
      if (pass === 3) glow(b, G.S, e.x, e.y, 16, e.c, 0.3 * e.a);
    },
  },
  // ------------------------------------------------------------------ falling water in the gameplay plane
  fall: {
    init(e) { e.always = false; e.y = (e.y0 + e.y1) / 2; },
    update(e, dt, G) {
      const p = G.player, d = Math.hypot(p.x - e.x, p.y - e.y1); G.waterNear = Math.max(G.waterNear || 0, clamp(1 - d / 620, 0, 1) * e.loud);
      if (Math.random() < dt * 26 * e.loud) G.parts.spawn({ reg: G.S.puff[(Math.random() * 3) | 0], x: e.x + rnd(-e.w, e.w), y: e.y1 - rnd(0, 14), vx: rnd(-34, 34), vy: -rnd(10, 46), life: rnd(0.7, 1.5), s0: 16, s1: rnd(50, 90) * e.loud, r: 0.72, g: 0.88, b: 1, a: 0.26, lit: 0.6, rot: rnd(0, 6), fin: 0.15, fout: 0.7 });
      if (Math.random() < dt * 20 * e.loud) G.parts.spawn({ reg: G.S.drop, x: e.x + rnd(-e.w * 0.6, e.w * 0.6), y: e.y1 - 4, vx: rnd(-70, 70), vy: -rnd(60, 190), life: rnd(0.3, 0.7), s0: rnd(4, 8), s1: 3, ar: 1.8, grav: 900, r: 0.8, g: 0.95, b: 1, a: 0.7, lit: 0.6, fin: 0.02, fout: 0.3 });
      if (Math.random() < dt * 5) G.ripple(e.x + rnd(-e.w, e.w), e.y1, rnd(1.5, 3.5));
      if (!p.dead && Math.abs(p.x - e.x) < e.w * 0.5 && p.y > e.y0 && p.y < e.y1 + 10 && Math.random() < dt * 30) G.parts.spawn({ reg: G.S.drop, x: p.x + rnd(-10, 10), y: p.y - 40, vx: rnd(-120, 120), vy: -rnd(40, 140), life: 0.4, s0: 6, s1: 3, ar: 1.8, grav: 900, r: 0.8, g: 0.95, b: 1, a: 0.7, lit: 0.6, fin: 0.02, fout: 0.3 });
    },
    fall(e, b) { const x0 = e.x - e.w / 2, x1 = e.x + e.w / 2; b.quad(x0, e.y0, x1, e.y0, x1 + e.w * 0.12, e.y1, x0 - e.w * 0.12, e.y1, 0, 0, 1, (e.y1 - e.y0) * (60 / e.w), e.c[0], e.c[1], e.c[2], e.a, 1.15, 0); },
    light(e, L) { L.push({ x: e.x, y: e.y1 - 30, r: 190 * e.loud + 60, c: [0.6, 0.85, 1], i: 0.4 * e.loud, pen: 20 }); },
  },
};

// ====================================================================== the Umbra
TYPES.umbra = {
  init(e, G, E) {
    e.always = true; E.boss = e; e.state = 'dormant'; e.st = 0; e.phase = 0; e.hits = 0; e.vis = 0; e.vx = e.vy = 0; e.fight = false; e.defeated = false; e.flash = 0;
    e.spines = []; e.waves = []; e.tend = []; e.lashK = 0; e.tx = e.x; e.ty = e.y; e.home = [e.x, e.y];
    for (let i = 0; i < 8; i++) { const n = []; for (let j = 0; j < 5; j++) n.push({ x: e.x, y: e.y }); e.tend.push({ a: Math.PI * (0.12 + 0.76 * i / 7) + (i % 2 ? 0.1 : -0.1), n, ph: i * 1.9 }); }
  },
  reset(e) { e.state = 'dormant'; e.st = 0; e.vis = 0; e.fight = false; e.spines.length = 0; e.waves.length = 0; e.x = e.home[0]; e.y = e.home[1]; e.vx = e.vy = 0; e.lashK = 0; },
  hb: (e) => (e.state === 'stun' ? [e.x - 50, e.y - 50, e.x + 50, e.y + 60] : null),
  hit(e, src, G, E) {
    if (e.state !== 'stun' || e.flash > 0.12) return;
    e.hits += src.kind === 'burst' ? 2 : 1; e.flash = 0.22; G.sfx('bossHit'); E.hitFx(e.x, e.y + 20, ROSE, 0.07); G.sparks(e.x, e.y + 20, 22, ROSE, 280, 0.9, 10); e.vx += src.dir * 120;
    if (e.hits >= 3) {
      e.hits = 0; e.phase++; const l = e.lantern; if (l) { l.sacred = true; l.fire = 0; G.rings.push({ x: l.x, y: l.fy, t: 0, dur: 1.1, r0: 30, r1: 420, c: GOLD }); }
      G.flash = 0.16; G.cam.shake(0.6);
      if (e.phase >= 3) { e.state = 'dying'; e.st = 0; G.sfx('bossDie'); }
      else { e.state = 'recoil'; e.st = 0; G.sfx('bossRoar'); e.atk = 2.4; e.rain = 2.2; e.surge = 4.5; }
    }
  },
  update(e, dt, G, E) {
    const p = G.player, px = p.x, py = p.y - 20, t = G.terrain; e.st += dt; e.flash = Math.max(0, e.flash - dt);
    const spd = [100, 128, 152][Math.min(2, e.phase)];
    switch (e.state) {
      case 'dormant':
        e.vis = damp(e.vis, 0, 4, dt);
        if (!e.defeated && !p.dead && p.x > 14110 && p.x < ARENA.x1 + 60 && p.y > ARENA.top) { e.state = 'rise'; e.st = 0; e.fight = true; e.x = e.home[0]; e.y = e.home[1] + 90; e.atk = 2.6; e.rain = 4; e.surge = 6; G.say('boss'); }
        break;
      case 'rise':
        e.vis = damp(e.vis, 1, 1.6, dt); e.y = damp(e.y, e.home[1] - 150, 1.3, dt); G.cam.shake(dt * 0.7);
        if (e.st > 0.9 && !e.roared) { e.roared = true; G.sfx('bossRoar'); G.cam.shake(0.5); }
        if (e.st > 2.6) { e.state = 'hunt'; e.st = 0; e.roared = false; }
        break;
      case 'hunt': {
        e.vis = damp(e.vis, 1, 3, dt);
        const tx = clamp(px + Math.sin(G.time * 0.7) * 90, ARENA.x0 + 60, ARENA.x1 - 60), ty = clamp(py - 135 + Math.sin(G.time * 1.1) * 26, ARENA.top + 60, ARENA.floor - 120), l = Math.hypot(tx - e.x, ty - e.y) || 1, s = Math.min(spd, l * 2);
        e.vx = damp(e.vx, (tx - e.x) / l * s, 2.2, dt); e.vy = damp(e.vy, (ty - e.y) / l * s, 2.2, dt);
        e.atk -= dt; e.rain -= dt; e.surge -= dt;
        for (const ln of E.lanterns) if (ln.fire > 0 && !ln.sacred && dist(e.x, e.y, ln.x, ln.fy) < 300) { e.state = 'stun'; e.st = 0; e.lantern = ln; ln.fire = Math.max(ln.fire, 5.2); e.side = sgn(e.x - ln.x) || 1; G.sfx('bossHit'); G.flash = 0.12; G.cam.shake(0.45); G.sparks(e.x, e.y, 40, GOLD, 320, 1.0, 10); G.say('strike'); break; }
        if (e.state !== 'hunt') break;
        if (e.atk <= 0 && dist(px, py, e.x, e.y) < 440 && !p.dead) { e.state = 'windup'; e.st = 0; e.atk = [3.1, 2.6, 2.1][e.phase]; }
        if (e.phase >= 1 && e.rain <= 0 && !p.dead) {
          e.rain = [0, 6.4, 5.4][e.phase]; const n = [0, 5, 7][e.phase];
          for (let i = 0; i < n; i++) { const x = clamp(px + (i - (n - 1) / 2) * 118 + rnd(-24, 24), ARENA.x0 + 30, ARENA.x1 - 30), cy = t.ceilingAbove(x, ARENA.floor - 300, 900) ?? ARENA.top; e.spines.push({ x, y: Math.max(cy + 26, ARENA.top - 60), t: -0.95 - i * 0.07, vy: 0 }); }
          G.sfx('crack');
        }
        if (e.phase >= 2 && e.surge <= 0 && !p.dead) { e.surge = 7; for (const d of [-1, 1]) e.waves.push({ x: clamp(e.x, ARENA.x0 + 40, ARENA.x1 - 40), dir: d, t: -0.6 }); }
        break; }
      case 'windup':
        e.vx = damp(e.vx, 0, 5, dt); e.vy = damp(e.vy, -20, 5, dt);
        if (e.st < 0.46) { e.tx = px; e.ty = py; }
        if (e.st > 0.74) { e.state = 'lash'; e.st = 0; const l = Math.hypot(e.tx - e.x, e.ty - e.y) || 1, len = Math.min(l + 80, 480); e.tx = e.x + (e.tx - e.x) / l * len; e.ty = e.y + (e.ty - e.y) / l * len; G.sfx('attack'); G.sfx('dash'); }
        break;
      case 'lash':
        e.lashK = e.st < 0.1 ? e.st / 0.1 : Math.max(0, 1 - (e.st - 0.16) / 0.3);
        if (e.st < 0.2 && !p.dead && segDist(px, py, e.x, e.y, lerp(e.x, e.tx, e.lashK), lerp(e.y, e.ty, e.lashK)) < 26) p.hurt(sgn(px - e.x));
        if (e.st > 0.46) { e.state = 'hunt'; e.lashK = 0; }
        break;
      case 'stun': {
        e.vis = damp(e.vis, 0.55, 4, dt); const ln = e.lantern, tx = clamp(ln.x + e.side * 78, ARENA.x0 + 50, ARENA.x1 - 50), ty = Math.min(ln.fy + 14, ARENA.floor - 66);
        e.vx = damp(e.vx, (tx - e.x) * 3, 5, dt); e.vy = damp(e.vy, (ty - e.y) * 3, 5, dt);
        if (Math.random() < dt * 26) G.sparks(e.x + rnd(-60, 60), e.y + rnd(-60, 60), 1, GOLD, 90, 0.7, 7, -80);
        if (e.st > 4.8) { e.state = 'hunt'; e.st = 0; ln.fire = 0; ln.cool = 2.2; e.atk = 1.2; }
        break; }
      case 'recoil': {
        const cx = (ARENA.x0 + ARENA.x1) / 2; e.vx = damp(e.vx, (cx - e.x) * 2, 3, dt); e.vy = damp(e.vy, (ARENA.top + 170 - e.y) * 2, 3, dt); e.vis = damp(e.vis, 1, 3, dt);
        if (e.st > 1.5) { e.state = 'hunt'; e.st = 0; }
        break; }
      case 'dying':
        e.vx = damp(e.vx, 0, 3, dt); e.vy = damp(e.vy, -14, 3, dt); G.cam.shake(dt * 1.2); e.spines.length = 0; e.waves.length = 0;
        if (Math.random() < dt * 60) G.sparks(e.x + rnd(-80, 80), e.y + rnd(-80, 80), 1, Math.random() < 0.5 ? GOLD : ROSE, 200, 1, 9, -60);
        if (e.st > 3) {
          e.state = 'gone'; e.defeated = true; e.fight = false; e.vis = 0; G.flash = 0.3; G.cam.shake(0.8); G.sfx('burst'); G.sfx('enemyDie');
          G.rings.push({ x: e.x, y: e.y, t: 0, dur: 1.4, r0: 30, r1: 600, c: GOLD }); G.sparks(e.x, e.y, 80, GOLD, 480, 1.8, 11, 40);
          for (let i = 0; i < 40; i++) G.parts.spawn({ reg: G.S.puff[i % 3], x: e.x + rnd(-70, 70), y: e.y + rnd(-70, 70), vx: rnd(-200, 200), vy: rnd(-220, 80), life: rnd(1, 2.4), s0: 60, s1: 150, r: 0.08, g: 0.04, b: 0.14, a: 0.5, lit: 0.5, drag: 1.6, rot: rnd(0, 6), fin: 0.05, fout: 0.8 });
          p.hp = p.maxHp; p.energy = p.maxEnergy; G.say('ritual');
        }
        break;
    }
    if (e.state !== 'dormant' && e.state !== 'gone') {
      e.x += e.vx * dt; e.y += e.vy * dt;
      const hostile = e.state === 'hunt' || e.state === 'windup' || e.state === 'lash' || e.state === 'recoil';
      if (hostile && !p.dead && dist(px, py, e.x, e.y) < 56) p.hurt(sgn(px - e.x));
      if (Math.random() < dt * 22 * e.vis) G.parts.spawn({ reg: G.S.puff[(Math.random() * 3) | 0], x: e.x + rnd(-70, 70), y: e.y + rnd(-60, 70), vx: rnd(-20, 20) - e.vx * 0.2, vy: rnd(10, 60), life: rnd(0.8, 1.6), s0: 60, s1: 20, r: 0.07, g: 0.03, b: 0.13, a: 0.42, lit: 0.5, rot: rnd(0, 6), fin: 0.1, fout: 0.8 });
    }
    // falling spines
    for (let i = e.spines.length - 1; i >= 0; i--) {
      const s = e.spines[i]; s.t += dt; if (s.t < 0) continue;
      s.vy = Math.min(820, s.vy + 2400 * dt); s.y += s.vy * dt;
      if (!p.dead && Math.abs(px - s.x) < 20 && s.y > p.y - 44 && s.y - 76 < p.y) p.hurt(sgn(px - s.x) || 1);
      if (s.y >= ARENA.floor || t.solidAt(s.x, s.y)) { G.sparks(s.x, s.y - 6, 10, ROSE, 190, 0.5, 7, 300); G.dust(s.x, s.y, 3, 3, 60, 30, 0.8); if (Math.abs(px - s.x) < 500) G.sfx('land', { mat: 3, v: 420 }); e.spines.splice(i, 1); }
    }
    // ground surges
    for (let i = e.waves.length - 1; i >= 0; i--) {
      const w = e.waves[i]; w.t += dt; if (w.t < 0) continue; w.x += w.dir * 330 * dt;
      if (Math.random() < dt * 40) G.parts.spawn({ reg: G.S.puff[(Math.random() * 3) | 0], x: w.x, y: ARENA.floor - rnd(0, 30), vx: -w.dir * rnd(10, 60), vy: -rnd(10, 60), life: rnd(0.4, 0.8), s0: 34, s1: 60, r: 0.1, g: 0.04, b: 0.16, a: 0.5, lit: 0.5, fin: 0.05, fout: 0.8 });
      if (!p.dead && Math.abs(px - w.x) < 26 && p.y > ARENA.floor - 40) p.hurt(w.dir);
      if (w.x < ARENA.x0 - 10 || w.x > ARENA.x1 + 10) e.waves.splice(i, 1);
    }
    // trailing tendrils
    for (const c of e.tend) {
      let ax = e.x + Math.cos(c.a) * 50, ay = e.y + Math.sin(c.a) * 44;
      for (let j = 0; j < c.n.length; j++) {
        const n = c.n[j], a = c.a + Math.sin(G.time * 1.4 + c.ph + j * 0.7) * 0.5, tx = ax + Math.cos(a) * 30, ty = ay + Math.sin(a) * 30 + 8, k = Math.min(1, dt * (16 - j * 2.2));
        n.x += (tx - n.x) * k; n.y += (ty - n.y) * k; ax = n.x; ay = n.y;
      }
    }
  },
  draw(e, b, pass, G, E) {
    const T = E.T, t = G.time, v = e.vis, p = G.player;
    if (pass === 1 || pass === 3) for (const s of e.spines) {
      const fall = s.t >= 0;
      if (pass === 1) spr(b, T.spine, s.x + (fall ? 0 : Math.sin(t * 50 + s.x) * 2), s.y, 1, Math.PI, WHITE, fall ? 1 : clamp(1 + s.t * 2 + 0.9, 0, 1), 0.6);
      else { b.rot(T.beam, s.x, s.y, ARENA.floor - s.y, 16, Math.PI / 2, 0, 0.5, 1, 0.4, 0.6, fall ? 0.12 : 0.28 * clamp(1 + s.t, 0, 1), 0, 1); glow(b, G.S, s.x, ARENA.floor - 4, 26, ROSE, fall ? 0.5 : 0.3); }
    }
    if (pass === 1) for (const w of e.waves) { if (w.t < 0) continue; for (let k = 0; k < 3; k++) spr(b, T.spine, w.x - w.dir * k * 16, ARENA.floor + 6, 0.7 - k * 0.14, w.dir * 0.35, WHITE, 1, 0.6); }
    if (pass === 3) for (const w of e.waves) { if (w.t < 0) glow(b, G.S, w.x, ARENA.floor - 10, 60, ROSE, 0.5 * (1 + w.t / 0.6)); else glow(b, G.S, w.x, ARENA.floor - 20, 44, ROSE, 0.4); }
    if (v < 0.02) return;
    const lx = clamp((p.x - e.x) * 0.05, -16, 16), ly = clamp((p.y - 20 - e.y) * 0.05, -10, 10), stun = e.state === 'stun', dying = e.state === 'dying', sh = dying ? Math.sin(t * 70) * 5 : stun ? Math.sin(t * 40) * 1.5 : 0;
    if (pass === 1) {
      for (const c of e.tend) { let ax = e.x + Math.cos(c.a) * 40, ay = e.y + Math.sin(c.a) * 36; c.n.forEach((n, j) => { const l = Math.hypot(n.x - ax, n.y - ay), a = Math.atan2(n.y - ay, n.x - ax) - Math.PI / 2; b.rot(T.tendril, ax, ay, 26 * (1 - j * 0.15) * v, l + 6, a, 0.5, 0.06, 1, 1, 1, v, 0.6, 0); ax = n.x; ay = n.y; }); }
      if (e.state === 'lash' || e.state === 'windup') { // the striking limb
        const k = e.state === 'lash' ? e.lashK : -0.12 * Math.min(1, e.st / 0.5), n = 9, dx = e.tx - e.x, dy = e.ty - e.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L; let ax = e.x, ay = e.y;
        for (let j = 1; j <= n; j++) { const u = j / n, w = Math.sin(u * 7 + t * 20) * 10 * (1 - u) * (1 - Math.abs(k)), bx = e.x + dx * k * u + nx * w, by = e.y + dy * k * u + ny * w, l = Math.hypot(bx - ax, by - ay); b.rot(T.tendril, ax, ay, 30 * (1.15 - u * 0.7), l + 5, Math.atan2(by - ay, bx - ax) - Math.PI / 2, 0.5, 0.06, 1, 1, 1, 1, 0.6, 0); ax = bx; ay = by; }
      }
      const sc = (0.82 + 0.04 * Math.sin(t * 1.7)) * (0.5 + 0.5 * v) * (stun ? 0.82 : 1);
      spr(b, T.umbra, e.x + sh, e.y, sc, t * 0.22, WHITE, v, 0.55); spr(b, T.umbra, e.x + sh, e.y, sc * 0.86, -t * 0.33, WHITE, v * 0.9, 0.55); spr(b, T.umbra, e.x + sh, e.y, sc * 0.66, t * 0.5, WHITE, v, 0.55);
      if (stun || dying) spr(b, T.core, e.x + sh, e.y + 30, 0.95 + 0.08 * Math.sin(t * 9), 0, WHITE, 1, 0.1);
      spr(b, T.mask, e.x + lx + sh, e.y - 10 + ly + (stun ? 6 : 0), 0.66, lx * 0.012 + Math.sin(t * 0.9) * 0.05 + (stun ? 0.35 : 0), WHITE, Math.min(1, v * 1.6), 0.7);
    }
    if (pass === 3) {
      const hot = e.state === 'windup' ? Math.min(1, e.st / 0.6) : e.state === 'lash' ? 1 : 0, ea = stun ? 0.25 : 0.95, ma = lx * 0.012 + (stun ? 0.35 : 0), ca = Math.cos(ma), sa = Math.sin(ma);
      for (const [ox, oy] of T.mask.eyes) { const X = e.x + lx + sh + (ox * ca - oy * sa) * 0.66, Y = e.y - 10 + ly + (stun ? 6 : 0) + (ox * sa + oy * ca) * 0.66; glow(b, G.S, X, Y, 14 + hot * 16, [1, lerp(0.4, 0.9, hot), lerp(0.66, 0.9, hot)], ea * v); }
      if (e.state === 'windup') b.rot(T.beam, e.x, e.y, Math.hypot(e.tx - e.x, e.ty - e.y) + 60, 12, Math.atan2(e.ty - e.y, e.tx - e.x), 0, 0.5, 1, 0.4, 0.62, 0.35 * hot, 0, 1);
      if (stun || dying) { glow(b, G.S, e.x + sh, e.y + 30, 80 + 20 * Math.sin(t * 9), ROSE, 0.7); if (e.flash > 0) glow(b, G.S, e.x, e.y + 30, 150, WHITE, e.flash * 3); }
      if (dying) glow(b, G.S, e.x, e.y, 120 + e.st * 90, GOLD, Math.min(1, e.st / 3));
    }
  },
  light(e, L) { if (e.state === 'stun' || e.state === 'dying') L.push({ x: e.x, y: e.y + 30, r: 260, c: ROSE, i: 0.9, pen: 30 }); },
};

// ====================================================================== manager
export class Entities {
  constructor(G) {
    this.G = G; this.T = thingSprites(G.R, G.q, G.level); this.list = []; this.byType = {}; this.atk = 0; this.prevAtk = 0;
    this.tones = { seq: [], order: [0, 1, 2], solved: false, fail: false }; this.ritual = null; this.gl = null;
    const t = G.terrain, L = G.level, add = (d) => {
      const e = { ...d, t: 0, ph: Math.random() * TAU, lastAtk: -1 }; e.H = TYPES[e.type]; if (!e.H) return null;
      if (d.g) { const gy = t.groundBelow(d.x, d.y - 30, 600); if (gy !== null) e.y = gy; }
      this.list.push(e); (this.byType[e.type] ||= []).push(e); return e;
    };
    for (const d of L.ents) add(d);
    add({ type: 'umbra', x: 14700, y: 1560 });
    // falling water in the play plane
    add({ type: 'fall', x: 10668, y0: 2020, y1: 2478, w: 50, c: [0.62, 0.86, 1.0], a: 0.85, loud: 1 });
    add({ type: 'fall', x: 2660, y0: 1052, y1: 1239, w: 16, c: [0.8, 0.95, 0.9], a: 0.6, loud: 0.3 });
    // small lives that take flight when the hero comes near
    const r = RNG(4242);
    for (let x = 1180; x < 6300; x += 240 + r() * 260) { const gy = t.groundBelow(x, 300, 1100); if (gy === null || gy > 1290) continue; add({ type: 'moth', x, y: gy - 10 - r() * 34, c: r() < 0.6 ? [0.8, 0.95, 1] : [1, 0.95, 0.7] }); }
    for (const [x, y] of [[7200, 2090], [7440, 2390], [7730, 2350], [8020, 2380], [8300, 2290], [8600, 2370], [9620, 2280], [10440, 2330]]) { const gy = t.groundBelow(x, y - 40, 200); if (gy !== null) add({ type: 'moth', x: x + r() * 30, y: gy - 12 - r() * 20, c: [0.5, 0.95, 1] }); }
    for (const e of this.list) if (e.H.init) e.H.init(e, G, this);
    G.stats.seedTotal = (this.byType.seed || []).length;
    G.hooks.burst = (x, y, rad) => this.burst(x, y, rad);
    G.hooks.respawn = () => this.onRespawn();
    // composed light: sun pools in the forest, dome light in the temple
    G.shafts = [
      { x: 1330, y: 640, w: 210, len: 640, ang: 0.34, a: 0.2, sp: 0.5, ph: 0, c: [1, 0.92, 0.66], zone: 0 }, { x: 1560, y: 600, w: 120, len: 700, ang: 0.34, a: 0.15, sp: 0.7, ph: 2, c: [1, 0.92, 0.66], zone: 0 },
      { x: 2760, y: 600, w: 260, len: 760, ang: 0.3, a: 0.2, sp: 0.4, ph: 1, c: [1, 0.94, 0.7], zone: 0 }, { x: 3060, y: 560, w: 130, len: 800, ang: 0.3, a: 0.14, sp: 0.6, ph: 4, c: [1, 0.94, 0.7], zone: 0 },
      { x: 4250, y: 240, w: 240, len: 620, ang: 0.36, a: 0.19, sp: 0.5, ph: 3, c: [1, 0.9, 0.62], zone: 0 }, { x: 5560, y: 420, w: 200, len: 760, ang: 0.32, a: 0.17, sp: 0.45, ph: 5, c: [1, 0.92, 0.66], zone: 0 },
      { x: 11960, y: 560, w: 380, len: 1350, ang: 0.07, a: 0.4, sp: 0.35, ph: 0, c: [0.84, 0.86, 1], zone: 2 }, { x: 12080, y: 560, w: 170, len: 1300, ang: 0.1, a: 0.3, sp: 0.5, ph: 2, c: [0.84, 0.86, 1], zone: 2 },
      { x: 14640, y: 560, w: 400, len: 1350, ang: 0.04, a: 0.38, sp: 0.35, ph: 1, c: [0.9, 0.88, 1], zone: 2 }, { x: 14780, y: 560, w: 180, len: 1300, ang: -0.03, a: 0.28, sp: 0.5, ph: 3, c: [0.9, 0.88, 1], zone: 2 },
    ];
    G.staticLights = [
      { x: 1560, y: 1190, r: 300, c: [1, 0.88, 0.58], i: 0.42, sx: 1.6, sy: 0.7, pen: 26 }, { x: 3010, y: 1230, r: 320, c: [1, 0.9, 0.62], i: 0.42, sx: 1.6, sy: 0.7, pen: 26 },
      { x: 4470, y: 750, r: 300, c: [1, 0.88, 0.58], i: 0.4, sx: 1.5, sy: 0.7, pen: 26 }, { x: 5800, y: 1170, r: 300, c: [1, 0.88, 0.58], i: 0.36, sx: 1.5, sy: 0.7, pen: 26 },
      { x: 7900, y: 2300, r: 520, c: [0.4, 0.7, 1], i: 0.3, sx: 1.6, sy: 0.8, pen: 30 }, { x: 10640, y: 2300, r: 380, c: [0.45, 0.75, 1], i: 0.34, pen: 30 },
      { x: 12000, y: 1560, r: 520, c: [0.8, 0.82, 1], i: 0.5, sx: 1.2, sy: 1, pen: 34 }, { x: 14700, y: 1500, r: 560, c: [0.84, 0.82, 1], i: 0.4, pen: 34 },
    ];
  }
  begin() { for (const c of this.byType.cocoon || []) if (c.state === 'sleep') { if (this.G.skipIntro) { c.state = 'done'; c.open = 1; this.G.heroHidden = false; this.G.player.frozen = false; } else { c.state = 'stir'; c.st = 0; this.G.sfx('charge'); } } }
  hitFx(x, y, c, stop = 0.045) { const G = this.G; G.sparks(x, y, 12, c, 220, 0.45, 8); G.cam.shake(0.16); G.hitstop = stop; G.sfx('hit'); G.rings.push({ x, y, t: 0, dur: 0.25, r0: 8, r1: 54, c }); }
  kill(e, x, y, kind) {
    const G = this.G; e.dead = true; e.deadT = 0; G.sfx('enemyDie'); G.cam.shake(0.25);
    for (let i = 0; i < 14; i++) G.parts.spawn({ reg: G.S.puff[i % 3], x: x + rnd(-14, 14), y: y + rnd(-14, 14), vx: rnd(-120, 120), vy: rnd(-140, 40), life: rnd(0.5, 1.1), s0: 26, s1: 70, r: 0.1, g: 0.06, b: 0.16, a: 0.5, lit: 0.6, drag: 2.5, rot: rnd(0, 6), fin: 0.03, fout: 0.8 });
    if (kind === 0) G.bits(x, y, 8, 0); if (kind === 2) for (let i = 0; i < 16; i++) G.parts.spawn({ reg: G.S.chip[i % 3], add: 1, x, y, vx: rnd(-220, 220), vy: rnd(-300, 0), life: rnd(0.5, 1), s0: rnd(5, 10), s1: 2, grav: 900, vr: rnd(-12, 12), r: 0.5, g: 0.9, b: 1, a: 0.9, fin: 0.02, fout: 0.5 });
    this.motes = this.motes || []; for (let i = 0; i < 4; i++) this.motes.push({ x, y, vx: rnd(-160, 160), vy: rnd(-220, -40), t: 0, heal: i === 0 });
  }
  onTone(idx) {
    const T = this.tones, G = this.G; if (T.solved) return;
    if (T.order[T.seq.length] === idx) { T.seq.push(idx); if (T.seq.length === T.order.length) { T.solved = true; setTimeout(() => { G.sfx('gateOpen'); for (const g of this.byType.gate) if (g.id === 'tones') { TYPES.gate.openUp(g, G, this); this.glance(g.x, g.y - 40, 1.0, 3); } }, 700); } }
    else { const was = T.seq.length; T.seq = T.order[0] === idx ? [idx] : []; if (was > 0 || !T.seq.length) { T.fail = true; setTimeout(() => G.sfx('toneFail'), 260); } }
  }
  glance(x, y, zoom, dur) { this.gl = { x, y, zoom, dur, t: 0 }; }
  burst(x, y, rad) { for (const e of this.list) { if (e.dead || !e.H.hit || !e.H.hb) continue; const h = e.H.hb(e); if (!h) continue; const cx = clamp(x, h[0], h[2]), cy = clamp(y, h[1], h[3]); if (Math.hypot(cx - x, cy - y) < rad) e.H.hit(e, { kind: 'burst', dir: sgn((h[0] + h[2]) / 2 - x) }, this.G, this); } }
  onRespawn() {
    const b = this.boss; if (b && !b.defeated) { TYPES.umbra.reset(b); for (const l of this.lanterns) { l.fire = 0; l.cool = 0; } }
    for (const e of this.list) if (e.H.enemy && !e.gone) { e.dead = false; e.x = e.hx; e.y = e.hy; e.H.init(e, this.G, this); }
  }
  beginRitual() {
    const G = this.G; this.ritual = { t: 0, ring: 0 }; G.player.frozen = true; G.sfx('heartBloom'); G.flash = 0.2; G.ritual = true;
    G.cam.override = { x: this.heart.x, y: this.heart.y - 330, zoom: 0.68, w: 0 };
  }
  update(dt) {
    const G = this.G, p = G.player; G.waterNear = 0;
    // hero's blade
    if (p.attackT > this.prevAtk) this.atk++; this.prevAtk = p.attackT;
    const slashing = p.attackT > 0 && p.attackDur - p.attackT < 0.18 && !p.dead, f = p.facing;
    const ax0 = f > 0 ? p.x - 8 : p.x - 88, ax1 = f > 0 ? p.x + 88 : p.x + 8, ay0 = p.y - 74, ay1 = p.y + 12;
    for (const e of this.list) {
      if (e.dead) { e.deadT += dt; continue; }
      if (!e.always && Math.abs(e.x - p.x) > 1500) continue;
      if (e.H.update) e.H.update(e, dt, G, this);
      if (slashing && e.H.hit && e.lastAtk !== this.atk) { const h = e.H.hb(e); if (h && h[2] > ax0 && h[0] < ax1 && h[3] > ay0 && h[1] < ay1) { e.lastAtk = this.atk; e.H.hit(e, { kind: 'slash', dir: f }, G, this); } }
    }
    // freed motes drift home to the hero
    if (this.motes) for (let i = this.motes.length - 1; i >= 0; i--) {
      const m = this.motes[i]; m.t += dt; const k = smoothstep(0.35, 1.0, m.t), dx = p.x - m.x, dy = p.y - 22 - m.y, l = Math.hypot(dx, dy) || 1;
      m.vx = lerp(m.vx * (1 - dt * 2.5), dx / l * 560, k * Math.min(1, dt * 9)); m.vy = lerp(m.vy * (1 - dt * 2.5), dy / l * 560, k * Math.min(1, dt * 9)); m.x += m.vx * dt; m.y += m.vy * dt;
      if (m.t > 0.4 && l < 22) { if (m.heal && p.hp < p.maxHp && !p.dead) { p.hp++; G.sfx('pickup'); G.sparks(p.x, p.y - 20, 10, GOLD, 100, 0.7, 7, -50); } this.motes.splice(i, 1); } else if (m.t > 5) this.motes.splice(i, 1);
    }
    // a look across at what just changed
    if (this.gl) {
      const g = this.gl; g.t += dt; const w = smoothstep(0, 0.9, g.t) * (1 - smoothstep(g.dur - 1.1, g.dur, g.t));
      if (!this.ritual) G.cam.override = { x: g.x, y: g.y, zoom: g.zoom, w: w * 0.92 };
      if (g.t >= g.dur) { this.gl = null; if (!this.ritual) G.cam.override = null; }
    }
    if (this.ritual) this.updateRitual(dt);
    G.fight = !!(this.boss && this.boss.fight);
    G.scene.heart[0] = this.heart.x; G.scene.heart[1] = this.heart.y - 150; G.scene.heart[2] = 160 + G.awaken * 5200;
  }
  updateRitual(dt) {
    const G = this.G, r = this.ritual, h = this.heart, o = G.cam.override; r.t += dt;
    if (o) { o.w = r.done ? Math.max(0, o.w - dt * 0.4) : smoothstep(0, 2.6, r.t); o.zoom = lerp(0.68, 0.56, smoothstep(4, 11, r.t)); o.y = h.y - lerp(330, 420, smoothstep(4, 11, r.t)); if (r.done && o.w <= 0) G.cam.override = null; }
    h.open = easeInOut(clamp((r.t - 0.8) / 6.5, 0, 1)); h.rad = smoothstep(0.8, 5.5, r.t) * lerp(1, 0.42, smoothstep(6.5, 11.5, r.t)); G.awaken = Math.max(G.awaken, easeInOut(clamp((r.t - 1.6) / 9.5, 0, 1)));
    if (r.t < 8) { r.ring -= dt; if (r.ring <= 0) { r.ring = 1.15; G.rings.push({ x: h.x, y: h.y - 130, t: 0, dur: 2.2, r0: 40, r1: 900, c: GOLD }); G.cam.shake(0.14); } }
    if (r.t < 10 && Math.random() < dt * 50) { const a = Math.random() * TAU, d = rnd(20, 90); G.parts.spawn({ reg: G.S.dot, add: 1, x: h.x + Math.cos(a) * d, y: h.y - 130 + Math.sin(a) * d, vx: Math.cos(a) * rnd(40, 260), vy: Math.sin(a) * rnd(40, 260) - 40, life: rnd(1.5, 3.5), s0: rnd(4, 9), s1: 2, r: 1, g: 0.9, b: 0.6, a: 0.9, drag: 0.8, wob: 12, wf: rnd(1, 2), fin: 0.05, fout: 0.6 }); }
    if (r.t > 1.4 && !r.fl) { r.fl = true; G.flash = 0.34; G.sfx('bloom'); }
    if (r.t > 3 && !r.pure) { r.pure = true; for (const e of this.list) if (e.H.enemy && !e.dead) { e.dead = true; e.deadT = 0; e.gone = true; G.sparks(e.x, e.y - 20, 16, GOLD, 160, 1.2, 8, -60); } }   // the waking light dissolves what the blight made
    if (r.t > 12.5 && !r.done) { r.done = true; G.ended = true; G.player.frozen = false; G.say('end'); }
  }
  lights(L) { const G = this.G, v = G.view(); for (const e of this.list) { if (e.dead || !e.H.light) continue; if (Math.abs(e.x - v.x) > v.hw + 700 || Math.abs(e.y - v.y) > v.hh + 900) continue; e.H.light(e, L, G, this); } }
  draw(R, pass) {
    const G = this.G, b = R.batch, v = G.view();
    for (const e of this.list) { if (e.dead || !e.H.draw) continue; if (!e.always && (Math.abs(e.x - v.x) > v.hw + 420 || Math.abs(e.y - v.y) > v.hh + 520)) continue; e.H.draw(e, b, pass, G, this); }
    if (pass === 3 && this.motes) for (const m of this.motes) { glow(b, G.S, m.x, m.y, m.heal ? 20 : 12, m.heal ? [0.7, 1, 0.7] : GOLD, 0.9); }
  }
  drawFalls(R) { const b = R.batch, v = this.G.view(); b.setTex(R.noise.t); for (const e of this.byType.fall || []) if (Math.abs(e.x - v.x) < v.hw + 100) e.H.fall(e, b); }
}
