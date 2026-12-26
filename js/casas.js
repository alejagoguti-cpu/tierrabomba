import * as THREE from 'three';
import { G, alturaEn, aEscena } from './geo.js';
import { PBR_GLSL, unifPBR } from './pbr.js';

// ---------- azar determinista ----------
const mix32 = (n) => { n = (n ^ 61) ^ (n >>> 16); n = (n + (n << 3)) | 0; n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; };
const rnd = (seed, k) => mix32((Math.imul(seed + 1, 2654435761) + Math.imul(k + 7, 40503)) | 0);

// colores de pintura de la costa (linear sRGB aproximado) y probabilidades
const PINTURA = [
  [0.86, 0.66, 0.30, 3], [0.90, 0.58, 0.34, 2], [0.42, 0.70, 0.80, 3], [0.55, 0.78, 0.64, 2], [0.88, 0.60, 0.62, 2],
  [0.93, 0.82, 0.40, 3], [0.90, 0.88, 0.80, 6], [0.97, 0.96, 0.92, 5], [0.22, 0.58, 0.66, 2], [0.92, 0.52, 0.24, 2],
  [0.68, 0.56, 0.78, 1], [0.60, 0.76, 0.34, 1], [0.78, 0.30, 0.26, 1], [0.35, 0.50, 0.72, 2],
];
const PESO = PINTURA.reduce((a, p) => a + p[3], 0);
function pintura(seed) { let r = rnd(seed, 1) * PESO; for (const p of PINTURA) { r -= p[3]; if (r <= 0) return p; } return PINTURA[6]; }
const srgb2lin = (c) => Math.pow(c, 2.2);

class Acum {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.inf = []; this.uvr = []; this.roofUV = null; }
  v(p, n, uv, c, i) { this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.uv.push(uv[0], uv[1]); this.col.push(c[0], c[1], c[2]); this.inf.push(i[0], i[1], i[2], i[3]);
    if (this.roofUV && i[3] >= 10 && i[3] < 12.5) { const r = this.roofUV(p[0], p[2]); this.uvr.push(r[0], r[1]); } else this.uvr.push(0, 0); }
  tri(a, b, c, n, uva, uvb, uvc, col, inf) { this.v(a, n, uva, col, inf); this.v(b, n, uvb, col, inf); this.v(c, n, uvc, col, inf); }
  quad(a, b, c, d, n, ua, ub, uc, ud, col, inf) { this.tri(a, b, c, n, ua, ub, uc, col, inf); this.tri(a, c, d, n, ua, uc, ud, col, inf); }
  geom() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uvm', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aInfo', new THREE.Float32BufferAttribute(this.inf, 4));
    g.setAttribute('uvr', new THREE.Float32BufferAttribute(this.uvr, 2));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

// casas a las que se puede entrar: Bocachica (lon, lat, radio en m)
const ZONA = [-75.5818, 10.3198, 800];

// tipos de superficie (aInfo.w)
const K = { MURO: 0, JAMBA: 1, VENTANA: 2, MARCO: 3, PUERTA: 4, ZINC: 10, TEJA: 11, LOSA: 12, CUMBRERA: 13, PLASTICO: 14 };

export function materialCasas(roofTex) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.0, side: THREE.DoubleSide });
  mat.customProgramCacheKey = () => 'casas-tb2';
  mat.onBeforeCompile = (sh) => {
    unifPBR(sh); sh.uniforms.tRoof = { value: roofTex };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aInfo; attribute vec2 uvm; attribute vec2 uvr; varying vec4 vInfo; varying vec2 vUvM; varying vec3 vWp; varying vec2 vUvr;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo = aInfo; vUvM = uvm; vUvr = uvr; vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vInfo; varying vec2 vUvM; varying vec3 vWp; varying vec2 vUvr; uniform sampler2D tRoof;
${PBR_GLSL}
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ return .5 * vn(p) + .25 * vn(p * 2.03 + 7.1) + .125 * vn(p * 4.1 + 3.3) + .0625 * vn(p * 8.3 + 1.7); }`)
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
      .replace('#include <color_fragment>', `#include <color_fragment>
