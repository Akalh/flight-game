// gl.js — a small raw-WebGL renderer (no library, no assets): one lit,
// fogged, vertex-coloured mesh shader, a gradient sky with sun, billboard
// cloud sprites and a point-particle pass. Plus the matrix maths and a
// mesh builder (boxes, cylinders, cones, tori…) every model is built from.

const MESH_VS = `
attribute vec3 aPos; attribute vec3 aNor; attribute vec3 aCol;
uniform mat4 uMVP; uniform mat4 uModel; uniform vec3 uSunDir; uniform vec3 uCamPos; uniform vec3 uSunCol;
varying vec3 vCol; varying float vDist; varying vec3 vWorld; varying vec3 vNor; varying vec3 vView;
void main(){
  vec4 world = uModel * vec4(aPos,1.0);
  vWorld = world.xyz;
  vec3 n = normalize(mat3(uModel) * aNor);
  vNor = n;
  vView = normalize(uCamPos - world.xyz);
  float diff = max(dot(n,uSunDir),0.0);
  float wrap = pow(clamp((dot(n,uSunDir)+0.55)/1.55,0.0,1.0),1.6); // wrapped diffuse: soft terminator
  vec3 hemi = mix(vec3(0.42,0.36,0.28), vec3(0.55,0.68,0.92), 0.5+0.5*n.y); // ground bounce -> sky ambient
  vec3 sunCol = uSunCol;
  vec3 lit = aCol * (hemi*0.38 + sunCol*(diff*1.05 + wrap*0.22));
  // Specular sheen + fresnel rim so surfaces read as lit, not flat.
  vec3 hv = normalize(uSunDir + vView);
  float spec = pow(max(dot(n,hv),0.0), 42.0) * 0.16;
  float fres = pow(1.0 - max(dot(n,vView),0.0), 3.0) * 0.10;
  lit += (spec + fres) * vec3(1.0,0.88,0.70);
  vCol = lit;
  vec4 clip = uMVP * vec4(aPos,1.0);
  vDist = clip.w;
  gl_Position = clip;
}`;
const MESH_FS = `
precision highp float;
varying vec3 vCol; varying float vDist; varying vec3 vWorld; varying vec3 vNor; varying vec3 vView;
uniform vec3 uFogColor; uniform float uFogDensity; uniform float uAlpha; uniform float uEmissive;
uniform vec3 uSunDir;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }
float hash21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x), mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x), f.y); }
void main(){
  vec3 col = vCol*(1.0+uEmissive);
  float detail = vnoise(vWorld.xz*0.03);
  col *= mix(1.0, 0.84 + detail*0.34, clamp(vNor.y,0.0,1.0) * clamp(1.0 - vDist/2600.0, 0.0, 1.0));
  // Height fog: denser in the valley, thinner on the peaks, warm toward the sun.
  float heightFactor = clamp(1.12 - vWorld.y/1800.0, 0.55, 1.12);
  float f = 1.0 - exp(-uFogDensity*uFogDensity*vDist*vDist*heightFactor);
  vec3 viewDir = -vView;
  float sunScatter = pow(max(dot(viewDir,uSunDir),0.0),6.0);
  vec3 fogCol = mix(uFogColor, vec3(1.0,0.72,0.45), sunScatter*0.55);
  col = mix(col, fogCol, clamp(f,0.0,1.0));
  // Filmic grade: ACES tonemap, gentle saturation lift, warm highlights.
  col = aces(col*1.28);
  float lum = dot(col, vec3(0.299,0.587,0.114));
  col = mix(vec3(lum), col, 1.26);
  col = pow(col, vec3(0.96,1.0,1.05));
  gl_FragColor = vec4(col, uAlpha);
}`;
const SKY_VS = `
attribute vec2 aXY; varying vec2 vXY;
void main(){ vXY=aXY; gl_Position=vec4(aXY,0.9999,1.0); }`;
const SKY_FS = `
precision mediump float;
varying vec2 vXY;
uniform vec3 uRight; uniform vec3 uUp; uniform vec3 uFwd; uniform vec3 uSunDir;
uniform vec3 uZen; uniform vec3 uMid; uniform vec3 uLow; uniform vec3 uHor;
uniform float uTanFov; uniform float uAspect; uniform float uTime;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
void main(){
  vec3 dir = normalize(uFwd + uRight*(vXY.x*uTanFov*uAspect) + uUp*(vXY.y*uTanFov));
  float h = clamp(dir.y,-0.12,1.0);
  vec3 zen = uZen;
  vec3 mid = uMid;
  vec3 low = uLow;
  vec3 hor = uHor;
  vec3 col = mix(hor, low, smoothstep(0.0,0.07,h));
  col = mix(col, mid, smoothstep(0.05,0.28,h));
  col = mix(col, zen, smoothstep(0.22,0.72,h));
  float sunAmt = max(dot(dir,uSunDir),0.0);
  col += vec3(1.0,0.55,0.22)*pow(sunAmt,6.0)*0.18;            // broad warm glow
  col += vec3(1.0,0.66,0.32)*pow(sunAmt,42.0)*0.38;           // inner halo
  col += vec3(1.0,0.88,0.66)*smoothstep(0.99990,0.99997,sunAmt)*1.5; // sun disc
  // High cirrus streaks, lit warm near the sun.
  vec2 cuv = dir.xz/(abs(dir.y)+0.18);
  float cir = noise(cuv*vec2(1.4,4.2)+vec2(uTime*0.004,0.0));
  cir = smoothstep(0.58,0.92,cir) * smoothstep(0.03,0.22,dir.y) * (1.0-smoothstep(0.45,0.85,dir.y));
  col = mix(col, mix(vec3(0.96,0.97,1.0), vec3(1.05,0.78,0.55), pow(sunAmt,3.0)), cir*0.35);
  col = mix(vec3(0.94,0.76,0.58), col, smoothstep(-0.12,0.015,dir.y)); // haze below horizon
  gl_FragColor = vec4(col,1.0);
}`;
const SPRITE_VS = `
attribute vec3 aPos; attribute vec2 aCorner; attribute vec2 aSizeAlpha;
uniform mat4 uVP; uniform vec3 uRight; uniform vec3 uUp;
varying vec2 vUv; varying float vAlpha; varying float vDist;
void main(){
  vec3 world = aPos + uRight*(aCorner.x*aSizeAlpha.x) + uUp*(aCorner.y*aSizeAlpha.x*0.52);
  vec4 clip = uVP*vec4(world,1.0);
  vUv = aCorner*0.5+0.5; vAlpha=aSizeAlpha.y; vDist=clip.w;
  gl_Position=clip;
}`;
const SPRITE_FS = `
precision mediump float;
varying vec2 vUv; varying float vAlpha; varying float vDist;
uniform sampler2D uTex; uniform vec3 uFogColor; uniform float uFogDensity;
void main(){
  vec4 tex = texture2D(uTex,vUv);
  float f = 1.0-exp(-uFogDensity*uFogDensity*vDist*vDist);
  vec3 col = mix(tex.rgb, uFogColor, clamp(f,0.0,1.0));
  gl_FragColor = vec4(col, tex.a*vAlpha*(1.0-f*0.7));
}`;
const POINT_VS = `
attribute vec3 aPos; attribute vec4 aColSize;
uniform mat4 uVP; varying vec4 vCol;
void main(){
  vec4 clip=uVP*vec4(aPos,1.0);
  gl_PointSize = clamp(aColSize.w*150.0/max(clip.w,1.0),1.0,24.0);
  vCol=aColSize; gl_Position=clip;
}`;
const POINT_FS = `
precision mediump float; varying vec4 vCol;
void main(){
  vec2 d=gl_PointCoord-0.5; float a=smoothstep(0.5,0.08,length(d));
  gl_FragColor=vec4(vCol.rgb,a*0.85);
}`;

