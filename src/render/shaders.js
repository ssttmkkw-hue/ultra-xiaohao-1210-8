// All GLSL. Colours are authored in display space; lighting is a stylised multiply/add model.
const H = `#version 300 es
precision highp float;
`;
export const VS_FULL = H + `
layout(location=0) in vec2 aPos; out vec2 vUV;
void main(){ vUV = aPos*0.5+0.5; gl_Position = vec4(aPos,0.,1.); }`;

// sprite batch: positions in view units relative to camera centre
export const VS_SPRITE = H + `
layout(location=0) in vec2 aPos; layout(location=1) in vec2 aUV; layout(location=2) in vec4 aColor; layout(location=3) in vec2 aParams;
uniform vec2 uScale; out vec2 vUV; out vec4 vColor; out vec2 vParams;
void main(){ vUV=aUV; vColor=aColor; vParams=aParams; gl_Position=vec4(aPos*uScale,0.,1.); }`;

// p0 >= 0 : multiply by light buffer (0 unlit .. 1 fully lit).  p0 < 0 : baked art, only *gains* light above ambient.
// p1 : additive amount (alpha -> 0)
export const FS_SPRITE = H + `
in vec2 vUV; in vec4 vColor; in vec2 vParams; out vec4 o;
uniform sampler2D uTex, uLight; uniform vec2 uInvScreen; uniform vec4 uFog; uniform vec3 uAmb; uniform vec3 uTint;
void main(){
  vec4 t = texture(uTex, vUV) * vColor;
  if(t.a < 0.002 && vParams.y < 0.5){ discard; }
  vec3 L = texture(uLight, gl_FragCoord.xy*uInvScreen).rgb;
  vec3 m = vParams.x >= 0. ? mix(vec3(1.), L, vParams.x) : vec3(1.) + max(L-uAmb, 0.)*(-vParams.x);
  vec3 rgb = t.rgb * m * uTint;
  rgb = mix(rgb, uFog.rgb*t.a, uFog.a*(1.-vParams.y));
  o = vec4(rgb, t.a*(1.-vParams.y));
}`;

export const FS_COPY = H + `in vec2 vUV; out vec4 o; uniform sampler2D uTex; void main(){ o = texture(uTex, vUV); }`;

const SDF = `
uniform sampler2D uSdf; uniform vec2 uLevel;
float sdf(vec2 p){ return texture(uSdf, p/uLevel).r; }
vec2 sdfN(vec2 p, float e){ vec2 g = vec2(sdf(p+vec2(e,0.))-sdf(p-vec2(e,0.)), sdf(p+vec2(0.,e))-sdf(p-vec2(0.,e))); return -g/(length(g)+1e-4); }
`;
const WORLD = `
uniform vec4 uCam; // cx, cy, viewW, viewH
vec2 worldPos(vec2 uv){ return uCam.xy + vec2(uv.x-0.5, 0.5-uv.y)*uCam.zw; }
`;

// ---- backdrop: deep atmospheric gradient with a soft light source and drifting haze ----
export const FS_SKY = H + `
in vec2 vUV; out vec4 o; uniform sampler2D uNoise; uniform float uTime;
uniform vec3 uTop, uMid, uBot, uGlowCol; uniform vec4 uGlow; // x,y (uv), radius, strength
uniform vec2 uScroll; uniform float uAspect;
void main(){
  float y = vUV.y;
  vec3 c = mix(uBot, uMid, smoothstep(0.0, 0.55, y));
  c = mix(c, uTop, smoothstep(0.45, 1.0, y));
  vec2 d = (vUV - uGlow.xy) * vec2(uAspect, 1.0);
  float g = exp(-dot(d,d)/(uGlow.z*uGlow.z));
  float g2 = exp(-dot(d,d)/(uGlow.z*uGlow.z*7.0));
  vec2 np = vUV*vec2(uAspect,1.)*0.55 + uScroll;
  float n = texture(uNoise, np + vec2(uTime*0.004, 0.)).r*0.6 + texture(uNoise, np*2.3 - vec2(uTime*0.006, uTime*0.002)).g*0.4;
  c += uGlowCol * (g*uGlow.w + g2*uGlow.w*0.35) * (0.8 + 0.4*n);
  c *= 0.92 + 0.16*n;
  o = vec4(c, 1.);
}`;

