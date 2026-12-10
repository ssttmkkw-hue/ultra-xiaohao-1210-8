// World assembly: owns the level, the hero, entities, ambience, and feeds the renderer.
import { Terrain } from '../world/terrain.js';
import { buildLevel, LEVEL_W, LEVEL_H, zoneWeights } from '../world/level.js';
import { makeEnv, blendEnv } from '../world/env.js';
import { Backdrop } from '../world/backdrop.js';
import { Decor, forestRules, wind } from '../world/decor.js';
import { forestArt } from '../art/forest.js';
import { commonSprites, forestSprites } from '../art/sprites.js';
import { caveArt, caveSprites, caveRules } from '../art/cave.js';
import { templeArt, templeSprites, templeRules } from '../art/temple.js';
import { Particles } from './particles.js';
import { Player } from './player.js';
import { Hero } from './hero.js';
import { Camera } from './camera.js';
import { Entities } from './entities.js';
import { clamp, lerp, TAU, damp } from '../core/util.js';

const DUST = [[0.50, 0.47, 0.36], [0.52, 0.42, 0.30], [0.42, 0.52, 0.72], [0.62, 0.60, 0.66]];
const rnd = (a, b) => a + Math.random() * (b - a);

export class Game {
  constructor(R, input, audio) {
    this.R = R; this.input = input; this.audio = audio; this.time = 0; this.q = { art: 1, parts: 1 };
    this.env = makeEnv(); this.zw = [1, 0, 0]; this.awaken = 0; this.lights = []; this.decorLights = [];
    this.ripples = new Float32Array(32); this.ripI = 0; this.fade = 0; this.flash = 0; this.paused = false;
    this.zoneReady = [false, false, false]; this.jobs = []; this.hooks = {}; this.slashes = []; this.rings = [];
    this.stats = { seeds: 0, seedTotal: 0, time: 0, deaths: 0 };
    this.scene = {
      cam: { x: 0, y: 0, zoom: 1 }, env: this.env, lights: this.lights, water: [], ripples: this.ripples, awaken: 0, heart: [0, 0, 1], fade: 0, flash: 0, fadeCol: [0.02, 0.04, 0.04],
      drawBack: (R) => this.bd.draw(R, this.zw, 0, 0.99, this.dt, this.awaken),
      drawWorldBack: (R) => this.drawWorldBack(R), drawWorld: (R) => this.drawWorld(R), drawFalls: (R) => this.drawFalls(R),
      drawGlow: (R) => this.drawGlow(R), drawFront: (R) => this.bd.draw(R, this.zw, 1.01, 9, 0),
    };
    R.cam = this.scene.cam; R.env = this.env;
  }
  setQuality(name) { this.q = { high: { art: 1, parts: 1 }, medium: { art: 0.75, parts: 0.65 }, low: { art: 0.5, parts: 0.35 } }[name]; }
  // ---- loading: yields progress so the page can stay responsive ----
  *load() {
    const R = this.R;
    this.level = buildLevel(); yield 0.05;
    this.terrain = new Terrain(LEVEL_W, LEVEL_H); this.terrain.build(this.level.ops);
    this.terrain.oneways = this.level.oneways; yield 0.25;
    R.setTerrain(this.terrain);
    for (const w of this.level.water) { w.shallow = w.zone === 0 ? [0.20, 0.36, 0.30] : [0.10, 0.30, 0.42]; w.deepCol = w.zone === 0 ? [0.05, 0.14, 0.13] : [0.02, 0.07, 0.16]; }
    this.scene.water = this.level.water;
    this.S = commonSprites(R, this.q); yield 0.3;
    this.SF = forestSprites(R, this.q); yield 0.36;
    this.bd = new Backdrop(R);
    this.decor = new Decor(this.terrain);
    this.SC = caveSprites(R, this.q); yield 0.39;
    this.ST = templeSprites(R, this.q);
    const rules = [forestRules(this.SF), caveRules(this.SC), templeRules(this.ST, this.SF)];
    if (this.hooks.rules) rules.push(...this.hooks.rules(this));
    this.decor.scatter((D, c) => { for (const f of rules) f(D, c); }, this.level.water); yield 0.42;
    this.parts = new Particles(Math.round(1500 * this.q.parts + 300));
    const sp = this.level.spawn;
    this.player = new Player(this.terrain, sp.x, sp.y); this.player.fx = (n, d) => this.onFx(n, d);
    this.hero = new Hero(R); this.cam = new Camera(this.level);
    this.checkpoint = { x: sp.x, y: sp.y };
    this.ents = new Entities(this); yield 0.44;
    let n = 0; for (const _ of forestArt(this.bd, this.q)) { n++; yield 0.42 + 0.55 * Math.min(1, n / 40); }
    this.zoneReady[0] = true; this.zoneBusy = [false, false, false];
    this.zoneArt = [forestArt, caveArt, templeArt];
    if (this.hooks.afterLoad) this.hooks.afterLoad(this);
    this.cam.snap(this.player);
    yield 1;
  }
  sfx(n, o) { if (this.audio) this.audio.sfx(n, o); }
  say(k) { if (this.ui) this.ui.hint(k); }
  begin() { if (this.started) return; this.started = true; this.ents.begin(); }
  // thorns and the like: a sting, then back to the last safe footing
  hazard() {
    const p = this.player; if (p.dead) return; p.invT = 0; p.hurt(0, 1);
    if (!p.dead) { p.place(p.safeX, p.safeY); p.invT = 1.2; this.fade = 0.9; this.cam.snap(p); this.hero.inited = false; }
  }
  view() { const c = this.scene.cam; return { x: c.x, y: c.y, hw: this.R.halfW(), hh: this.R.halfH() }; }
  ripple(x, y, amp = 3) { const i = (this.ripI++ % 8) * 4; this.ripples[i] = x; this.ripples[i + 1] = y; this.ripples[i + 2] = 0; this.ripples[i + 3] = amp; }

