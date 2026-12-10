// Thin WebGL2 layer: programs, textures, framebuffers and a dynamic sprite batcher.
export function createGL(canvas) {
  const gl = canvas.getContext('webgl2', {
    antialias: false, alpha: false, depth: false, stencil: false,
    premultipliedAlpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false,
  });
  if (!gl) return null;
  gl.caps = {
    floatBuf: !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')),
    maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE),
  };
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.disable(gl.DEPTH_TEST);
  return gl;
}

export function program(gl, vs, fs, name = '') {
  const mk = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s);
      const lines = src.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n');
      throw new Error(`shader ${name}: ${log}\n${lines}`);
    }
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, 'aPos'); gl.bindAttribLocation(p, 1, 'aUV');
  gl.bindAttribLocation(p, 2, 'aColor'); gl.bindAttribLocation(p, 3, 'aParams');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`link ${name}: ${gl.getProgramInfoLog(p)}`);
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    const nm = info.name.replace(/\[0\]$/, '');
    u[nm] = gl.getUniformLocation(p, info.name);
  }
  return { p, u, name };
}

export function texture(gl, o) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  const filter = o.filter || gl.LINEAR;
  const wrap = o.wrap || gl.CLAMP_TO_EDGE;
  if (o.source) {
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, o.premult !== false);
    gl.texImage2D(gl.TEXTURE_2D, 0, o.internal || gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, o.source);
  } else {
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, o.internal || gl.RGBA, o.w, o.h, 0, o.format || gl.RGBA, o.type || gl.UNSIGNED_BYTE, o.data || null);
  }
  if (o.mip) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mip ? gl.LINEAR_MIPMAP_LINEAR : filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  const w = o.source ? o.source.width : o.w, h = o.source ? o.source.height : o.h;
  return { t, w, h };
}

export function fbo(gl, w, h, hdr) {
  w = Math.max(1, w | 0); h = Math.max(1, h | 0);
  const useF = hdr && gl.caps.floatBuf;
  const tex = texture(gl, useF
    ? { w, h, internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT }
    : { w, h });
  const f = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex.t, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { f, tex, t: tex.t, w, h };
}
export function freeFbo(gl, f) { if (!f) return; gl.deleteFramebuffer(f.f); gl.deleteTexture(f.t); }

const FLOATS = 10; // x y u v r g b a p0 p1
const MAXQ = 6000;
export class Batch {
  constructor(gl) {
    this.gl = gl;
    this.data = new Float32Array(MAXQ * 4 * FLOATS);
    this.n = 0; this.tex = null; this.draws = 0; this.quads = 0;
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    const st = FLOATS * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, st, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, st, 8);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, st, 16);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, st, 32);
    const idx = new Uint16Array(MAXQ * 6);
    for (let i = 0; i < MAXQ; i++) { const b = i * 4; idx.set([b, b + 1, b + 2, b, b + 2, b + 3], i * 6); }
    this.ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }
  setTex(t) { if (this.tex !== t) { this.flush(); this.tex = t; } }
  // corners: TL, TR, BR, BL
  quad(x0, y0, x1, y1, x2, y2, x3, y3, u0, v0, u1, v1, r, g, b, a, p0, p1) {
    if (this.n >= MAXQ) this.flush();
    const d = this.data; let o = this.n * 4 * FLOATS;
    const pr = r * a, pg = g * a, pb = b * a;
    d[o++] = x0; d[o++] = y0; d[o++] = u0; d[o++] = v0; d[o++] = pr; d[o++] = pg; d[o++] = pb; d[o++] = a; d[o++] = p0; d[o++] = p1;
    d[o++] = x1; d[o++] = y1; d[o++] = u1; d[o++] = v0; d[o++] = pr; d[o++] = pg; d[o++] = pb; d[o++] = a; d[o++] = p0; d[o++] = p1;
    d[o++] = x2; d[o++] = y2; d[o++] = u1; d[o++] = v1; d[o++] = pr; d[o++] = pg; d[o++] = pb; d[o++] = a; d[o++] = p0; d[o++] = p1;
    d[o++] = x3; d[o++] = y3; d[o++] = u0; d[o++] = v1; d[o++] = pr; d[o++] = pg; d[o++] = pb; d[o++] = a; d[o++] = p0; d[o++] = p1;
    this.n++;
  }
  // quad with per-row alpha (top/bottom) for gradients
  quadA(x0, y0, x1, y1, x2, y2, x3, y3, u0, v0, u1, v1, r, g, b, aTop, aBot, p0, p1) {
    if (this.n >= MAXQ) this.flush();
    const d = this.data; let o = this.n * 4 * FLOATS;
    d[o++] = x0; d[o++] = y0; d[o++] = u0; d[o++] = v0; d[o++] = r * aTop; d[o++] = g * aTop; d[o++] = b * aTop; d[o++] = aTop; d[o++] = p0; d[o++] = p1;
    d[o++] = x1; d[o++] = y1; d[o++] = u1; d[o++] = v0; d[o++] = r * aTop; d[o++] = g * aTop; d[o++] = b * aTop; d[o++] = aTop; d[o++] = p0; d[o++] = p1;
    d[o++] = x2; d[o++] = y2; d[o++] = u1; d[o++] = v1; d[o++] = r * aBot; d[o++] = g * aBot; d[o++] = b * aBot; d[o++] = aBot; d[o++] = p0; d[o++] = p1;
    d[o++] = x3; d[o++] = y3; d[o++] = u0; d[o++] = v1; d[o++] = r * aBot; d[o++] = g * aBot; d[o++] = b * aBot; d[o++] = aBot; d[o++] = p0; d[o++] = p1;
    this.n++;
  }
  // axis aligned sprite from an atlas region {tex,u0,v0,u1,v1}
  rect(reg, x, y, w, h, r = 1, g = 1, b = 1, a = 1, p0 = 0, p1 = 0, flip = false) {
    this.setTex(reg.tex);
    const u0 = flip ? reg.u1 : reg.u0, u1 = flip ? reg.u0 : reg.u1;
    this.quad(x, y, x + w, y, x + w, y + h, x, y + h, u0, reg.v0, u1, reg.v1, r, g, b, a, p0, p1);
  }
  // rotated sprite; (ox,oy) pivot in 0..1 of sprite; w,h drawn size
  rot(reg, x, y, w, h, ang, ox = 0.5, oy = 0.5, r = 1, g = 1, b = 1, a = 1, p0 = 0, p1 = 0, flip = false) {
    this.setTex(reg.tex);
    const c = Math.cos(ang), s = Math.sin(ang);
    const lx = -ox * w, rx = (1 - ox) * w, ty = -oy * h, by = (1 - oy) * h;
    const u0 = flip ? reg.u1 : reg.u0, u1 = flip ? reg.u0 : reg.u1;
    this.quad(
      x + lx * c - ty * s, y + lx * s + ty * c,
      x + rx * c - ty * s, y + rx * s + ty * c,
      x + rx * c - by * s, y + rx * s + by * c,
      x + lx * c - by * s, y + lx * s + by * c,
      u0, reg.v0, u1, reg.v1, r, g, b, a, p0, p1);
  }
  flush() {
    if (!this.n) return;
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.n * 4 * FLOATS);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.drawElements(gl.TRIANGLES, this.n * 6, gl.UNSIGNED_SHORT, 0);
    this.draws++; this.quads += this.n; this.n = 0;
  }
}

// Fullscreen triangle helper
export class Quad {
  constructor(gl) {
    this.gl = gl; this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }
  draw() { const gl = this.gl; gl.bindVertexArray(this.vao); gl.drawArrays(gl.TRIANGLES, 0, 3); }
}