function program(gl, vs, fs) {
  const compile = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  const uniforms = {}, attribs = {};
  const nu = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < nu; i++) { const info = gl.getActiveUniform(p, i); uniforms[info.name] = gl.getUniformLocation(p, info.name); }
  const na = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES);
  for (let i = 0; i < na; i++) { const info = gl.getActiveAttrib(p, i); attribs[info.name] = gl.getAttribLocation(p, info.name); }
  return { p, uniforms, attribs };
}

// ---- matrices (column-major, like WebGL expects) ----
export const identity = () => [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
export function multiply(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
export function perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2), nf = 1 / (near - far);
  return [f / aspect,0,0,0, 0,f,0,0, 0,0,(far + near) * nf,-1, 0,0,2 * far * near * nf,0];
}
export const translate = (x, y, z) => [1,0,0,0, 0,1,0,0, 0,0,1,0, x,y,z,1];
export const scaleM = (x, y, z) => [x,0,0,0, 0,y,0,0, 0,0,z,0, 0,0,0,1];
export function rotX(a) { const c = Math.cos(a), s = Math.sin(a); return [1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1]; }
export function rotY(a) { const c = Math.cos(a), s = Math.sin(a); return [c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1]; }
export function rotZ(a) { const c = Math.cos(a), s = Math.sin(a); return [c,s,0,0, -s,c,0,0, 0,0,1,0, 0,0,0,1]; }
/** Compose T * Ry * Rx * Rz * S — yaw, then pitch, then roll (aircraft order). */
export function compose(pos, yaw, pitch, roll, s = 1) {
  let m = translate(pos[0], pos[1], pos[2]);
  m = multiply(m, rotY(yaw)); m = multiply(m, rotX(pitch)); m = multiply(m, rotZ(roll));
  if (s !== 1) m = multiply(m, scaleM(s, s, s));
  return m;
}
/** View matrix from camera position and orthonormal right/up/forward axes. */
export function viewMatrix(pos, right, up, fwd) {
  return [
    right[0], up[0], -fwd[0], 0,
    right[1], up[1], -fwd[1], 0,
    right[2], up[2], -fwd[2], 0,
    -(right[0] * pos[0] + right[1] * pos[1] + right[2] * pos[2]),
    -(up[0] * pos[0] + up[1] * pos[1] + up[2] * pos[2]),
    fwd[0] * pos[0] + fwd[1] * pos[1] + fwd[2] * pos[2], 1,
  ];
}
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Aircraft basis vectors for heading/pitch/roll (heading 0 = north = -z). */
export function aircraftBasis(heading, pitch, roll) {
  const ch = Math.cos(heading), sh = Math.sin(heading);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const fwd = [sh * cp, sp, -ch * cp];
  const right0 = [ch, 0, sh];
  const up0 = cross(right0, fwd);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  // Roll > 0 banks right: the right wing drops, so right rotates toward -up.
  const right = [right0[0] * cr - up0[0] * sr, right0[1] * cr - up0[1] * sr, right0[2] * cr - up0[2] * sr];
  const up = cross(right, fwd);
  return { fwd, right, up };
}

