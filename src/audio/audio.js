// Audio engine: everything is synthesised at runtime with the Web Audio API (no files, no libs).
// Graph:  [keys, pad] -> musDyn -> musicBus \
//         [dry, wet]  ----------> sfxBus   -> master -> limiter -> mute -> soft clip -> out
//         [zone layers, water] -> ambBus   /      (each bus also feeds a shared convolution reverb)
// Ambience follows the sfx volume slider; the boss tension layer follows the music slider.
// Usage: const audio = new AudioEngine(); audio.unlock() on the first user gesture; then
//        audio.update(dt, { zone: [forest, cave, temple], awaken, water, intensity, title }) every frame
//        and audio.sfx(name, opts) for one-shots. Nothing here can throw into the game loop.

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const rnd = (a, b) => a + Math.random() * (b - a);
const rp = (cents = 30) => Math.pow(2, ((Math.random() * 2 - 1) * cents) / 1200); // random pitch factor
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MAX_VOICES = 160; // hard cap on simultaneous one-shot sources (sfx are dropped above it)
const LOOKAHEAD = 0.3; // seconds of music scheduled ahead of currentTime

// Tonal plan: F major (forest) -> D minor, its relative (cave) -> D dorian/sus (temple) -> D major (awakened).
// `chords` are pad voicings in semitones from the tonic; `scale`/`color` are melody pitch classes.
const MUSIC = {
  forest: { tonic: 53, step: 0.44, scale: [0, 2, 4, 7, 9], color: [6, 11], lo: 60, hi: 81, timbre: 'piano', rest: 0.3, maxN: 4, arp: 0.15, echo: 0.2,
    chords: [[0, 7, 14, 16], [2, 9, 14, 18], [-3, 4, 7, 12], [-5, 2, 7, 11], [4, 7, 11, 14]] },
  cave: { tonic: 50, step: 0.6, scale: [0, 3, 5, 7, 10], color: [2, 8], lo: 62, hi: 82, timbre: 'bell', rest: 0.38, maxN: 3, arp: 0, echo: 0.35,
    chords: [[0, 7, 14, 15], [-4, 3, 7, 12], [-7, 0, 5, 8], [-2, 2, 5, 10], [-5, 2, 10, 14]] },
  temple: { tonic: 50, step: 0.56, scale: [0, 2, 5, 7, 9], color: [10], lo: 57, hi: 79, timbre: 'hollow', rest: 0.38, maxN: 3, arp: 0, echo: 0.25,
    chords: [[0, 7, 14, 19], [0, 7, 12, 17], [-2, 5, 12, 14], [-7, 2, 7, 9], [2, 9, 14, 19]] },
  awake: { tonic: 50, step: 0.4, scale: [0, 2, 4, 7, 9], color: [11, 5], lo: 59, hi: 86, timbre: 'piano', rest: 0.12, maxN: 5, arp: 0.6, echo: 0.3,
    chords: [[0, 7, 14, 16], [-7, 5, 9, 12], [-3, 4, 7, 12], [-5, 2, 7, 11], [4, 7, 11, 14]] },
};
for (const k in MUSIC) { // melody ladder: every scale note inside the zone's register
  const z = MUSIC[k];
  z.ladder = [];
  for (let m = z.lo; m <= z.hi; m++) if (z.scale.includes((((m - z.tonic) % 12) + 12) % 12)) z.ladder.push(m);
}

// Footstep / landing noise colour per material: 0 earth/moss, 1 wood, 2 cave stone, 3 temple stone.
const MAT = [{ type: 'lowpass', f: 620, q: 0.5 }, { f: 760, q: 4 }, { f: 1900, q: 2 }, { f: 1250, q: 3 }];
const TONES = [74, 77, 79, 81, 84]; // D minor pentatonic (crystal puzzle chimes)
const DMAJ = [62, 66, 69, 74, 76, 78, 81, 86, 88, 90, 93, 98]; // rising D major figure (harp glissandi)

