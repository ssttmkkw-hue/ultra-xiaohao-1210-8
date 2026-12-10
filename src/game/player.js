// Character controller: light, springy platforming on the collision grid.
import { clamp, approach } from '../core/util.js';

const HW = 9, HH = 38;
const RUN = 305, ACC_G = 2700, DEC_G = 3300, TURN_G = 4600, ACC_A = 2100, DEC_A = 800;
const JUMP_V = 650, DJUMP_V = 590, G_UP = 1950, G_CUT = 4300, G_DOWN = 2550, MAX_FALL = 900;
const COYOTE = 0.11, JBUF = 0.13, DASH_T = 0.17, DASH_V = 780, DASH_CD = 0.34, WALL_SLIDE = 125;

export class Player {
  constructor(terrain, x, y) {
    this.t = terrain; this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.facing = 1;
    this.onGround = false; this.state = 'idle'; this.stateT = 0; this.coyote = 0; this.jbuf = 0;
    this.canDouble = true; this.canDash = true; this.dashT = 0; this.dashCd = 0; this.dashDir = 1;
    this.wallDir = 0; this.wallGrace = 0; this.wallLock = 0; this.wallFrom = 0;
    this.attackT = 0; this.attackCd = 0; this.attackDur = 0.27; this.attackHit = false;
    this.charge = 0; this.burstT = 0; this.hp = 4; this.maxHp = 4; this.energy = 3; this.maxEnergy = 3; this.energyT = 0;
    this.invT = 0; this.hurtT = 0; this.runPhase = 0; this.landT = 0; this.djT = 0; this.wjT = 0;
    this.safeX = x; this.safeY = y; this.safeT = 0; this.dead = false; this.deadT = 0; this.frozen = false;
    this.inWater = 0; this.visY = y; this.stepAcc = 0; this.fx = () => {}; this.onOneway = false; this.dropT = 0; this.fallStart = y;
  }
  hits(x, y) { return this.t.boxHits(x - HW, y - HH, x + HW, y); }
  oneway(x, y0, y1) { // feet crossing a jump-through surface while descending
    const ow = this.t.oneways;
    for (let i = 0; i < ow.length; i++) { const o = ow[i]; if (o.on && x + HW - 2 > o.x0 && x - HW + 2 < o.x1 && y0 <= o.y + 0.01 && y1 >= o.y) return o; }
    return null;
  }
  grounded() { return this.hits(this.x, this.y + 1) || (this.dropT <= 0 && !!this.oneway(this.x, this.y, this.y + 1)); }
  moveX(dx) {
    let rem = dx; this.hitWall = 0;
    while (Math.abs(rem) > 1e-4) {
      const s = clamp(rem, -4, 4); rem -= s;
      if (!this.hits(this.x + s, this.y)) { this.x += s; continue; }
      let ok = false; const maxUp = this.onGround ? 12 : (this.vy >= 0 && !(this.nubT > 0) ? 6 : 0);
      for (let up = 2; up <= maxUp; up += 2) if (!this.hits(this.x + s, this.y - up)) { this.x += s; this.y -= up; ok = true; break; }
      if (!ok) { // creep to contact
        const sg = Math.sign(s); let k = 0; while (k < 4 && !this.hits(this.x + sg, this.y)) { this.x += sg; k++; }
        this.hitWall = sg; break;
      }
    }
  }
  moveY(dy) {
    let rem = dy, slips = 0; this.landed = false; this.bonk = false;
    while (Math.abs(rem) > 1e-4) {
      const s = clamp(rem, -4, 4); rem -= s;
      if (s > 0) {
        const o = this.dropT <= 0 ? this.oneway(this.x, this.y, this.y + s) : null;
        if (o) { this.y = o.y; this.landed = true; this.onOneway = true; return; }
        if (!this.hits(this.x, this.y + s)) { this.y += s; continue; }
        let k = 0; while (k < 4 && !this.hits(this.x, this.y + 1)) { this.y += 1; k++; }
        const sd = slips < 4 ? this.nub() : 0;
        if (sd) { this.x -= sd * 3; this.nubT = 0.14; slips++; rem += s; continue; }   // slip off a tiny wall nub instead of perching on it
        this.landed = true; this.onOneway = false; return;
      }
      if (!this.hits(this.x, this.y + s)) { this.y += s; continue; }
      let fixed = false; // corner correction: slip around small overhang corners
      for (const ox of [2, -2, 4, -4, 6, -6, 8, -8]) if (!this.hits(this.x + ox, this.y + s)) { this.x += ox; this.y += s; fixed = true; break; }
      if (!fixed) { this.bonk = true; return; }
    }
  }
  nub() { // standing on only a sliver of a wall's roughness? -> which side it is on
    const t = this.t, x = this.x, y = this.y;
    if (t.boxHits(x - 3, y, x + 3, y + 3)) return 0;
    const r = t.boxHits(x + 3, y, x + HW, y + 3), l = t.boxHits(x - HW, y, x - 3, y + 3), sd = r && !l ? 1 : (l && !r ? -1 : 0);
    if (!sd || !t.boxHits(sd > 0 ? x + HW : x - HW - 10, y - 30, sd > 0 ? x + HW + 10 : x - HW, y - 10) || this.hits(x - sd * 3, y)) return 0;
    return sd;
  }
  touchingWall(dir) {
    const x0 = dir > 0 ? this.x + HW : this.x - HW - 2, x1 = x0 + 2, t = this.t;
    return t.boxHits(x0, this.y - 33, x1, this.y - 27) && t.boxHits(x0, this.y - 13, x1, this.y - 7);
  }
  hurt(dirX, dmg = 1) {
    if (this.invT > 0 || this.dead) return false;
    this.hp -= dmg; this.invT = 1.2; this.hurtT = 0.3; this.vx = dirX * 280; this.vy = -360; this.dashT = 0; this.charge = 0; this.attackT = 0;
    this.fx('hurt'); if (this.hp <= 0) { this.dead = true; this.deadT = 0; this.fx('die'); }
    return true;
  }
  bounce(v) { this.vy = -v; this.canDouble = true; this.canDash = true; this.onGround = false; this.coyote = 0; this.djT = 0; this.jumpHeldBoost = 0.25; }
  place(x, y) { this.x = x; this.y = y; this.vx = this.vy = 0; this.visY = y; this.dashT = 0; this.fallStart = y; }