// ---- terrain: all materials shaded from the SDF, lit by the light buffer ----
export const FS_TERRAIN = H + `
in vec2 vUV; out vec4 o;
uniform sampler2D uMat, uNoise, uLight; uniform float uPx, uTime, uAwaken; uniform vec3 uKey; // key light travel dir (xy)
uniform vec3 uKeyCol; uniform vec3 uHeart; // heart pos + awaken radius
` + SDF + WORLD + `
vec4 nz(vec2 p){ return texture(uNoise, p); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
void main(){
  vec2 p = worldPos(vUV);
  vec4 n1 = nz(p*0.00071), n2 = nz(p*0.0024+0.37), n3 = nz(p*0.0079+0.11);
  float d0 = sdf(p);
  vec4 m = texture(uMat, p/uLevel);
  float wWood = m.r, wCave = m.g, wTemple = m.b, wEarth = clamp(1.-m.r-m.g-m.b, 0., 1.);
  float roughAmp = mix(1.0, 0.3, wTemple);
  float d = d0 + ((n2.r-0.5)*7.0 + (n3.g-0.5)*3.0)*roughAmp;
  float a = smoothstep(-uPx, uPx, d);
  float wallA = m.a * (1.0-a);
  if(a < 0.004 && wallA < 0.004) discard;
  vec2 kd = normalize(uKey.xy);
  vec3 wallC = vec3(0.);
  if(wallA > 0.003){
    // back wall of hollows, tunnels and halls: same materials, further away, lit only by the light buffer
    float we1 = nz(p*0.0013 + kd*0.003).r - nz(p*0.0013 - kd*0.003).r;
    float we2 = nz(p*0.0041 + kd*0.005).g - nz(p*0.0041 - kd*0.005).g;
    float wemb = clamp(1.0 + we1*4.0 + we2*2.2, 0.35, 1.8);
    vec3 cE = mix(vec3(0.050,0.052,0.046), vec3(0.105,0.100,0.080), n1.g);
    float fibw = nz(vec2(p.x*0.012 + n1.r*0.5, p.y*0.0016)).g;
    vec3 cW = mix(vec3(0.050,0.036,0.030), vec3(0.150,0.105,0.070), fibw) * (0.7+0.5*n1.g);
    float ws = smoothstep(0.38, 0.5, abs(fract((p.y+p.x*0.3)*0.011 + n1.r*5.0)-0.5));
    vec3 cC = mix(vec3(0.030,0.045,0.095), vec3(0.085,0.120,0.230), n1.g*0.6+n2.r*0.4) * (1.0-ws*0.3);
    cC = mix(cC, vec3(0.11,0.085,0.24), smoothstep(0.55,0.85,n1.b)*0.5);
    vec2 wq = p + (n2.rg-0.5)*8.0; vec2 wb = wq/vec2(168., 84.); float wrow = floor(wb.y); wb.x += 0.5*mod(wrow,2.) + hash(vec2(wrow,7.))*0.3;
    vec2 wf = fract(wb); float wm = smoothstep(0.0, 0.06, min(min(wf.x,1.-wf.x)*2.0, min(wf.y,1.-wf.y)));
    vec3 cT = mix(vec3(0.085,0.082,0.115), vec3(0.185,0.178,0.225), hash(floor(wb))*0.5+n1.g*0.5) * (0.55+0.45*wm);
    cT *= 1.0 + (1.0-smoothstep(0.0,0.16,wf.y))*0.25*wm;
    wallC = cE*wEarth + cW*wWood + cC*wCave + cT*wTemple;
    wallC *= wemb;
    float wcr = smoothstep(0.90, 0.99, nz(p*0.0016+0.21+(n2.rg-0.5)*0.04).a);
    wallC *= 1.0 - wcr*0.5;
    wallC *= mix(0.30, 1.0, smoothstep(0.0, 110.0, -d0));      // contact shadow against the solid
    wallC *= texture(uLight, vUV).rgb;
  }
  if(a < 0.004){ o = vec4(wallC*wallA, wallA); return; }
  d = max(d, 0.);
  vec2 n = sdfN(p, 7.0);
  n = normalize(n + (n2.gb-0.5)*0.5);
  float up = -n.y;
  float ndl = dot(n, -kd);
  float rim = exp(-d/7.0), rim2 = exp(-d/30.0);
  // painterly volume: emboss two noise scales against the key light
  float e1 = nz(p*0.0017 + kd*0.0035).r - nz(p*0.0017 - kd*0.0035).r;
  float e2 = nz(p*0.0052 + kd*0.006).g - nz(p*0.0052 - kd*0.006).g;
  float emb = e1*3.2 + e2*1.9;
  vec2 cw = (n2.rg-0.5)*0.05 + (n3.rg-0.5)*0.012;
  float crack = smoothstep(0.88, 0.99, nz(p*0.0024+0.37+cw).a)*0.45 + smoothstep(0.92, 0.995, nz(p*0.0011+0.5+cw*0.6).a)*0.6;
  float lit = smoothstep(-0.25, 0.9, ndl), shade = smoothstep(0.15, -0.85, ndl);
  float aw = uAwaken * smoothstep(uHeart.z, uHeart.z*0.55, distance(p, uHeart.xy));

  vec3 col = vec3(0.);
  if(wEarth > 0.01){
    float w = p.y*0.019 + n1.r*7.0 + n2.g*1.4;
    float strata = smoothstep(0.38, 0.5, abs(fract(w)-0.5));
    vec3 c = mix(vec3(0.050,0.072,0.078), vec3(0.165,0.190,0.170), n1.g*0.5 + n2.r*0.5);
    c = mix(c, vec3(0.200,0.170,0.125), smoothstep(0.50,0.82,n1.b)*0.4);
    c *= clamp(1.0 + emb, 0.45, 1.7);
    c *= 1.0 - strata*0.2 - crack*0.55;
    c += uKeyCol*vec3(0.30,0.27,0.17) * rim2 * lit;
    c *= mix(1.0, 0.58, rim2*shade);
    col += c*wEarth;
  }
  if(wWood > 0.01){
    float gr = sin(d*0.42 + n1.r*22.0 + n2.g*5.0 + n3.r*1.0);
    float fib = nz(vec2(p.x*0.0085 + n1.g*0.6, p.y*0.0011)).r;
    float lines = mix(smoothstep(0.25, 0.75, fib), smoothstep(-0.3, 0.9, gr), exp(-d/38.0));
    vec3 c = mix(vec3(0.105,0.085,0.075), vec3(0.290,0.215,0.150), n1.g*0.55+n2.b*0.3);
    c *= mix(0.55, 1.1, lines);
    c = mix(c, vec3(0.15,0.17,0.13), smoothstep(0.5,0.9,n2.r)*0.45);
    c *= clamp(1.0 + emb*0.55, 0.6, 1.5);
    float tube = exp(-d/60.0);
    c *= mix(0.62, 1.0, 1.0-tube) + tube*mix(-0.12, 0.55, clamp(ndl*0.5+0.5,0.,1.));
    c += uKeyCol*vec3(0.34,0.26,0.14) * rim * lit;
    col += c*wWood;
  }
  if(wCave > 0.01){
    float w = (p.y + p.x*0.42)*0.017 + n1.r*6.0 + n2.b*1.2;
    float strata = smoothstep(0.38, 0.5, abs(fract(w)-0.5));
    vec3 c = mix(vec3(0.075,0.105,0.200), vec3(0.230,0.300,0.470), n1.g*0.5+n2.r*0.5);
    c = mix(c, vec3(0.200,0.160,0.380), smoothstep(0.55,0.85,n1.b)*0.5);
    c *= clamp(1.0 + emb*1.1, 0.4, 1.8);
    c *= 1.0 - strata*0.26 - crack*0.55;
    c += vec3(0.20,0.38,0.56)*pow(clamp(ndl,0.,1.), 2.5)*rim2*0.8;
    c += vec3(0.55,0.85,1.0) * smoothstep(0.90, 1.0, n3.b) * rim2 * 0.55;
    c *= mix(1.0, 0.55, rim2*shade);
    col += c*wCave;
  }
  if(wTemple > 0.01){
    vec2 q = p + (n2.rg-0.5)*7.0;
    vec2 bp = q/vec2(112., 56.); float row = floor(bp.y); bp.x += 0.5*mod(row,2.) + hash(vec2(row,3.))*0.35;
    vec2 f = fract(bp); float tone = hash(floor(bp));
    float mort = smoothstep(0.0, 0.085, min(min(f.x,1.-f.x)*2.0, min(f.y,1.-f.y)));
    float bev = smoothstep(0.0, 0.22, f.y) - smoothstep(0.78, 1.0, f.y);  // top edge of each block catches light
    vec3 c = mix(vec3(0.170,0.165,0.215), vec3(0.385,0.370,0.420), tone*0.5 + n1.g*0.5);
    c *= 0.45 + 0.55*mort;
    c *= 1.0 + (1.0-smoothstep(0.0,0.2,f.y))*0.22*mort - smoothstep(0.8,1.0,f.y)*0.2;
    c *= clamp(1.0 + emb*0.5, 0.6, 1.4) * (1.0 - crack*0.4);
    c = mix(c, vec3(0.27,0.25,0.20), smoothstep(0.6,0.85,n1.b)*0.4);
    c += uKeyCol*vec3(0.26,0.25,0.25)*rim2*lit;
    c *= mix(1.0, 0.62, rim2*shade);
    col += c*wTemple;
  }
  // --- moss carpets on upward faces with a ragged, dripping lower fringe; patches on walls
  float mossAmt = wEarth*1.0 + wWood*0.7 + wCave*0.14 + wTemple*mix(0.2, 1.0, aw);
  float drip = pow(nz(vec2(p.x*0.0023, p.y*0.0004+0.31)).r, 2.4)*30.0 + pow(nz(vec2(p.x*0.009, p.y*0.001+0.77)).g, 3.5)*14.0;
  float cover = smoothstep(0.22, 0.5, nz(p*0.0013+0.2).g + (n2.b-0.5)*0.3);
  float thick = (9.0 + 14.0*n1.b + drip) * mossAmt * mix(0.4, 1.0, cover);
  float topMask = smoothstep(0.0, 0.5, up + (n2.r-0.5)*0.5);
  float moss = smoothstep(thick, thick-6.0, d) * topMask;
  float wallPatch = smoothstep(0.56, 0.72, n1.r + (n2.g-0.5)*0.35) * smoothstep(30.0, 6.0, d) * 0.9 * mossAmt * smoothstep(-0.75, -0.1, up);
  moss = max(moss, wallPatch) * step(0.02, mossAmt);
  if(moss > 0.003){
    float t = clamp(d/max(thick, 1.0), 0., 1.);
    vec3 mA = mix(vec3(0.165,0.285,0.150), vec3(0.110,0.245,0.185), n1.g);      // body, olive <-> teal
    vec3 mc = mix(mA, vec3(0.045,0.100,0.090), smoothstep(0.1, 1.0, t));
    mc = mix(mc, vec3(0.085,0.20,0.27), wCave*0.85);
    float sun = exp(-d/4.5) * (0.3 + 0.7*clamp(ndl+0.35, 0., 1.));
    mc += uKeyCol*vec3(0.38,0.42,0.12) * sun * mix(1.0, 0.3, wCave);
    mc *= 0.74 + 0.55*n3.r;
    mc *= clamp(1.0 + emb*0.5, 0.7, 1.35);
    mc += vec3(0.20,0.24,0.08)*smoothstep(0.86, 1.0, n3.b)*0.5*(1.-t);
    mc = mix(mc, mc*vec3(1.3,1.28,0.9)+vec3(0.04,0.06,0.0), aw*0.6);
    col = mix(col, mc, moss);
  }
  // --- interior falls into shadow so silhouettes frame the scene
  float deep = smoothstep(34.0, 230.0, d);
  col *= mix(1.0, mix(0.26, 0.45, wTemple), deep);
  vec3 L = texture(uLight, vUV).rgb;
  col *= L;
  // wet stone: cave edges hold a thin cold sheen even in the dark, so silhouettes stay readable
  col += wCave * (vec3(0.020,0.050,0.095)*exp(-d/5.0) + vec3(0.010,0.022,0.045)*exp(-d/26.0)) * (0.6 + 0.8*n3.r) * (1.0-moss*0.6);
  o = vec4(col*a + wallC*wallA, a + wallA);
}`;