// One-shot recipes: (engine, startTime, opts). o()=oscillator, n()=filtered noise, b()=bell, p()=pluck.
const SFX = {
  jump(e, t) { const p = rp(40); e.o(t, 'sine', 330 * p, 0.17, 0.1, { f1: 570 * p, gt: 0.1 }); e.n(t, 0.1, 0.035, { f: 900, f1: 2200, q: 1.2 }); },
  djump(e, t) {
    const p = rp(40);
    for (let i = 0; i < 3; i++) {
      e.n(t + i * 0.045, 0.07, 0.045, { f: 2600 + i * 700, q: 2, a: 0.01 });
      e.o(t + i * 0.04, 'sine', [880, 1175, 1568][i] * p, 0.24, 0.04, { dest: e._wet });
    }
  },
  dash(e, t) { e.n(t, 0.32, 0.13, { f: 480 * rp(120), f1: 2600, q: 1.1, a: 0.05 }); e.o(t, 'sine', 190, 0.2, 0.05, { f1: 95 }); },
  land(e, t, o) {
    const m = clamp(o.mat | 0, 0, 3), k = clamp(((+o.v || 300) - 100) / 800), p = rp(60), dest = m >= 2 ? e._wet : e._dry;
    e.o(t, 'sine', [105, 150, 135, 115][m] * p * (1 - 0.3 * k), 0.14 + 0.12 * k, 0.06 + 0.13 * k, { f1: 48, dest });
    e.n(t, 0.07 + 0.07 * k, 0.05 + 0.1 * k, { ...MAT[m], dest });
    if (m === 1) e.o(t, 'triangle', 310 * p, 0.07, 0.04 + 0.05 * k);
  },
  step(e, t, o) {
    const m = clamp(o.mat | 0, 0, 3), M = MAT[m];
    e.n(t, 0.06, [0.065, 0.05, 0.042, 0.05][m], { ...M, f: M.f * rp(250), dest: m >= 2 ? e._wet : e._dry });
    if (m === 1) e.o(t, 'triangle', 260 * rp(200), 0.04, 0.015);
  },
  wade(e, t) { const p = rp(150); e.n(t, 0.2, 0.06, { f: 950 * p, f1: 480, q: 1.4, a: 0.015 }); e.o(t + 0.03, 'sine', 420 * p, 0.09, 0.03, { f1: 760 * p }); },
  splash(e, t) {
    e.n(t, 0.5, 0.14, { f: 1700 * rp(100), f1: 520, q: 0.9, a: 0.012 });
    e.n(t, 0.25, 0.05, { type: 'highpass', f: 3500, q: 0.5, a: 0.01 });
    for (let i = 0; i < 3; i++) { const f = rnd(800, 1700); e.o(t + 0.08 + i * rnd(0.05, 0.1), 'sine', f, 0.08, 0.035, { f1: f * 1.6, dest: e._wet }); }
  },
  slide(e, t) { e.n(t, 0.08, 0.028, { f: 2100 * rp(300), q: 3, a: 0.015 }); },
  attack(e, t) {
    const p = rp(50);
    e.n(t, 0.17, 0.1, { f: 1100 * p, f1: 4400, q: 1.6, a: 0.03 });
    e.o(t + 0.03, 'sine', 1760 * p, 0.3, 0.035, { dest: e._wet }); e.o(t + 0.03, 'sine', 2637 * p, 0.16, 0.014, { dest: e._wet });
  },
  hit(e, t) { const p = rp(60); e.o(t, 'sine', 250 * p, 0.12, 0.16, { f1: 110 }); e.n(t, 0.05, 0.07, { f: 2100, q: 1.5 }); e.b(t, 1318.5 * p, 0.35, 0.04); },
  charge(e, t) {
    SFX.chargeStop(e, t);
    const g = e._c.createGain(), p = rp(30); g.connect(e._wet);
    const v = e.o(t, 'sine', 300 * p, 0.64, 0.06, { f1: 900 * p, gt: 0.56, a: 0.5, dest: g, extra: [g] });
    if (!v) { g.disconnect(); return; }
    e.o(t, 'triangle', 451 * p, 0.62, 0.022, { f1: 1352 * p, gt: 0.56, a: 0.5, dest: g });
    e.n(t, 0.62, 0.04, { f: 1200, f1: 6000, q: 3, a: 0.5, dest: g });
    e._chg = g;
  },
  chargeStop(e, t) { if (e._chg) { e._chg.gain.setTargetAtTime(0, t, 0.03); e._chg = null; } },
  burst(e, t) {
    SFX.chargeStop(e, t);
    const p = rp(15);
    [74, 81, 86, 90].forEach((m, i) => e.b(t + i * 0.012, mtof(m) * p, 1.6, 0.055));
    e.o(t, 'sine', 150, 0.5, 0.16, { f1: 100 }); e.n(t, 0.38, 0.09, { f: 600, f1: 3200, q: 0.9, a: 0.02, dest: e._wet });
  },
  hurt(e, t) {
    const p = rp(40);
    e.o(t, 'triangle', 440 * p, 0.24, 0.1, { f1: 300 * p }); e.o(t, 'sine', 311 * p, 0.22, 0.06, { f1: 220 * p });
    e.n(t, 0.09, 0.06, { type: 'lowpass', f: 700, q: 0.5 });
  },
  die(e, t) {
    [74, 70, 65, 62].forEach((m, i) => { const f = mtof(m); e.o(t + i * 0.17, 'sine', f, 0.9, 0.075, { f1: f * 0.94, dest: e._wet, a: 0.01 }); });
    e.n(t, 1.3, 0.05, { f: 2200, f1: 300, q: 1, a: 0.1, dest: e._wet });
  },
  drip(e, t) {
    const f = 1250 * rp(350);
    [0, 0.27, 0.55].forEach((d, i) => e.o(t + d, 'sine', f, 0.2, 0.075 * Math.pow(0.36, i), { f1: f * 1.45, gt: 0.05, a: 0.003, dest: e._wet }));
  },
  pickup(e, t) { const p = rp(60); e.o(t, 'sine', 1568 * p, 0.2, 0.065, { dest: e._wet }); e.o(t + 0.055, 'sine', 2093 * p, 0.26, 0.06, { dest: e._wet }); },
  seed(e, t) { const p = rp(12); [81, 86, 90].forEach((m, i) => e.b(t + i * 0.115, mtof(m) * p, 1.1, 0.07)); },
  checkpoint(e, t) {
    [62, 66, 69, 76].forEach((m, i) => {
      const f = mtof(m);
      e.o(t + i * 0.03, 'sine', f, 2, 0.05, { a: 0.14, hold: 0.3, dest: e._wet });
      e.o(t, 'triangle', f * 1.003, 1.8, 0.018, { a: 0.2, dest: e._wet });
    });
    e.b(t + 0.22, mtof(86), 1.4, 0.03);
  },
  bounce(e, t) { const p = rp(70); e.o(t, 'sine', 150 * p, 0.3, 0.15, { f1: 360 * p, gt: 0.11, f2: 235 * p }); e.o(t, 'triangle', 300 * p, 0.2, 0.03, { f1: 700 * p, gt: 0.1, f2: 480 * p }); },
  bloom(e, t) { const p = rp(10); for (let i = 0; i < 9; i++) e.p(t + i * 0.07 - i * i * 0.0015, mtof(DMAJ[i]) * p, 1.1, 0.04 + i * 0.002); },
  bridge(e, t) {
    for (let i = 0, d = 0; i < 6; i++, d += rnd(0.09, 0.22)) e.o(t + d, 'sawtooth', rnd(60, 105), rnd(0.06, 0.12), 0.05, { lp: 1100, f1: rnd(50, 90), a: 0.01 });
    e.n(t, 1.2, 0.03, { f: 700, f1: 1500, q: 1, a: 0.5 });
    [50, 57, 62].forEach((m) => e.o(t, 'sine', mtof(m), 1.7, 0.05, { a: 0.7, dest: e._wet }));
  },
  tone(e, t, o) {
    const f = mtof(TONES[clamp(o.note | 0, 0, 4)]);
    e.b(t, f, 1.8, 0.1); e.o(t, 'sine', f * 2.005, 0.9, 0.018, { dest: e._wet }); e.n(t, 0.03, 0.02, { f: 5000, q: 1 });
  },
  toneFail(e, t) { [659.3, 698.5].forEach((f, i) => e.o(t + i * 0.05, 'sine', f, 0.6, 0.055, { f1: f * 0.72, a: 0.02, dest: e._wet })); },
  gateOpen(e, t) {
    e.n(t, 1.7, 0.4, { type: 'lowpass', f: 150, f1: 70, q: 0.7, a: 0.3, hold: 0.6, brown: 1 });
    e.o(t, 'sine', 58, 1.6, 0.14, { f1: 44, a: 0.25, hold: 0.5 });
    e.n(t, 1.3, 0.035, { f: 520 * rp(100), f1: 380, q: 2.5, a: 0.2, hold: 0.5 });
    [86, 91, 93, 98].forEach((m, i) => e.b(t + 0.55 + i * 0.16, mtof(m), 1.4, 0.024));
  },
  crack(e, t) {
    e.n(t, 0.09, 0.12, { type: 'highpass', f: 3000, q: 0.7, a: 0.002 });
    for (let i = 0; i < 6; i++) e.b(t + i * rnd(0.01, 0.045), rnd(1900, 4600), rnd(0.25, 0.55), 0.03);
  },
  mirror(e, t) {
    e.n(t, 0.025, 0.09, { f: 2500, q: 2, a: 0.002 }); e.n(t + 0.02, 0.32, 0.07, { f: 640 * rp(120), f1: 400, q: 3, a: 0.05, dest: e._wet });
    e.o(t + 0.31, 'sine', 140, 0.1, 0.1, { f1: 95, dest: e._wet });
  },
  beamLock(e, t) {
    [74, 81, 86, 90].forEach((m, i) => {
      const f = mtof(m);
      e.o(t + i * 0.02, 'sine', f, 2.4, 0.04, { a: 0.08, hold: 0.7, dest: e._wet });
      e.o(t, 'triangle', f * 0.501, 2, 0.014, { a: 0.15, hold: 0.5, dest: e._wet });
    });
    e.n(t, 0.45, 0.02, { f: 6000, q: 1.5, a: 0.03 });
  },
  lantern(e, t) { const p = rp(25); e.n(t, 0.28, 0.08, { f: 700, f1: 3000, q: 1, a: 0.04 }); e.b(t + 0.05, 440 * p, 1.0, 0.055); e.o(t + 0.08, 'sine', 659.3 * p, 0.8, 0.03, { dest: e._wet }); },
  enemyDie(e, t) {
    const p = rp(80);
    e.n(t, 0.38, 0.1, { f: 1900 * p, f1: 450, q: 1, a: 0.015 }); e.o(t, 'sine', 520 * p, 0.32, 0.06, { f1: 190 });
    for (let i = 0; i < 2; i++) e.o(t + 0.1 + i * 0.09, 'sine', rnd(1500, 2600), 0.2, 0.025, { dest: e._wet });
  },
  bossRoar(e, t) {
    const p = rp(40);
    e.o(t, 'sawtooth', 82 * p, 1.5, 0.14, { f1: 54 * p, lp: 420, a: 0.16, hold: 0.4, dest: e._wet });
    e.o(t, 'sawtooth', 87 * p, 1.4, 0.1, { f1: 51 * p, lp: 320, a: 0.2, hold: 0.4, dest: e._wet });
    e.o(t, 'sine', 41 * p, 1.4, 0.1, { a: 0.2, hold: 0.4 });
    e.n(t, 1.4, 0.2, { f: 320, f1: 150, q: 1.2, a: 0.18, hold: 0.3, brown: 1, dest: e._wet });
  },
  bossHit(e, t) {
    const p = rp(50);
    e.o(t, 'sine', 125 * p, 0.28, 0.24, { f1: 48 }); e.n(t, 0.09, 0.09, { f: 900, q: 1.2 });
    e.o(t, 'sine', 220 * p, 0.5, 0.045, { dest: e._wet }); e.o(t, 'sine', 233 * p, 0.5, 0.035, { dest: e._wet });
  },
  bossDie(e, t) {
    e.n(t, 3.6, 0.13, { f: 1500, f1: 200, q: 0.8, a: 0.3, hold: 0.4, dest: e._wet });
    e.o(t, 'sawtooth', 90, 3.2, 0.14, { f1: 34, lp: 380, a: 0.25, hold: 0.5, dest: e._wet });
    for (let i = 0; i < 10; i++) e.b(t + 0.4 + i * 0.27 + rnd(0, 0.1), mtof(DMAJ[2 + i]), 1.2, 0.022);
  },
  heartBloom(e, t) {
    [38, 45, 50, 57, 62, 66, 69, 74, 78].forEach((m, i) => {
      const f = mtof(m), v = 0.075 - i * 0.004;
      e.o(t, 'sine', f, 7.6, v, { a: 3 + i * 0.12, hold: 1.2, dest: e._wet });
      e.o(t, 'triangle', f * 1.003, 7.4, v * 0.4, { a: 3.4, hold: 1, dest: e._wet });
    });
    e.n(t, 6.6, 0.02, { f: 2500, f1: 7000, q: 0.8, a: 3.6 });
    DMAJ.forEach((m, i) => e.p(t + 1.6 + i * 0.25 - i * i * 0.004, mtof(m), 1.7, 0.03 + i * 0.002));
    [74, 81, 86, 90].forEach((m, i) => e.b(t + 4.5 + i * 0.05, mtof(m), 3, 0.035));
  },
  ui(e, t) { const p = rp(40); e.o(t, 'sine', 1250 * p, 0.05, 0.05, { f1: 900 * p, a: 0.002 }); },
};

