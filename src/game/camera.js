// Cinematic camera: look-ahead, platform-snapped vertical, region framing, one-shot reveals, restrained shake.
import { clamp, damp, lerp, smoothstep, vnoise } from '../core/util.js';
import { zoneWeights } from '../world/level.js';

export class Camera {
  constructor(level) {
    this.regions = level.cams; this.bounds = level.bounds;
    this.x = 0; this.y = 0; this.zoom = 1; this.lookX = 0; this.anchorY = 0; this.trauma = 0; this.t = 0;
    this.seen = {}; this.cine = null; this.onReveal = null; this.out = { x: 0, y: 0, zoom: 1 }; this.region = null; this.override = null;
  }
  snap(p) { this.anchorY = p.y; this.lookX = 0; const r = this.find(p); this.zoom = r ? r.zoom : 1; this.x = p.x; this.y = p.y - 60 + (r && r.dy || 0); if (r && r.lockY) this.y = r.lockY; }
  find(p) {
    let best = null, ba = 1e18;
    for (const r of this.regions) if (p.x >= r.x0 && p.x < r.x1 && p.y >= r.y0 && p.y < r.y1) { const a = (r.x1 - r.x0) * (r.y1 - r.y0); if (a < ba) { ba = a; best = r; } }
    return best;
  }
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }
  update(dt, p, R) {
    this.t += dt;
    const r = this.find(p) || this.region || { zoom: 1 }; this.region = r;
    const lookT = clamp(p.facing * 70 + p.vx * 0.26, -170, 170);
    this.lookX = damp(this.lookX, lookT, 2.4, dt);
    if (p.onGround || p.state === 'wall') this.anchorY = damp(this.anchorY, p.y, p.onGround ? 6 : 3, dt);
    else { if (p.y < this.anchorY - 130) this.anchorY = p.y + 130; if (p.y > this.anchorY + 50) this.anchorY = p.y - 50; }
    let tx = p.x + this.lookX, ty = this.anchorY - 44 + (r.dy || 0) * 0.55, tz = r.zoom || 1;
    if (r.lockY) ty = r.lockY;
    if (r.arena) { tx = lerp(tx, (r.x0 + r.x1) / 2, 0.7); ty = lerp(ty, (r.y0 + r.y1) / 2 + 30, 0.6); }
    if (r.reveal && !this.seen[r.reveal.id]) { this.seen[r.reveal.id] = true; this.cine = { t: 0, dur: 6.5, r }; if (this.onReveal) this.onReveal(r.reveal); }
    if (this.cine) {
      const c = this.cine; c.t += dt; const w = smoothstep(0, 1.6, c.t) * (1 - smoothstep(c.dur - 2.2, c.dur, c.t));
      const fx = clamp(p.x + 330 * (c.r.x1 > p.x + 400 ? 1 : -0.2), c.r.x0 + 300, c.r.x1 - 300), fy = lerp(ty, (c.r.y0 + c.r.y1) / 2, 0.35);
      tx = lerp(tx, fx, w * 0.75); ty = lerp(ty, fy, w * 0.6); tz = lerp(tz, tz * 0.86, w);
      if (c.t >= c.dur) this.cine = null;
    }
    if (this.override) { const o = this.override; tx = lerp(tx, o.x, o.w); ty = lerp(ty, o.y, o.w); tz = lerp(tz, o.zoom, o.w); }
    this.zoom = damp(this.zoom, tz, 1.3, dt);
    this.x = damp(this.x, tx, 4.2, dt); this.y = damp(this.y, ty, 4.8, dt);
    // keep the frame on painted ground
    const zw = zoneWeights(p.x, p.y), b = this.bounds; let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
    for (let i = 0; i < 3; i++) { x0 += b[i].x0 * zw[i]; x1 += b[i].x1 * zw[i]; y0 += b[i].y0 * zw[i]; y1 += b[i].y1 * zw[i]; }
    const hw = R.W / (2 * R.baseK * this.zoom), hh = R.H / (2 * R.baseK * this.zoom);
    this.x = x1 - x0 > hw * 2 ? clamp(this.x, x0 + hw, x1 - hw) : (x0 + x1) / 2;
    this.y = y1 - y0 > hh * 2 ? clamp(this.y, y0 + hh, y1 - hh) : (y0 + y1) / 2;
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    const sh = this.trauma * this.trauma * 7;
    this.out.x = this.x + (vnoise(this.t * 31, 1) - 0.5) * 2 * sh; this.out.y = this.y + (vnoise(this.t * 29, 7) - 0.5) * 2 * sh; this.out.zoom = this.zoom;
    return this.out;
  }
}