// ---- light buffer ----
export const FS_AMBIENT = H + `
in vec2 vUV; out vec4 o; uniform vec3 uAmb; uniform vec3 uSkyAmb; uniform float uAO;
` + SDF + WORLD + `
void main(){
  vec2 p = worldPos(vUV); float d = sdf(p);
  float open = d > 0. ? 1.0 : smoothstep(0.0, 80.0, -d);
  vec3 c = uAmb * mix(1.0-uAO, 1.0, open);
  c += uSkyAmb * smoothstep(-0.3, 0.9, (d>0. ? -sdfN(p,6.0).y : 1.0)) * (d > 0. ? exp(-d/22.0) : 0.0);
  o = vec4(c, 1.);
}`;
export const VS_LIGHT = H + `
layout(location=0) in vec2 aPos; uniform vec4 uCam; uniform vec4 uL; uniform vec2 uLScale; out vec2 vW;
void main(){ vec2 w = uL.xy + aPos*uL.z*uLScale; vW = w; vec2 c = (w-uCam.xy)/uCam.zw*2.0; gl_Position = vec4(c.x, -c.y, 0., 1.); }`;
export const FS_LIGHT = H + `
in vec2 vW; out vec4 o; uniform vec4 uL; uniform vec2 uLScale; uniform vec3 uLCol; uniform float uShadow, uPen;
` + SDF + `
float shadow(vec2 p, vec2 lp){
  vec2 dir = lp-p; float L = length(dir); dir /= max(L,1e-3); float t = 3.0, res = 1.0;
  for(int i=0;i<18;i++){
    float h = -sdf(p+dir*t);
    if(h < 0.6) return 0.0;
    res = min(res, 7.0*h/t);
    t += clamp(h, 4.0, 48.0);
    if(t >= L) break;
  }
  return clamp(res, 0., 1.);
}
void main(){
  vec2 p = vW; vec2 rel = (uL.xy-p)/uLScale; float dist = length(rel);
  float att = clamp(1.0-dist/uL.z, 0., 1.); att = att*att*(3.0-2.0*att); att *= att*0.6+0.4*att;
  if(att <= 0.001) discard;
  float d = sdf(p); float lit = 1.0; vec2 q = p;
  if(d > 0.0){
    vec2 n = sdfN(p, 5.0); q = p + n*(d+2.5);
    float ndl = dot(n, normalize(uL.xy-q));
    lit = smoothstep(-0.35, 0.75, ndl) * exp(-d/uPen);
  }
  if(uShadow > 0.5 && lit > 0.004) lit *= mix(0.12, 1.0, shadow(q, uL.xy));
  o = vec4(uLCol*att*lit*uL.w, 1.);
}`;

