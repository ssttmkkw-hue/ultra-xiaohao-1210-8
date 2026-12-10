import { store } from '../core/util.js';
// Quiet interface: petals for life, seeds for energy, a line of text only when it helps.
const PETAL = 'M0 0 C-7 -9 -6 -22 0 -30 C6 -22 7 -9 0 0Z';
const SEED = 'M0 -9 C7 -3 6 7 0 10 C-6 7 -7 -3 0 -9Z';
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const K = (s) => `<kbd>${s}</kbd>`;

const HINTS = {
  key: {
    move: `${K('A')}${K('D')} 行走 &nbsp;·&nbsp; ${K('空格')} 跃起`, djump: `在空中再按 ${K('空格')} &nbsp;·&nbsp; 二段跳`, dash: `${K('Shift')} 化作一道光 &nbsp;·&nbsp; 冲刺`,
    wall: `贴着岩壁滑落时按 ${K('空格')} &nbsp;·&nbsp; 蹬墙而上`, attack: `${K('J')} 挥出光刃`, burst: `按住 ${K('E')} &nbsp;·&nbsp; 与万物共鸣`,
    drop: `${K('S')} + ${K('空格')} 穿过石台`, boss: `点亮符文灯 &nbsp;·&nbsp; 把它引进光里`, strike: `它的心露出来了 &nbsp;·&nbsp; ${K('J')}`, ritual: `在生命之心前 按住 ${K('E')}`, tone: `晶石会记住敲击的顺序`, mirror: `${K('J')} 拨动铜镜`,
  },
  pad: { move: `左摇杆 行走 &nbsp;·&nbsp; ${K('A')} 跃起`, djump: `在空中再按 ${K('A')} &nbsp;·&nbsp; 二段跳`, dash: `${K('B')} / ${K('RB')} 冲刺`, wall: `贴着岩壁滑落时按 ${K('A')} &nbsp;·&nbsp; 蹬墙而上`, attack: `${K('X')} 挥出光刃`, burst: `按住 ${K('Y')} &nbsp;·&nbsp; 与万物共鸣`, drop: `下 + ${K('A')} 穿过石台`, strike: `它的心露出来了 &nbsp;·&nbsp; ${K('X')}`, ritual: `在生命之心前 按住 ${K('Y')}`, mirror: `${K('X')} 拨动铜镜` },
  touch: { move: `左侧滑动行走 &nbsp;·&nbsp; 右下 跃起`, djump: `在空中再点一次 &nbsp;·&nbsp; 二段跳`, dash: `点「冲」化作一道光`, wall: `贴着岩壁滑落时点跃起 &nbsp;·&nbsp; 蹬墙而上`, attack: `点「刃」挥出光刃`, burst: `按住「鸣」 &nbsp;·&nbsp; 与万物共鸣`, drop: `下滑 + 跃起 穿过石台`, strike: `它的心露出来了 &nbsp;·&nbsp; 刃`, ritual: `在生命之心前 按住「鸣」`, mirror: `用光刃拨动铜镜` },
};
// places where a line of guidance appears once
const SPOTS = [
  { k: 'djump', x0: 1960, x1: 2090, y0: 1000, y1: 1300 }, { k: 'dash', x0: 2600, x1: 2700, y0: 900, y1: 1300 }, { k: 'attack', x0: 3380, x1: 3560, y0: 1000, y1: 1300 },
  { k: 'wall', x0: 3930, x1: 4110, y0: 1000, y1: 1300 }, { k: 'tone', x0: 9260, x1: 9420, y0: 2200, y1: 2500 }, { k: 'mirror', x0: 13100, x1: 13300, y0: 1500, y1: 1740 }, { k: 'drop', x0: 14650, x1: 14750, y0: 1250, y1: 1310 },
];