export class AudioEngine {
  constructor() {
    const w = typeof window !== 'undefined' ? window : {};
    this._AC = w.AudioContext || w.webkitAudioContext || null; // null => every method is a no-op
    this._c = null; this._on = false; this._paused = false; this._muted = false;
    this._vol = { master: 0.8, music: 0.7, sfx: 0.8 };
    this._st = { zone: [1, 0, 0], awaken: 0, water: 0, intensity: 0, title: false };
    this._voices = 0; this._chg = null; this._pv = new Map();
  }

  get ready() { return this._on; }
  get _ctx() { return this._c; } // debug / test taps
  get _master() { return this._tap || null; }

  unlock() {
    if (!this._AC) return;
    try {
      if (!this._c) { this._c = new this._AC(); this._build(); this._on = true; }
      if (!this._paused && this._c.state !== 'running') { const p = this._c.resume(); if (p && p.catch) p.catch(() => {}); }
    } catch (err) {
      try { if (this._c) this._c.close(); } catch (e2) { /* ignore */ }
      this._AC = null; this._c = null; this._on = false;
    }
  }

  setVolume(master, music, sfx) {
    try {
      const v = this._vol, f = (x, d) => (Number.isFinite(+x) ? clamp(+x) : d);
      v.master = f(master, v.master); v.music = f(music, v.music); v.sfx = f(sfx, v.sfx);
      if (this._on) this._applyVol();
    } catch (err) { /* never throw into the game loop */ }
  }