// ---- water: refraction + mirror reflection + animated surface, applied as a scene pass ----
export const FS_WATER = H + `
in vec2 vUV; out vec4 o; uniform sampler2D uScene, uNoise; uniform float uTime;
uniform vec4 uW[2]; uniform vec3 uWShallow[2]; uniform vec3 uWDeep[2]; uniform vec4 uRip[8]; // x, y, age, amp
` + SDF + WORLD + `
void main(){
  vec2 p = worldPos(vUV); vec3 c = texture(uScene, vUV).rgb;
  for(int i=0;i<2;i++){
    vec4 w = uW[i];
    if(w.z <= 0.) continue;
    float ex = smoothstep(w.x-6., w.x+20., p.x)*smoothstep(w.y+6., w.y-20., p.x);
    if(ex <= 0.) continue;
    float wave = sin(p.x*0.043 + uTime*1.3)*1.5 + sin(p.x*0.097 - uTime*1.9)*0.8 + sin(p.x*0.021 + uTime*0.7)*1.2;
    for(int k=0;k<8;k++){ vec4 r = uRip[k]; if(r.w > 0.){ float dx = abs(p.x-r.x); float ph = dx*0.16 - r.z*9.0; wave += r.w*sin(ph)*exp(-dx/(30.+r.z*90.))*exp(-r.z*1.6)*step(abs(r.y-w.z), 60.); } }
    float surf = w.z + wave; float depth = p.y - surf;
    if(depth > 0. && p.y < w.w){
      float dn = clamp(depth/26., 0., 1.);
      vec2 n = texture(uNoise, p*vec2(0.004,0.011) + vec2(uTime*0.02, uTime*0.035)).rg - 0.5;
      vec2 off = (vec2(sin(p.y*0.085 + uTime*1.7)*2.6, 0.) + n*9.0) * dn;
      vec2 uvPer = vec2(1./uCam.z, -1./uCam.w);
      vec3 under = texture(uScene, vUV + off*uvPer).rgb;
      vec2 rp = vec2(p.x + n.x*16.0*dn + sin(p.y*0.2+uTime*2.)*1.5, surf - depth*0.92);
      vec2 ruv = vec2((rp.x-uCam.x)/uCam.z+0.5, 0.5-(rp.y-uCam.y)/uCam.w);
      vec3 refl = texture(uScene, clamp(ruv, 0.001, 0.999)).rgb * step(0., ruv.y) * step(ruv.y, 1.);
      float inside = smoothstep(0., 3., sdf(p));
      vec3 tint = mix(uWShallow[i], uWDeep[i], smoothstep(0., 150., depth));
      vec3 body = under*mix(vec3(1.), tint*2.2, 0.65) + tint*0.33*smoothstep(0., 80., depth);
      float fres = mix(0.62, 0.16, smoothstep(0., 130., depth)) * (1.-inside*0.75);
      vec3 wc = mix(body, refl*mix(vec3(1.), tint*3.0, 0.35), fres);
      float line = smoothstep(2.6, 0.3, depth);
      float glint = pow(texture(uNoise, vec2(p.x*0.006 - uTime*0.03, uTime*0.05)).b, 3.0);
      wc += (uWShallow[i]*2.4 + 0.25) * line * (0.28 + 0.9*glint) * (1.-inside);
      c = mix(c, wc, ex);
    }
  }
  o = vec4(c, 1.);
}`;