  update(dt, inp, water) {
    const s = inp.s; this.stateT += dt;
    this.invT = Math.max(0, this.invT - dt); this.hurtT = Math.max(0, this.hurtT - dt); this.dashCd = Math.max(0, this.dashCd - dt);
    this.attackCd = Math.max(0, this.attackCd - dt); this.wallLock = Math.max(0, this.wallLock - dt); this.burstT = Math.max(0, this.burstT - dt);
    this.landT = Math.max(0, this.landT - dt); this.djT = Math.max(0, this.djT - dt); this.wjT = Math.max(0, this.wjT - dt); this.dropT = Math.max(0, this.dropT - dt);
    this.jumpHeldBoost = Math.max(0, (this.jumpHeldBoost || 0) - dt);
    this.nubT = Math.max(0, (this.nubT || 0) - dt);
    if (this.attackT > 0) this.attackT = Math.max(0, this.attackT - dt);
    if (this.dead) { this.deadT += dt; this.vx = approach(this.vx, 0, 900 * dt); this.vy = Math.min(this.vy + 1500 * dt, 500); this.moveX(this.vx * dt); this.moveY(this.vy * dt); this.state = 'dead'; return; }
    if (this.energy < this.maxEnergy) { this.energyT += dt; if (this.energyT > 8) { this.energyT = 0; this.energy++; this.fx('energy'); } }
    const ctl = !this.frozen && this.hurtT <= 0;
    const ax = ctl ? s.x : 0;
    const wasGround = this.onGround;
    // ---- water ----
    let wd = 0, deep = false;
    for (const w of water) if (this.x > w.x0 && this.x < w.x1 && this.y > w.y && this.y - HH < w.bottom) { wd = this.y - w.y; deep = w.deep; if (this.inWater <= 0 && wd > 2) this.fx('splash', { x: this.x, y: w.y, v: Math.abs(this.vy) }); this.waterY = w.y; }
    this.inWater = wd;
    if (deep && wd > 30) { this.fx('drown'); return; }
    const slow = wd > 4 ? 0.72 : 1;
    // ---- horizontal ----
    if (this.dashT > 0) {
      this.dashT -= dt; const k = 1 - this.dashT / DASH_T;
      this.vx = this.dashDir * (k < 0.7 ? DASH_V : DASH_V - (DASH_V - 330) * (k - 0.7) / 0.3); this.vy = 0;
      if (this.dashT <= 0) { this.vx = this.dashDir * 320; }
    } else if (this.wallLock <= 0 && this.hurtT <= 0) {
      const mv = RUN * slow * (this.charge > 0 ? 0.35 : 1), tgt = ax * mv;
      let acc;
      if (this.onGround) acc = ax === 0 ? DEC_G : (Math.sign(ax) !== Math.sign(this.vx) && Math.abs(this.vx) > 40 ? TURN_G : (Math.abs(this.vx) > mv ? DEC_G * 0.5 : ACC_G));
      else acc = ax === 0 ? DEC_A : (Math.sign(ax) !== Math.sign(this.vx) ? ACC_A * 1.25 : (Math.abs(this.vx) > mv ? DEC_A * 0.6 : ACC_A));
      this.vx = approach(this.vx, tgt, acc * dt);
      if (ax !== 0 && this.attackT <= 0) this.facing = ax > 0 ? 1 : -1;
    }
    // ---- jump buffering / coyote ----
    if (ctl && inp.pressed('jump')) this.jbuf = JBUF; else this.jbuf = Math.max(0, this.jbuf - dt);
    this.coyote = this.onGround ? COYOTE : Math.max(0, this.coyote - dt);
    if (!this.onGround && this.dashT <= 0) {
      let wd2 = 0; if (this.touchingWall(1)) wd2 = 1; else if (this.touchingWall(-1)) wd2 = -1;
      if (wd2 && (ax === wd2 || this.wallDir === wd2 || this.vx * wd2 > 20) && this.wallLock <= 0.04) { this.wallDir = wd2; this.wallGrace = 0.1; this.wallFrom = wd2; this.canDash = true; }
      else { this.wallDir = 0; this.wallGrace = Math.max(0, this.wallGrace - dt); }
      if (this.wallDir && ax === -this.wallDir) { this.wallDir = 0; }
    } else { this.wallDir = 0; this.wallGrace = 0; }
    if (this.jbuf > 0 && this.dashT <= 0) {
      if (this.onOneway && s.down && this.onGround) { this.dropT = 0.2; this.jbuf = 0; this.onGround = false; this.coyote = 0; }
      else if (this.coyote > 0) { this.vy = -JUMP_V; this.jbuf = 0; this.coyote = 0; this.onGround = false; this.fx('jump', { mat: this.t.matAt(this.x, this.y + 3) }); this.fallStart = this.y; }
      else if (this.wallDir || this.wallGrace > 0) {
        const d = this.wallFrom; this.vx = -d * 395; this.vy = -615; this.wallLock = 0.15; this.facing = -d; this.jbuf = 0; this.wallDir = 0; this.wallGrace = 0; this.wjT = 0.2;
        this.fx('walljump', { dir: d });
      } else if (this.canDouble) { this.vy = -DJUMP_V; this.canDouble = false; this.jbuf = 0; this.djT = 0.24; this.fx('djump'); }
    }
    // ---- dash ----
    if (ctl && inp.pressed('dash') && this.canDash && this.dashCd <= 0 && this.dashT <= 0) {
      this.dashT = DASH_T; this.dashCd = DASH_CD; this.dashDir = ax !== 0 ? Math.sign(ax) : (this.wallDir ? -this.wallDir : this.facing); this.facing = this.dashDir;
      this.canDash = false; this.vy = 0; this.charge = 0; this.wallDir = 0; this.fx('dash', { dir: this.dashDir });
    }
    // ---- attack / resonance ----
    if (ctl && inp.pressed('attack') && this.attackCd <= 0 && this.dashT <= 0) { this.attackT = this.attackDur; this.attackCd = 0.33; this.attackHit = false; this.charge = 0; if (this.onGround) this.vx += this.facing * 70; this.fx('attack'); }
    if (ctl && s.burst && this.energy > 0 && this.dashT <= 0 && this.burstT <= 0) {
      if (this.charge === 0) this.fx('charge');
      this.charge = Math.min(1, this.charge + dt / 0.5);
      if (this.charge >= 1) { this.charge = 0; this.energy--; this.energyT = 0; this.burstT = 0.45; this.fx('burst'); }
    } else if (this.charge > 0) { this.charge = 0; this.fx('chargeCancel'); }
    // ---- gravity ----
    if (this.dashT <= 0) {
      const held = s.jump || this.jumpHeldBoost > 0;
      let g = this.vy < 0 ? (held ? G_UP : G_CUT) : G_DOWN;
      if (Math.abs(this.vy) < 80 && held) g *= 0.55;
      if (this.burstT > 0.2) g *= 0.25;
      this.vy += g * dt;
      const mf = this.wallDir ? WALL_SLIDE : MAX_FALL * (wd > 10 ? 0.4 : 1);
      if (this.vy > mf) this.vy = this.wallDir ? approach(this.vy, mf, 3000 * dt) : mf;
    }
    // ---- integrate ----
    const py = this.y;
    this.moveX(this.vx * dt);
    if (this.hitWall) { if (this.dashT > 0) { this.dashT = Math.min(this.dashT, 0.02); } this.vx = 0; }
    if (wasGround && this.vy >= 0 && this.dashT <= 0) { // hug slopes going downhill
      if (!this.hits(this.x, this.y + 1) && (this.hits(this.x, this.y + 13))) { let k = 0; while (k < 12 && !this.hits(this.x, this.y + 1) && !(this.dropT <= 0 && this.oneway(this.x, this.y, this.y + 1))) { this.y += 1; k++; } }
    }
    this.moveY(this.vy * dt);
    if (this.bonk && this.vy < 0) this.vy = 0;
    const impact = this.vy;
    if (this.landed) this.vy = 0;
    this.onGround = this.vy >= 0 && this.grounded();
    if (!this.onGround) this.onOneway = false; else if (!this.hits(this.x, this.y + 1)) this.onOneway = true; else this.onOneway = false;
    if (this.onGround) {
      if (!wasGround) { this.landT = 0.16; this.fx('land', { v: impact, mat: this.t.matAt(this.x, this.y + 3), wet: wd > 2 }); }
      this.canDouble = true; if (this.dashT <= 0) this.canDash = true;
      this.safeT += dt;
      if (this.safeT > 0.25 && wd < 4 && !this.onOneway && this.invT <= 0) { this.safeX = this.x; this.safeY = this.y; }
    } else this.safeT = 0;
    // exact visual footing from the distance field (no stair-stepping)
    if (this.onGround && !this.onOneway) { const gy = this.t.groundBelow(this.x, this.y - 12, 26); this.visY = gy !== null && Math.abs(gy - this.y) < 7 ? gy : this.y; } else this.visY = this.y;
    // ---- animation state ----
    const prev = this.state; let st;
    if (this.hurtT > 0) st = 'hurt';
    else if (this.dashT > 0) st = 'dash';
    else if (this.onGround) st = this.landT > 0 && Math.abs(this.vx) < 60 ? 'land' : (Math.abs(this.vx) > 22 ? 'run' : 'idle');
    else if (this.wallDir) { st = 'wall'; this.facing = this.wallDir; }
    else if (this.djT > 0) st = 'djump';
    else if (this.wjT > 0) st = 'walljump';
    else st = this.vy < 30 ? 'rise' : 'fall';
    if (st !== prev) { this.state = st; this.stateT = 0; }
    if (st === 'run') {
      const adv = Math.abs(this.vx) * dt; this.runPhase += adv / (8 + 5 * Math.min(1, Math.abs(this.vx) / RUN)); this.stepAcc += adv;
      if (this.stepAcc > 46) { this.stepAcc = 0; this.fx('step', { mat: this.t.matAt(this.x, this.y + 3), wet: wd > 2 }); }
    }
    if (st === 'wall' && this.vy > 60) { this.slideAcc = (this.slideAcc || 0) + dt; if (this.slideAcc > 0.07) { this.slideAcc = 0; this.fx('slide', { dir: this.wallDir }); } }
  }
}
export const HERO_HW = HW, HERO_HH = HH;