float kR = 0.9, kM = 0.0; vec3 nPert = vec3(0.0);
{
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 s0 = dFdx(vUvM), s1 = dFdy(vUvM);
  vec3 Ng = normalize(cross(q0, q1));
  vec3 q1p = cross(q1, Ng), q0p = cross(Ng, q0);
  vec3 T = q1p * s0.x + q0p * s1.x; vec3 B = q1p * s0.y + q0p * s1.y;
  float det = max(dot(T, T), dot(B, B)); float sc = det == 0.0 ? 0.0 : inversesqrt(det); T *= sc; B *= sc;
  float fw = fwidth(vUvM.x) + fwidth(vUvM.y);
  float aa = 1.0 - smoothstep(0.05, 0.5, fw);
  float kind = vInfo.w; float seed = vInfo.y; vec2 uv = vUvM;
  vec3 base = diffuseColor.rgb; vec3 col = base;
  vec3 rf = texture2D(tRoof, vUvr).rgb; float hasR = step(0.0001, vUvr.x + vUvr.y);
  if (kind < 0.5) {
    float H = vInfo.z;
    int lyr = seed < 0.20 ? 2 : (seed < 0.62 ? 0 : 1);
    vec2 tp = uv * (lyr == 2 ? 0.62 : 0.5) + vec2(seed * 7.0, seed * 3.0);
    vec3 tc = pC(lyr, tp); vec3 tn = pN(lyr, tp);
    float Ln = lumOf(tc) / uLumA[lyr];
    if (lyr == 2) {
      float row = uv.y / 0.19; float off = mod(floor(row), 2.0) * 0.2;
      vec2 cell = vec2(floor((uv.x + off) / 0.39), floor(row));
      float ly = fract(row), lx = fract((uv.x + off) / 0.39);
      float mort = 1.0 - smoothstep(0.0, 0.05, min(min(ly, 1.0 - ly) * 0.19, min(lx, 1.0 - lx) * 0.39) - 0.006);
      float tono = 0.80 + 0.36 * h21(cell + seed * 19.0);
      col = clamp(tc * (0.36 / uLumA[2]), 0.0, 1.0) * tono;
      col = mix(col, vec3(0.50, 0.49, 0.45) * (0.8 + 0.4 * fbm(uv * 11.0)), mort * (0.35 + 0.65 * aa));
      nPert += B * ((ly - 0.5) * 0.0) + T * 0.0;
    }
    else col = base * clamp(pow(Ln, 0.9), 0.30, 1.9);
    col = mix(base * (lyr == 2 ? 0.55 : 1.0), col, 0.35 + 0.65 * aa);
    vec2 nm = (tn.xy * 2.0 - 1.0);
    nPert += (T * nm.x + B * nm.y) * (lyr == 2 ? 0.95 : 0.7) * aa;
    kR = clamp(tn.z * 1.15, 0.5, 1.0);
    float damp = smoothstep(1.05, 0.0, uv.y) * (0.45 + 0.55 * fbm(vec2(uv.x * 1.8, uv.y * 5.0 + seed * 7.0)));
    col = mix(col, vec3(0.20, 0.17, 0.12), clamp(damp * 0.70, 0.0, 0.8));
    col = mix(col, vec3(0.13, 0.19, 0.08), smoothstep(0.62, 0.18, uv.y) * smoothstep(0.55, 0.8, fbm(uv * 3.0 + 2.0)) * 0.55);
    float st = vn(vec2(uv.x * 5.5, uv.y * 0.35 + seed * 3.0)); float top = smoothstep(H - 1.2, H + 0.1, uv.y);
    col *= 1.0 - 0.30 * st * top;
    float plinto = smoothstep(0.42, 0.34, uv.y);
    vec3 ct = pC(5, uv * 0.9); col = mix(col, ct * (0.20 / uLumA[5]), plinto * 0.92);
  } else if (kind < 1.5) {
    float prof = clamp(uv.x, 0.0, 1.0); vec3 tc = pC(0, uv * 1.3); col = base * mix(0.9, 0.38, prof) * clamp(lumOf(tc) / uLumA[0], 0.5, 1.6); kR = 0.95;
  } else if (kind < 2.5) {
    float w = abs(vInfo.x), hh = vInfo.z; float stl = floor(vInfo.y * 4.0); vec2 p = uv; bool calada = vInfo.x < 0.0;
    vec3 inside = vec3(0.012, 0.010, 0.009) + vec3(0.035, 0.03, 0.022) * smoothstep(0.0, hh, p.y) * h21(vec2(seed, 3.0));
    float cort = step(0.55, h21(vec2(seed * 9.0, 5.0)));
    if (cort > 0.5) inside = mix(inside, vec3(0.45, 0.38, 0.30) * (0.4 + 0.5 * h21(vec2(seed, 11.0))) * (0.55 + 0.45 * vn(vec2(p.x * 30.0, p.y * 3.0))), 0.85);
    col = inside; kR = 0.8;
    vec3 metal = mix(vec3(0.04, 0.05, 0.05), mix(vec3(0.85, 0.84, 0.80), vec3(0.10, 0.30, 0.20), step(0.5, h21(vec2(seed, 17.0)))), step(0.35, h21(vec2(seed, 13.0))));
    if (stl == 0.0 || stl == 3.0) {
      float bx = abs(fract(p.x / 0.11) - 0.5) * 0.11; float bar = 1.0 - smoothstep(0.006, 0.011, bx);
      float rail = 1.0 - smoothstep(0.008, 0.016, min(abs(p.y - hh * 0.33), abs(p.y - hh * 0.66)));
      float bord = 1.0 - smoothstep(0.02, 0.034, min(min(p.x, w - p.x), min(p.y, hh - p.y)));
      float m = max(max(bar, rail * 0.9), bord) * aa + (1.0 - aa) * 0.35;
      if (calada && m < 0.45) discard;
      col = mix(col, metal * (0.8 + 0.3 * fbm(p * 30.0)), m); kM = 0.4 * m; kR = mix(0.8, 0.5, m);
    } else if (stl == 1.0) {
      float ly = fract(p.y / 0.052); float lama = smoothstep(0.0, 0.18, ly) * (1.0 - smoothstep(0.78, 1.0, ly));
      vec3 madera = vec3(0.34, 0.19, 0.09) * (0.75 + 0.5 * vn(vec2(p.x * 60.0, floor(p.y / 0.052) * 3.1)));
      col = mix(col * 0.6, madera * (0.6 + 0.5 * ly), lama * aa + (1.0 - aa) * 0.7);
      col = mix(col, vec3(0.30, 0.17, 0.08), 1.0 - smoothstep(0.03, 0.05, min(min(p.x, w - p.x), min(p.y, hh - p.y)))); kR = 0.7;
    } else {
      float mid = 1.0 - smoothstep(0.004, 0.012, abs(p.x - w * 0.5));
      float cp = h21(vec2(seed, 23.0)); vec3 madera = (cp < 0.45 ? vec3(0.36, 0.20, 0.10) : cp < 0.7 ? vec3(0.16, 0.30, 0.20) : cp < 0.88 ? vec3(0.62, 0.58, 0.48) : vec3(0.45, 0.14, 0.10)) * (0.7 + 0.5 * vn(vec2(p.x * 8.0, p.y * 70.0)));
      col = madera * (1.0 - 0.45 * mid) * (0.9 - 0.2 * step(abs(p.y - hh * 0.5), hh * 0.05)); kR = 0.75;
    }
  } else if (kind < 3.5) {
    col = base * (0.85 + 0.2 * fbm(uv * 25.0)); col = mix(col, vec3(0.3, 0.28, 0.24), smoothstep(0.7, 0.9, fbm(uv * 6.0)) * 0.5); kR = 0.8;
  } else if (kind < 4.5) {
    float w = vInfo.x, hh = vInfo.z; float tipo = floor(vInfo.y * 3.0); vec2 p = uv;
    vec3 c1 = mix(vec3(0.33, 0.18, 0.08), vec3(0.15, 0.30, 0.40), step(0.66, h21(vec2(seed, 41.0))));
    if (tipo < 1.0) { float g = vn(vec2(p.x * 9.0, p.y * 90.0)); col = c1 * (0.65 + 0.5 * g); kR = 0.7; }
    else if (tipo < 2.0) {
      vec3 c2 = mix(vec3(0.10, 0.28, 0.20), vec3(0.45, 0.10, 0.08), step(0.5, h21(vec2(seed, 43.0))));
      float rib = 0.5 + 0.5 * sin(p.x * 60.0);
      col = c2 * (0.7 + 0.25 * rib) * (0.8 + 0.3 * fbm(p * 12.0)); col = mix(col, vec3(0.30, 0.17, 0.08), smoothstep(0.7, 0.9, fbm(p * 5.0 + 3.0)) * 0.6); kM = 0.35; kR = 0.55;
    } else {
      float bar = 1.0 - smoothstep(0.006, 0.011, abs(fract(p.x / 0.1) - 0.5) * 0.1);
      col = mix(vec3(0.02), vec3(0.06, 0.08, 0.07) * 1.8, bar); kM = 0.3 * bar; kR = 0.6;
    }
  } else if (kind < 10.5) {
    vec2 tp = vec2(uv.x * 0.95, uv.y * 0.95) + seed * 5.0; vec3 tc = pC(3, tp); vec3 tn = pN(3, tp);
    float Ln = lumOf(tc) / uLumA[3];
    vec3 tint = base * clamp(Ln, 0.45, 1.6);
    col = mix(tc * 0.9, tint, 0.62);
    vec2 nm = tn.xy * 2.0 - 1.0; nPert += (T * nm.x + B * nm.y) * 1.0 * aa;
    float oxi = smoothstep(0.58, 0.8, fbm(vec2(uv.x * 0.7, uv.y * 0.5) + seed * 13.0));
    col = mix(col, vec3(0.40, 0.19, 0.09) * (0.6 + 0.6 * fbm(uv * 5.0)), oxi * 0.5);
    float lap = 1.0 - smoothstep(0.0, 0.035, abs(fract(uv.y / 1.83)) * 1.83); col *= 1.0 - 0.30 * lap * aa;
    kM = mix(0.7, 0.15, oxi); kR = mix(clamp(tn.z, 0.3, 0.7), 0.75, oxi);
    if (hasR > 0.5) { col = rf * 0.95 * clamp(mix(1.0, Ln, 0.18), 0.7, 1.35); kM = 0.10; kR = 0.72; nPert *= 0.35; }
  } else if (kind < 11.5) {
    vec2 tp = uv * 0.85 + seed * 3.0; vec3 tc = pC(4, tp); vec3 tn = pN(4, tp);
    float Ln = lumOf(tc) / uLumA[4];
    col = mix(tc, base * clamp(Ln, 0.4, 1.7), 0.45);
    vec2 nm = tn.xy * 2.0 - 1.0; nPert += (T * nm.x + B * nm.y) * 0.9 * aa;
    col = mix(col, vec3(0.14, 0.20, 0.09), smoothstep(0.62, 0.8, fbm(uv * 2.2 + 7.0)) * 0.55);
    kR = clamp(tn.z * 1.1, 0.55, 1.0);
    if (hasR > 0.5) { col = rf * 0.95 * clamp(mix(1.0, Ln, 0.18), 0.7, 1.35); nPert *= 0.5; }
  } else if (kind < 12.5) {
    vec2 tp = vWp.xz * 0.45 + seed * 11.0; vec3 tc = pC(5, tp); vec3 tn = pN(5, tp);
    float Ln = lumOf(tc) / uLumA[5];
    col = base * clamp(Ln, 0.35, 1.8);
    col = mix(col, vec3(0.11, 0.15, 0.08), smoothstep(0.58, 0.8, fbm(vWp.xz * 0.8 + 3.0)) * 0.45);
    vec2 nm = tn.xy * 2.0 - 1.0; nPert += (T * nm.x + B * nm.y) * 0.4 * aa; kR = clamp(tn.z * 1.1, 0.6, 1.0);
    if (hasR > 0.5) { col = rf * 0.95 * clamp(mix(1.0, Ln, 0.18), 0.7, 1.35); nPert *= 0.5; }
  } else if (kind < 13.5) {
    vec3 tc = pC(5, uv * 2.0); col = base * clamp(lumOf(tc) / uLumA[5], 0.4, 1.6); kM = 0.15; kR = 0.7;
  } else { col = base * (0.85 + 0.2 * fbm(uv * 6.0)); kR = 0.4; }
  diffuseColor.rgb = col;
}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
roughnessFactor = kR; metalnessFactor = kM;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal = normalize(normal + nPert);`);
  };
  return mat;
}

// ---------- construccion ----------
// bloque de concreto orientado (gradas de entrada)
function caja(A, cx, cz, ux, uz, ancho, fondo, y0, y1, col) {
  const vx = -uz, vz = ux, inf = [1, 0.3, 1, K.CUMBRERA];
  const p = (a, b, y) => [cx + ux * a * ancho / 2 + vx * b * fondo / 2, y, cz + uz * a * ancho / 2 + vz * b * fondo / 2];
  A.quad(p(-1, -1, y1), p(1, -1, y1), p(1, 1, y1), p(-1, 1, y1), [0, 1, 0], [0, 0], [ancho, 0], [ancho, fondo], [0, fondo], col, inf);
  for (const [a, b, c, d, n] of [[-1, -1, 1, -1, [-vx, 0, -vz]], [1, -1, 1, 1, [ux, 0, uz]], [1, 1, -1, 1, [vx, 0, vz]], [-1, 1, -1, -1, [-ux, 0, -uz]]])
    A.quad(p(a, b, y0), p(c, d, y0), p(c, d, y1), p(a, b, y1), n, [0, 0], [ancho, 0], [ancho, y1 - y0], [0, y1 - y0], col, inf);
}

function orientada(pts) {            // rectangulo de menor area que encierra la huella
  let mejor = null;
  for (let a = 0; a < 90; a += 2) {
    const t = (a * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const [x, z] of pts) { const u = x * c + z * s, v = -x * s + z * c; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
    const ar = (u1 - u0) * (v1 - v0);
    if (!mejor || ar < mejor.ar) mejor = { ar, t, c, s, u0, u1, v0, v1 };
  }
  const { t, c, s, u0, u1, v0, v1 } = mejor;
  let hu = (u1 - u0) / 2, hv = (v1 - v0) / 2; const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  let ex = [c, s], ez = [-s, c];                  // ejes u (cumbrera) y v
  if (hv > hu) { [hu, hv] = [hv, hu]; ex = [-s, c]; ez = [-c, -s]; }
  return { cx: cu * c - cv * s, cz: cu * s + cv * c, hu, hv, ex, ez, ar: mejor.ar };
}

function area(pts) { let a = 0; for (let i = 0; i < pts.length; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length]; a += x0 * z1 - x1 * z0; } return a / 2; }
function dentro(pts, x, z) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, zi] = pts[i], [xj, zj] = pts[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; }

export class Casas {
  constructor(escena, datos, vias) {
    this.escena = escena; this.lista = [];
    this.roofTex = new THREE.TextureLoader().load('g/techos.webp'); this.roofTex.colorSpace = THREE.SRGBColorSpace; this.roofTex.flipY = false; this.roofTex.anisotropy = 8; this.roofTex.generateMipmaps = true; this.roofTex.minFilter = THREE.LinearMipmapLinearFilter;
    this.material = materialCasas(this.roofTex);
    const m = G.meta, S = m.pieza * m.mpp;
    // normalizar huellas
    for (let i = 0; i < datos.length; i++) {
      const d = datos[i], pts = [];
      for (let k = 0; k < d.p.length; k += 2) pts.push([d.p[k] / 10, d.p[k + 1] / 10]);
      if (area(pts) < 0) pts.reverse();
      if (Math.abs(area(pts)) < 6) continue;
      this.lista.push({ i, pts, col: d.c, sd: d.s, ar: Math.abs(area(pts)), at: d.at || null, int: null });
    }
    // indice espacial de huellas y de vias
    this.celda = 40; this.idx = new Map(); this.vp = new Map();
    const key = (x, z) => Math.floor(x / this.celda) + ',' + Math.floor(z / this.celda);
    this.key = key;
    for (const c of this.lista) {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const [x, z] of c.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      c.bb = [x0, x1, z0, z1];
      for (let x = Math.floor(x0 / this.celda); x <= Math.floor(x1 / this.celda); x++) for (let z = Math.floor(z0 / this.celda); z <= Math.floor(z1 / this.celda); z++) {
        const k = x + ',' + z; if (!this.idx.has(k)) this.idx.set(k, []); this.idx.get(k).push(c);
      }
    }
    for (const v of vias) {
      if (v.t === 'footway' || v.t === 'path' || v.t === 'steps') continue;
      for (let k = 0; k + 3 < v.p.length; k += 2) {
        const x0 = v.p[k] / 10, z0 = v.p[k + 1] / 10, x1 = v.p[k + 2] / 10, z1 = v.p[k + 3] / 10, L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / 6));
        for (let q = 0; q <= n; q++) { const x = x0 + ((x1 - x0) * q) / n, z = z0 + ((z1 - z0) * q) / n; const kk = key(x, z); if (!this.vp.has(kk)) this.vp.set(kk, []); this.vp.get(kk).push([x, z]); }
      }
    }
    // construir por piezas (para recortar sombras y vista)
    const grupos = new Map();
    const [ex0, ez0] = aEscena(ZONA[0], ZONA[1]);
    for (const c of this.lista) {
      const cx = c.pts[0][0], cz = c.pts[0][1];
      c.abierta = Math.hypot(cx - ex0, cz - ez0) < ZONA[2];
      const pi = Math.floor((cx / m.mpp + m.w / 2) / m.pieza), pj = Math.floor((cz / m.mpp + m.h / 2) / m.pieza);
      const k = pi + ',' + pj; if (!grupos.has(k)) grupos.set(k, new Acum());
      this.construir(c, grupos.get(k));
    }
    this.mallas = [];
    for (const [k, ac] of grupos) {
      const me = new THREE.Mesh(ac.geom(), this.material); me.castShadow = true; me.receiveShadow = true; me.matrixAutoUpdate = false;
      escena.add(me); this.mallas.push(me);
    }
    let tris = 0; this.mallas.forEach(me => tris += me.geometry.attributes.position.count / 3);
    this.triangulos = tris;
  }

  cercaVia(x, z, r = 45) {
    let best = 1e9, bx = 0, bz = 0; const k0 = Math.floor(x / this.celda), k1 = Math.floor(z / this.celda), n = Math.ceil(r / this.celda);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const L = this.vp.get((k0 + i) + ',' + (k1 + j)); if (!L) continue; for (const [px, pz] of L) { const d = Math.hypot(px - x, pz - z); if (d < best) { best = d; bx = px; bz = pz; } } }
    return [best, bx, bz];
  }
  ocupado(x, z, excepto) {
    const L = this.idx.get(this.key(x, z)); if (!L) return false;
    for (const c of L) if (c !== excepto && x >= c.bb[0] && x <= c.bb[1] && z >= c.bb[2] && z <= c.bb[3] && dentro(c.pts, x, z)) return true;
    return false;
  }
  // colision para caminar: no entrar en una huella (con 0,4 m de margen)
  colision(x0, z0, x1, z1) {
    const choca = (x, z) => {
      const L = this.idx.get(this.key(x, z)); if (!L) return false;
      for (const c of L) {
        if (c.int) continue;
        if (x < c.bb[0] - 0.5 || x > c.bb[1] + 0.5 || z < c.bb[2] - 0.5 || z > c.bb[3] + 0.5) continue;
        if (dentro(c.pts, x, z)) return true;
        const p = c.pts; for (let i = 0; i < p.length; i++) { const [ax, az] = p[i], [bx, bz] = p[(i + 1) % p.length]; const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < 0.4) return true; }
      }
      return false;
    };
    const muro = (x, z) => this.chocaMuro(x0, z0, x, z);
    const libre = (x, z) => !choca(x, z) && !muro(x, z);
    if (libre(x1, z1)) return [x1, z1];
    if (libre(x1, z0)) return [x1, z0];
    if (libre(x0, z1)) return [x0, z1];
    return [x0, z0];
  }

  // muros con vanos de las casas abiertas: se compara la distancia antes y despues para poder salir
  chocaMuro(x0, z0, x, z) {
    const L = this.idx.get(this.key(x, z)); if (!L) return false;
    const dist = (s, px, pz) => { const dx = s[2] - s[0], dz = s[3] - s[1], t = Math.max(0, Math.min(1, ((px - s[0]) * dx + (pz - s[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(px - s[0] - dx * t, pz - s[1] - dz * t); };
    for (const c of L) {
      if (!c.int) continue;
      for (const s of c.int.muros) { const d = dist(s, x, z); if (d < 0.27 && d < dist(s, x0, z0) - 1e-5) return true; }
      for (const [ox, oz, r] of c.int.estorbos) { const d = Math.hypot(x - ox, z - oz); if (d < r + 0.2 && d < Math.hypot(x0 - ox, z0 - oz) - 1e-5) return true; }
    }
    return false;
  }
  // casa abierta que contiene el punto
  casaEn(x, z) {
    const L = this.idx.get(this.key(x, z)); if (!L) return null;
    for (const c of L) if (c.int && x >= c.bb[0] && x <= c.bb[1] && z >= c.bb[2] && z <= c.bb[3] && dentro(c.pts, x, z)) return c;
    return null;
  }

  construir(c, A) {
    const at = c.at;
    A.roofUV = at ? (x, z) => [(at[0] + Math.min(0.98, Math.max(0.02, (x - at[4]) / at[6])) * at[2]) / 4096, (at[1] + Math.min(0.98, Math.max(0.02, (z - at[5]) / at[7])) * at[3]) / 4096] : null;
    this.construir0(c, A); A.roofUV = null;
  }

  construir0(c, A) {
    const pts = c.pts, n = pts.length, seed = c.i + 1;
    const gy = pts.map(([x, z]) => alturaEn(x, z));
    const piso = Math.max(Math.max(...gy), 0.3) + 0.22;                 // nivel del piso terminado
    const dosPisos = c.ar > 95 && rnd(seed, 2) < 0.28;
    const alto = (dosPisos ? 5.35 : 2.55 + rnd(seed, 3) * 0.45);
    // pintura
    const pt = pintura(seed); const sPint = rnd(seed, 4);
    const apag = (v, g) => g + (v - g) * 0.74, gris = (pt[0] + pt[1] + pt[2]) / 3, vr = 0.86 + 0.14 * rnd(seed, 5);
    const paint = [srgb2lin(apag(pt[0], gris) * vr), srgb2lin(apag(pt[1], gris) * vr), srgb2lin(apag(pt[2], gris) * vr)];
    const trim = rnd(seed, 6) < 0.5 ? [0.80, 0.78, 0.72] : [srgb2lin(0.28), srgb2lin(0.17), srgb2lin(0.09)];
    // tipo de techo segun el color visto desde el aire
    const [r, g, b] = c.col; const lum = (r + g + b) / 3, rojo = r > g * 1.18 && r > b * 1.35 && lum > 70;
    const rect = orientada(pts); const llen = 4 * rect.hu * rect.hv; const llenado = c.ar / Math.max(llen, 1);
    const hastial = llenado > 0.8 && c.ar < 240 && rect.hv > 1.6;
    let tipoTecho = rojo ? K.TEJA : (lum > 175 && c.ar > 80 && rnd(seed, 7) < 0.5) ? K.LOSA : (lum > 100 && lum < 150 && rnd(seed, 8) < 0.3) ? K.LOSA : K.ZINC;
    if (!hastial) tipoTecho = K.LOSA;
    const parapeto = tipoTecho === K.LOSA ? 0.32 : 0;
    const techoCol = (() => { const f = (v) => srgb2lin(Math.min(1, Math.max(0.03, v / 255 * 1.12))); return tipoTecho === K.LOSA ? [f(r * 0.9 + 25), f(g * 0.9 + 25), f(b * 0.9 + 25)] : [f(r), f(g), f(b)]; })();
    // paredes
    // cual pared es el frente: la mas cercana a una via
    let frente = -1, fd = 1e9;
    const meds = [];
    for (let i = 0; i < n; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n], L = Math.hypot(bx - ax, bz - az); if (L < 0.2) { meds.push(true); continue; }
      const nx = (bz - az) / L, nz = -(bx - ax) / L, mx = (ax + bx) / 2, mz = (az + bz) / 2;
      meds.push(this.ocupado(mx + nx * 1.1, mz + nz * 1.1, c) || this.ocupado(mx + nx * 0.6, mz + nz * 0.6, c));
      if (L > 2.6 && !meds[i]) { const [d] = this.cercaVia(mx + nx * 2, mz + nz * 2); if (d < fd) { fd = d; frente = i; } }
    }
    if (frente < 0) { let bl = 0; for (let i = 0; i < n; i++) { const L = Math.hypot(pts[(i + 1) % n][0] - pts[i][0], pts[(i + 1) % n][1] - pts[i][1]); if (!meds[i] && L > bl && L > 2.6) { bl = L; frente = i; } } }
    const H = alto + parapeto;
    // se puede entrar: casas de la zona con un frente donde cabe la puerta
    const abre = c.abierta && frente >= 0 && Math.hypot(pts[(frente + 1) % n][0] - pts[frente][0], pts[(frente + 1) % n][1] - pts[frente][1]) >= 1.9;
    const int = abre ? { piso, alto: dosPisos ? 2.65 : alto, paint, seed, rect, pts, frente, lados: [], muros: [], estorbos: [], losa: dosPisos || tipoTecho === K.LOSA, puerta: null } : null;
    for (let i = 0; i < n; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n], L = Math.hypot(bx - ax, bz - az); if (L < 0.2) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L, nx = dz, nz = -dx; const N = [nx, 0, nz];
      const yb = (u) => Math.min(alturaEn(ax + dx * u, az + dz * u) - 0.25, piso - 0.3);
      const P = (u, y, dep = 0) => [ax + dx * u - nx * dep, y, az + dz * u - nz * dep];
      const wInfo = [L, sPint, H, K.MURO];
      const rect = (u0, u1, v0, v1, ground) => {
        if (u1 - u0 < 0.004) return;
        const yA0 = ground ? yb(u0) : piso + v0, yB0 = ground ? yb(u1) : piso + v0, yT = piso + v1;
        A.quad(P(u0, yA0), P(u1, yB0), P(u1, yT), P(u0, yT), N, [u0, yA0 - piso], [u1, yB0 - piso], [u1, v1], [u0, v1], paint, wInfo);
      };
      // huecos
      const huecos = [];
      if (L >= 1.9 && !meds[i]) {
        const esFrente = i === frente;
        const ns = Math.max(1, Math.floor((L - 0.5) / (esFrente ? 2.2 : 2.7)));
        const sp = L / ns; const slotPuerta = esFrente ? Math.floor(rnd(seed, 20 + i) * ns) : (L > 3.4 && rnd(seed, 30 + i) < 0.25 ? Math.floor(rnd(seed, 31 + i) * ns) : -1);
        const wv = 0.95 + rnd(seed, 9) * 0.35, hv = 1.1 + rnd(seed, 10) * 0.22, sill = 0.92 + rnd(seed, 11) * 0.14;
        const estilo = rnd(seed, 12 + i);
        for (let s = 0; s < ns; s++) {
          const cu = sp * (s + 0.5);
          if (s === slotPuerta) huecos.push({ tipo: 'puerta', u0: cu - 0.5, u1: cu + 0.5, v0: 0.04, v1: 2.12, s });
          else if (L - 0.5 > wv) huecos.push({ tipo: 'ventana', u0: cu - wv / 2, u1: cu + wv / 2, v0: sill, v1: sill + hv, s, estilo });
          if (dosPisos && s !== slotPuerta ? true : dosPisos && s === slotPuerta) huecos.push({ tipo: 'ventana', u0: cu - wv / 2, u1: cu + wv / 2, v0: 2.75 + sill, v1: 2.75 + sill + hv, s, estilo: estilo + 0.1 });
        }
      }
      // paredes entre huecos
      const cols = new Map(); huecos.forEach(h => { if (!cols.has(h.s)) cols.set(h.s, []); cols.get(h.s).push(h); });
      const orden = [...cols.values()].sort((a, b) => a[0].u0 - b[0].u0);
      let cur = 0;
      for (const col of orden) {
        col.sort((a, b) => a.v0 - b.v0);
        const u0 = col[0].u0, u1 = col[0].u1;
        rect(cur, u0, 0, H, true);
        let vv = null;
        for (const h of col) { if (vv === null) rect(u0, u1, 0, h.v0, true); else rect(u0, u1, vv, h.v0, false); vv = h.v1; }
        rect(u0, u1, vv, H, false);
        cur = u1;
        // jambas, alfeizar, marco y fondo
        for (const h of col) this.hueco(A, h, P, N, [dx, 0, dz], paint, trim, seed * 7 + h.s * 3 + i, piso, !!int && h.v0 < 2);
      }
      rect(cur, L, 0, H, true);
      if (int) {
        const vanos = huecos.filter(h => h.v0 < 2).sort((a, b) => a.u0 - b.u0);
        int.lados.push({ ax, az, dx, dz, nx, nz, L, vanos, medianera: meds[i] });
        // tramos de muro que si estorban (todo menos las puertas); la linea va 7 cm hacia adentro
        const seg = (u0, u1) => { if (u1 - u0 > 0.02) int.muros.push([ax + dx * u0 - nx * 0.07, az + dz * u0 - nz * 0.07, ax + dx * u1 - nx * 0.07, az + dz * u1 - nz * 0.07]); };
        let u = 0;
        for (const h of vanos) if (h.tipo === 'puerta') {
          seg(u, h.u0); u = h.u1;
          const um = (h.u0 + h.u1) / 2;
          const p = { x: ax + dx * um, z: az + dz * um, nx, nz };
          if (i === frente) int.puerta = p;
          // gradas de afuera cuando el piso queda alto
          const caida = piso - alturaEn(p.x + nx * 0.5, p.z + nz * 0.5);
          const ng = Math.min(5, Math.ceil(caida / 0.19) - 1);
          for (let g = 1; g <= ng; g++) caja(A, p.x + nx * (0.17 + 0.29 * g), p.z + nz * (0.17 + 0.29 * g), dx, dz, 1.35, 0.3, piso - caida - 0.1, piso - (caida * g) / (ng + 1), [0.36, 0.35, 0.32]);
        }
        seg(u, L);
      }
    }
    c.int = int;
    // techo
    if (tipoTecho === K.LOSA) this.losa(A, c, pts, piso + alto, techoCol, seed, hastial ? rect : rect);
    else this.dosAguas(A, rect, piso + alto, tipoTecho, techoCol, seed, paint, sPint, H, piso);
  }

  hueco(A, h, P, N, D, paint, trim, sd, pisoY, abierto) {
    const dep = h.tipo === 'puerta' ? 0.11 : 0.13, w = h.u1 - h.u0, hh = h.v1 - h.v0;
    const Q = (u, v, d = 0) => P(u, pisoY + v, d);
    const jinf = [1, 0.5, hh, K.JAMBA];
    const col = paint;
    const nL = [D[0], 0, D[2]], nR = [-D[0], 0, -D[2]];
    // jambas izquierda y derecha (u constante)
    A.quad(Q(h.u0, h.v0), Q(h.u0, h.v0, dep), Q(h.u0, h.v1, dep), Q(h.u0, h.v1), nL, [0, 0], [1, 0], [1, 1], [0, 1], col, jinf);
    A.quad(Q(h.u1, h.v0, dep), Q(h.u1, h.v0), Q(h.u1, h.v1), Q(h.u1, h.v1, dep), nR, [1, 0], [0, 0], [0, 1], [1, 1], col, jinf);
    // dintel (cara inferior) y antepecho
    A.quad(Q(h.u0, h.v1), Q(h.u1, h.v1), Q(h.u1, h.v1, dep), Q(h.u0, h.v1, dep), [0, -1, 0], [0, 0], [0, 0], [1, 0], [1, 0], col, jinf);
    if (h.tipo === 'ventana') A.quad(Q(h.u0, h.v0, dep), Q(h.u1, h.v0, dep), Q(h.u1, h.v0), Q(h.u0, h.v0), [0, 1, 0], [1, 0], [1, 0], [0, 0], [0, 0], col, jinf);
    // fondo (reja/persiana/postigo o puerta)
    const kind = h.tipo === 'puerta' ? K.PUERTA : K.VENTANA;
    // aInfo.y: la parte entera de y*4 (ventana) o y*3 (puerta) es el estilo; el resto, la semilla
    const frac = 0.08 + 0.84 * rnd(sd, 10);
    const inf = [w, h.tipo === 'puerta' ? (Math.floor(rnd(sd, 5) * 3) + frac) / 3 : (Math.floor(rnd(sd, 9) * 4) + frac) / 4, hh, kind];
    const fondo = [Q(h.u0, h.v0, dep), Q(h.u1, h.v0, dep), Q(h.u1, h.v1, dep), Q(h.u0, h.v1, dep)];
    if (abierto && h.tipo === 'puerta') {
      // hoja de la puerta abierta hacia adentro, girada sobre su bisagra
      const a = 1.75, c = Math.cos(a), s = Math.sin(a), hoja = (u, v) => P(h.u0 + u * c, pisoY + v, dep + u * s);
      A.quad(hoja(0, h.v0), hoja(w - 0.03, h.v0), hoja(w - 0.03, h.v1 - 0.03), hoja(0, h.v1 - 0.03), [N[0] * c - D[0] * s, 0, N[2] * c - D[2] * s], [0, 0], [w, 0], [w, hh], [0, hh], [1, 1, 1], inf);
    } else {
      if (abierto) inf[0] = -w;                 // ventana calada: se ve entre los barrotes
      A.quad(fondo[0], fondo[1], fondo[2], fondo[3], N, [0, 0], [w, 0], [w, hh], [0, hh], [1, 1, 1], inf);
    }
    // marco al ras (4 tiras)
    const t = 0.075, e = 0.02, mi = [1, h.u0 / 10, hh, K.MARCO];
    const T = [trim[0], trim[1], trim[2]];
    const tira = (u0, u1, v0, v1) => A.quad(Q(u0, v0, -e), Q(u1, v0, -e), Q(u1, v1, -e), Q(u0, v1, -e), N, [0, 0], [1, 0], [1, 1], [0, 1], T, mi);
    tira(h.u0 - t, h.u0, h.v0 - (h.tipo === 'ventana' ? t : 0), h.v1 + t);
    tira(h.u1, h.u1 + t, h.v0 - (h.tipo === 'ventana' ? t : 0), h.v1 + t);
    tira(h.u0 - t, h.u1 + t, h.v1, h.v1 + t);
    if (h.tipo === 'ventana') {
      tira(h.u0 - t, h.u1 + t, h.v0 - t, h.v0);
      // alfeizar saliente
      const so = 0.07, a0 = h.u0 - 0.05, a1 = h.u1 + 0.05, vb = h.v0 - t - 0.045, vt = h.v0 - t;
      A.quad(Q(a0, vt, -so), Q(a1, vt, -so), Q(a1, vt, 0), Q(a0, vt, 0), [0, 1, 0], [0, 0], [1, 0], [1, 1], [0, 1], T, mi);
      A.quad(Q(a0, vb, -so), Q(a1, vb, -so), Q(a1, vt, -so), Q(a0, vt, -so), N, [0, 0], [1, 0], [1, 1], [0, 1], T, mi);
    } else {
      // umbral
      A.quad(Q(h.u0 - t, 0.0, -0.18), Q(h.u1 + t, 0.0, -0.18), Q(h.u1 + t, 0.0, 0.0), Q(h.u0 - t, 0.0, 0.0), [0, 1, 0], [0, 0], [1, 0], [1, 1], [0, 1], [0.45, 0.44, 0.41], [1, 0.3, 1, K.MURO]);
    }
  }

  dosAguas(A, r, eaveY, tipo, col, seed, paint, sPint, H, piso) {
    const slope = tipo === K.TEJA ? 0.38 + rnd(seed, 40) * 0.05 : 0.20 + rnd(seed, 41) * 0.08;
    const o = 0.42 + rnd(seed, 42) * 0.2;
    const ex = r.ex, ez = r.ez, hu = r.hu, hv = r.hv, cx = r.cx, cz = r.cz;
    const ridge = eaveY + hv * slope, ye = ridge - slope * (hv + o);
    const HU = hu + o, HV = hv + o;
    const pt = (u, v, y) => [cx + ex[0] * u + ez[0] * v, y, cz + ex[1] * u + ez[1] * v];
    const inf = [1, rnd(seed, 43), 1, tipo];
    const largo = Math.hypot(HV, ridge - ye);
    const bajo = (p) => [p[0], p[1] - 0.07, p[2]];   // la cara inferior del alero va unos cm por debajo para no pelear con la cubierta
    for (const s of [-1, 1]) {
      const a = pt(-HU, 0, ridge), b = pt(HU, 0, ridge), c2 = pt(HU, s * HV, ye), d = pt(-HU, s * HV, ye);
      const nx = ez[0] * s * slope, nz = ez[1] * s * slope; const nl = Math.hypot(nx, 1, nz);
      A.quad(a, b, c2, d, [nx / nl, 1 / nl, nz / nl], [0, 0], [2 * HU, 0], [2 * HU, largo], [0, largo], col, inf);
      // cara inferior (alero visto desde abajo)
      A.quad(bajo(d), bajo(c2), bajo(b), bajo(a), [-nx / nl, -1 / nl, -nz / nl], [0, largo], [2 * HU, largo], [2 * HU, 0], [0, 0], [col[0] * 0.5, col[1] * 0.5, col[2] * 0.5], [1, rnd(seed, 44), 1, K.CUMBRERA]);
      // canto del alero
      const e0 = pt(-HU, s * HV, ye), e1 = pt(HU, s * HV, ye), e2 = pt(HU, s * HV, ye - 0.09), e3 = pt(-HU, s * HV, ye - 0.09);
      A.quad(e0, e1, e2, e3, [ez[0] * s, 0, ez[1] * s], [0, 0], [1, 0], [1, 1], [0, 1], [0.42, 0.33, 0.24], [1, sPint, 1, K.CUMBRERA]);
    }
    // cumbrera
    const rw = 0.2, rh = 0.11, rc = [col[0] * 0.9, col[1] * 0.9, col[2] * 0.9];
    for (const s of [-1, 1]) {
      const a = pt(-HU, s * rw / 2, ridge + 0.0), b = pt(HU, s * rw / 2, ridge), c3 = pt(HU, s * rw / 2 * 1.9, ridge - 0.07), d = pt(-HU, s * rw / 2 * 1.9, ridge - 0.07);
      A.quad(pt(-HU, 0, ridge + rh), pt(HU, 0, ridge + rh), b, a, [ez[0] * s * 0.6, 0.8, ez[1] * s * 0.6], [0, 0], [1, 0], [1, 1], [0, 1], rc, [1, rnd(seed, 45), 1, K.CUMBRERA]);
      A.quad(a, b, c3, d, [ez[0] * s * 0.5, 0.85, ez[1] * s * 0.5], [0, 0], [1, 0], [1, 1], [0, 1], rc, [1, rnd(seed, 45), 1, K.CUMBRERA]);
    }
    // frontones triangulares (muro hasta la cumbrera)
    const wi = [hv * 2, sPint, H, K.MURO];
    for (const s of [-1, 1]) {
      const a = pt(s * hu, -hv, eaveY), b = pt(s * hu, hv, eaveY), c4 = pt(s * hu, 0, ridge - slope * 0.0 - 0.0 + 0.0);
      const ap = pt(s * hu, 0, eaveY + hv * slope - 0.02);
      const nn = [ex[0] * s, 0, ex[1] * s];
      A.tri(a, b, ap, nn, [0, H], [hv * 2, H], [hv, H + hv * slope], paint, wi);
      // si hay ventanilla de ventilacion: rejilla
    }
    // faldon/tapa del hastial (cara exterior del alero lateral)
    for (const s of [-1, 1]) {
      const a = pt(s * HU, -HV, ye), b = pt(s * HU, HV, ye), ap = pt(s * HU, 0, ridge);
      A.tri(a, b, ap, [ex[0] * s, 0, ex[1] * s], [0, 0], [1, 0], [0.5, 1], [col[0] * 0.55, col[1] * 0.55, col[2] * 0.55], [1, rnd(seed, 46), 1, K.CUMBRERA]);
    }
  }

  losa(A, c, pts, y, col, seed, rect) {
    const contour = pts.map(([x, z]) => new THREE.Vector2(x, z));
    const idx = THREE.ShapeUtils.triangulateShape(contour, []);
    const inf = [1, rnd(seed, 47), 1, K.LOSA];
    for (const [a, b, d] of idx) A.tri([pts[a][0], y, pts[a][1]], [pts[b][0], y, pts[b][1]], [pts[d][0], y, pts[d][1]], [0, 1, 0], pts[a], pts[b], pts[d], col, inf);
    // tinaco y varillas
    const r = rect;
    if (typeof r === 'function') return;
  }
}