// ---- waterfall strips (batch geometry; uv.x across, uv.y along in world px) ----
export const FS_FALL = H + `
in vec2 vUV; in vec4 vColor; in vec2 vParams; out vec4 o; uniform sampler2D uTex; uniform float uTime;
void main(){
  float x = vUV.x; float y = vUV.y;
  float edge = smoothstep(0.0, 0.22, x)*smoothstep(1.0, 0.78, x);
  float sp = vParams.x;
  float s1 = texture(uTex, vec2(x*0.31 + 0.13, y*0.0011 - uTime*0.55*sp)).r;
  float s2 = texture(uTex, vec2(x*0.83 + 0.5, y*0.0023 - uTime*0.92*sp)).g;
  float s3 = texture(uTex, vec2(x*1.9, y*0.0061 - uTime*1.5*sp)).b;
  float body = 0.42 + 0.38*s1 + 0.28*s2;
  float streak = smoothstep(0.55, 0.9, s2*0.6+s3*0.55);
  float al = edge * (body*0.75 + streak*0.5);
  vec3 col = vColor.rgb * (0.55 + 0.6*s1 + streak*0.9);
  al *= vColor.a;
  o = vec4(col*al, al*(1.-vParams.y));
}`;

// ---- post ----
export const FS_BRIGHT = H + `
in vec2 vUV; out vec4 o; uniform sampler2D uTex; uniform vec2 uTexel; uniform float uThresh;
void main(){
  vec3 c = texture(uTex, vUV+uTexel*vec2(-1.,-1.)).rgb + texture(uTex, vUV+uTexel*vec2(1.,-1.)).rgb
         + texture(uTex, vUV+uTexel*vec2(-1.,1.)).rgb + texture(uTex, vUV+uTexel*vec2(1.,1.)).rgb; c *= 0.25;
  float l = max(c.r, max(c.g, c.b));
  float k = max(l-uThresh, 0.); k = k*k/(k+0.35);
  o = vec4(c * k/max(l, 1e-3), 1.);
}`;
export const FS_DOWN = H + `
in vec2 vUV; out vec4 o; uniform sampler2D uTex; uniform vec2 uTexel;
void main(){
  vec3 c = texture(uTex, vUV).rgb*4.0;
  c += texture(uTex, vUV+uTexel*vec2(-1.,-1.)).rgb + texture(uTex, vUV+uTexel*vec2(1.,-1.)).rgb
     + texture(uTex, vUV+uTexel*vec2(-1.,1.)).rgb + texture(uTex, vUV+uTexel*vec2(1.,1.)).rgb;
  o = vec4(c/8.0, 1.);
}`;
export const FS_UP = H + `
in vec2 vUV; out vec4 o; uniform sampler2D uTex; uniform vec2 uTexel; uniform float uGain;
void main(){
  vec3 c = texture(uTex, vUV+uTexel*vec2(-1.,0.)).rgb + texture(uTex, vUV+uTexel*vec2(1.,0.)).rgb
         + texture(uTex, vUV+uTexel*vec2(0.,-1.)).rgb + texture(uTex, vUV+uTexel*vec2(0.,1.)).rgb;
  c += (texture(uTex, vUV+uTexel*vec2(-1.,-1.)).rgb + texture(uTex, vUV+uTexel*vec2(1.,-1.)).rgb
      + texture(uTex, vUV+uTexel*vec2(-1.,1.)).rgb + texture(uTex, vUV+uTexel*vec2(1.,1.)).rgb)*0.5;
  o = vec4(c/6.0*uGain, 1.);
}`;
export const FS_FINAL = H + `
in vec2 vUV; out vec4 o; uniform sampler2D uScene, uBloom, uNoise;
uniform float uBloomAmt, uTime, uSat, uContrast, uVig, uFade, uGrain, uFlash; uniform vec3 uShadowTint, uHighTint, uGain, uFadeCol; uniform vec2 uRes;
vec3 soft(vec3 c){ vec3 k = max(c-0.72, 0.); return min(c, vec3(0.72)) + 0.28*(1.-exp(-k/0.28*1.15)); }
void main(){
  vec2 uv = vUV; vec2 cc = uv-0.5;
  float r2 = dot(cc,cc);
  vec2 ca = cc*r2*0.006;
  vec3 c = vec3(texture(uScene, uv+ca).r, texture(uScene, uv).g, texture(uScene, uv-ca).b);
  vec3 b = texture(uBloom, uv).rgb;
  c += b*uBloomAmt;
  c *= uGain;
  float l = dot(c, vec3(0.299,0.587,0.114));
  c = mix(vec3(l), c, uSat);
  c = (c-0.36)*uContrast + 0.36;
  c = max(c, 0.);
  l = dot(c, vec3(0.299,0.587,0.114));
  c += uShadowTint*(1.-smoothstep(0.0,0.45,l)) + uHighTint*smoothstep(0.35,1.0,l);
  c = soft(max(c,0.));
  float v = smoothstep(0.18, 0.85, r2*1.9);
  c *= 1.0 - v*uVig;
  float g = texture(uNoise, uv*uRes/256.0 + vec2(fract(uTime*7.13), fract(uTime*3.71))).b - 0.5;
  c += g*uGrain;
  c = mix(c, uFadeCol, uFade);
  c += uFlash;
  o = vec4(c, 1.);
}`;