// ---- mesh builder: accumulate triangles with flat normals + vertex colour ----
export class MeshBuilder {
  constructor() { this.pos = []; this.nor = []; this.col = []; }
  tri(a, b, c, color, normal) {
    let n = normal;
    if (!n) {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      n = norm(cross(u, v));
    }
    for (const p of [a, b, c]) { this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.col.push(color[0], color[1], color[2]); }
  }
  quad(a, b, c, d, color, normal) { this.tri(a, b, c, color, normal); this.tri(a, c, d, color, normal); }
  /** Axis-aligned box centred at (x,y,z). colors: single colour or {top,side}. */
  box(x, y, z, w, h, d, color) {
    const x0 = x - w / 2, x1 = x + w / 2, y0 = y - h / 2, y1 = y + h / 2, z0 = z - d / 2, z1 = z + d / 2;
    const top = color.top || color, side = color.side || color;
    this.quad([x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0], top);
    this.quad([x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1], side);
    this.quad([x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1], side);
    this.quad([x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0], side);
    this.quad([x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1], side);
    this.quad([x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0], side);
  }
  /** Tapered tube along +z from z0..z1 (fuselages, towers along y via rotate). */
  tubeZ(cx, cy, z0, z1, r0, r1, color, seg = 10, squashY = 1) {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      const p = (a, r, z) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r * squashY, z];
      const mid = (a0 + a1) / 2;
      const n = norm([Math.cos(mid), Math.sin(mid) / squashY, (r0 - r1) / Math.max(0.001, z1 - z0)]);
      this.quad(p(a0, r0, z0), p(a1, r0, z0), p(a1, r1, z1), p(a0, r1, z1), color, n);
    }
  }
  cone(x, y, z, r, h, color, seg = 8) {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      this.tri([x + Math.cos(a0) * r, y, z + Math.sin(a0) * r],
               [x + Math.cos(a1) * r, y, z + Math.sin(a1) * r], [x, y + h, z], color);
    }
  }
  /** Flat-shaded sphere (canopy, tree crowns, balloons). */
  sphere(cx, cy, cz, rx, ry, rz, color, seg = 10, rings = 6) {
    const pt = (i, j) => {
      const th = (i / seg) * Math.PI * 2, ph = (j / rings) * Math.PI;
      return [cx + rx * Math.sin(ph) * Math.cos(th), cy + ry * Math.cos(ph), cz + rz * Math.sin(ph) * Math.sin(th)];
    };
    for (let i = 0; i < seg; i++) for (let j = 0; j < rings; j++) {
      const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1);
      const n = norm([(a[0] - cx) / rx, (a[1] - cy) / ry, (a[2] - cz) / rz]);
      if (j > 0) this.tri(a, b, c, color, n);
      if (j < rings - 1) this.tri(a, c, d, color, n);
    }
  }
  /** Torus in the XY plane (facing ±z): the target rings. */
  torus(cx, cy, cz, R, r, color, seg = 40, tube = 10) {
    const pt = (i, j) => {
      const a = (i / seg) * Math.PI * 2, b = (j / tube) * Math.PI * 2;
      const ringR = R + r * Math.cos(b);
      return [cx + ringR * Math.cos(a), cy + ringR * Math.sin(a), cz + r * Math.sin(b)];
    };
    for (let i = 0; i < seg; i++) for (let j = 0; j < tube; j++) {
      const a = (i / seg) * Math.PI * 2;
      const n = norm([Math.cos(a), Math.sin(a), 0.35]);
      this.quad(pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1), color, n);
    }
  }
  build(gl) {
    const make = (arr) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
      return buf;
    };
    return { pos: make(this.pos), nor: make(this.nor), col: make(this.col), count: this.pos.length / 3 };
  }
}