export class UI {
  constructor(game, input, R, audio) {
    this.G = game; this.input = input; this.R = R; this.audio = audio; this.root = document.getElementById('ui'); this.shown = {}; this.t = 0; this.state = 'loading';
    this.hp = -1; this.en = -1; this.seeds = -1; this.hintT = 0; this.cardT = 0; this.dev = 'key';
    const r = this.root;
    r.innerHTML = '';
    // HUD
    this.hud = el('div', 'hud'); r.appendChild(this.hud);
    this.petals = el('div', 'petals'); this.hud.appendChild(this.petals);
    this.eseeds = el('div', 'eseeds'); this.hud.appendChild(this.eseeds);
    this.lseed = el('div', 'lseed', `<svg viewBox="-12 -14 24 28"><path d="${SEED}"/></svg><span></span>`); this.hud.appendChild(this.lseed);
    // text layers
    this.card = el('div', 'card', '<h2></h2><i></i><p></p>'); r.appendChild(this.card);
    this.hintEl = el('div', 'hint'); r.appendChild(this.hintEl);
    // title
    this.title = el('div', 'title', `<div class="tt"><h1>息光</h1><i></i><p class="sub">HUSH &nbsp;OF &nbsp;LIGHT</p></div><div class="load"><b></b></div><p class="go">正在描绘森林</p><p class="foot">键盘 · 手柄 · 触屏 &nbsp;|&nbsp; 画面与声音均由程序实时生成</p>`);
    r.appendChild(this.title);
    // pause
    this.pbtn = el('button', 'pbtn', '<span></span><span></span>'); r.appendChild(this.pbtn); this.pbtn.onclick = () => this.togglePause();
    this.menu = el('div', 'menu', `<div class="panel"><h3>小憩</h3><i></i>
      <button data-a="resume">继续</button>
      <div class="row"><label>画质</label><span class="seg" data-k="q"><button data-q="high">高</button><button data-q="medium">中</button><button data-q="low">低</button></span></div>
      <div class="row"><label>音量</label><input type="range" min="0" max="100" value="80" data-k="vol"></div>
      <div class="row"><label>全屏</label><span class="seg"><button data-a="fs">切换</button></span></div>
      <button data-a="restart">从头开始</button>
      <p class="keys">${K('A')}${K('D')} 行走 · ${K('空格')} 跳 · ${K('Shift')} 冲刺 · ${K('J')} 光刃 · 按住 ${K('E')} 共鸣<br>手柄：Ⓐ 跳 · Ⓑ 冲刺 · Ⓧ 光刃 · Ⓨ 共鸣</p></div>`);
    r.appendChild(this.menu);
    this.menu.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; audio && audio.sfx('ui');
      if (b.dataset.a === 'resume') this.togglePause(false);
      if (b.dataset.a === 'restart') location.reload();
      if (b.dataset.a === 'fs') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {}); }
      if (b.dataset.q) this.setQuality(b.dataset.q);
    });
    this.vol = this.menu.querySelector('[data-k=vol]'); this.vol.value = +(store.get('xg.vol') ?? 80);
    this.vol.oninput = () => { store.set('xg.vol', this.vol.value); audio && audio.setVolume(this.vol.value / 100); };
    this.markQ(R.qname || 'high');
    // ending
    this.end = el('div', 'end', `<div class="panel"><h2>万物复苏</h2><i></i><p class="sub">THE &nbsp;HEART &nbsp;WAKES</p><p class="story">沉睡的森林，重新开始呼吸。</p><div class="stats"></div><button data-a="stay">继续漫步</button><button data-a="again">再来一次</button></div>`);
    r.appendChild(this.end);
    this.end.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.a === 'again') location.reload(); else this.end.classList.remove('on'); });
    // touch controls
    this.pad = el('div', 'pad', `<div class="stick"><b></b></div><button class="tb jump" data-b="jump">跃</button><button class="tb dash" data-b="dash">冲</button><button class="tb atk" data-b="attack">刃</button><button class="tb bur" data-b="burst">鸣</button>`);
    r.appendChild(this.pad); this.bindTouch();
  }
  // ---------------- touch ----------------
  bindTouch() {
    const t = this.input.touch, stick = this.pad.querySelector('.stick'), knob = stick.querySelector('b'); let sid = null, ox = 0, oy = 0;
    const show = () => { if (!this.pad.classList.contains('on')) { this.pad.classList.add('on'); this.dev = 'touch'; } };
    addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return; show();
      if (this.state !== 'play' || e.target.closest('button,.panel,input')) return;
      if (e.clientX < innerWidth * 0.5 && sid === null) { sid = e.pointerId; ox = e.clientX; oy = e.clientY; stick.style.left = ox + 'px'; stick.style.top = oy + 'px'; stick.classList.add('on'); }
    });
    addEventListener('pointermove', (e) => {
      if (e.pointerId !== sid) return; const dx = e.clientX - ox, dy = e.clientY - oy, m = 46;
      t.x = Math.abs(dx) < 10 ? 0 : Math.max(-1, Math.min(1, dx / 34)); t.down = dy > 34; this.input.touchDown = dy > 34;
      knob.style.transform = `translate(${Math.max(-m, Math.min(m, dx))}px,${Math.max(-m, Math.min(m, dy))}px)`;
    });
    const up = (e) => { if (e.pointerId === sid) { sid = null; t.x = 0; this.input.touchDown = false; stick.classList.remove('on'); knob.style.transform = ''; } };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    for (const b of this.pad.querySelectorAll('.tb')) {
      const k = b.dataset.b, set = (v) => (e) => { e.preventDefault(); t[k] = v; b.classList.toggle('dn', v); if (v && e.pointerId != null) try { b.setPointerCapture(e.pointerId); } catch (_) { /* fine */ } };
      b.addEventListener('pointerdown', set(true)); b.addEventListener('pointerup', set(false)); b.addEventListener('pointercancel', set(false)); b.addEventListener('lostpointercapture', () => { t[k] = false; b.classList.remove('dn'); });
    }
  }
  // ---------------- menu ----------------
  markQ(q) { for (const b of this.menu.querySelectorAll('[data-q]')) b.classList.toggle('sel', b.dataset.q === q); }
  setQuality(q) { store.set('xg.quality', q); this.R.setQuality(q); this.G.q.parts = { high: 1, medium: 0.65, low: 0.35 }[q]; this.markQ(q); }
  togglePause(v) {
    if (this.state !== 'play') return; const on = v ?? !this.G.paused; this.G.paused = on; this.menu.classList.toggle('on', on); this.pad.classList.toggle('hid', on);
    if (this.audio) { if (on) this.audio.suspend(); else this.audio.resume(); }
  }
  // ---------------- messages ----------------
  progress(v) { this.title.querySelector('.load b').style.width = Math.round(v * 100) + '%'; }
  ready() { this.state = 'title'; this.title.classList.add('ready'); this.title.querySelector('.go').textContent = '按任意键 · 或轻触屏幕 · 醒来'; }
  start() { this.state = 'play'; this.title.classList.add('off'); this.G.begin(); setTimeout(() => this.root.classList.add('play'), this.G.skipIntro ? 0 : 3600); }
  showCard(title, sub) { const c = this.card; c.querySelector('h2').textContent = title; c.querySelector('p').innerHTML = sub.split('').join('&hairsp;'); c.classList.add('on'); this.cardT = 5.2; }
  hint(k) {
    if (k === 'end') { setTimeout(() => this.showEnd(), 1200); return; }
    if (k === 'seed') { this.seedT = 4; return; }
    const now = this.t, last = this.shown[k]; if (last !== undefined && (now - last < 16 || !['burst', 'ritual', 'strike', 'boss'].includes(k))) return;
    const txt = (HINTS[this.dev] && HINTS[this.dev][k]) || HINTS.key[k]; if (!txt) return;
    this.shown[k] = now; this.hintEl.innerHTML = txt; this.hintEl.classList.add('on'); this.hintT = 5.5;
  }
  showEnd() {
    const s = this.G.stats, m = Math.floor(s.time / 60), sec = Math.floor(s.time % 60);
    this.end.querySelector('.stats').innerHTML = `<span><b>${m}:${String(sec).padStart(2, '0')}</b>旅程</span><span><b>${s.seeds} / ${s.seedTotal}</b>光种</span><span><b>${s.deaths}</b>凋零</span>`;
    this.end.classList.add('on');
  }
  // ---------------- per frame ----------------
  update(dt) {
    const G = this.G, inp = this.input; this.t += dt;
    if (inp.usedPad && this.dev === 'key') this.dev = 'pad';
    if (this.state === 'title' && inp.any) this.start();
    if (this.state !== 'play') return;
    if (inp.pressed('pause')) this.togglePause();
    const p = G.player;
    if (p.hp !== this.hp || p.maxHp !== this.maxHp) {
      if (this.petals.children.length !== p.maxHp) { this.petals.innerHTML = ''; for (let i = 0; i < p.maxHp; i++) { const a = (i - (p.maxHp - 1) / 2) * 30; this.petals.appendChild(el('span', '', `<svg viewBox="-10 -32 20 34" style="transform:rotate(${a}deg)"><path d="${PETAL}"/></svg>`)); } }
      [...this.petals.children].forEach((c, i) => { const on = i < p.hp; if (!on && c.classList.contains('on')) { c.classList.add('fall'); setTimeout(() => c.classList.remove('fall'), 700); } c.classList.toggle('on', on); });
      this.hp = p.hp; this.maxHp = p.maxHp;
    }
    if (p.energy !== this.en) {
      if (this.eseeds.children.length !== p.maxEnergy) { this.eseeds.innerHTML = ''; for (let i = 0; i < p.maxEnergy; i++) this.eseeds.appendChild(el('span', '', `<svg viewBox="-9 -11 18 23"><path d="${SEED}"/></svg>`)); }
      [...this.eseeds.children].forEach((c, i) => c.classList.toggle('on', i < p.energy)); this.en = p.energy;
    }
    const ch = this.eseeds.children[p.energy - 1]; if (ch) ch.style.transform = p.charge > 0 ? `scale(${1 + p.charge * 0.5})` : '';
    if (G.stats.seeds !== this.seeds) { this.seeds = G.stats.seeds; this.lseed.querySelector('span').textContent = `${G.stats.seeds} / ${G.stats.seedTotal}`; if (this.seeds > 0) this.seedT = 4; }
    this.seedT = Math.max(0, (this.seedT || 0) - dt); this.lseed.classList.toggle('on', this.seedT > 0); this.lseed.classList.toggle('some', this.seeds > 0);
    if (this.hintT > 0) { this.hintT -= dt; if (this.hintT <= 0) this.hintEl.classList.remove('on'); }
    if (this.cardT > 0) { this.cardT -= dt; if (this.cardT <= 0) this.card.classList.remove('on'); }
    if (!p.frozen && !p.dead) for (const s of SPOTS) if (this.shown[s.k] === undefined && p.x > s.x0 && p.x < s.x1 && p.y > s.y0 && p.y < s.y1) this.hint(s.k);
  }
}
