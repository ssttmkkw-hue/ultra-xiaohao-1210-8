// 絮 (Xù) — a moth-seed spirit. A fully procedural vector puppet: pose blending, springs and
// secondary motion on antennae and wing-tails. Redrawn every frame into a small canvas.
import { clamp, lerp, damp, Spring, TAU, smoothstep } from '../core/util.js';

const SIZE = 168, PX = 3.2, OX = 84, OY = 122, VS = 1.18; // VS: on-screen scale of the puppet   // canvas units, px per unit, origin (feet)
const P_KEYS = ['lean', 'bob', 'headTilt', 'headDx', 'headDy', 'fax', 'fay', 'fbx', 'fby', 'hax', 'hay', 'hbx', 'hby', 'blink', 'core', 'lift'];

function chain(n) { const a = []; for (let i = 0; i < n; i++) a.push({ x: 0, y: 0, vx: 0, vy: 0 }); return a; }

export class Hero {
  constructor(R) {
    this.c = document.createElement('canvas'); this.c.width = this.c.height = Math.round(SIZE * PX);
    this.g = this.c.getContext('2d');
    this.tex = R.tex(this.c); this.reg = { tex: this.tex.t, u0: 0, v0: 0, u1: 1, v1: 1 };
    this.pose = {}; for (const k of P_KEYS) this.pose[k] = 0;
    this.sq = new Spring(0, 260, 13); this.wing = new Spring(0.05, 170, 11); this.wingB = new Spring(0.05, 120, 9);
    this.leanS = new Spring(0, 200, 18);
    this.ant = [chain(5), chain(5)]; this.tail = [chain(5), chain(5)];
    this.t = 0; this.blinkT = 2; this.inited = false; this.ghosts = []; this.sweep = 0; this.eyeMode = 0;
    this.wx = 0; this.wy = 0; this.f = 1; this.glowPts = [];
  }
  // ---- pose targets from the player state ----
  target(p) {
    const T = { lean: 0, bob: 0, headTilt: 0, headDx: 0, headDy: 0, fax: 3.3, fay: 0, fbx: -3.3, fby: 0, hax: 3.5, hay: -15.5, hbx: -1, hby: -15, blink: 0, core: 0.55, lift: 0 };
    let wing = 0.06, sqT = 0; const t = this.t, st = p.state, s = clamp(Math.abs(p.vx) / 300, 0, 1.2);
    this.eyeMode = 0; this.sweep = 0;
    if (st === 'idle') {
      const br = Math.sin(t * 2.1);
      T.bob = br * 0.7; sqT = br * 0.014; wing = 0.07 + br * 0.02 + (Math.sin(t * 0.37) > 0.93 ? 0.25 : 0);
      T.headTilt = Math.sin(t * 0.6) * 0.045; T.headDx = Math.sin(t * 0.23) > 0.6 ? 1.2 : 0;
    } else if (st === 'run') {
      const ph = p.runPhase, stride = 4.5 + 6.5 * s, liftH = 2.5 + 4.5 * s;
      T.fax = Math.sin(ph) * stride; T.fay = -Math.max(0, Math.cos(ph)) * liftH;
      T.fbx = Math.sin(ph + Math.PI) * stride; T.fby = -Math.max(0, Math.cos(ph + Math.PI)) * liftH;
      T.bob = -Math.abs(Math.sin(ph)) * 1.6 * s; T.lean = 0.05 + 0.2 * s; T.headTilt = -0.07 * s;
      T.hax = 3 - Math.sin(ph) * 4.5 * s; T.hay = -15.5 - Math.abs(Math.sin(ph)) * 1.5; T.hbx = -1 + Math.sin(ph) * 4 * s;
      wing = 0.14 + 0.3 * s + Math.sin(ph * 2) * 0.04;
    } else if (st === 'rise' || st === 'walljump') {
      T.fax = -4.5; T.fay = 2.6; T.fbx = 0.5; T.fby = 3.2; T.hax = 6; T.hay = -27; T.hbx = -5; T.hby = -22;
      T.lean = 0.1 * clamp(p.vx * p.facing / 300, -1, 1) + (st === 'walljump' ? 0.22 : 0);
      wing = 0.5; sqT = 0.1; T.headTilt = -0.12;
    } else if (st === 'fall') {
      const k = clamp(p.vy / 700, 0, 1);
      T.fax = -1.5; T.fay = -3.5; T.fbx = 5; T.fby = -2; T.hax = 7.5; T.hay = -24 - 3 * k; T.hbx = -7; T.hby = -23 - 3 * k;
      wing = 0.82 + 0.2 * k + Math.sin(t * 22) * 0.035; sqT = 0.04 * k; T.headTilt = 0.1; T.lean = 0.06 * clamp(p.vx * p.facing / 300, -1, 1);
    } else if (st === 'djump') {
      const k = clamp(p.stateT / 0.22, 0, 1);
      T.fax = -3; T.fay = -4 + 6 * k; T.fbx = 3; T.fby = -3 + 6 * k; T.hax = 7; T.hay = -27; T.hbx = -7; T.hby = -27;
      wing = k < 0.35 ? 1.35 : lerp(-0.25, 0.5, smoothstep(0.35, 1, k)); sqT = 0.16 * (1 - k); T.core = 1; T.headTilt = -0.15;
    } else if (st === 'dash') {
      T.lean = 1.22; T.fax = -7; T.fay = 1; T.fbx = -5.5; T.fby = 3; T.hax = 9; T.hay = -24; T.hbx = 7; T.hby = -21;
      wing = 0.36; sqT = 0.2; T.headTilt = -0.55; T.core = 1; T.lift = 6;
    } else if (st === 'wall') {
      T.fax = 6.5; T.fay = -3; T.fbx = 7.2; T.fby = -12; T.hax = 8.5; T.hay = -30; T.hbx = 8.5; T.hby = -21;
      T.lean = -0.14; T.headTilt = 0.26; wing = 0.3 + Math.sin(t * 16) * 0.05; T.headDx = -1.5;
    } else if (st === 'land') {
      const k = clamp(p.stateT / 0.16, 0, 1);
      T.fax = 6; T.fbx = -6; sqT = -0.2 * (1 - k); wing = 0.5 * (1 - k); T.hax = 6; T.hay = -13; T.hbx = -5; T.hby = -13; T.headTilt = 0.12 * (1 - k);
    } else if (st === 'hurt') {
      T.lean = -0.45; T.fax = -6; T.fay = -3; T.fbx = 5; T.fby = -5; T.hax = 8; T.hay = -27; T.hbx = -8; T.hby = -25; wing = 1.1; sqT = -0.08; this.eyeMode = 1; T.headTilt = -0.3;
    } else if (st === 'dead') {
      T.lean = -1.2; wing = 0.2; this.eyeMode = 2; T.core = 0; T.lift = 2;
    }
    // overlays
    if (p.attackT > 0) {
      const k = 1 - p.attackT / p.attackDur; this.sweep = k;
      T.lean += 0.3 * Math.sin(k * Math.PI); T.hax = 11; T.hay = -22 + 6 * k; T.headTilt += 0.18 * Math.sin(k * Math.PI); T.core = 1;
    }
    if (p.charge > 0) {
      const k = clamp(p.charge, 0, 1);
      sqT -= 0.13 * k; T.headTilt += 0.36 * k; wing = lerp(wing, -0.3, k); T.hax = 4; T.hay = -19; T.hbx = 2; T.hby = -18; T.core = 0.6 + k; T.bob += Math.sin(t * 60) * 0.4 * k;
    }
    if (p.burstT > 0) {
      const k = p.burstT / 0.45;
      sqT += 0.2 * k; wing = 1.4; T.headTilt -= 0.34 * k; T.hax = 9; T.hay = -29; T.hbx = -9; T.hby = -29; T.lift = 7 * k; T.core = 1.6; T.fay = 2; T.fby = 2;
    }
    return { T, wing, sqT };
  }
  update(dt, p) {
    this.t += dt; const { T, wing, sqT } = this.target(p), po = this.pose;
    const fast = p.state === 'dash' || p.attackT > 0 ? 40 : 20;
    for (const k of P_KEYS) po[k] = k === 'lean' ? po[k] : damp(po[k], T[k], fast, dt);
    po.lean = this.leanS.update(T.lean, dt);
    this.sq.update(sqT, dt); this.wing.update(wing, dt); this.wingB.update(wing, dt);
    this.blinkT -= dt; if (this.blinkT < -0.12) this.blinkT = 1.5 + Math.random() * 3.5;
    po.blink = this.blinkT < 0 ? 1 : 0;
    this.f = p.facing;
    // smooth the vertical so 4px collision steps never show
    const ty = p.visY ?? p.y;
    this.wx = p.x; this.wy = !this.inited ? ty : (Math.abs(ty - this.wy) > 14 || !p.onGround ? ty : damp(this.wy, ty, 34, dt));
    // secondary motion: spring chains chasing rest shapes in world space
    const f = this.f, ca = Math.cos(po.lean * f), sa = Math.sin(po.lean * f), sy = 1 + this.sq.x, sx = 1 - this.sq.x * 0.55;
    const W = (lx, ly) => { // body-local (facing right, feet origin) -> world
      let x = lx * sx, y = (ly + 12) * sy; const rx = x * f * ca - y * sa, ry = x * f * sa + y * ca;
      return [this.wx + rx, this.wy + ry - 12 * sy + po.bob - po.lift];
    };
    this._W = W;
    const hc = [1.5 + po.headDx, -34.5 + po.headDy], ht = po.headTilt;
    const HW = (lx, ly) => { const c = Math.cos(ht), s = Math.sin(ht); return W(hc[0] + lx * c - ly * s, hc[1] + lx * s + ly * c); };
    this._HW = HW; this._hc = hc;
    const antRest = [[[-2, -8], [-4.5, -14], [-8.5, -19], [-13.5, -22.5], [-19, -24]], [[1.5, -8.6], [0.5, -15], [-2.5, -20.5], [-6.5, -24.5], [-11.5, -27]]];
    for (let a = 0; a < 2; a++) for (let i = 0; i < 5; i++) {
      const q = this.ant[a][i], [tx, ty2] = HW(antRest[a][i][0], antRest[a][i][1]);
      if (!this.inited || i === 0) { q.x = tx; q.y = ty2; q.vx = q.vy = 0; continue; }
      const k = 230 - i * 38, d = 13 - i * 1.2;
      q.vx += ((tx - q.x) * k - q.vx * d) * dt; q.vy += ((ty2 - q.y) * k - q.vy * d) * dt; q.x += q.vx * dt; q.y += q.vy * dt;
      const mx = 9 + i * 3, ddx = q.x - tx, ddy = q.y - ty2, dl = Math.hypot(ddx, ddy); if (dl > mx) { q.x = tx + ddx / dl * mx; q.y = ty2 + ddy / dl * mx; }
    }
    // wing tails
    for (let a = 0; a < 2; a++) {
      const open = (a ? this.wingB.x : this.wing.x), ang = lerp(1.9, 3.75, open) + (a ? 0.22 : 0), L = a ? 23 : 26;
      const tip = [-5 + Math.cos(ang) * L, -25 + Math.sin(ang) * L];
      const dirx = Math.cos(ang) * 0.6 + 0.0, diry = Math.sin(ang) * 0.6 + 0.75;
      for (let i = 0; i < 5; i++) {
        const sw = Math.sin(this.t * 3.1 + i * 0.9 + a * 1.7) * i * 0.5;
        const q = this.tail[a][i], [tx, ty2] = W(tip[0] + dirx * i * 3.1 - i * 0.5 + sw, tip[1] + diry * i * 3.1);
        if (!this.inited || i === 0) { q.x = tx; q.y = ty2; q.vx = q.vy = 0; continue; }
        const k = 190 - i * 30, d = 11 - i * 1.2;
        q.vx += ((tx - q.x) * k - q.vx * d) * dt; q.vy += ((ty2 - q.y) * k - q.vy * d + 60) * dt; q.x += q.vx * dt; q.y += q.vy * dt;
        const mx = 3 + i * 2.6, ddx = q.x - tx, ddy = q.y - ty2, dl = Math.hypot(ddx, ddy); if (dl > mx) { q.x = tx + ddx / dl * mx; q.y = ty2 + ddy / dl * mx; }
      }
    }
    this.inited = true;
    // dash afterimages
    for (let i = this.ghosts.length - 1; i >= 0; i--) { this.ghosts[i].a -= dt * 3.6; if (this.ghosts[i].a <= 0) this.ghosts.splice(i, 1); }
    if (p.state === 'dash') { this._gt = (this._gt || 0) - dt; if (this._gt <= 0) { this._gt = 0.028; this.ghosts.push({ x: this.wx, y: this.wy, a: 0.55 }); } }
    this.paint(p);
  }
  paint(p) {
    const g = this.g, po = this.pose, f = this.f, t = this.t;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.c.width, this.c.height);
    g.setTransform(PX, 0, 0, PX, OX * PX, OY * PX);
    const L = (q) => [q.x - this.wx, q.y - this.wy];           // world -> canvas local
    const W = (x, y) => { const w = this._W(x, y); return [w[0] - this.wx, w[1] - this.wy]; };
    const HW = (x, y) => { const w = this._HW(x, y); return [w[0] - this.wx, w[1] - this.wy]; };
    const hurtFlash = p.invT > 0 && Math.sin(t * 50) > 0.2 ? 0.55 : 1;
    g.globalAlpha = hurtFlash; g.lineCap = 'round'; g.lineJoin = 'round';
    const INK = '#2b2340', IVORY = '#fbf5e6';
    const lg = (x0, y0, x1, y1, st) => { const a = W(x0, y0), b = W(x1, y1), gr = g.createLinearGradient(a[0], a[1], b[0], b[1]); for (const [o, c] of st) gr.addColorStop(o, c); return gr; };
    const path = (pts) => { // pts: [['M',x,y],['C',x1,y1,x2,y2,x,y],['Q',...],['Z']] in body space
      g.beginPath();
      for (const s of pts) {
        if (s[0] === 'M') { const a = W(s[1], s[2]); g.moveTo(a[0], a[1]); }
        else if (s[0] === 'C') { const a = W(s[1], s[2]), b = W(s[3], s[4]), c = W(s[5], s[6]); g.bezierCurveTo(a[0], a[1], b[0], b[1], c[0], c[1]); }
        else if (s[0] === 'Q') { const a = W(s[1], s[2]), b = W(s[3], s[4]); g.quadraticCurveTo(a[0], a[1], b[0], b[1]); }
        else g.closePath();
      }
    };
    // ---- wings (far then near) with trailing tails ----
    const wingDraw = (a) => {
      const open = a ? this.wingB.x : this.wing.x; let ang = lerp(1.9, 3.75, open) + (a ? 0.22 : 0);
      if (!a && this.sweep > 0) ang = lerp(ang, ang + 3.9, Math.sin(Math.min(1, this.sweep * 1.5) * Math.PI * 0.5)) - smoothstep(0.66, 1, this.sweep) * 3.9;
      const Lw = a ? 23 : 26, wd = a ? 0.85 : 1, ca = Math.cos(ang), sa = Math.sin(ang);
      const wp = (lx, ly) => W(-5 + lx * ca - ly * sa * wd, -25 + lx * sa + ly * ca * wd);
      const k = Lw / 27;
      const P = [[0, 0], [6 * k, 9], [18 * k, 11.5], [27 * k, 4.5], [29.5 * k, 1], [27 * k, -3], [23 * k, -4], [17 * k, -7], [8 * k, -7], [0, -2.5]].map((q) => wp(q[0], q[1]));
      g.beginPath(); g.moveTo(P[0][0], P[0][1]); g.bezierCurveTo(P[1][0], P[1][1], P[2][0], P[2][1], P[3][0], P[3][1]);
      g.bezierCurveTo(P[4][0], P[4][1], P[5][0], P[5][1], P[6][0], P[6][1]); g.bezierCurveTo(P[7][0], P[7][1], P[8][0], P[8][1], P[9][0], P[9][1]); g.closePath();
      const b0 = wp(0, 0), b1 = wp(Lw, 2), gr = g.createLinearGradient(b0[0], b0[1], b1[0], b1[1]);
      if (a) { gr.addColorStop(0, 'rgba(206,222,224,0.95)'); gr.addColorStop(0.6, 'rgba(150,196,200,0.92)'); gr.addColorStop(1, 'rgba(222,178,140,0.95)'); }
      else { gr.addColorStop(0, 'rgba(244,252,242,0.97)'); gr.addColorStop(0.55, 'rgba(188,236,224,0.95)'); gr.addColorStop(1, 'rgba(255,214,150,0.98)'); }
      g.fillStyle = gr; g.fill();
      g.strokeStyle = 'rgba(70,90,110,0.35)'; g.lineWidth = 0.5; g.stroke();
      g.strokeStyle = a ? 'rgba(80,110,120,0.3)' : 'rgba(110,150,150,0.38)'; g.lineWidth = 0.45;
      for (const [ex, ey] of [[24, 4], [21, 0.5], [18, -4], [11, 7]]) { const e = wp(ex * k, ey); g.beginPath(); g.moveTo(b0[0], b0[1]); g.quadraticCurveTo(...wp(ex * k * 0.5, ey * 0.75), e[0], e[1]); g.stroke(); }
      const es = wp(16.5 * k, 2.2); g.fillStyle = 'rgba(60,44,90,0.55)'; g.beginPath(); g.arc(es[0], es[1], 2.5 * k, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,190,110,0.95)'; g.beginPath(); g.arc(es[0], es[1], 1.35 * k, 0, TAU); g.fill();
      // tail ribbon
      const tl = this.tail[a].map(L); const n = tl.length, Lp = [], Rp = [];
      for (let i = 0; i < n; i++) { const A = tl[Math.max(0, i - 1)], B = tl[Math.min(n - 1, i + 1)]; let tx = B[0] - A[0], ty = B[1] - A[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; const w = lerp(2.5, 0.3, Math.pow(i / (n - 1), 0.8)) * (a ? 0.85 : 1); Lp.push([tl[i][0] - ty * w, tl[i][1] + tx * w]); Rp.push([tl[i][0] + ty * w, tl[i][1] - tx * w]); }
      g.beginPath(); g.moveTo(Lp[0][0], Lp[0][1]); for (let i = 1; i < n; i++) g.lineTo(Lp[i][0], Lp[i][1]); for (let i = n - 1; i >= 0; i--) g.lineTo(Rp[i][0], Rp[i][1]); g.closePath();
      const tg = g.createLinearGradient(tl[0][0], tl[0][1], tl[n - 1][0], tl[n - 1][1]); tg.addColorStop(0, a ? 'rgba(214,176,140,0.95)' : 'rgba(255,214,150,0.98)'); tg.addColorStop(1, a ? 'rgba(230,150,90,0.7)' : 'rgba(255,170,90,0.85)');
      g.fillStyle = tg; g.fill();
      if (!a) this._tailTip = this.tail[0][n - 1];
    };
    wingDraw(1);
    // ---- far antenna ----
    const antDraw = (a) => {
      const pts = this.ant[a].map(L), M = 14, cs = [], Lp = [], Rp = [];
      for (let i = 0; i <= M; i++) { // resample the chain, build a soft plume around it
        const u = i / M * 4, i0 = Math.min(3, Math.floor(u)), ft = u - i0, x = lerp(pts[i0][0], pts[i0 + 1][0], ft), y = lerp(pts[i0][1], pts[i0 + 1][1], ft);
        let tx = pts[i0 + 1][0] - pts[i0][0], ty = pts[i0 + 1][1] - pts[i0][1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
        const uu = i / M, w = 3.3 * Math.pow(Math.sin(Math.PI * Math.pow(uu, 0.7)), 0.8) * (1 - 0.35 * uu) + 0.25;
        cs.push([x, y, tx, ty, w]); Lp.push([x - ty * w * 1.15 * -f, y + tx * w * 1.15 * -f]); Rp.push([x + ty * w * 0.6 * -f, y - tx * w * 0.6 * -f]);
      }
      g.beginPath(); g.moveTo(Lp[0][0], Lp[0][1]); for (let i = 1; i <= M; i++) g.lineTo(Lp[i][0], Lp[i][1]); for (let i = M; i >= 0; i--) g.lineTo(Rp[i][0], Rp[i][1]); g.closePath();
      g.fillStyle = a ? 'rgba(206,200,196,0.92)' : 'rgba(253,246,226,0.97)'; g.fill();
      g.strokeStyle = a ? 'rgba(120,110,120,0.4)' : 'rgba(176,150,120,0.5)'; g.lineWidth = 0.4;
      for (let i = 1; i < M; i++) { const c = cs[i]; g.beginPath(); g.moveTo(Lp[i][0] - c[2] * 1.2, Lp[i][1] - c[3] * 1.2); g.lineTo(c[0], c[1]); g.lineTo(Rp[i][0] - c[2] * 0.8, Rp[i][1] - c[3] * 0.8); g.stroke(); }
      g.strokeStyle = a ? '#5a4e6c' : '#43375a'; g.lineWidth = 0.9;
      g.beginPath(); g.moveTo(cs[0][0], cs[0][1]); for (let i = 1; i <= M; i++) g.lineTo(cs[i][0], cs[i][1]); g.stroke();
      g.fillStyle = '#ffd58a'; g.beginPath(); g.arc(pts[4][0], pts[4][1], 1.5, 0, TAU); g.fill();
    };
    antDraw(1);
    // ---- limbs ----
    const limb = (hx, hy, fx, fy, bend, w0, w1, col, foot) => {
      const a = W(hx, hy); const air = !p.onGround || p.state === 'dash';
      const b = air ? W(hx + fx - (hx > 0 ? 2.5 : -2.5) * 0 , hy + 11 + fy) : [(fx) * f, fy + (po.bob - po.lift) * 0];
      const mx = (a[0] + b[0]) / 2 + bend * f, my = (a[1] + b[1]) / 2;
      g.strokeStyle = col; g.lineWidth = w0; g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo(mx, my, b[0], b[1]); g.stroke();
      if (foot) { g.fillStyle = col; g.beginPath(); g.ellipse(b[0] + 1.2 * f, b[1] - 0.9, 2.7, 1.5, 0, 0, TAU); g.fill(); }
    };
    const arm = (sx, sy, hx, hy, col) => { const a = W(sx, sy), b = W(hx, hy); g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo((a[0] + b[0]) / 2 - 1.5 * f, (a[1] + b[1]) / 2 + 1.5, b[0], b[1]); g.stroke(); g.fillStyle = col; g.beginPath(); g.arc(b[0], b[1], 1.25, 0, TAU); g.fill(); };
    limb(-2.2, -11, po.fbx, po.fby, 1.6, 2.6, 2, '#3a3152', true);
    arm(1.5, -23.5, po.hbx, po.hby, '#3a3152');
    // ---- torso ----
    path([['M', -5.2, -27.5], ['C', -9.8, -22, -9.8, -12, -6, -9.4], ['C', -3, -7.3, 4, -7.3, 6.6, -10], ['C', 9.8, -13.5, 8.6, -23, 5, -28], ['Z']]);
    g.fillStyle = lg(-8, -10, 6, -28, [[0, '#b3acd2'], [0.55, '#e9e4ee'], [1, IVORY]]); g.fill();
    g.strokeStyle = 'rgba(60,50,100,0.32)'; g.lineWidth = 0.55; g.stroke();
    { const c = W(3, -18.5), cr = 7.5 + po.core * 2.5, gr = g.createRadialGradient(c[0], c[1], 0, c[0], c[1], cr); gr.addColorStop(0, `rgba(255,214,130,${clamp(0.5 * po.core + 0.2, 0, 1)})`); gr.addColorStop(0.5, `rgba(255,190,110,${clamp(0.2 * po.core, 0, 1)})`); gr.addColorStop(1, 'rgba(255,190,110,0)');
      g.save(); path([['M', -5.2, -27.5], ['C', -9.8, -22, -9.8, -12, -6, -9.4], ['C', -3, -7.3, 4, -7.3, 6.6, -10], ['C', 9.8, -13.5, 8.6, -23, 5, -28], ['Z']]); g.clip(); g.fillStyle = gr; g.fillRect(c[0] - cr, c[1] - cr, cr * 2, cr * 2); g.restore(); }
    limb(2.4, -11, po.fax, po.fay, 1.8, 2.9, 2.2, INK, true);
    // ---- ruff ----
    for (let i = 0; i < 9; i++) {
      const a = lerp(2.95, -0.3, i / 8), len = 7.6 + Math.sin(i * 1.7) * 1.4 + Math.sin(t * 2.1 + i) * 0.35, b0 = W(0.3, -27.4), tip = W(0.3 + Math.cos(a) * len * 1.25, -27.4 + Math.sin(a) * len * 0.8 + 2.2), sd = W(0.3 + Math.cos(a + 0.5) * 3.3, -27.4 + Math.sin(a + 0.5) * 2.4 + 1), sd2 = W(0.3 + Math.cos(a - 0.5) * 3.3, -27.4 + Math.sin(a - 0.5) * 2.4 + 1);
      g.fillStyle = i % 2 ? '#f1d49a' : '#fbe8bc'; g.beginPath(); g.moveTo(b0[0], b0[1]); g.quadraticCurveTo(sd[0], sd[1], tip[0], tip[1]); g.quadraticCurveTo(sd2[0], sd2[1], b0[0], b0[1]); g.fill();
    }
    // ---- head ----
    { const c = HW(0, 0), ht = (po.headTilt + po.lean) * f;
      g.save(); g.translate(c[0], c[1]); g.rotate(ht); g.scale(f, 1);
      g.beginPath(); g.moveTo(-10.2, 0.5); g.bezierCurveTo(-10.6, -6.5, -5, -9.6, 0.5, -9.4); g.bezierCurveTo(6.5, -9.2, 10.8, -5.5, 10.9, 0); g.bezierCurveTo(11, 4.2, 8, 8.2, 2.5, 8.6); g.bezierCurveTo(-3.5, 9, -9.8, 6.2, -10.2, 0.5); g.closePath();
      const hg = g.createRadialGradient(2.5, -3.5, 1, 0, 0, 12.5); hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.55, IVORY); hg.addColorStop(1, '#c2bbdc');
      g.fillStyle = hg; g.fill(); g.strokeStyle = 'rgba(60,50,100,0.34)'; g.lineWidth = 0.55; g.stroke();
      const bl = g.createRadialGradient(6.8, 3.6, 0, 6.8, 3.6, 3.6); bl.addColorStop(0, 'rgba(255,170,140,0.42)'); bl.addColorStop(1, 'rgba(255,170,140,0)'); g.fillStyle = bl; g.fillRect(3, 0, 8, 8);
      // eyes
      const eye = (x, y, rx, ry) => {
        if (this.eyeMode === 1) { g.strokeStyle = '#1c1a3a'; g.lineWidth = 1; g.beginPath(); g.moveTo(x - rx, y - 1.6); g.lineTo(x + rx * 0.6, y); g.lineTo(x - rx, y + 1.6); g.stroke(); return; }
        const cl = this.eyeMode === 2 ? 1 : po.blink;
        g.fillStyle = '#1c1a3a'; g.beginPath(); g.ellipse(x, y, rx, Math.max(0.35, ry * (1 - cl * 0.92)), 0.12, 0, TAU); g.fill();
        if (cl < 0.5) { g.fillStyle = 'rgba(120,150,255,0.5)'; g.beginPath(); g.ellipse(x - 0.2, y + ry * 0.35, rx * 0.6, ry * 0.35, 0, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + rx * 0.3, y - ry * 0.38, 0.85, 0, TAU); g.fill(); }
      };
      const lx = po.headDx * 0.35;
      eye(3.4 + lx, 0.4, 2.35, 3.3); eye(8.7 + lx * 0.6, 0.1, 1.45, 2.9);
      g.restore(); }
    antDraw(0);
    arm(3.2, -24, po.hax, po.hay, INK);
    wingDraw(0);
    g.globalAlpha = 1;
    // glow points in world space (for the additive pass)
    const S2 = (q) => [this.wx + (q[0] - this.wx) * VS, this.wy + (q[1] - this.wy) * VS];
    const a0 = S2([this.ant[0][4].x, this.ant[0][4].y]), a1 = S2([this.ant[1][4].x, this.ant[1][4].y]), ch = S2(this._W(3, -18.5));
    this.glowPts = [[ch[0], ch[1], 34 + po.core * 18, 0.5 + po.core * 0.3], [a0[0], a0[1], 9, 0.8], [a1[0], a1[1], 7, 0.6]];
    this.chest = ch;
  }
  upload(R) { R.updateTex(this.tex, this.c); }
  draw(R, lit = 0.22) {
    const b = R.batch, s = SIZE * VS, x = this.wx - OX * VS, y = this.wy - OY * VS;
    b.rect(this.reg, x, y, s, s, 1, 1, 1, 1, lit, 0);
  }
  drawGhosts(R) {
    const b = R.batch, s = SIZE * VS;
    for (const gh of this.ghosts) b.rect(this.reg, gh.x - OX * VS, gh.y - OY * VS, s, s, 0.55, 0.85, 1.0, gh.a * 0.55, 0, 1);
  }
  drawGlow(R, glowReg) {
    const b = R.batch;
    for (const [x, y, r, a] of this.glowPts) b.rect(glowReg, x - r, y - r, r * 2, r * 2, 1.0, 0.86, 0.6, a * 0.5, 0, 1);
  }
}
