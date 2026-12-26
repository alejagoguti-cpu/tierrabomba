import { MOVIL, soltar } from './movil.js';
import * as THREE from 'three';
import { G, alturaEn, alturaMalla, aEscena } from './geo.js';
import { PBR_GLSL, unifPBR } from './pbr.js';

// ---------- azar determinista ----------
const mix32 = (n) => { n = (n ^ 61) ^ (n >>> 16); n = (n + (n << 3)) | 0; n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; };
const rnd = (seed, k) => mix32((Math.imul(seed + 1, 2654435761) + Math.imul(k + 7, 40503)) | 0);

// colores de pintura de la costa (linear sRGB aproximado) y probabilidades
const PINTURA = [   // colores vivos como en las fotos de Bocachica
  [0.56, 0.82, 0.30, 5], [0.93, 0.34, 0.56, 4], [0.14, 0.36, 0.78, 3], [0.36, 0.74, 0.70, 4], [0.95, 0.76, 0.18, 3],
  [0.93, 0.92, 0.88, 4], [0.55, 0.78, 0.90, 3], [0.92, 0.56, 0.40, 2], [0.48, 0.74, 0.58, 3], [0.80, 0.28, 0.20, 1],
];
const PESO = PINTURA.reduce((a, p) => a + p[3], 0);
function pintura(seed) { let r = rnd(seed, 1) * PESO; for (const p of PINTURA) { r -= p[3]; if (r <= 0) return p; } return PINTURA[6]; }
const srgb2lin = (c) => Math.pow(c, 2.2);