  setMuted(m) { try { this._muted = !!m; if (this._on) this._applyVol(); } catch (err) { /* ignore */ } }

  sfx(name, opts) {
    if (!this._on) return;
    try {
      const fn = Object.prototype.hasOwnProperty.call(SFX, name) ? SFX[name] : null;
      if (fn && this._c.state === 'running') fn(this, this._c.currentTime + 0.003, opts || {});
    } catch (err) { /* ignore */ }
  }

  update(dt, state) {
    if (!this._on) return;
    try {
      const c = this._c;
      if (c.state !== 'running') return;
      dt = clamp(+dt || 0.016, 0, 0.1);
      const s = this._st, st = state || {}, k = this._seen ? 1 - Math.exp(-dt * 4) : 1; // smooth the game's inputs
      const z = st.zone && st.zone.length >= 3 ? st.zone : [1, 0, 0];
      const a = Math.max(0, +z[0] || 0), b = Math.max(0, +z[1] || 0), d = Math.max(0, +z[2] || 0), sum = a + b + d;
      const zn = sum > 1e-3 ? [a / sum, b / sum, d / sum] : [1, 0, 0];
      for (let i = 0; i < 3; i++) s.zone[i] += (zn[i] - s.zone[i]) * k;
      s.awaken += (clamp(+st.awaken || 0) - s.awaken) * k;
      s.water += (clamp(+st.water || 0) - s.water) * k;
      s.intensity += (clamp(+st.intensity || 0) - s.intensity) * k;
      s.title = !!st.title; this._seen = true;
      const now = c.currentTime;
      if ((this._mixT -= dt) <= 0) { this._mixT = 0.1; this._mix(); } // push mixer targets at ~10 Hz
      this._life(dt, now);
      this._schedule(now);
    } catch (err) { /* ignore */ }
  }

  suspend() { try { this._paused = true; if (this._c && this._c.state === 'running') { const p = this._c.suspend(); if (p && p.catch) p.catch(() => {}); } } catch (err) { /* ignore */ } }
  resume() { try { this._paused = false; if (this._c && this._c.state !== 'running') { const p = this._c.resume(); if (p && p.catch) p.catch(() => {}); } } catch (err) { /* ignore */ } }