export class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL unavailable');
    this.gl = gl; this.canvas = canvas;
    this.meshProg = program(gl, MESH_VS, MESH_FS);
    this.skyProg = program(gl, SKY_VS, SKY_FS);
    this.spriteProg = program(gl, SPRITE_VS, SPRITE_FS);
    this.pointProg = program(gl, POINT_VS, POINT_FS);
    // Default sky: golden hour, sun low to the north-west, ahead on the tour.
    this.sunDir = norm([-0.58, 0.34, -0.74]);
    this.sunCol = [1.25, 0.92, 0.62];
    this.fogColor = [0.70, 0.79, 0.91];
    this.fogDensity = 0.000044;
    this.skyPalette = { zen: [0.10, 0.30, 0.66], mid: [0.36, 0.60, 0.90], low: [0.78, 0.82, 0.92], hor: [1.02, 0.74, 0.46] };
    // Fullscreen triangle for the sky.
    this.skyBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.cloudTex = this.makeCloudTexture();
    gl.enable(gl.DEPTH_TEST);
  }
  /** Switch sun, fog and sky palette to one of config.js SKIES. */
  setSky(sky) {
    this.sunDir = norm(sky.sunDir.slice());
    this.sunCol = sky.sunCol;
    this.fogColor = sky.fogColor;
    this.fogDensity = sky.fogDensity;
    this.skyPalette = { zen: sky.zen, mid: sky.mid, low: sky.low, hor: sky.hor };
  }
  makeCloudTexture() {
    const gl = this.gl;
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const ctx = c.getContext('2d');
    const rnd = (() => { let s = 987654321; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
    // Shadowed base first, then bright tops offset up-left toward the sun.
    for (let layer = 0; layer < 3; layer++) {
      const puffs = 34 - layer * 6;
      for (let i = 0; i < puffs; i++) {
        const spread = 1 - layer * 0.22;
        const x = 128 + (rnd() - 0.5) * 190 * spread - layer * 14;
        const y = 150 - layer * 30 + (rnd() - 0.5) * 52 * spread;
        const r = (26 + rnd() * 44) * (1 - layer * 0.16);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        if (layer === 0) { g.addColorStop(0, 'rgba(148,158,182,0.30)'); g.addColorStop(1, 'rgba(148,158,182,0)'); }
        else if (layer === 1) { g.addColorStop(0, 'rgba(232,236,248,0.34)'); g.addColorStop(1, 'rgba(255,255,255,0)'); }
        else { g.addColorStop(0, 'rgba(255,252,246,0.42)'); g.addColorStop(1, 'rgba(255,255,255,0)'); }
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      }
    }
    // Warm underlighting from the low sun.
    const warm = ctx.createLinearGradient(0, 90, 0, 256);
    warm.addColorStop(0, 'rgba(255,190,130,0)'); warm.addColorStop(1, 'rgba(255,158,92,0.30)');
    ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = warm; ctx.fillRect(0, 0, 256, 256);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(this.canvas.clientWidth * dpr), h = Math.floor(this.canvas.clientHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.gl.viewport(0, 0, w, h);
    return { w, h, aspect: w / Math.max(1, h) };
  }
  beginFrame(cam, fovY) {
    const gl = this.gl;
    const { aspect } = this.resize();
    this.aspect = aspect; this.fovY = fovY;
    this.proj = perspective(fovY, aspect, 0.5, 26000);
    this.view = viewMatrix(cam.pos, cam.right, cam.up, cam.fwd);
    this.vp = multiply(this.proj, this.view);
    this.cam = cam;
    gl.clearColor(this.fogColor[0], this.fogColor[1], this.fogColor[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // Sky first, depth-write off.
    const sp = this.skyProg;
    gl.useProgram(sp.p); gl.depthMask(false); gl.disable(gl.DEPTH_TEST);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuf);
    gl.enableVertexAttribArray(sp.attribs.aXY);
    gl.vertexAttribPointer(sp.attribs.aXY, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(sp.uniforms.uRight, cam.right);
    gl.uniform3fv(sp.uniforms.uUp, cam.up);
    gl.uniform3fv(sp.uniforms.uFwd, cam.fwd);
    gl.uniform3fv(sp.uniforms.uSunDir, this.sunDir);
    gl.uniform3fv(sp.uniforms.uZen, this.skyPalette.zen);
    gl.uniform3fv(sp.uniforms.uMid, this.skyPalette.mid);
    gl.uniform3fv(sp.uniforms.uLow, this.skyPalette.low);
    gl.uniform3fv(sp.uniforms.uHor, this.skyPalette.hor);
    gl.uniform1f(sp.uniforms.uTanFov, Math.tan(fovY / 2));
    gl.uniform1f(sp.uniforms.uAspect, aspect);
    gl.uniform1f(sp.uniforms.uTime, performance.now() / 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(sp.attribs.aXY);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
  }
  drawMesh(mesh, model = identity(), { alpha = 1, emissive = 0, depthWrite = true } = {}) {
    const gl = this.gl, pr = this.meshProg;
    gl.useProgram(pr.p);
    if (alpha < 1) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); }
    gl.depthMask(depthWrite);
    const bind = (buf, name) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(pr.attribs[name]);
      gl.vertexAttribPointer(pr.attribs[name], 3, gl.FLOAT, false, 0, 0);
    };
    bind(mesh.pos, 'aPos'); bind(mesh.nor, 'aNor'); bind(mesh.col, 'aCol');
    gl.uniformMatrix4fv(pr.uniforms.uMVP, false, multiply(this.vp, model));
    gl.uniformMatrix4fv(pr.uniforms.uModel, false, model);
    gl.uniform3fv(pr.uniforms.uSunDir, this.sunDir);
    gl.uniform3fv(pr.uniforms.uSunCol, this.sunCol);
    gl.uniform3fv(pr.uniforms.uCamPos, this.cam.pos);
    gl.uniform3fv(pr.uniforms.uFogColor, this.fogColor);
    gl.uniform1f(pr.uniforms.uFogDensity, this.fogDensity);
    gl.uniform1f(pr.uniforms.uAlpha, alpha);
    gl.uniform1f(pr.uniforms.uEmissive, emissive);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    for (const name of ['aPos', 'aNor', 'aCol']) gl.disableVertexAttribArray(pr.attribs[name]);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }
  /** Billboard sprites; buffer holds [x,y,z, cornerX,cornerY, size,alpha] × 6 verts each. */
  drawSprites(buffer, count) {
    const gl = this.gl, pr = this.spriteProg;
    gl.useProgram(pr.p);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const stride = 7 * 4;
    const attr = (name, size, off) => {
      gl.enableVertexAttribArray(pr.attribs[name]);
      gl.vertexAttribPointer(pr.attribs[name], size, gl.FLOAT, false, stride, off);
    };
    attr('aPos', 3, 0); attr('aCorner', 2, 12); attr('aSizeAlpha', 2, 20);
    gl.uniformMatrix4fv(pr.uniforms.uVP, false, this.vp);
    gl.uniform3fv(pr.uniforms.uRight, this.cam.right);
    gl.uniform3fv(pr.uniforms.uUp, this.cam.up);
    gl.uniform3fv(pr.uniforms.uFogColor, this.fogColor);
    gl.uniform1f(pr.uniforms.uFogDensity, this.fogDensity);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.cloudTex);
    gl.uniform1i(pr.uniforms.uTex, 0);
    gl.drawArrays(gl.TRIANGLES, 0, count);
    for (const name of ['aPos', 'aCorner', 'aSizeAlpha']) gl.disableVertexAttribArray(pr.attribs[name]);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }
  drawPoints(data) { // Float32Array of [x,y,z, r,g,b,size]
    if (!data.length) return;
    const gl = this.gl, pr = this.pointProg;
    gl.useProgram(pr.p);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    if (!this.pointBuf) this.pointBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pointBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(pr.attribs.aPos);
    gl.vertexAttribPointer(pr.attribs.aPos, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(pr.attribs.aColSize);
    gl.vertexAttribPointer(pr.attribs.aColSize, 4, gl.FLOAT, false, 28, 12);
    gl.uniformMatrix4fv(pr.uniforms.uVP, false, this.vp);
    gl.drawArrays(gl.POINTS, 0, data.length / 7);
    gl.disableVertexAttribArray(pr.attribs.aPos);
    gl.disableVertexAttribArray(pr.attribs.aColSize);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }
  /** Project a world point to CSS pixels; null when behind the camera. */
  project(p, cssW, cssH) {
    const m = this.vp;
    const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
    const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    if (w <= 0.1) return null;
    return { x: (x / w * 0.5 + 0.5) * cssW, y: (0.5 - y / w * 0.5) * cssH, dist: w };
  }
}