const CUADRO = MOVIL ? 80 : 160;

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
    float H = vInfo.z, L = vInfo.x;
    int lyr = seed < 0.20 ? 2 : (seed < 0.36 ? 24 : (seed < 0.62 ? 12 : (seed < 0.86 ? 13 : 14)));
    vec2 tp = uv * (lyr == 2 ? 0.6 : lyr == 24 ? 0.30 : lyr == 14 ? 0.36 : 0.42) + vec2(seed * 7.0, seed * 3.0);
    vec3 tc = pC(lyr, tp), tn = pN(lyr, tp);
    float Ln = lumOf(tc) / uLumA[lyr];
    if (lyr == 2) col = vec3(0.30, 0.29, 0.27) * clamp(Ln, 0.4, 1.7);
    else if (lyr == 24) col = tc * vec3(1.25, 1.05, 0.9);
    else if (lyr == 14) col = mix(base * clamp(Ln, 0.45, 1.6), tc, max(0.2, smoothstep(0.03, 0.12, tc.r - tc.b)));
    else col = base * clamp(pow(Ln, 0.95), 0.35, 1.6);
    vec2 nm = tn.xy * 2.0 - 1.0; nPert += (T * nm.x + B * nm.y) * 1.25 * aa;
    kR = clamp(tn.z * 1.1, 0.55, 1.0);
    // moho, mugre y arena salpicada: la forma sale de otra foto, no de un dibujo
    float manchas = 1.0 - smoothstep(0.35, 1.05, lumOf(pC(12, uv * 0.27 + seed * 5.0)) / uLumA[12]);
    float humedad = max(smoothstep(1.4, 0.0, uv.y), smoothstep(H - 0.8, H, uv.y));
    col = mix(col, col * vec3(0.34, 0.40, 0.22), clamp(manchas * (0.15 + 1.2 * humedad), 0.0, 0.85));
    float barro = smoothstep(0.65, 0.0, uv.y + (manchas - 0.4) * 0.5);
    col = mix(col, pC(25, uv * 0.6) * vec3(2.1, 2.0, 1.8), barro * 0.75);
    // sombra en la base, bajo el alero y en las esquinas: sin esto el muro parece pegado
    col *= mix(0.55, 1.0, smoothstep(-0.08, 0.35, uv.y)) * mix(1.0, 0.55, smoothstep(H - 0.5, H, uv.y)) * mix(0.75, 1.0, smoothstep(0.0, 0.25, min(uv.x, L - uv.x)));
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
      vec2 q = p * 0.75 + seed * 3.0; vec3 tc = pC(17, q), tn = pN(17, q);
      col = tc * (0.6 + 0.7 * h21(vec2(seed, 29.0))); nPert += (T * (tn.x * 2.0 - 1.0) + B * (tn.y * 2.0 - 1.0)) * aa;
      col *= mix(0.4, 1.0, smoothstep(0.0, 0.09, min(min(p.x, w - p.x), min(p.y, hh - p.y)))); kR = 0.6; kM = 0.25;
    } else {
      float mid = 1.0 - smoothstep(0.004, 0.012, abs(p.x - w * 0.5));
      vec2 q = vec2(p.y, p.x) * 0.6 + seed * 5.0; vec3 tc = pC(22, q), tn = pN(22, q);
      col = tc * (0.7 + 0.7 * h21(vec2(seed, 23.0))) * (1.0 - 0.6 * mid); nPert += (T * (tn.x * 2.0 - 1.0) + B * (tn.y * 2.0 - 1.0)) * aa;
      col *= mix(0.45, 1.0, smoothstep(0.0, 0.07, min(min(p.x, w - p.x), min(p.y, hh - p.y)))); kR = 0.8;
    }
  } else if (kind < 3.5) {
    vec2 q = vec2(vWp.y, vWp.x + vWp.z) * 0.9; vec3 tc = pC(22, q);
    col = mix(tc * 0.9, base * clamp(lumOf(tc) / uLumA[22], 0.3, 1.5) * 0.7, 0.45); kR = 0.85;
  } else if (kind < 4.5) {
    float w = vInfo.x, hh = vInfo.z; float tipo = floor(vInfo.y * 3.0); vec2 p = uv;
    vec3 c1 = mix(vec3(0.33, 0.18, 0.08), vec3(0.15, 0.30, 0.40), step(0.66, h21(vec2(seed, 41.0))));
    if (tipo < 2.0) {
      int l = tipo < 1.0 ? 22 : 17;
      vec2 q = (tipo < 1.0 ? vec2(p.y, p.x) : p) * 0.7 + seed * 9.0; vec3 tc = pC(l, q), tn = pN(l, q);
      col = tc * (0.7 + 0.7 * h21(vec2(seed, 41.0))); nPert += (T * (tn.x * 2.0 - 1.0) + B * (tn.y * 2.0 - 1.0)) * aa;
      col *= mix(0.45, 1.0, smoothstep(0.0, 0.5, p.y)); kR = clamp(tn.z, 0.4, 0.9); kM = tipo < 1.0 ? 0.0 : 0.3;
    } else {
      float bar = 1.0 - smoothstep(0.006, 0.011, abs(fract(p.x / 0.1) - 0.5) * 0.1);
      col = mix(vec3(0.02), vec3(0.06, 0.08, 0.07) * 1.8, bar); kM = 0.3 * bar; kR = 0.6;
    }
  } else if (kind < 10.5) {
    float edad = h21(vec2(seed, 3.0));
    int l = edad < 0.92 ? 16 : (edad < 0.96 ? 17 : 15);
    vec2 tp = uv * (l == 17 ? 0.7 : 0.55) + vec2(h21(vec2(seed, 5.0)), h21(vec2(seed, 6.0)));
    vec3 tc = pC(l, tp), tn = pN(l, tp);
    col = l == 16 ? vec3(lumOf(tc)) * vec3(0.92, 0.90, 0.86) * 0.95 : tc * (l == 15 ? 2.0 : 0.85);
    float tanda = h21(vec2(seed, 9.0)); col *= 0.45 + 0.6 * tanda + step(0.9, tanda) * 0.8;
    // color visto en la foto aérea para ese techo
    float t9 = floor(vInfo.z + 0.5);
    if (t9 > 1.5) {
      vec3 v9 = t9 < 2.5 ? vec3(0.235, 0.195, 0.155) : t9 < 3.5 ? vec3(0.42, 0.39, 0.32) : t9 < 4.5 ? vec3(0.78, 0.76, 0.70) : t9 < 5.5 ? vec3(0.45, 0.11, 0.07) : t9 < 6.5 ? vec3(0.045, 0.10, 0.28) : t9 < 7.5 ? vec3(0.24, 0.32, 0.13) : vec3(0.17, 0.11, 0.33);
      col = v9 * clamp(lumOf(tc) / uLumA[l], 0.55, 1.6) * (0.82 + 0.36 * tanda);
    }
    float manchas = 1.0 - smoothstep(0.4, 1.0, lumOf(pC(12, uv * 0.35 + seed * 8.0)) / uLumA[12]);
    col = mix(col, col * vec3(0.45, 0.44, 0.40), manchas * 0.75);
    col *= mix(0.55, 1.0, smoothstep(0.0, 0.12, uv.y));
    vec2 nm = tn.xy * 2.0 - 1.0; nPert += (T * nm.x + B * nm.y) * 1.1 * aa;
    if (vInfo.x > 0.5) nPert += T * cos(uv.x * 41.9) * 0.55 * aa;
    kM = l == 16 ? 0.08 : 0.15; kR = clamp(tn.z * 1.05, 0.45, 0.95);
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
  // marcos, gradas, puertas y ventanas: mugre tomada de la foto de un muro con moho
  if (kind > 0.5 && kind < 9.5 || kind > 13.5) {
    vec2 q = vec2(vWp.x + vWp.z, vWp.y);
    col *= clamp(pow(lumOf(pC(12, q * 0.6 + seed * 2.0)) / uLumA[12], 1.2), 0.35, 1.15);
  }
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
// palo rollizo entre dos puntos
function palo(A, a, b, r) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), t = d.map(v => v / L);
  let e = [t[2], 0, -t[0]]; const le = Math.hypot(...e) || 1; e = e.map(v => v / le);
  const f = [t[1] * e[2] - t[2] * e[1], t[2] * e[0] - t[0] * e[2], t[0] * e[1] - t[1] * e[0]], col = [0.11, 0.075, 0.045], inf = [1, 0.4, 1, K.CUMBRERA];
  for (let i = 0; i < 9; i++) {
    const n = (k) => { const w = k / 9 * 6.2832; return [0, 1, 2].map(j => e[j] * Math.cos(w) + f[j] * Math.sin(w)); };
    const n0 = n(i), n1 = n(i + 1), p = (o, m) => [o[0] + m[0] * r, o[1] + m[1] * r, o[2] + m[2] * r];
    A.quad(p(a, n0), p(a, n1), p(b, n1), p(b, n0), n0, [0, 0], [0.2, 0], [0.2, L], [0, L], col, inf);
  }
}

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
    this.roofTex = new THREE.Texture();
    this.material = materialCasas(this.roofTex);
    const m = G.meta, S = m.pieza * m.mpp;
    // normalizar huellas
    for (let i = 0; i < datos.length; i++) {
      const d = datos[i], pts = [];
      for (let k = 0; k < d.p.length; k += 2) pts.push([d.p[k] / 10, d.p[k + 1] / 10]);
      if (area(pts) < 0) pts.reverse();
      if (Math.abs(area(pts)) < 6) continue;
      this.lista.push({ i, pts, col: d.c, sd: d.s, ar: Math.abs(area(pts)), at: null, int: null, sobre: [], tipo: d.tipo || null, f: d.f || null, color: d.color || null, tec: d.tec || null, pisos: d.pisos || 0 });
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
    // en toda la isla se puede entrar. Las casas van por cuadros de 160 m: de lejos con lámina lisa, de cerca con sus ondas
    const grupos = new Map(); this.cuadros = [];
    for (const c of this.lista) {
      c.abierta = true;
      const k = Math.floor(c.pts[0][0] / CUADRO) + ',' + Math.floor(c.pts[0][1] / CUADRO);
      if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(c);
    }
    this.mallas = [];
    for (const lista of grupos.values()) {
      const ac = new Acum(); for (const c of lista) MOVIL ? this.sencilla(c, ac) : this.construir(c, ac);
      const me = this.malla(ac);
      const x = lista.reduce((a, c) => a + c.pts[0][0], 0) / lista.length, z = lista.reduce((a, c) => a + c.pts[0][1], 0) / lista.length;
      this.cuadros.push({ lista, x, z, lejos: me, cerca: null });
    }
    let tris = 0; this.mallas.forEach(me => tris += me.userData.tris);
    this.triangulos = tris;
  }

  // lo que define a cada casa: lo usan la versión cercana y la lejana, para que no cambie al acercarse
  rasgos(c) {
    const seed = c.i + 1;
    const piso = Math.max(Math.max(...c.pts.map(([x, z]) => alturaEn(x, z))), 0.3) + 0.22;
    const dosPisos = !c.tipo && c.tec !== 'x' && (c.tec ? c.pisos === 2 || (c.ar > 70 && rnd(seed, 2) < 0.16) : c.ar > 58 && rnd(seed, 2) < 0.4);
    const alto = c.tipo === 'iglesia' ? 4.6 : c.tipo === 'aula' ? (c.pisos === 2 ? 5.6 : 3.2) : (dosPisos ? 5.35 : 2.55 + rnd(seed, 3) * 0.45);
    const pt = pintura(seed), sPint = c.tipo === 'aula' && c.pisos === 2 ? 0.05 : rnd(seed, 4);   // el colegio es de bloque a la vista
    const apag = (v, g) => g + (v - g) * 0.56, gris = (pt[0] + pt[1] + pt[2]) / 3, vr = 0.86 + 0.14 * rnd(seed, 5);
    let paint = [srgb2lin(apag(pt[0], gris) * vr), srgb2lin(apag(pt[1], gris) * vr), srgb2lin(apag(pt[2], gris) * vr)];
    if (c.tipo) paint = c.color || (c.tipo === 'iglesia' ? [0.78, 0.72, 0.56] : [0.74, 0.73, 0.68]);
    const rect = orientada(c.pts), llenado = c.ar / Math.max(4 * rect.hu * rect.hv, 1);
    const hastial = c.tec ? rect.hv > 1.1 : llenado > 0.8 && c.ar < 240 && rect.hv > 1.6;
    return { seed, piso, dosPisos, alto, paint, sPint, rect, hastial, tono: { g: 2, z: 3, w: 4, r: 5, a: 6, v: 7, m: 8 }[c.tec] || 1 };
  }

  // la misma casa con menos piezas: lo que se ve de lejos en el celular
  sencilla(c, A) {
    const desde = A.pos.length, { seed, piso, alto, paint, sPint, rect, hastial, tono } = this.rasgos(c), { ex, ez, hu, hv, cx, cz } = rect;
    const pt = (u, v, y) => [cx + ex[0] * u + ez[0] * v, y, cz + ex[1] * u + ez[1] * v];
    const lados = [[[-1, -1], [1, -1], [-ez[0], 0, -ez[1]]], [[1, -1], [1, 1], [ex[0], 0, ex[1]]], [[1, 1], [-1, 1], [ez[0], 0, ez[1]]], [[-1, 1], [-1, -1], [-ex[0], 0, -ex[1]]]];
    const zocalo = rnd(seed, 70) < 0.62 && !c.tipo ? [[0.36, 0.07, 0.04], [0.03, 0.09, 0.24], [0.05, 0.17, 0.09], [0.14, 0.13, 0.12], [0.45, 0.22, 0.04]][Math.floor(rnd(seed, 71) * 5)] : null, zh = 0.5 + rnd(seed, 72) * 0.5;
    for (const [a, b, n] of lados) {
      const L = Math.hypot((b[0] - a[0]) * hu, (b[1] - a[1]) * hv), w = [L, sPint, alto, K.MURO];
      const en = (s, y, sale = 0) => { const p = pt((a[0] + (b[0] - a[0]) * s) * hu, (a[1] + (b[1] - a[1]) * s) * hv, y); return [p[0] + n[0] * sale, p[1], p[2] + n[2] * sale]; };
      const y0 = Math.min(piso - 0.5, alturaMalla(...[0, 2].map(k => en(0, 0)[k])) - 1.5), y1 = Math.min(piso - 0.5, alturaMalla(...[0, 2].map(k => en(1, 0)[k])) - 1.5);
      A.quad(en(0, y0), en(1, y1), en(1, piso + alto), en(0, piso + alto), n, [0, y0 - piso], [L, y1 - piso], [L, alto], [0, alto], paint, w);
      if (zocalo) A.quad(en(0, y0, 0.035), en(1, y1, 0.035), en(1, piso + zh, 0.035), en(0, piso + zh, 0.035), n, [0, 0], [L, 0], [L, zh], [0, zh], zocalo, w);
      const huecos = Math.max(1, Math.floor((L - 0.5) / 2.4)), puerta = Math.floor(rnd(seed, 8) * huecos), medio = 0.5 / Math.max(L, 1);
      if (L > 1.9) for (let k = 0; k < huecos; k++) {
        const t = (k + 0.5) / huecos, esP = k === puerta, ancho = esP ? 0.95 : 1.05, v0 = esP ? 0 : 0.95, v1 = esP ? 2.12 : 2.1, m = ancho / 2 / L, sd = seed * 7 + k * 3 + a[0] + 2 * a[1], frac = 0.08 + 0.84 * rnd(sd, 10);
        const inf = [ancho, esP ? (Math.floor(rnd(sd, 5) * 3) + frac) / 3 : (Math.floor(rnd(sd, 9) * 4) + frac) / 4, v1 - v0, esP ? K.PUERTA : K.VENTANA];
        A.quad(en(t - m, piso + v0, 0.05), en(t + m, piso + v0, 0.05), en(t + m, piso + v1, 0.05), en(t - m, piso + v1, 0.05), n, [0, 0], [ancho, 0], [ancho, v1 - v0], [0, v1 - v0], [1, 1, 1], inf);
        const losa = [1, 0.4, 1, K.LOSA], gris = [0.36, 0.34, 0.29];
        A.quad(en(t - m * 1.15, piso + v1 + 0.11, 0.09), en(t + m * 1.15, piso + v1 + 0.11, 0.09), en(t + m * 1.15, piso + v1, 0.09), en(t - m * 1.15, piso + v1, 0.09), n, [0, 0], [1, 0], [1, 1], [0, 1], gris, losa);
        if (!esP) A.quad(en(t - m * 1.15, piso + v0, 0.11), en(t + m * 1.15, piso + v0, 0.11), en(t + m * 1.15, piso + v0 - 0.08, 0.11), en(t - m * 1.15, piso + v0 - 0.08, 0.11), n, [0, 0], [1, 0], [1, 1], [0, 1], gris, losa);
      }
    }
    if (c.tec !== 'x') {
      const inf = [1, rnd(seed, 1), tono, K.ZINC], o = c.tec ? 0.22 : 0.3 + rnd(seed, 42) * 0.25;
      if (hastial) {
        const slope = 0.24 + rnd(seed, 41) * 0.07, ridge = piso + alto + hv * slope + 0.04, ye = ridge - slope * (hv + o);
        for (const s of [-1, 1]) {
          const nl = Math.hypot(slope, 1), n = [ez[0] * s * slope / nl, 1 / nl, ez[1] * s * slope / nl];
          A.quad(pt(-hu - o, 0, ridge), pt(hu + o, 0, ridge), pt(hu + o, s * (hv + o), ye), pt(-hu - o, s * (hv + o), ye), n, [0, 0], [2 * hu, 0], [2 * hu, hv], [0, hv], [1, 1, 1], inf);
          A.tri(pt(s * hu, -hv, piso + alto), pt(s * hu, hv, piso + alto), pt(s * hu, 0, piso + alto + hv * slope), [ex[0] * s, 0, ex[1] * s], [0, alto], [hv * 2, alto], [hv, alto + hv * slope], paint, [hv * 2, sPint, alto, K.MURO]);
        }
      } else A.quad(pt(-hu - 0.15, -hv - 0.15, piso + alto + 0.1), pt(hu + 0.15, -hv - 0.15, piso + alto + 0.1), pt(hu + 0.15, hv + 0.15, piso + alto + 0.05), pt(-hu - 0.15, hv + 0.15, piso + alto + 0.05), [0, 1, 0], [0, 0], [2 * hu, 0], [2 * hu, 2 * hv], [0, 2 * hv], [1, 1, 1], inf);
    }
    this.vencer(c, A, desde, seed);
  }

  malla(ac) {
    const me = new THREE.Mesh(soltar(ac.geom()), this.material); me.userData.tris = ac.pos.length / 9; me.castShadow = true; me.receiveShadow = true; me.matrixAutoUpdate = false;
    this.escena.add(me); this.mallas.push(me); return me;
  }

  // arma el detalle de los cuadros cercanos (uno por cuadro de imagen) y suelta los que quedan lejos
  actualizar(cam, aPie = true) {
    let hecho = false; void aPie;
    for (const q of this.cuadros) {
      const d = Math.hypot(q.x - cam.position.x, cam.position.y, q.z - cam.position.z);
      if (d < (MOVIL ? 170 : 150) && !q.cerca && !hecho) {
        const ac = new Acum(); ac.detalle = !MOVIL;
        for (const c of q.lista) { const int = c.int, sobre = c.sobre; c.sobre = []; this.construir(c, ac); if (int) { c.int = int; c.sobre = sobre; } }
        q.cerca = this.malla(ac); q.lejos.visible = false; hecho = true;
      } else if (d > (MOVIL ? 230 : 240) && q.cerca) {
        this.escena.remove(q.cerca); q.cerca.geometry.dispose(); this.mallas.splice(this.mallas.indexOf(q.cerca), 1); q.cerca = null; q.lejos.visible = true;
      }
    }
  }

  cercaVia(x, z, r = 45) {
    let best = 1e9, bx = 0, bz = 0; const k0 = Math.floor(x / this.celda), k1 = Math.floor(z / this.celda), n = Math.ceil(r / this.celda);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const L = this.vp.get((k0 + i) + ',' + (k1 + j)); if (!L) continue; for (const [px, pz] of L) { const d = Math.hypot(px - x, pz - z); if (d < best) { best = d; bx = px; bz = pz; } } }
    return [best, bx, bz];
  }
  cercaDe(x, z, r) { for (const dx of [-r, -r / 2, 0, r / 2, r]) for (const dz of [-r, -r / 2, 0, r / 2, r]) { const L = this.idx.get(this.key(x + dx, z + dz)); if (L && L.length) return true; } return false; }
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

  // la casa vencida: muros desplomados y alabeados, techo hundido en el medio
  vencer(c, A, desde, sd) {
    const x0 = (c.bb[0] + c.bb[1]) / 2, z0 = (c.bb[2] + c.bb[3]) / 2, rx = (c.bb[1] - c.bb[0]) / 2 + 0.5, rz = (c.bb[3] - c.bb[2]) / 2 + 0.5;
    const base = Math.max(...c.pts.map(([x, z]) => alturaEn(x, z)), 0.3) + 0.22;
    const a = rnd(sd, 90) * 6.283, incl = 0.016 + rnd(sd, 91) * 0.022, hundido = 0.04 + rnd(sd, 92) * 0.07;
    for (let i = desde; i < A.pos.length; i += 3) {
      const x = A.pos[i], y = A.pos[i + 1], z = A.pos[i + 2], h = Math.max(0, y - base);
      const onda = 0.022 * Math.sin(x * 1.7 + sd) * Math.sin(z * 1.3 + sd * 2) * Math.min(1, h);
      A.pos[i] = x + Math.cos(a) * incl * h + onda; A.pos[i + 2] = z + Math.sin(a) * incl * h + onda;
      const centro = Math.max(0, 1 - ((x - x0) / rx) ** 2) * Math.max(0, 1 - ((z - z0) / rz) ** 2);
      if (h > 2.1) A.pos[i + 1] = y - hundido * centro * Math.min(1, (h - 2.1) * 2);
    }
  }

  // muros con vanos de las casas abiertas: se compara la distancia antes y despues para poder salir
  chocaMuro(x0, z0, x, z) {
    const L = this.idx.get(this.key(x, z)) || [];
    const dist = (s, px, pz) => { const dx = s[2] - s[0], dz = s[3] - s[1], t = Math.max(0, Math.min(1, ((px - s[0]) * dx + (pz - s[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(px - s[0] - dx * t, pz - s[1] - dz * t); };
    for (const s of this.bardas || []) { if (x < Math.min(s[0], s[2]) - 0.5 || x > Math.max(s[0], s[2]) + 0.5 || z < Math.min(s[1], s[3]) - 0.5 || z > Math.max(s[1], s[3]) + 0.5) continue; const d = dist(s, x, z); if (d < 0.28 && d < dist(s, x0, z0) - 1e-5) return true; }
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
    A.tono = 1;
    A.roofUV = at ? (x, z) => [(at[0] + Math.min(0.98, Math.max(0.02, (x - at[4]) / at[6])) * at[2]) / 4096, (at[1] + Math.min(0.98, Math.max(0.02, (z - at[5]) / at[7])) * at[3]) / 4096] : null;
    const desde = A.pos.length, sd = c.i + 1;
    this.construir0(c, A); A.roofUV = null;
    this.vencer(c, A, desde, sd);
  }

  construir0(c, A) {
    const pts = c.pts, n = pts.length, seed = c.i + 1;
    const gy = pts.map(([x, z]) => alturaEn(x, z));
    const piso = Math.max(Math.max(...gy), 0.3) + 0.22;                 // nivel del piso terminado
    const dosPisos = !c.tipo && c.tec !== 'x' && (c.tec ? c.pisos === 2 || (c.ar > 70 && rnd(seed, 2) < 0.16) : c.ar > 58 && rnd(seed, 2) < 0.4);
    const alto = c.tipo === 'iglesia' ? 4.6 : c.tipo === 'aula' ? (c.pisos === 2 ? 5.6 : 3.2) : (dosPisos ? 5.35 : 2.55 + rnd(seed, 3) * 0.45);
    // pintura
    const pt = pintura(seed); const sPint = c.tipo === 'aula' && c.pisos === 2 ? 0.05 : rnd(seed, 4);   // el colegio es de bloque a la vista
    const apag = (v, g) => g + (v - g) * 0.56, gris = (pt[0] + pt[1] + pt[2]) / 3, vr = 0.86 + 0.14 * rnd(seed, 5);
    let paint = [srgb2lin(apag(pt[0], gris) * vr), srgb2lin(apag(pt[1], gris) * vr), srgb2lin(apag(pt[2], gris) * vr)];
    if (c.tipo) paint = c.color || (c.tipo === 'iglesia' ? [0.78, 0.72, 0.56] : [0.74, 0.73, 0.68]);
    const trim = rnd(seed, 6) < 0.5 ? [0.80, 0.78, 0.72] : [srgb2lin(0.28), srgb2lin(0.17), srgb2lin(0.09)];
    // tipo de techo segun el color visto desde el aire
    const [r, g, b] = c.col; const lum = (r + g + b) / 3, rojo = r > g * 1.18 && r > b * 1.35 && lum > 70;
    const rect = orientada(pts); const llen = 4 * rect.hu * rect.hv; const llenado = c.ar / Math.max(llen, 1);
    const hastial = c.tec ? rect.hv > 1.1 : llenado > 0.8 && c.ar < 240 && rect.hv > 1.6;
    const tipoTecho = hastial ? K.ZINC : K.LOSA;      // todo es lamina de zinc: a dos aguas o casi plana
    const parapeto = 0;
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
    if (c.f) { let m = -2; for (let i = 0; i < n; i++) { const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n], L = Math.hypot(bx - ax, bz - az) || 1, p = ((bz - az) * c.f[0] - (bx - ax) * c.f[1]) / L; if (p > m) { m = p; frente = i; } } }
    // se puede entrar: casas de la zona con un frente donde cabe la puerta
    const abre = c.abierta && frente >= 0 && Math.hypot(pts[(frente + 1) % n][0] - pts[frente][0], pts[(frente + 1) % n][1] - pts[frente][1]) >= 1.9;
    const int = abre ? { piso, alto: dosPisos ? 2.65 : alto, paint, seed, rect, pts, frente, lados: [], muros: [], estorbos: [], losa: dosPisos || tipoTecho === K.LOSA, dos: dosPisos, puerta: null } : null;
    for (let i = 0; i < n; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n], L = Math.hypot(bx - ax, bz - az); if (L < 0.2) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L, nx = dz, nz = -dx; const N = [nx, 0, nz];
      const yb = (u) => Math.min(alturaMalla(ax + dx * u, az + dz * u) - 1.2, piso - 0.3);
      const P = (u, y, dep = 0) => [ax + dx * u - nx * dep, y, az + dz * u - nz * dep];
      const wInfo = [L, sPint, H, K.MURO];
      const rect = (u0, u1, v0, v1, ground) => {
        if (u1 - u0 < 0.004) return;
        const yA0 = ground ? yb(u0) : piso + v0, yB0 = ground ? yb(u1) : piso + v0, yT = piso + v1;
        A.quad(P(u0, yA0), P(u1, yB0), P(u1, yT), P(u0, yT), N, [u0, yA0 - piso], [u1, yB0 - piso], [u1, v1], [u0, v1], paint, wInfo);
      };
      // huecos
      const huecos = [];
      if (c.tipo === 'iglesia') {
        if (i === frente) { huecos.push({ tipo: 'puerta', u0: L / 2 - 0.95, u1: L / 2 + 0.95, v0: 0.04, v1: 2.9, s: 1 }); for (const [u, s] of [[1.4, 0], [L - 1.4, 2]]) huecos.push({ tipo: 'ventana', u0: u - 0.4, u1: u + 0.4, v0: 1.5, v1: 3.2, s, estilo: 0 }); }
        else if (L > 10) for (let s = 0; s < 5; s++) { const cu = L / 5 * (s + 0.5); huecos.push({ tipo: 'ventana', u0: cu - 0.55, u1: cu + 0.55, v0: 1.3, v1: 3.4, s, estilo: 0 }); }
      } else if (c.tipo === 'aula' && i === frente) {
        const ns = Math.max(3, Math.floor(L / 2.6)), sp = L / ns;
        for (let s = 0; s < ns; s++) { const cu = sp * (s + 0.5); if (c.pisos === 2) huecos.push({ tipo: 'ventana', u0: cu - 0.8, u1: cu + 0.8, v0: 3.7, v1: 5.0, s, estilo: 0 }); if (s === 1 || (ns > 5 && s === ns - 2)) huecos.push({ tipo: 'puerta', u0: cu - 0.55, u1: cu + 0.55, v0: 0.04, v1: 2.3, s }); else huecos.push({ tipo: 'ventana', u0: cu - 0.8, u1: cu + 0.8, v0: 1.0, v1: 2.4, s, estilo: 0 }); }
      } else if (L >= 1.9 && !meds[i]) {
        const esFrente = i === frente;
        const ns = Math.max(1, Math.floor((L - 0.5) / (esFrente ? 2.2 : 2.7)));
        const sp = L / ns; const slotPuerta = esFrente ? Math.floor(rnd(seed, 20 + i) * ns) : (L > 3.4 && rnd(seed, 30 + i) < 0.25 ? Math.floor(rnd(seed, 31 + i) * ns) : -1);
        const wv = 0.95 + rnd(seed, 9) * 0.35, hv = 1.1 + rnd(seed, 10) * 0.22, sill = 0.92 + rnd(seed, 11) * 0.14;
        const estilo = rnd(seed, 12 + i);
        for (let s = 0; s < ns; s++) {
          const cu = sp * (s + 0.5);
          if (dosPisos && esFrente && s === Math.floor(ns / 2)) huecos.push({ tipo: 'puerta', u0: cu - 0.5, u1: cu + 0.5, v0: 2.78, v1: 4.85, s });
          else if (dosPisos && L - 0.5 > wv) huecos.push({ tipo: 'ventana', u0: cu - wv / 2, u1: cu + wv / 2, v0: 2.75 + sill, v1: 2.75 + sill + hv, s, estilo: estilo + 0.1 });
          if (s === slotPuerta) huecos.push({ tipo: 'puerta', u0: cu - 0.5, u1: cu + 0.5, v0: 0.04, v1: 2.12, s });
          else if (L - 0.5 > wv) huecos.push({ tipo: 'ventana', u0: cu - wv / 2, u1: cu + wv / 2, v0: sill, v1: sill + hv, s, estilo });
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
      // tablas clavadas en las ventanas rotas
      if (!c.tipo) for (const h of huecos) {
        if (h.tipo !== 'ventana') continue; const s = seed * 17 + i * 5 + h.s; if (rnd(s, 1) > 0.3) continue;
        const n = 2 + Math.floor(rnd(s, 2) * 3);
        for (let k = 0; k < n; k++) {
          const v = h.v0 + (h.v1 - h.v0) * (k + 0.3 + rnd(s, 3 + k) * 0.4) / n, g = (rnd(s, 9 + k) - 0.5) * 0.28, a = 0.07, w = h.u1 - h.u0 + 0.28;
          A.quad(P(h.u0 - 0.14, piso + v - g, -0.045), P(h.u1 + 0.14, piso + v + g, -0.045), P(h.u1 + 0.14, piso + v + g + 0.13, -0.045), P(h.u0 - 0.14, piso + v - g + 0.13, -0.045), N, [0, 0], [w, 0], [w, 0.13], [0, 0.13], [1, 1, 1], [w, a, 0.13, K.PUERTA]);
        }
      }
      if (c.tipo === 'aula' && c.pisos === 2 && i === frente) this.fachada(A, c, { ax, az, dx, dz, nx, nz, L }, piso, alto, true, seed, paint);
      // puntales de madera sosteniendo el muro
      if (!c.tipo && !meds[i] && L > 2.4 && rnd(seed * 13 + i, 1) < 0.2) for (const u of [0.35, L - 0.35]) {
        if (huecos.some(h => u > h.u0 - 0.25 && u < h.u1 + 0.25)) continue;
        const pie = P(u + (rnd(seed + i, 5) - 0.5) * 0.3, 0, -0.95);
        palo(A, [pie[0], alturaMalla(pie[0], pie[2]) - 0.6, pie[2]], P(u, piso + 1.9 + rnd(seed + i, 6) * 0.5, -0.05), 0.045);
      }
      // latas clavadas tapando huecos del muro
      if (!c.tipo && !meds[i] && L > 2) for (let k = 0; k < 3; k++) {
        const s = seed * 31 + i * 7 + k; if (rnd(s, 1) > 0.34) continue;
        const w = 0.55 + rnd(s, 2) * 0.6, alt = 0.6 + rnd(s, 3) * 1.0, u = 0.1 + rnd(s, 4) * Math.max(0, L - w - 0.2), v = rnd(s, 5) < 0.55 ? 0.02 : rnd(s, 6) * (H - alt - 0.1);
        if (huecos.some(h => u + w > h.u0 - 0.1 && u < h.u1 + 0.1 && v + alt > h.v0 - 0.1 && v < h.v1 + 0.1)) continue;
        const g = (rnd(s, 7) - 0.5) * 0.16, out = (j) => -0.03 - rnd(s, 8 + j) * 0.05;
        this.lamina(A, [P(u, piso + v + alt + g, out(0)), P(u + w, piso + v + alt - g, out(1)), P(u + w + g * 0.5, piso + v - g, out(2)), P(u + g * 0.5, piso + v + g, out(3))], N, w, alt, s, !!A.detalle);
      }
      if (!c.tipo && i === frente && L > 2.6 && !meds[i]) this.fachada(A, c, { ax, az, dx, dz, nx, nz, L }, piso, alto, dosPisos, seed, paint);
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
          for (let g = 1; g <= ng; g++) caja(A, p.x + nx * (0.17 + 0.29 * g), p.z + nz * (0.17 + 0.29 * g), dx, dz, 1.35, 0.3, piso - caida - 1.6, piso - (caida * g) / (ng + 1), [0.36, 0.35, 0.32]);
        }
        seg(u, L);
      }
    }
    c.int = int;
    if (int) int.tipo = c.tipo;
    if (c.tipo === 'iglesia' && int) {        // espadaña y cruz sobre la entrada
      const l = int.lados.find((_, k) => k === frente) || int.lados[0], um = l.L / 2, x = l.ax + l.dx * um - l.nx * 0.16, z = l.az + l.dz * um - l.nz * 0.16, y = piso + alto, blanco = [0.62, 0.58, 0.46];
      caja(A, x, z, l.dx, l.dz, 3.0, 0.32, y - 0.1, y + 2.4, blanco); caja(A, x, z, l.dx, l.dz, 1.7, 0.32, y + 2.4, y + 3.6, blanco);
      caja(A, x, z, l.dx, l.dz, 0.14, 0.12, y + 3.6, y + 5.0, [0.08, 0.05, 0.03]); caja(A, x, z, l.dx, l.dz, 0.7, 0.12, y + 4.35, y + 4.53, [0.08, 0.05, 0.03]);
    }
    // techo
    A.tono = { g: 2, z: 3, w: 4, r: 5, a: 6, v: 7, m: 8 }[c.tec] || 1;
    if (c.tec === 'x') { /* quedó sin techo */ }
    else if (tipoTecho === K.LOSA) this.losa(A, c, pts, piso + alto, seed, rect);
    else this.dosAguas(A, c, rect, piso + alto, seed, paint, sPint, H);
  }

  // lo que sobresale de la pared: zócalo pintado, columnas, viga de amarre, rejas y marcos con cuerpo
  relieve(A, m, huecos, seed, paint, sPint, trim) {
    const { L, P, N, piso, H, alto } = m, wi = [L, sPint, H, K.MURO];
    const caja = (u0, u1, v0, v1, s, col, inf = wi) => {
      const p = (u, v, d) => P(u, piso + v, d), uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
      A.quad(p(u0, v0, -s), p(u1, v0, -s), p(u1, v1, -s), p(u0, v1, -s), N, ...uv, col, inf);
      A.quad(p(u0, v1, -s), p(u1, v1, -s), p(u1, v1, 0), p(u0, v1, 0), [0, 1, 0], ...uv, col, inf);
      A.quad(p(u0, v0, -s), p(u0, v1, -s), p(u0, v1, 0), p(u0, v0, 0), [-N[2], 0, N[0]], ...uv, col, inf);
      A.quad(p(u1, v0, -s), p(u1, v1, -s), p(u1, v1, 0), p(u1, v0, 0), [N[2], 0, -N[0]], ...uv, col, inf);
    };
    const concreto = [0.36, 0.34, 0.30], puertas = huecos.filter(h => h.tipo === 'puerta' && h.v0 < 1).sort((a, b) => a.u0 - b.u0);
    if (rnd(seed, 70) < 0.62) {                                     // zócalo pintado de otro color
      const tono = [[0.36, 0.07, 0.04], [0.03, 0.09, 0.24], [0.05, 0.17, 0.09], [0.14, 0.13, 0.12], [0.45, 0.22, 0.04]][Math.floor(rnd(seed, 71) * 5)];
      const zh = 0.5 + rnd(seed, 72) * 0.5; let u = 0;
      for (const h of puertas) { if (h.u0 - u > 0.05) caja(u, h.u0 - 0.09, -0.4, zh, 0.035, tono); u = h.u1 + 0.09; }
      if (L - u > 0.05) caja(u, L, -0.4, zh, 0.035, tono);
    }
    if (rnd(seed, 73) < 0.55) { caja(0, 0.2, -0.3, alto, 0.055, concreto); caja(L - 0.2, L, -0.3, alto, 0.055, concreto); caja(0, L, alto - 0.2, alto, 0.075, concreto); }
    const reja = [[0.62, 0.62, 0.58], [0.04, 0.10, 0.30], [0.09, 0.05, 0.03]][Math.floor(rnd(seed, 74) * 3)], mi = [1, 0.2, 1, K.MARCO];
    for (const h of huecos) {
      if (h.tipo !== 'ventana') { caja(h.u0 - 0.09, h.u0, h.v0, h.v1 + 0.09, 0.045, reja, mi); caja(h.u1, h.u1 + 0.09, h.v0, h.v1 + 0.09, 0.045, reja, mi); caja(h.u0 - 0.09, h.u1 + 0.09, h.v1, h.v1 + 0.09, 0.045, reja, mi); continue; }
      const a = h.u0, b = h.u1, c = h.v0, d = h.v1, t = 0.055;
      caja(a - t, a, c, d, 0.05, reja, mi); caja(b, b + t, c, d, 0.05, reja, mi); caja(a - t, b + t, d, d + t, 0.05, reja, mi);
      caja(a - 0.11, b + 0.11, c - 0.09, c, 0.11, concreto);       // antepecho
      caja(a - 0.11, b + 0.11, d + t, d + t + 0.11, 0.07, concreto); // dintel
      const n = Math.max(1, Math.round((b - a) / 0.34));
      for (let k = 1; k < n; k++) { const u = a + (b - a) * k / n; caja(u - 0.014, u + 0.014, c, d, 0.028, reja, mi); }
      for (const f of [0.34, 0.66]) caja(a, b, c + (d - c) * f - 0.012, c + (d - c) * f + 0.012, 0.034, reja, mi);
    }
  }

  // balcón con baranda en las de dos pisos; corredor con lata y horcones en las de uno
  fachada(A, c, l, piso, alto, dos, seed, paint) {
    const { ax, az, dx, dz, nx, nz, L } = l;
    if (!dos && rnd(seed, 60) > 0.55) return;
    const W = (u, o) => [ax + dx * u + nx * o, az + dz * u + nz * o];
    const fondo = dos ? 1.0 : 1.35;
    for (let u = 0.1; u <= L; u += 0.6) for (const o2 of [0.3, fondo * 0.6, fondo + 0.35]) { const [x, z] = W(u, o2); if (this.ocupado(x, z, c)) return; }
    if (this.cercaVia(...W(L / 2, fondo), 12)[0] < 1.3) return;
    const cemento = [0.30, 0.29, 0.26], madera = [0.13, 0.085, 0.05], color = rnd(seed, 61) < 0.45 ? [0.70, 0.68, 0.62] : rnd(seed, 62) < 0.5 ? madera : paint;
    const pieza = (u, o, ancho, hondo, y0, y1, col) => { const [x, z] = W(u, o); caja(A, x, z, dx, dz, ancho, hondo, y0, y1, col); };
    const n = Math.max(2, Math.round(L / 2.4) + 1), uk = (k) => 0.12 + (L - 0.24) * k / (n - 1);
    const poste = (u, o, y1) => { const [x, z] = W(u, o); palo(A, [x, alturaMalla(x, z) - 0.6, z], [x, y1, z], dos ? 0.085 : 0.06); };
    if (dos) {
      const y = piso + 2.62;
      pieza(L / 2, fondo / 2, L, fondo, y, y + 0.15, cemento);
      for (let k = 0; k < n; k++) { poste(uk(k), fondo - 0.1, y); if (rnd(seed, 63) < 0.6) pieza(uk(k), fondo - 0.1, 0.1, 0.1, y + 0.15, piso + alto, color); }
      const riel = (u0, o0, u1, o1) => { const L2 = Math.hypot(u1 - u0, o1 - o0), m = Math.max(1, Math.round(L2 / 0.16)), eje = Math.abs(o1 - o0) < 0.01;
        for (const h of [0.24, 1.05]) pieza((u0 + u1) / 2, (o0 + o1) / 2, eje ? L2 : 0.07, eje ? 0.07 : L2, y + h, y + h + 0.07, color);
        for (let k = 0; k <= m; k++) if (rnd(seed * 3 + k, 64) > 0.04) pieza(u0 + (u1 - u0) * k / m, o0 + (o1 - o0) * k / m, 0.045, 0.045, y + 0.15, y + 1.07, color); };
      riel(0.04, fondo - 0.04, L - 0.04, fondo - 0.04); riel(0.04, 0.04, 0.04, fondo - 0.04); riel(L - 0.04, 0.04, L - 0.04, fondo - 0.04);
    }
    // cubierta de lata inclinada sobre el balcón o el corredor
    const yAlto = piso + (dos ? alto - 0.05 : Math.min(alto - 0.05, 2.5)), yBajo = yAlto - (dos ? 0.3 : 0.32);
    for (let u = -0.1; u < L - 0.05; u += 1.5) {
      const w = Math.min(1.5, L + 0.1 - u), s = seed * 71 + Math.round(u * 10), j = (k) => (rnd(s, k) - 0.5) * 0.07;
      const V = (uu, o, y) => { const [x, z] = W(uu, o); return [x, y, z]; };
      this.lamina(A, [V(u, -0.02, yAlto + j(1)), V(u + w + 0.04, -0.02, yAlto + j(2)), V(u + w + 0.04, fondo + 0.2, yBajo + j(3)), V(u, fondo + 0.2, yBajo + j(4))], [nx * 0.2, 0.98, nz * 0.2], w, fondo + 0.25, s, !!A.detalle);
    }
    if (!dos) for (let k = 0; k < n; k++) poste(uk(k), fondo, yBajo);
    pieza(L / 2, fondo, L, 0.09, yBajo - 0.1, yBajo - 0.01, madera);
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

  // una lamina acanalada: esquinas en el plano (ancho x largo); ondas reales en las casas de cerca
  lamina(A, q, n, w, l, seed, ondas) {
    const inf = [ondas ? 0 : 1, rnd(seed, 1), A.tono || 1, K.ZINC], col = [1, 1, 1];
    const ux = q[1][0] - q[0][0], uy = q[1][1] - q[0][1], uz = q[1][2] - q[0][2], lu = Math.hypot(ux, uy, uz) || 1, T = [ux / lu, uy / lu, uz / lu];
    const N = ondas ? Math.max(6, Math.round(w / 0.15) * 4) : 1;
    const punto = (a, b) => { const k = a / N, p = [0, 1, 2].map(i => (q[0][i] * (1 - k) + q[1][i] * k) * (1 - b) + (q[3][i] * (1 - k) + q[2][i] * k) * b);
      const f = k * w * 41.9, h = ondas ? 0.019 * (Math.sin(f) + 1) : 0, d = ondas ? 0.019 * 41.9 * Math.cos(f) : 0;
      const m = [n[0] - T[0] * d, n[1] - T[1] * d, n[2] - T[2] * d], lm = Math.hypot(...m);
      return { p: [p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h], n: [m[0] / lm, m[1] / lm, m[2] / lm], uv: [k * w, (1 - b) * l] }; };
    for (let a = 0; a < N; a++) {
      const v = [punto(a, 0), punto(a + 1, 0), punto(a + 1, 1), punto(a, 1)];
      for (const i of [0, 1, 2, 0, 2, 3]) A.v(v[i].p, v[i].n, v[i].uv, col, inf);
    }
  }

  // cubre una pendiente con laminas traslapadas, corridas y levantadas; plano(u, t) con t de arriba hacia abajo
  cubrir(A, plano, u0, u1, largo, n, seed, ondas, filtro) {
    let k = seed * 101;
    const filas = Math.max(1, Math.round(largo / 1.7)), paso = largo / filas;
    for (let f = 0; f < filas; f++) {
      for (let u = u0; u < u1 - 0.15;) {
        k++; const w = Math.min(0.72 + rnd(k, 2) * 0.3, u1 - u + 0.12), corre = (rnd(k, 3) - 0.5) * 0.3, giro = (rnd(k, 4) - 0.5) * 0.16;
        const t0 = Math.max(0, f * paso - 0.12 + corre * 0.4), t1 = (f + 1) * paso + (f === filas - 1 ? rnd(k, 5) * 0.28 - 0.04 : 0.06 + corre * 0.3);
        const alza = (i) => 0.012 + (filas - 1 - f) * 0.022 + Math.pow(rnd(k, 6 + i), 5) * 0.16;
        const esq = (du, t, i) => { const p = plano(u + du, t / largo); return [p[0] + n[0] * alza(i), p[1] + n[1] * alza(i), p[2] + n[2] * alza(i)]; };
        if (!filtro || filtro(u + w / 2, (t0 + t1) / 2 / largo)) this.lamina(A, [esq(-0.04 + giro, t0, 0), esq(w + giro, t0, 1), esq(w - giro, t1, 2), esq(-0.04 - giro, t1, 3)], n, w, t1 - t0, k, ondas);
        u += w - 0.06;
      }
    }
  }

  dosAguas(A, c, r, eaveY, seed, paint, sPint, H) {
    const slope = 0.24 + rnd(seed, 41) * 0.07, o = c.tec ? 0.22 : 0.3 + rnd(seed, 42) * 0.25;
    const { ex, ez, hu, hv, cx, cz } = r;
    const ridge = eaveY + hv * slope + 0.04, ye = ridge - slope * (hv + o), HU = hu + o, HV = hv + o;
    const pt = (u, v, y) => [cx + ex[0] * u + ez[0] * v, y, cz + ex[1] * u + ez[1] * v];
    const largo = Math.hypot(HV, ridge - ye), oscuro = [0.05, 0.035, 0.025];
    for (const s of [-1, 1]) {
      const nx = ez[0] * s * slope, nz = ez[1] * s * slope, nl = Math.hypot(nx, 1, nz), n = [nx / nl, 1 / nl, nz / nl];
      const plano = (u, t) => pt(u, s * HV * t, ridge + (ye - ridge) * t);
      // tapa continua por debajo, para que no queden rendijas
      const bajo = (u, t) => { const q = plano(u, t); return [q[0], q[1] - 0.09, q[2]]; };
      A.quad(bajo(-HU + 0.08, 0), bajo(HU - 0.08, 0), bajo(HU - 0.08, 0.95), bajo(-HU + 0.08, 0.95), n.map(v => -v), [0, 0], [1, 0], [1, 1], [0, 1], oscuro, [1, rnd(seed, 44), 1, K.CUMBRERA]);
      this.cubrir(A, plano, -HU, HU, largo, n, seed * 2 + (s > 0 ? 1 : 0), !!A.detalle);
      // lo que les ponen encima para que el viento no las levante
      for (let i = 0; i < 4; i++) if (rnd(seed * 3 + i, s + 5) < (c.tec ? 0.12 : 0.45)) { const u = (rnd(seed, 60 + i + s) - 0.5) * 2 * hu, t = 0.2 + rnd(seed, 70 + i + s) * 0.7, p = plano(u, t); c.sobre.push([p[0], p[1] + 0.07, p[2], rnd(seed, 80 + i + s)]); }
    }
    // caballete oxidado
    for (const s of [-1, 1]) this.lamina(A, [pt(-HU, 0, ridge + 0.13), pt(HU, 0, ridge + 0.13), pt(HU, s * 0.2, ridge + 0.07), pt(-HU, s * 0.2, ridge + 0.07)], [ez[0] * s * 0.28, 0.96, ez[1] * s * 0.28], 2 * HU, 0.2, seed * 5 + s, false);
    const wi = [hv * 2, sPint, H, K.MURO];
    for (const s of [-1, 1]) A.tri(pt(s * hu, -hv, eaveY), pt(s * hu, hv, eaveY), pt(s * hu, 0, eaveY + hv * slope), [ex[0] * s, 0, ex[1] * s], [0, H], [hv * 2, H], [hv, H + hv * slope], paint, wi);
  }

  losa(A, c, pts, y, seed, r) {
    const idx = THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), []);
    const inf = [1, rnd(seed, 47), 1, K.CUMBRERA];
    for (const [a, b, d] of idx) A.tri([pts[a][0], y, pts[a][1]], [pts[b][0], y, pts[b][1]], [pts[d][0], y, pts[d][1]], [0, 1, 0], pts[a], pts[b], pts[d], [0.05, 0.035, 0.025], inf);
    const { ex, ez, hu, hv, cx, cz } = r, cae = 0.06;
    const xz = (u, v) => [cx + ex[0] * u + ez[0] * v, cz + ex[1] * u + ez[1] * v];
    const largo = 2 * hv + 0.3;
    const plano = (u, t) => { const [x, z] = xz(u, -hv - 0.15 + largo * t); return [x, y + 0.03 + (1 - t) * largo * cae, z]; };
    const n = [ez[0] * cae, 1, ez[1] * cae], nl = Math.hypot(...n);
    this.cubrir(A, plano, -hu - 0.15, hu + 0.15, largo, n.map(v => v / nl), seed * 2, !!A.detalle, (u, t) => dentro(pts, ...xz(u, -hv - 0.15 + largo * t)));
    for (let i = 0; i < 6; i++) { const u = (rnd(seed, 60 + i) - 0.5) * 2 * hu, t = rnd(seed, 70 + i), [x, z] = xz(u, -hv + 2 * hv * t); if (rnd(seed, 80 + i) < 0.6 && dentro(pts, x, z)) c.sobre.push([x, plano(u, t)[1] + 0.07, z, rnd(seed, 90 + i)]); }
  }
}
