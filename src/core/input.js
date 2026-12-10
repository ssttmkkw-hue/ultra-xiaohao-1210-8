// Keyboard + gamepad + touch, merged into one frame snapshot with edge detection.
const MAP = {
  left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
  jump: ['Space', 'KeyZ', 'ArrowUp', 'KeyW'], dash: ['ShiftLeft', 'ShiftRight', 'KeyX', 'KeyK'], attack: ['KeyC', 'KeyJ'],
  burst: ['KeyV', 'KeyL', 'KeyE'], pause: ['Escape', 'KeyP'],
};
export class Input {
  constructor() {
    this.keys = new Set(); this.touch = { x: 0, jump: false, dash: false, attack: false, burst: false, pause: false };
    this.s = { x: 0, down: false, jump: false, dash: false, attack: false, burst: false, pause: false };
    this.prev = { ...this.s }; this.any = false; this._any = false; this.usedTouch = false; this.usedPad = false;
    addEventListener('keydown', (e) => { if (e.repeat) return; this.keys.add(e.code); this._any = true; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    addEventListener('pointerdown', () => { this._any = true; });
  }
  k(name) { for (const c of MAP[name]) if (this.keys.has(c)) return true; return false; }
  update() {
    const s = this.s; Object.assign(this.prev, s);
    let x = (this.k('right') ? 1 : 0) - (this.k('left') ? 1 : 0);
    let jump = this.k('jump'), dash = this.k('dash'), attack = this.k('attack'), burst = this.k('burst'), pause = this.k('pause'), down = this.k('down');
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p || !p.connected) continue;
      const ax = p.axes[0] || 0, b = (i) => p.buttons[i] && p.buttons[i].pressed;
      if (Math.abs(ax) > 0.22) x = ax; if (b(14)) x = -1; if (b(15)) x = 1;
      if ((p.axes[1] || 0) > 0.6 || b(13)) down = true;
      jump = jump || b(0); attack = attack || b(2); dash = dash || b(1) || b(5) || b(7); burst = burst || b(3); pause = pause || b(9);
      if (b(0) || b(1) || b(2) || b(3) || b(9)) { this._any = true; this.usedPad = true; }
    }
    const t = this.touch;
    if (t.x) x = t.x; jump = jump || t.jump; dash = dash || t.dash; attack = attack || t.attack; burst = burst || t.burst; pause = pause || t.pause; t.pause = false;
    s.x = Math.max(-1, Math.min(1, x)); s.jump = jump; s.dash = dash; s.attack = attack; s.burst = burst; s.pause = pause; s.down = down;
    this.any = this._any; this._any = false;
  }
  consume() { Object.assign(this.prev, this.s); }   // edges fire once per frame even when the frame is sub-stepped
  pressed(n) { return this.s[n] && !this.prev[n]; }
  released(n) { return !this.s[n] && this.prev[n]; }
}
