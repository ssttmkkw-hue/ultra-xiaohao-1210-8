// Per-zone atmosphere: sky, ambient, key light, fog and colour grade. Blended by zone weight.
import { hex } from '../core/util.js';

const Z = [
  { // 0 forest — warm gold light through teal shade
    skyTop: hex('#e2dc9c'), skyMid: hex('#8fba8e'), skyBot: hex('#1d4a46'), glowCol: hex('#ffe9a0'), glow: [0.58, 0.72, 0.46, 0.38],
    amb: [0.78, 0.84, 0.80], skyAmb: [0.30, 0.27, 0.13], ao: 0.34,
    key: [0.45, 0.9, 1], keyCol: [1.0, 0.92, 0.7],
    fog: hex('#a3c79a'), fogNear: hex('#1b3c3a'),
    bloom: 0.62, thresh: 0.80,
    grade: { gain: [1.03, 1.0, 0.95], sat: 1.06, contrast: 1.08, vig: 0.32, shadow: [-0.006, 0.006, 0.016], high: [0.03, 0.018, -0.02] },
  },
  { // 1 cave — deep blue, light is local and precious
    skyTop: hex('#0a1430'), skyMid: hex('#0b1b3a'), skyBot: hex('#050a1a'), glowCol: hex('#2c5fa8'), glow: [0.5, 0.55, 0.6, 0.35],
    amb: [0.30, 0.38, 0.56], skyAmb: [0.03, 0.06, 0.10], ao: 0.5,
    key: [0.2, 1.0, 1], keyCol: [0.6, 0.8, 1.0],
    fog: hex('#17346a'), fogNear: hex('#081430'),
    bloom: 0.85, thresh: 0.72,
    grade: { gain: [0.96, 1.0, 1.08], sat: 1.1, contrast: 1.1, vig: 0.55, shadow: [0.0, 0.004, 0.03], high: [-0.01, 0.01, 0.03] },
  },
  { // 2 temple (dormant) — ashen violet dusk
    skyTop: hex('#8f8fb0'), skyMid: hex('#5d5f80'), skyBot: hex('#26283c'), glowCol: hex('#c9c6e6'), glow: [0.5, 0.92, 0.42, 0.34],
    amb: [0.56, 0.56, 0.68], skyAmb: [0.12, 0.12, 0.17], ao: 0.42,
    key: [0.1, 1.0, 1], keyCol: [0.85, 0.85, 1.0],
    fog: hex('#6c6f92'), fogNear: hex('#22233a'),
    bloom: 0.6, thresh: 0.8,
    grade: { gain: [0.98, 0.98, 1.04], sat: 0.78, contrast: 1.06, vig: 0.5, shadow: [0.008, 0.0, 0.022], high: [0.0, 0.0, 0.02] },
  },
  { // 3 temple (awakened) — dawn gold and living green
    skyTop: hex('#ffe9b0'), skyMid: hex('#f0c88a'), skyBot: hex('#5a6a52'), glowCol: hex('#fff6d0'), glow: [0.5, 0.92, 0.6, 1.0],
    amb: [0.98, 0.94, 0.82], skyAmb: [0.36, 0.30, 0.12], ao: 0.25,
    key: [0.1, 1.0, 1], keyCol: [1.0, 0.9, 0.65],
    fog: hex('#e9cf96'), fogNear: hex('#4c5a3c'),
    bloom: 0.95, thresh: 0.74,
    grade: { gain: [1.06, 1.0, 0.92], sat: 1.14, contrast: 1.05, vig: 0.3, shadow: [0.0, 0.01, 0.0], high: [0.05, 0.03, -0.02] },
  },
];

const mixA = (out, arrs, w) => { for (let i = 0; i < out.length; i++) { let s = 0; for (let k = 0; k < arrs.length; k++) s += arrs[k][i] * w[k]; out[i] = s; } return out; };
const mixN = (vals, w) => { let s = 0; for (let k = 0; k < vals.length; k++) s += vals[k] * w[k]; return s; };

export function makeEnv() {
  return {
    skyTop: [0, 0, 0], skyMid: [0, 0, 0], skyBot: [0, 0, 0], glowCol: [0, 0, 0], glow: [0, 0, 0, 0], amb: [0, 0, 0], skyAmb: [0, 0, 0], ao: 0,
    key: [0, 1, 1], keyCol: [1, 1, 1], fog: [0, 0, 0], fogNear: [0, 0, 0], bloom: 0.6, thresh: 0.8,
    grade: { gain: [1, 1, 1], sat: 1, contrast: 1, vig: 0.4, shadow: [0, 0, 0], high: [0, 0, 0] }, w: [1, 0, 0, 0],
  };
}
// zw = [forest, cave, temple], awaken 0..1 morphs temple into its awakened state
export function blendEnv(env, zw, awaken) {
  const w = env.w; w[0] = zw[0]; w[1] = zw[1]; w[2] = zw[2] * (1 - awaken); w[3] = zw[2] * awaken;
  for (const k of ['skyTop', 'skyMid', 'skyBot', 'glowCol', 'glow', 'amb', 'skyAmb', 'key', 'keyCol', 'fog', 'fogNear']) mixA(env[k], Z.map((z) => z[k]), w);
  for (const k of ['ao', 'bloom', 'thresh']) env[k] = mixN(Z.map((z) => z[k]), w);
  for (const k of ['gain', 'shadow', 'high']) mixA(env.grade[k], Z.map((z) => z.grade[k]), w);
  for (const k of ['sat', 'contrast', 'vig']) env.grade[k] = mixN(Z.map((z) => z.grade[k]), w);
  return env;
}
