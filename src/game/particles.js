// Pooled particles. Alpha-blended ones are lit by the light buffer; additive ones glow.
import { TAU, lerp } from '../core/util.js';

export class Particles {
  constructor(max = 1400) { this.p = []; this.max = max; this.free = []; }
  spawn(o) {
    if (this.p.length >= this.max) return null;
    const q = this.free.pop() || {};
    q.x = o.x; q.y = o.y; q.vx = o.vx || 0; q.vy = o.vy || 0; q.life = 0; q.max = o.life || 1;
    q.s0 = o.s0 ?? 8; q.s1 = o.s1 ?? q.s0; q.rot = o.rot ?? 0; q.vr = o.vr || 0; q.r = o.r ?? 1; q.g = o.g ?? 1; q.b = o.b ?? 1; q.a = o.a ?? 1;
    q.add = o.add ? 1 : 0; q.reg = o.reg; q.grav = o.grav || 0; q.drag = o.drag || 0; q.lit = o.lit ?? (o.add ? 0 : 1);
    q.wob = o.wob || 0; q.wf = o.wf || 1; q.ph = o.ph ?? Math.random() * TAU; q.fin = o.fin ?? 0.15; q.fout = o.fout ?? 0.5; q.tw = o.tw || 0; q.ar = o.ar ?? 1;
    q.wind = o.wind || 0; q.collide = o.collide || null; q.front = o.front ? 1 : 0;
    this.p.push(q); return q;
  }
  update(dt, time, windFn) {
    const p = this.p;
    for (let i = p.length - 1; i >= 0; i--) {
      const q = p[i]; q.life += dt;
      if (q.life >= q.max) { this.free.push(q); p[i] = p[p.length - 1]; p.pop(); continue; }
      q.vy += q.grav * dt;
      if (q.drag) { const k = Math.exp(-q.drag * dt); q.vx *= k; q.vy *= k; }
      let vx = q.vx; if (q.wind) vx += windFn(q.x, time) * q.wind;
      if (q.wob) vx += Math.sin(time * q.wf + q.ph) * q.wob;
      q.x += vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt;
      if (q.collide && q.vy > 0 && q.collide.solidAt(q.x, q.y)) { q.life = q.max; if (q.onHit) q.onHit(q); }
    }
  }
  draw(R, additive, front, view, time) {
    const b = R.batch, p = this.p, x0 = view.x - view.hw - 60, x1 = view.x + view.hw + 60, y0 = view.y - view.hh - 60, y1 = view.y + view.hh + 60;
    for (let i = 0; i < p.length; i++) {
      const q = p[i]; if (q.add !== additive || q.front !== front) continue;
      if (q.x < x0 || q.x > x1 || q.y < y0 || q.y > y1) continue;
      const t = q.life / q.max;
      let a = q.a * Math.min(1, t / q.fin) * Math.min(1, (1 - t) / q.fout);
      if (q.tw) a *= 0.55 + 0.45 * Math.sin(time * q.tw + q.ph * 7);
      if (a <= 0.004) continue;
      const s = lerp(q.s0, q.s1, t);
      b.rot(q.reg, q.x, q.y, s, s * q.ar, q.rot, 0.5, 0.5, q.r, q.g, q.b, a, q.lit, q.add);
    }
  }
}