  // ---------------------------------------------------------------- graph
  _build() {
    const c = this._c, sr = c.sampleRate;
    const G = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const F = (type, f, q, to) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; if (to) n.connect(to); return n; };
    const O = (type, f, to, det = 0) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(to); o.start(); return o; };
    const LFO = (hz, depth, param) => O('sine', hz, G(depth, param));

    // master chain: sum -> limiter -> mute/fade -> soft clipper (hard ceiling 0.81) -> destination
    this._tap = G(1, c.destination);
    const clip = c.createWaveShaper(), curve = new Float32Array(2049);
    for (let i = 0; i < curve.length; i++) { const x = (i / 1024) - 1, ax = Math.abs(x); curve[i] = Math.sign(x) * (ax < 0.5 ? ax : 0.5 + 0.35 * Math.tanh((ax - 0.5) / 0.35)); }
    clip.curve = curve; clip.connect(this._tap);
    this._out = G(0, clip);
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 10; comp.attack.value = 0.004; comp.release.value = 0.22;
    comp.connect(this._out);
    this._mg = G(1, G(0.75, comp)); // 0.75 trims the compressor's built-in make-up gain
    this._musB = G(1, this._mg); this._sfxB = G(1, this._mg); this._ambB = G(1, this._mg);

    // noise sources + reverb impulse response (decaying, progressively darker stereo noise)
    const mk = (sec, brown) => {
      const buf = c.createBuffer(1, (sr * sec) | 0, sr), d = buf.getChannelData(0); let acc = 0;
      for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (brown) { acc = (acc + 0.02 * w) / 1.02; d[i] = acc * 3.5; } else d[i] = w; }
      return buf;
    };
    this._white = mk(4, false); this._brown = mk(5, true);
    const irLen = (sr * 3.4) | 0, ir = c.createBuffer(2, irLen, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let lp = 0;
      for (let i = 0; i < irLen; i++) {
        const x = i / sr, k = 0.55 - 0.45 * (i / irLen); // one-pole lowpass that closes over time
        lp += (Math.random() * 2 - 1 - lp) * k;
        d[i] = lp * Math.exp(-x * 2.3) * Math.min(1, x / 0.012) * Math.min(1, (irLen - i) / (sr * 0.2));
      }
    }
    const conv = c.createConvolver(); conv.buffer = ir; conv.connect(G(0.9, this._mg));
    this._rvM = G(1, conv); this._rvS = G(1, conv); // reverb inputs, track the music / sfx volume sliders
    const send = (node, amt, bus) => node.connect(G(amt, bus));

    // music buses
    this._musDyn = G(1, this._musB); send(this._musDyn, 0.55, this._rvM);
    this._keys = F('lowpass', 3600, 0.3, this._musDyn);
    this._padG = G(1, this._musDyn); this._padF = F('lowpass', 1000, 0.4, this._padG);
    // sfx buses: dry (close, physical) and wet (magical, lots of reverb)
    this._dry = G(1, this._sfxB); send(this._dry, 0.1, this._rvS);
    this._wet = G(1, this._sfxB); send(this._wet, 0.75, this._rvS);

    const loop = (buf) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, Math.random() * (buf.duration - 0.5)); return s; };
    const white = loop(this._white), brown = loop(this._brown);

    // forest: soft wind with slow swells, leaf rustle, plus a bus for cricket / bird one-shots
    this._zF = G(0, this._ambB);
    const wg = G(0.27, this._zF), wbp = F('bandpass', 430, 0.6, wg); brown.connect(wbp);
    LFO(0.07, 170, wbp.frequency); LFO(0.113, 0.1, wg.gain);
    const lg = G(0.02, this._zF); white.connect(F('bandpass', 3800, 0.7, lg)); LFO(0.09, 0.012, lg.gain);
    this._fx = G(1, this._zF); send(this._fx, 0.35, this._rvS);
    this._fxP = c.createStereoPanner ? [-0.65, 0, 0.65].map((p) => { const n = c.createStereoPanner(); n.pan.value = p; n.connect(this._fx); return n; }) : [this._fx];

    // cave: low beating drone + faint whistling air resonances
    this._zC = G(0, this._ambB);
    const dl = F('lowpass', 300, 0.5, G(0.068, this._zC));
    O('sine', 73.42, G(0.5, dl)); O('sine', 73.9, G(0.4, dl)); O('sine', 110.2, G(0.2, dl)); O('sine', 146.6, G(0.14, dl)); O('triangle', 36.71, G(0.2, dl));
    const ag = G(0.5, this._zC); send(ag, 0.5, this._rvS);
    white.connect(F('bandpass', 587.3, 30, ag)); white.connect(F('bandpass', 881, 34, G(0.6, ag))); white.connect(F('bandpass', 1320, 1.2, G(0.02, ag)));
    LFO(0.05, 0.2, ag.gain);

    // temple: hollow wind + faint choir (open fifth; a major third fades in with `awaken`)
    this._zT = G(0, this._ambB);
    this._hw = G(0.42, this._zT);
    const hbp = F('bandpass', 300, 2.5, this._hw); brown.connect(hbp); LFO(0.06, 90, hbp.frequency);
    white.connect(F('bandpass', 1150, 9, G(0.1, this._hw)));
    this._chG = G(0.2, this._zT); send(this._chG, 0.6, this._rvS);
    const trem = G(0.8, this._chG), chIn = G(0.25); LFO(0.17, 0.2, trem.gain);
    chIn.connect(F('bandpass', 650, 4, trem)); chIn.connect(F('bandpass', 1080, 5, G(0.5, trem))); chIn.connect(F('lowpass', 420, 0.5, G(0.35, trem)));
    O('sawtooth', 146.83, chIn, -6); O('sawtooth', 220, chIn, 5); O('sawtooth', 293.66, G(0.6, chIn), 7); O('sawtooth', 293.66, G(0.6, chIn), -8);
    this._ch3 = G(0, chIn); O('sawtooth', 369.99, this._ch3, 3); O('sawtooth', 185, G(0.7, this._ch3), -4);

    // running water
    this._wG = G(0, this._ambB);
    const wm = G(0.8, this._wG); LFO(0.31, 0.1, wm.gain);
    white.connect(F('bandpass', 1500, 0.5, G(0.16, wm))); white.connect(F('highpass', 5200, 0.5, G(0.025, wm))); brown.connect(F('lowpass', 380, 0.5, G(0.3, wm)));

    // boss tension: low pulsing strings (heartbeat drum is scheduled in _schedule)
    this._iG = G(0, this._musB); send(this._iG, 0.3, this._rvM);
    const it = G(0.6, this._iG); this._iLP = F('lowpass', 300, 0.7, it); LFO(2.3, 0.3, it.gain);
    O('sawtooth', 73.42, G(0.5, this._iLP), -7); O('sawtooth', 73.42, G(0.5, this._iLP), 8); O('sawtooth', 110, G(0.3, this._iLP)); O('sawtooth', 155.56, G(0.16, this._iLP));

    // conductor state
    const now = c.currentTime;
    this._rng = mulberry32((Date.now() ^ 0x9e3779b9) | 0);
    this._nt = now + 0.8; this._stepN = 0; this._zk = ''; this._zb = 'forest'; this._ci = 0; this._mi = 4; this._lastM = 0; this._rests = 0;
    this._awT = 0.5; this._phrase = []; this._padV = []; this._hbT = 0; this._mixT = 0; this._crT = 2; this._bdT = 4; this._seen = false;
    this._applyVol(); this._mix();
    this._out.gain.setTargetAtTime(1, now, 0.5); // gentle fade-in
  }

  // Glide an AudioParam to a target, skipping redundant automation events.
  _set(p, v, tc = 0.3) {
    if (Math.abs(this._pv.get(p) - v) < 1e-4) return;
    this._pv.set(p, v); p.setTargetAtTime(v, this._c.currentTime, tc);
  }

  _applyVol() {
    const v = this._vol;
    this._set(this._mg.gain, this._muted ? 0 : v.master, 0.05);
    this._set(this._musB.gain, v.music, 0.05); this._set(this._rvM.gain, v.music, 0.05);
    this._set(this._sfxB.gain, v.sfx, 0.05); this._set(this._ambB.gain, v.sfx, 0.05); this._set(this._rvS.gain, v.sfx, 0.05);
  }

  // Continuous crossfades driven by the (smoothed) game state.
  _mix() {
    const s = this._st, f = s.zone[0], c = s.zone[1], t = s.zone[2], aw = s.awaken, I = s.intensity;
    this._set(this._zF.gain, f); this._set(this._zC.gain, c); this._set(this._zT.gain, t);
    this._set(this._hw.gain, 0.42 * (1 - 0.55 * aw));
    this._set(this._chG.gain, 0.2 + 0.3 * aw); this._set(this._ch3.gain, 0.9 * aw);
    this._set(this._wG.gain, s.water);
    this._set(this._iG.gain, I * 0.2); this._set(this._iLP.frequency, 240 + 420 * I);
    this._set(this._padF.frequency, f * 1100 + c * 700 + t * (560 + 1500 * aw));
    this._set(this._padG.gain, f + c * 0.85 + t * (0.75 + 0.6 * aw));
    this._set(this._keys.frequency, f * 3600 + c * 5200 + t * (2400 + 2600 * aw));
    this._set(this._musDyn.gain, 1.5 * (s.title ? 0.5 : 1) * (1 - 0.45 * I), 0.6);
  }

  // ---------------------------------------------------------------- one-shot voices
  _env(p, t, dur, vol, a = 0.005, hold = 0) {
    a = Math.min(a, dur * 0.9);
    p.setValueAtTime(0, t); p.linearRampToValueAtTime(vol, t + a);
    if (hold > 0) p.setValueAtTime(vol, Math.max(t + a, Math.min(t + a + hold, t + dur - 0.02)));
    p.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  _finish(src, tEnd, nodes) {
    this._voices++;
    src.onended = () => { this._voices--; for (const n of nodes) { try { n.disconnect(); } catch (e) { /* ignore */ } } };
    src.stop(tEnd);
  }

  // Oscillator voice. opts: f1/gt (glide target/time), f2 (second glide to end), a, hold, lp, det, dest, extra, m (music: bypass cap)
  o(t, type, f, dur, vol, o = {}) {
    if (!(vol > 0.0002) || !(f > 0) || f > 16000 || (this._voices >= MAX_VOICES && !o.m)) return null;
    const c = this._c, osc = c.createOscillator(), g = c.createGain(), nodes = [osc, g];
    osc.type = type; osc.frequency.setValueAtTime(f, t);
    if (o.det) osc.detune.value = o.det;
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t + (o.gt || dur));
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + dur);
    let last = osc;
    if (o.lp) { const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = o.lp; osc.connect(lp); last = lp; nodes.push(lp); }
    last.connect(g); g.connect(o.dest || this._dry);
    this._env(g.gain, t, dur, vol, o.a, o.hold);
    if (o.extra) nodes.push(...o.extra);
    osc.start(t); this._finish(osc, t + dur + 0.03, nodes);
    osc._g = g;
    return osc;
  }

  // Filtered-noise voice. opts: type, f, f1 (sweep), q, a, hold, brown, dest
  n(t, dur, vol, o = {}) {
    if (!(vol > 0.0002) || this._voices >= MAX_VOICES) return null;
    const c = this._c, src = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    src.buffer = o.brown ? this._brown : this._white; src.loop = true;
    fl.type = o.type || 'bandpass'; fl.Q.value = o.q == null ? 1 : o.q;
    const f0 = o.f || 1000;
    fl.frequency.setValueAtTime(f0, t);
    if (o.f1) fl.frequency.exponentialRampToValueAtTime(o.f1, t + dur);
    src.connect(fl); fl.connect(g); g.connect(o.dest || this._dry);
    if (!o.brown) { // loudness-normalise white noise by filter bandwidth so `vol` ~ peak level
      const fm = Math.sqrt(f0 * (o.f1 || f0)), bw = fl.type === 'lowpass' ? fm : fl.type === 'highpass' ? 20000 - fm : fm / fl.Q.value;
      vol *= 0.6 / Math.sqrt(clamp(bw / 20000, 0.02, 1));
    }
    this._env(g.gain, t, dur, vol, o.a, o.hold);
    src.start(t, Math.random() * (src.buffer.duration - 0.2)); this._finish(src, t + dur + 0.03, [src, fl, g]);
    return src;
  }

  // Glassy bell: fundamental + two inharmonic partials that die away faster.
  b(t, f, dur, vol, dest = this._wet, m = 0) {
    this.o(t, 'sine', f, dur, vol, { dest, a: 0.004, m });
    this.o(t, 'sine', f * 2.76, dur * 0.5, vol * 0.24, { dest, a: 0.004, m });
    this.o(t, 'sine', f * 5.4, dur * 0.22, vol * 0.09, { dest, a: 0.003, m });
  }

  // Harp-like pluck.
  p(t, f, dur, vol, dest = this._wet) {
    this.o(t, 'triangle', f, dur, vol, { dest, a: 0.003 });
    this.o(t, 'sine', f * 2, dur * 0.4, vol * 0.3, { dest, a: 0.003 });
  }

  // ---------------------------------------------------------------- forest life (crickets, birds)
  _life(dt, now) {
    const f = this._st.zone[0];
    if (f < 0.15) return;
    if ((this._crT -= dt * f) <= 0) {
      this._crT = rnd(1.2, 4.5);
      const fr = rnd(3800, 4700), n = 2 + ((Math.random() * 3) | 0), v = rnd(0.006, 0.013), dest = pick(this._fxP);
      for (let i = 0; i < n; i++) this.o(now + 0.02 + i * 0.06, 'sine', fr, 0.045, v, { a: 0.008, dest });
    }
    if ((this._bdT -= dt * f) <= 0) {
      this._bdT = rnd(4, 11);
      const c = this._c, dest = pick(this._fxP), base = rnd(2100, 3300), n = 1 + ((Math.random() * 3) | 0);
      for (let i = 0, t0 = now + 0.02; i < n; i++, t0 += rnd(0.11, 0.18)) { // FM warble: sine modulating the carrier pitch
        const d = rnd(0.07, 0.14), car = this.o(t0, 'sine', base * rnd(0.9, 1.15), d, 0.014, { f1: base * rnd(0.85, 1.35), a: 0.015, dest });
        if (!car) continue;
        const mod = c.createOscillator(), mg = c.createGain();
        mod.frequency.value = rnd(25, 60); mg.gain.value = rnd(80, 300);
        mod.connect(mg); mg.connect(car.frequency);
        mod.onended = () => { mod.disconnect(); mg.disconnect(); };
        mod.start(t0); mod.stop(t0 + d + 0.05);
      }
    }
  }

  // ---------------------------------------------------------------- generative music
  _schedule(now) {
    if (this._nt < now - 0.05) this._nt = now + 0.1; // recover after a stall / hidden tab
    while (this._nt < now + LOOKAHEAD) this._nt += this._tick(this._nt);
    const I = this._st.intensity; // boss heartbeat: lub-dub that quickens with intensity
    if (I > 0.03) {
      if (this._hbT < now) this._hbT = now + 0.05;
      while (this._hbT < now + LOOKAHEAD) {
        const t = this._hbT, o = { f1: 40, dest: this._musB, m: 1 };
        this.o(t, 'sine', 66, 0.3, 0.3 * I, o); this.o(t + 0.17, 'sine', 58, 0.26, 0.19 * I, o);
        this._hbT += lerp(1.05, 0.62, I);
      }
    }
  }

  // Which tonal world are we in? (hysteresis on zone weights; the temple flips to `awake` as awaken rises)
  _zoneKey() {
    const s = this._st, w = { forest: s.zone[0], cave: s.zone[1], temple: s.zone[2] };
    for (const k in w) if (w[k] > w[this._zb] + 0.12) this._zb = k;
    return this._zb === 'temple' && s.awaken > this._awT ? 'awake' : this._zb;
  }

  // One step (half a beat) at audio time t; returns the step length in seconds.
  _tick(t) {
    const r = this._rng, s = this._stepN++, bar = s % 8, st = this._st;
    if (bar === 0) {
      if (s % 16 === 0) this._awT = 0.3 + 0.4 * r();
      const key = this._zoneKey(), changed = key !== this._zk;
      if (changed || s % 16 === 0) {
        const z = MUSIC[key], n = z.chords.length;
        if (changed) { // key change: let the old pad go early, restart on the new tonic chord
          for (const g of this._padV) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 1.1); }
          this._zk = key; this._ci = 0; this._stepN = 1; this._mi = clamp(this._mi, 0, z.ladder.length - 1);
        } else this._ci = this._ci !== 0 && r() < 0.4 ? 0 : (this._ci + 1 + ((r() * (n - 1)) | 0)) % n;
        this._chord(t, z, z.chords[this._ci]);
      }
      this._phrase = this._newPhrase(MUSIC[this._zk], MUSIC[this._zk].chords[this._ci]);
    }
    const z = MUSIC[this._zk];
    for (const n of this._phrase) if (n.s === bar) this._note(t + n.j, n.m, n.v, z.timbre === 'hollow' && r() < st.awaken ? 'piano' : z.timbre);
    const step = this._zb === 'temple' ? lerp(MUSIC.temple.step, MUSIC.awake.step, st.awaken) : z.step;
    return step * (st.title ? 1.15 : 1);
  }

  // Pad chord (slow swell, two detuned oscillators per tone) + a soft bass note.
  _chord(t, z, ch) {
    const aw = z === MUSIC.awake, dur = z.step * 16, o = { dest: this._padF, m: 1 };
    this._padV = [];
    const add = (osc) => { if (osc) this._padV.push(osc._g); };
    ch.forEach((sem, i) => {
      const f = mtof(z.tonic + sem);
      add(this.o(t, 'triangle', f, dur + 4.5, 0.03, { ...o, a: 2.4 + i * 0.2, hold: dur - 2, det: -5 }));
      add(this.o(t, 'sawtooth', f, dur + 4.5, 0.009, { ...o, a: 3, hold: dur - 2.6, det: 6 }));
      if (aw && i > 1) add(this.o(t, 'sine', f * 2, dur + 4.5, 0.012, { ...o, a: 3.2, hold: dur - 3, det: 4 })); // fuller, brighter when awakened
    });
    let b = z.tonic + ch[0]; while (b > 47) b -= 12;
    if (!this._st.title || this._rng() < 0.4) this._note(t + 0.02, b, 0.75, 'piano');
  }

  // Seeded-random phrase for the next bar: [{s: step 0..7, m: midi, v: velocity, j: timing jitter}]
  _newPhrase(z, ch) {
    const r = this._rng, title = this._st.title, L = z.ladder, ph = [];
    const pcs = ch.map((x) => ((x % 12) + 12) % 12), pc = (m) => (((m - z.tonic) % 12) + 12) % 12;
    if (r() < z.arp && !title) for (let k = 0; k < 4; k++) ph.push({ s: k * 2, m: z.tonic + ch[k % ch.length] + 12, v: 0.3 + 0.05 * k, j: r() * 0.02 });
    if (r() < z.rest + (title ? 0.3 : 0) && this._rests < (title ? 2 : 1)) { this._rests++; return ph; }
    this._rests = 0;
    const n = 1 + ((r() * (title ? 2 : z.maxN)) | 0);
    let pos = (r() * 3) | 0, i = this._mi;
    const ok = (j) => L[j] !== undefined && L[j] !== this._lastM && pcs.includes(pc(L[j]));
    for (let k = 0; k < n && pos < 8; k++) {
      let stp = [-2, -1, -1, -1, 1, 1, 1, 2][(r() * 8) | 0]; // mostly stepwise motion
      if (i + stp > L.length * 0.82) stp = -Math.abs(stp); else if (i + stp < L.length * 0.18) stp = Math.abs(stp); // stay near the middle register
      i = clamp(i + stp, 0, L.length - 1);
      if (k === 0 || k === n - 1 || pos % 4 === 0) { // phrase ends and strong beats land on chord tones (searching along the direction of travel)
        const dir = Math.sign(stp);
        for (let d = 0; d < 3; d++) { if (ok(i + d * dir)) { i += d * dir; break; } if (ok(i - d * dir)) { i -= d * dir; break; } }
      }
      this._lastM = L[i];
      let m = L[i];
      if (pos % 2 === 1 && r() < 0.16) { // modal colour tone on a weak step, unless it rubs a semitone against the chord
        for (const d of [1, -1, 2, -2]) { const q = pc(m + d); if (z.color.includes(q) && !pcs.some((x) => Math.abs(x - q) === 1 || Math.abs(x - q) === 11)) { m += d; break; } }
      }
      ph.push({ s: pos, m, v: (pos % 4 === 0 ? 0.85 : 0.62) + r() * 0.2, j: 0.005 + r() * 0.03 });
      if (r() < z.echo && m + 12 <= 91) ph.push({ s: pos + 2, m: m + 12, v: 0.26, j: 0.02 }); // faint octave echo
      pos += 1 + ((r() * 3) | 0);
    }
    this._mi = i;
    return ph;
  }

  // One melodic note: soft piano (forest / awakened), bell (cave) or hollow pipe (dormant temple).
  _note(t, midi, vel, timbre) {
    const f = mtof(midi), d = clamp(4.3 - (midi - 48) * 0.05, 1.6, 4.6), o = { dest: this._keys, m: 1 };
    if (timbre === 'bell') this.b(t, f, d * 1.1, 0.085 * vel, this._keys, 1);
    else if (timbre === 'hollow') {
      this.o(t, 'sine', f, d, 0.085 * vel, { ...o, a: 0.03 });
      this.o(t, 'sine', f * 3, d * 0.5, 0.011 * vel, { ...o, a: 0.035 });
    } else {
      this.o(t, 'sine', f, d, 0.09 * vel, { ...o, a: 0.006 });
      this.o(t, 'sine', f * 2, d * 0.5, 0.024 * vel, { ...o, a: 0.005 });
      this.o(t, 'triangle', f * 1.0035, d * 0.8, 0.016 * vel, { ...o, a: 0.008 });
    }
  }
}

export default AudioEngine;
