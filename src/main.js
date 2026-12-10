import { Renderer } from './render/renderer.js';
import { Input } from './core/input.js';
import { Game } from './game/game.js';
import { UI } from './ui/ui.js';
import { AudioEngine } from './audio/audio.js';
import { store } from './core/util.js';

const Q = new URLSearchParams(location.search);
const canvas = document.getElementById('game');
let R;
try { R = new Renderer(canvas); if (!R.gl) throw new Error('no WebGL2'); } catch (e) {
  document.getElementById('ui').innerHTML = '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;color:#e9e2c8;font:16px/2 serif;letter-spacing:.2em;padding:24px">这片森林需要 WebGL2 才能醒来<br><span style="opacity:.6;font-size:12px">请使用较新的 Chrome / Edge / Firefox / Safari 打开</span></div>';
  throw e;
}
const quality = Q.get('q') || store.get('xg.quality') || (matchMedia('(pointer:coarse)').matches ? 'medium' : 'high');
R.setQuality(quality);
const input = new Input();
const audio = new AudioEngine();
audio.setVolume(+(store.get('xg.vol') ?? 80) / 100);
const unlock = () => audio.unlock();
addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
const game = new Game(R, input, audio);
game.setQuality(quality);
const ui = new UI(game, input, R, audio); game.ui = ui;
window.__game = game;

const loader = game.load();
let last = performance.now();
function boot() {
  const t0 = performance.now(); let r;
  do { r = loader.next(); if (!r.done) ui.progress(r.value); } while (!r.done && performance.now() - t0 < 30);
  if (!r.done) { requestAnimationFrame(boot); return; }
  game.cam.onReveal = (rv) => ui.showCard(rv.title, rv.sub);
  if (Q.get('x') || Q.get('skip')) {       // debug: jump straight to a place
    game.skipIntro = true;
    if (Q.get('x')) { const zx = +Q.get('x'); game.player.place(zx, +(Q.get('y') || 1000)); game.cam.snap(game.player); if (zx > 6000) game.ensureZone(1, true); if (zx > 10800) game.ensureZone(2, true); }
    if (Q.get('z')) { game.cam.override = { x: game.player.x + (+Q.get('ox') || 0), y: game.player.y - 30 + (+Q.get('oy') || 0), zoom: +Q.get('z'), w: 1 }; game.cam.zoom = +Q.get('z'); game.cam.x = game.cam.override.x; game.cam.y = game.cam.override.y; }
    if (Q.get('aw')) { game.awaken = +Q.get('aw'); const E = game.ents; E.boss.defeated = true; E.heart.open = game.awaken; E.heart.rad = 0.42 * game.awaken; for (const l of E.lanterns) l.sacred = true; }
    ui.ready(); ui.start();
  } else ui.ready();
  last = performance.now(); requestAnimationFrame(frame);
}
function frame(now) {
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (Q.get('dt')) dt = +Q.get('dt');
  R.resize();
  input.update();
  ui.update(dt);
  if (!game.paused) {
    const steps = dt > 0.02 ? 2 : 1;   // substeps keep the physics stable on slow frames
    for (let i = 0; i < steps; i++) { game.update(dt / steps); input.consume(); }
    audio.update(dt, { zone: game.zw, awaken: game.awaken, water: game.waterLevel || 0, intensity: game.fight ? 1 : 0, title: ui.state !== 'play' });
  }
  game.render(game.paused ? 0 : dt);
  window.__frames = (window.__frames || 0) + 1;
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => { if (document.hidden && ui.state === 'play' && !game.paused) ui.togglePause(true); });
boot();