  // ---- gameplay feedback ----
  dust(x, y, n, mat, spread = 60, up = 30, size = 1) {
    const c = DUST[mat] || DUST[0], P = this.parts, S = this.S;
    for (let i = 0; i < n; i++) P.spawn({ reg: S.puff[i % 3], x: x + rnd(-6, 6), y: y - rnd(0, 4), vx: rnd(-spread, spread), vy: -rnd(4, up), life: rnd(0.35, 0.75), s0: rnd(8, 14) * size, s1: rnd(26, 44) * size, r: c[0], g: c[1], b: c[2], a: 0.5, drag: 3, rot: rnd(0, 6), vr: rnd(-1, 1), fin: 0.1, fout: 0.7 });
  }
  sparks(x, y, n, col, speed = 160, life = 0.5, size = 9, grav = 0) {
    const P = this.parts, S = this.S;
    for (let i = 0; i < n; i++) { const a = rnd(0, TAU), v = rnd(0.25, 1) * speed; P.spawn({ reg: S.dot, add: 1, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.5, 1) * life, s0: rnd(0.5, 1) * size, s1: 1, r: col[0], g: col[1], b: col[2], a: 0.9, drag: 3.5, grav, fin: 0.02, fout: 0.8 }); }
  }
  bits(x, y, n, mat) {
    const P = this.parts, S = this.S;
    for (let i = 0; i < n; i++) {
      if (mat === 0 || mat === 1) P.spawn({ reg: S.leafp[i % 3], x: x + rnd(-8, 8), y: y - 3, vx: rnd(-90, 90), vy: -rnd(60, 190), life: rnd(0.6, 1.2), s0: rnd(7, 12), s1: 6, ar: 0.6, grav: 520, vr: rnd(-9, 9), rot: rnd(0, 6), drag: 1.2, fin: 0.02, fout: 0.4 });
      else { const c = DUST[mat]; P.spawn({ reg: S.chip[i % 3], x: x + rnd(-8, 8), y: y - 3, vx: rnd(-110, 110), vy: -rnd(70, 200), life: rnd(0.5, 0.9), s0: rnd(3, 6), s1: 2, grav: 800, vr: rnd(-12, 12), r: c[0], g: c[1], b: c[2], fin: 0.02, fout: 0.4 }); }
    }
  }
  splash(x, y, v) {
    const P = this.parts, S = this.S, n = Math.round(clamp(v / 60, 4, 14));
    for (let i = 0; i < n; i++) P.spawn({ reg: S.drop, x: x + rnd(-10, 10), y, vx: rnd(-90, 90), vy: -rnd(90, 260), life: rnd(0.4, 0.8), s0: rnd(5, 9), s1: 4, ar: 1.8, grav: 900, r: 0.8, g: 0.95, b: 1, a: 0.8, lit: 0.6, fin: 0.02, fout: 0.3 });
    this.ripple(x, y, clamp(v / 120, 2, 6));
  }
  onFx(name, d) {
    const p = this.player, A = this.audio, h = this.hero;
    switch (name) {
      case 'jump': this.dust(p.x, p.y, 3, d.mat, 40, 20, 0.8); h.sq.kick(2.2); A && A.sfx('jump'); break;
      case 'djump':
        this.rings.push({ x: p.x, y: p.y - 14, t: 0, dur: 0.38, r0: 8, r1: 54, c: [1, 0.92, 0.7], sy: 0.4 });
        this.sparks(p.x, p.y - 12, 12, [1, 0.9, 0.6], 150, 0.55, 8, 160); h.sq.kick(2.6); A && A.sfx('djump'); break;
      case 'dash':
        this.rings.push({ x: p.x, y: p.y - 20, t: 0, dur: 0.3, r0: 10, r1: 46, c: [0.7, 0.95, 1], sx: 0.45 });
        this.sparks(p.x, p.y - 20, 10, [0.75, 0.95, 1], 120, 0.45, 7); this.cam.shake(0.12); A && A.sfx('dash'); break;
      case 'land': {
        const v = d.v; if (d.wet) { this.splash(p.x, p.waterY ?? p.y, v); A && A.sfx('splash'); }
        else { this.dust(p.x, p.y, clamp(Math.round(v / 130), 2, 8), d.mat, 40 + v * 0.1, 26, 0.7 + v / 1200); if (v > 380) this.bits(p.x, p.y, Math.round(v / 170), d.mat); A && A.sfx('land', { mat: d.mat, v }); }
        h.sq.kick(-clamp(v * 0.0052, 1, 4.6)); if (v > 760) this.cam.shake(0.22); break; }
      case 'step': if (d.wet) { this.splash(p.x, p.waterY ?? p.y, 80); A && A.sfx('wade'); } else { this.dust(p.x - p.facing * 6, p.y, 1, d.mat, 24, 14, 0.55); A && A.sfx('step', { mat: d.mat }); } break;
      case 'walljump': this.dust(p.x + d.dir * 9, p.y - 16, 4, this.terrain.matAt(p.x + d.dir * 14, p.y - 16), 50, 40, 0.8); h.sq.kick(2.4); A && A.sfx('jump'); break;
      case 'slide': this.dust(p.x + d.dir * 9, p.y - 30, 1, this.terrain.matAt(p.x + d.dir * 14, p.y - 20), 14, 4, 0.5); A && A.sfx('slide'); break;
      case 'attack': this.slashes.push({ t: 0, dur: 0.2, f: p.facing }); A && A.sfx('attack'); break;
      case 'charge': A && A.sfx('charge'); break;
      case 'chargeCancel': A && A.sfx('chargeStop'); break;
      case 'burst':
        this.rings.push({ x: p.x, y: p.y - 20, t: 0, dur: 0.6, r0: 16, r1: 190, c: [1, 0.9, 0.62] });
        this.rings.push({ x: p.x, y: p.y - 20, t: -0.08, dur: 0.75, r0: 10, r1: 150, c: [0.7, 1, 0.9] });
        this.sparks(p.x, p.y - 20, 34, [1, 0.9, 0.6], 330, 0.9, 10); this.cam.shake(0.3); this.flash = 0.08; A && A.sfx('burst');
        if (this.hooks.burst) this.hooks.burst(p.x, p.y - 20, 170); break;
      case 'hurt': this.sparks(p.x, p.y - 20, 14, [1, 0.5, 0.6], 220, 0.5, 9); this.cam.shake(0.4); this.flash = 0.05; A && A.sfx('hurt'); break;
      case 'die': this.sparks(p.x, p.y - 20, 40, [1, 0.9, 0.7], 260, 1.2, 9, -40); A && A.sfx('die'); this.stats.deaths++; break;
      case 'splash': this.splash(d.x, d.y, d.v); A && A.sfx('splash'); break;
      case 'drown': this.splash(p.x, p.waterY, 300); p.hurt(0, 1); if (!p.dead) { p.place(p.safeX, p.safeY); this.fade = 0.9; this.cam.snap(p); } break;
      case 'energy': this.sparks(p.x, p.y - 22, 6, [1, 0.9, 0.6], 60, 0.6, 6); break;
    }
  }

  // ---- ambience ----
  ambient(dt, v) {
    const P = this.parts, S = this.S, zw = this.zw, k = this.q.parts, t = this.time;
    this._amb = (this._amb || 0) + dt;
    const want = (rate) => Math.random() < rate * dt * k;
    const rx = () => v.x + rnd(-v.hw - 80, v.hw + 80), ry = () => v.y + rnd(-v.hh - 40, v.hh + 40);
    if (zw[0] > 0.05) {
      for (let i = 0; i < 3; i++) if (want(9 * zw[0])) P.spawn({ reg: S.dot, add: 1, x: rx(), y: ry(), vx: rnd(-6, 10), vy: rnd(-7, 5), life: rnd(5, 11), s0: rnd(2.5, 6), s1: rnd(2, 5), r: 1, g: 0.93, b: 0.62, a: rnd(0.25, 0.7), wind: 16, wob: 5, wf: rnd(0.5, 1.4), tw: rnd(1, 3), fin: 0.25, fout: 0.3 });
      if (want(1.6 * zw[0])) P.spawn({ reg: S.dot, add: 1, x: rx(), y: v.y + rnd(-60, v.hh), vx: rnd(-12, 12), vy: rnd(-10, 4), life: rnd(5, 9), s0: rnd(6, 9), s1: 6, r: 0.75, g: 1, b: 0.45, a: 0.9, wob: 26, wf: rnd(1.5, 3), tw: rnd(2, 4.5), fin: 0.2, fout: 0.3 });
      if (want(0.9 * zw[0])) P.spawn({ reg: S.leafp[(Math.random() * 3) | 0], x: rx(), y: v.y - v.hh - 20, vx: rnd(-10, 30), vy: rnd(30, 60), life: 12, s0: rnd(9, 15), s1: 9, ar: 0.6, rot: rnd(0, 6), vr: rnd(-2.5, 2.5), wob: 46, wf: rnd(1.6, 2.6), wind: 30, collide: this.terrain, fin: 0.05, fout: 0.1, a: 0.95 });
    }
    if (zw[1] > 0.05) {
      for (let i = 0; i < 2; i++) if (want(7 * zw[1])) P.spawn({ reg: S.dot, add: 1, x: rx(), y: ry(), vx: rnd(-5, 5), vy: rnd(-9, 2), life: rnd(5, 10), s0: rnd(2, 5), s1: 2, r: 0.5, g: 0.82, b: 1, a: rnd(0.25, 0.6), wob: 6, wf: rnd(0.4, 1.2), tw: rnd(1, 3), fin: 0.25, fout: 0.3 });
      if (want(2.4 * zw[1])) { const x = rx(), y = ry(); if (!this.terrain.solidAt(x, y)) { const cy = this.terrain.ceilingAbove(x, y, 500); if (cy !== null) { const q = P.spawn({ reg: S.drop, x, y: cy + 4, vy: 20, life: 3, s0: 7, s1: 7, ar: 2, grav: 780, r: 0.7, g: 0.9, b: 1, a: 0.75, lit: 0.5, collide: this.terrain, fin: 0.05, fout: 0.05 }); if (q) q.onHit = (d) => { this.sparks(d.x, d.y - 2, 3, [0.6, 0.85, 1], 50, 0.3, 4, 200); this.audio && this.audio.sfx('drip', { x: d.x, y: d.y }); }; } } }
    }
    if (zw[2] > 0.05) {
      const aw = this.awaken;
      for (let i = 0; i < 2; i++) if (want(6 * zw[2])) P.spawn({ reg: S.dot, add: 1, x: rx(), y: ry(), vx: rnd(-4, 4), vy: rnd(-12, -2), life: rnd(5, 10), s0: rnd(2, 5), s1: 2, r: lerp(0.7, 1, aw), g: lerp(0.85, 0.9, aw), b: lerp(1, 0.55, aw), a: rnd(0.2, 0.55), wob: 5, wf: rnd(0.4, 1.2), tw: rnd(1, 3), fin: 0.25, fout: 0.3 });
      if (this.ents && want(0.9 * zw[2])) P.spawn({ reg: this.ents.T.glyph[(Math.random() * 6) | 0], add: 1, x: rx(), y: ry(), vx: rnd(-3, 3), vy: -rnd(4, 12), life: rnd(6, 11), s0: rnd(16, 30), s1: rnd(16, 30), rot: rnd(-0.3, 0.3), vr: rnd(-0.05, 0.05), r: lerp(0.6, 1, aw), g: lerp(0.76, 0.86, aw), b: lerp(1, 0.5, aw), a: rnd(0.16, 0.4), tw: rnd(0.6, 1.4), fin: 0.3, fout: 0.4 });
      if (aw > 0.3 && want(5 * aw)) P.spawn({ reg: S.petal, x: rx(), y: v.y - v.hh - 20, vx: rnd(-20, 30), vy: rnd(24, 50), life: 14, s0: rnd(8, 13), s1: 8, ar: 0.7, rot: rnd(0, 6), vr: rnd(-2, 2), wob: 40, wf: rnd(1.4, 2.4), fin: 0.05, fout: 0.1, lit: 0.4 });
    }
    // water drips disturb surfaces
    for (const w of this.level.water) if (w.x1 > v.x - v.hw && w.x0 < v.x + v.hw && Math.random() < dt * 0.7) this.ripple(rnd(Math.max(w.x0, v.x - v.hw), Math.min(w.x1, v.x + v.hw)), w.y, rnd(0.8, 2));
  }

  update(dt) {
    if (this.hitstop > 0) { this.hitstop -= dt; dt *= 0.06; }
    this.dt = dt; this.time += dt; const p = this.player, inp = this.input;
    if (this.started && !this.ended) this.stats.time += dt;
    p.update(dt, inp, this.level.water);
    if (p.dead && p.deadT > 1.3) this.respawn();
    if (this.ents) this.ents.update(dt);
    this.hero.update(dt, p);
    const cam = this.cam.update(dt, p, this.R);
    const sc = this.scene; sc.cam.x = cam.x; sc.cam.y = cam.y; sc.cam.zoom = cam.zoom;
    this.zw = zoneWeights(cam.x, cam.y); blendEnv(this.env, this.zw, this.awaken); sc.awaken = this.awaken;
    const v = this.view();
    this.decor.update(dt, this.time, p, v);
    this.ambient(dt, v);
    this.parts.update(dt, this.time, wind);
    for (let i = 0; i < 8; i++) if (this.ripples[i * 4 + 3] > 0) { this.ripples[i * 4 + 2] += dt; if (this.ripples[i * 4 + 2] > 3) this.ripples[i * 4 + 3] = 0; }
    for (const a of [this.slashes, this.rings]) for (let i = a.length - 1; i >= 0; i--) { a[i].t += dt; if (a[i].t >= a[i].dur) a.splice(i, 1); }
    this.fade = Math.max(0, this.fade - dt * 1.4); this.flash = Math.max(0, this.flash - dt * 0.5);
    sc.fade = Math.max(this.fade, this.fadeHold || 0); sc.flash = this.flash;
    // ---- lights ----
    const L = this.lights; L.length = 0;
    const dark = 1 - clamp((this.env.amb[0] + this.env.amb[1] + this.env.amb[2]) / 3, 0, 1);
    const ch = this.hero.chest || [p.x, p.y - 20], boost = p.charge * 0.5 + (p.burstT > 0 ? p.burstT * 2.4 : 0);
    if (!p.dead) L.push({ x: ch[0], y: ch[1], r: 235 + dark * 110 + boost * 170, c: [1.0, 0.88, 0.62], i: lerp(0.34, 1.25, dark) + boost, shadow: true, pen: 34 });
    for (const l of this.staticLights || []) L.push(l);
    for (const l of this.decorLights) L.push(l);
    if (this.ents) this.ents.lights(L);
    this.decorLights.length = 0;
    this.zones(); this.runJobs();
    // how much water the hero can hear: nearby falls, pools and the lake
    let wl = this.waterNear || 0; for (const w of this.level.water) { const dx = Math.max(w.x0 - p.x, 0, p.x - w.x1), dy = Math.abs(w.y - p.y); wl = Math.max(wl, clamp(1 - Math.hypot(dx, dy) / 520, 0, 1) * 0.45); }
    this.waterLevel = damp(this.waterLevel || 0, wl, 3, dt);
  }
  respawn() {
    const p = this.player, c = this.checkpoint;
    p.dead = false; p.hp = p.maxHp; p.energy = p.maxEnergy; p.invT = 1.5; p.place(c.x, c.y); p.state = 'idle';
    this.fade = 1; this.cam.snap(p); this.hero.inited = false;
    if (this.hooks.respawn) this.hooks.respawn();
  }
  // zones paint themselves in the background shortly before they are needed, and are released when far behind
  ensureZone(z, sync) {
    if (this.zoneReady[z] || this.zoneBusy[z] || !this.zoneArt[z]) return;
    this.zoneBusy[z] = true; const gen = this.zoneArt[z](this.bd, this.q), done = () => { this.zoneReady[z] = true; this.zoneBusy[z] = false; };
    if (sync) { for (const _ of gen); done(); } else this.jobs.push({ gen, done });
  }
  zones() {
    const x = this.player.x;
    if (x > 4600 && x < 12600) this.ensureZone(1); if (x > 9300) this.ensureZone(2); if (x < 7900) this.ensureZone(0);
    const drop = (z) => { if (this.zoneReady[z] && !this.zoneBusy[z]) { this.bd.free(z); this.zoneReady[z] = false; } };
    if (x > 9000) drop(0); if (x < 3400 || x > 13300) drop(1); if (x < 8200) drop(2);
  }
  runJobs() { // background zone painting, one small step per frame
    if (!this.jobs.length) return;
    const t0 = performance.now(), j = this.jobs[0];
    while (performance.now() - t0 < (this.started ? 5 : 12)) { const r = j.gen.next(); if (r.done) { this.jobs.shift(); if (j.done) j.done(); break; } }
  }
  render(dt) {
    this.hero.upload(this.R);
    this.R.render(this.scene, dt);
  }

  // ---- scene callbacks ----
  drawWorldBack(R) {
    const v = this.view();
    this.decor.draw(R, this.decor.back, this.time, v, this.awaken);
    if (this.ents) this.ents.draw(R, 0);
  }
  drawWorld(R) {
    const v = this.view(), p = this.player;
    this.decor.draw(R, this.decor.mid, this.time, v, this.awaken);
    if (this.ents) this.ents.draw(R, 1);
    this.parts.draw(R, 0, 0, v, this.time);
    if (!this.heroHidden) this.hero.draw(R, 0.2 + 0.15 * (1 - this.zw[1]));
    if (this.ents) this.ents.draw(R, 2);
    this.decor.draw(R, this.decor.front, this.time, v, this.awaken);
  }
  drawFalls(R) { if (this.ents) this.ents.drawFalls(R); }
  drawGlow(R) {
    const v = this.view(), b = R.batch, S = this.S, p = this.player, t = this.time;
    this.decor.drawGlow(R, S.glow, t, v, this.decorLights);
    if (this.ents) this.ents.draw(R, 3);
    if (!this.heroHidden) { this.hero.drawGhosts(R); this.hero.drawGlow(R, S.glow); }
    for (const s of this.slashes) { const k = s.t / s.dur, a = Math.sin(k * Math.PI), ang = lerp(-1.15, 0.75, k) * s.f; b.rot(S.slash, p.x + s.f * 12, p.y - 22, 150, 150, s.f > 0 ? ang : Math.PI + ang, 0.5, 0.5, 1, 0.93, 0.7, a * 0.95, 0, 1); }
    for (const r of this.rings) { if (r.t < 0) continue; const k = r.t / r.dur, e = 1 - (1 - k) * (1 - k), rr = lerp(r.r0, r.r1, e), a = (1 - k) * (1 - k); b.rect(S.ring, r.x - rr * (r.sx || 1), r.y - rr * (r.sy || 1), rr * 2 * (r.sx || 1), rr * 2 * (r.sy || 1), r.c[0], r.c[1], r.c[2], a, 0, 1); }
    this.parts.draw(R, 1, 0, v, t);
    // world-space sun shafts
    for (const s of this.shafts || []) {
      const w = this.zw[s.zone]; if (w < 0.01 || Math.abs(s.x - v.x) > v.hw + s.len) continue;
      const a = s.a * w * (0.72 + 0.28 * Math.sin(t * s.sp + s.ph)) * (0.85 + 0.15 * Math.sin(t * s.sp * 3.1 + s.ph * 2)) * (s.zone === 2 ? lerp(0.6, 1.5, this.awaken) : 1);
      b.rot(S.shaft, s.x, s.y, s.w, s.len, s.ang, 0.5, 0, s.c[0], s.c[1], s.c[2], a, 0, 1);
    }
  }
}
