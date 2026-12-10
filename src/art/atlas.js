// Shelf-packed sprite atlas painted at runtime.
export class Atlas {
  constructor(R, res = 1.5, size = 2048) {
    this.R = R; this.res = res; this.size = size; this.pages = []; this._new();
  }
  _new() {
    const c = document.createElement('canvas'); c.width = c.height = this.size;
    this.page = { c, g: c.getContext('2d'), x: 2, y: 2, rowH: 0, regs: [], tex: null };
    this.pages.push(this.page);
  }
  // w,h in design units; pivot in design units; paint(g) draws in design units with origin at top-left
  add(w, h, px, py, paint, extra) {
    const res = this.res, pw = Math.ceil(w * res) + 4, ph = Math.ceil(h * res) + 4;
    let P = this.page;
    if (P.x + pw > this.size) { P.x = 2; P.y += P.rowH; P.rowH = 0; }
    if (P.y + ph > this.size) { this._new(); P = this.page; }
    const x = P.x + 2, y = P.y + 2; P.x += pw; P.rowH = Math.max(P.rowH, ph);
    const g = P.g; g.save(); g.beginPath(); g.rect(x - 1, y - 1, pw - 2, ph - 2); g.clip();
    g.translate(x, y); g.scale(res, res); paint(g); g.restore();
    const S = this.size;
    const reg = { tex: null, u0: x / S, v0: y / S, u1: (x + w * res) / S, v1: (y + h * res) / S, w, h, px, py, ...extra };
    P.regs.push(reg); return reg;
  }
  finish() {
    for (const P of this.pages) if (!P.tex) { P.tex = this.R.tex(P.c, true); for (const r of P.regs) r.tex = P.tex.t; }
  }
}
