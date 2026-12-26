import * as THREE from 'three';
import { alturaEn } from './geo.js';
import { PBR_GLSL, unifPBR } from './pbr.js';

const ANCHO = { secondary: 6.6, tertiary: 5.6, residential: 4.4, unclassified: 3.8, service: 3.2, track: 3.2, pedestrian: 3.2, path: 1.1, footway: 1.3, steps: 1.5 };
const lin = (v) => Math.pow(v / 255, 2.2);

function promedio(img) {                       // color medio (lineal) de una textura, para que el detalle no cambie el tono
  const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 16, 16);
  const d = x.getImageData(0, 0, 16, 16).data; let r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += lin(d[i]); g += lin(d[i + 1]); b += lin(d[i + 2]); }
  const n = d.length / 4; return [r / n, g / n, b / n];
}

// Cintas de via apoyadas en el relieve, con el color real que se ve en la imagen y el detalle del material.
export class Vias {
  constructor(escena, datos, casas) {
    this.escena = escena; this.datos = datos; this.casas = casas; this.armar();
  }

  armar() {
    const mats = { concreto: this.material(6), tierra: this.material(7), adoquin: this.material(6) };
    const acum = { concreto: [], tierra: [], adoquin: [] };
    for (const v of this.datos) {
      const w = ANCHO[v.t]; if (!w) continue;
      const peatonal = v.t === 'path' || v.t === 'footway' || v.t === 'steps';
      let clase = 'concreto';
      const [r, g, b] = v.c, lum = (r + g + b) / 3;
      if (v.s === 'concrete' || v.s === 'asphalt' || v.s === 'paved') clase = 'concreto';
      else if (v.s === 'earth' || v.s === 'unpaved' || v.s === 'ground' || v.s === 'dirt' || v.s === 'sand' || v.t === 'track' || peatonal) clase = 'tierra';
      else clase = (lum > 140 && Math.abs(r - b) < 40) ? 'concreto' : 'tierra';
      if (v.s === 'paving_stones' || v.s === 'cobblestone' || v.s === 'sett') clase = 'adoquin';
      acum[clase].push({ v, w, peatonal });
    }
    this.mallas = [];
    for (const k of Object.keys(acum)) {
      const m = mats[k];
      const pos = [], nor = [], uv = [], col = [], al = [], at = [], idx = [];
      for (const { v, w, peatonal } of acum[k]) {
        // remuestrear cada 2,5 m
        const P = []; for (let i = 0; i + 1 < v.p.length; i += 2) P.push([v.p[i] / 10, v.p[i + 1] / 10]);
        const S = [P[0]];
        for (let i = 1; i < P.length; i++) { const [x0, z0] = P[i - 1], [x1, z1] = P[i], L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / 2.5)); for (let q = 1; q <= n; q++) S.push([x0 + ((x1 - x0) * q) / n, z0 + ((z1 - z0) * q) / n]); }
        if (S.length < 2) continue;
        const cf = [lin(v.c[0]) * 1.12, lin(v.c[1]) * 1.12, lin(v.c[2]) * 1.12];
        const base = pos.length / 3; let d = 0;
        for (let i = 0; i < S.length; i++) {
          const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)];
          let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
          const nx = -tz, nz = tx; if (i > 0) d += Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1]);
          const hw = (peatonal ? w * 0.5 : w * 0.5), bor = peatonal ? 0.35 : 0.3;
          const offs = [-(hw + bor), -hw, hw, hw + bor];
          const tapada = this.casas && (this.casas.ocupado(S[i][0], S[i][1], null) || this.casas.ocupado(S[i][0] + nx * hw * 0.8, S[i][1] + nz * hw * 0.8, null) || this.casas.ocupado(S[i][0] - nx * hw * 0.8, S[i][1] - nz * hw * 0.8, null));
          const alfa = tapada || Math.hypot(S[i][0] + 1012, S[i][1] + 4722) < 48 ? [0, 0, 0, 0] : [0, 1, 1, 0];
          for (let q = 0; q < 4; q++) {
            const x = S[i][0] + nx * offs[q], z = S[i][1] + nz * offs[q];
            const y = Math.max(alturaEn(x, z), 0.02) + 0.045;
            pos.push(x, y, z);
            const e = 1.2; const hx = alturaEn(x + e, z) - alturaEn(x - e, z), hz = alturaEn(x, z + e) - alturaEn(x, z - e); const nl = Math.hypot(hx, 2 * e, hz);
            nor.push(-hx / nl, (2 * e) / nl, -hz / nl); uv.push(x * 0.32, z * 0.32); col.push(cf[0], cf[1], cf[2]); al.push(alfa[q]); at.push(offs[q] / hw);
          }
          if (i > 0) { const a0 = base + (i - 1) * 4, b0 = base + i * 4; for (let q = 0; q < 3; q++) { idx.push(a0 + q, b0 + q + 1, b0 + q, a0 + q, a0 + q + 1, b0 + q + 1); } }
        }
      }
      if (!pos.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(al, 1)); g.setAttribute('aT', new THREE.Float32BufferAttribute(at, 1));
      g.setIndex(idx); g.computeBoundingSphere();
      const me = new THREE.Mesh(g, m); me.renderOrder = 1; me.receiveShadow = true; me.matrixAutoUpdate = false; this.escena.add(me); this.mallas.push(me);
    }
  }

  // andenes de cemento, levantados y rotos, a los lados de las calles del pueblo
  andenes(zx, zz, R) {
    const P = [], N = [], U = [], I = this.casas;
    const quad = (p, n, u) => { for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...p[i]); N.push(...n); U.push(...u[i]); } };
    let s = 1; const az = (k) => { const x = Math.sin(k * 127.1) * 43758.5453; return x - Math.floor(x); };
    for (const [iv, v] of this.datos.entries()) {
      const w = ANCHO[v.t]; if (!w || /path|footway|steps|track/.test(v.t)) continue;
      const real = iv === 82;
      for (let k = 0; k + 3 < v.p.length; k += 2) {
        const x0 = v.p[k] / 10, z0 = v.p[k + 1] / 10, x1 = v.p[k + 2] / 10, z1 = v.p[k + 3] / 10, L = Math.hypot(x1 - x0, z1 - z0);
        if (L < 1 || Math.hypot(x0 - zx, z0 - zz) > R) continue;
        const dx = (x1 - x0) / L, dz = (z1 - z0) / L;
        // solo en algunas cuadras, de un lado, como en las fotos: el resto es tierra hasta la pared
        for (const lado of [-1, 1]) if (real ? lado === -1 : az(Math.round(x0 / 37) * 13 + Math.round(z0 / 37) * 7 + lado) < 0.04) for (let u = 0; u < L - 0.05; u += 2.4) {
          s++; const largo = Math.min(2.4, L - u); if (!real && az(s) < 0.2) continue;
          const d0 = w / 2 + 0.05, d1 = d0 + (real ? 2.3 : 0.95), alto = 0.075;
          const pt = (a, d, h) => { const x = x0 + dx * (u + a) - dz * d * lado, z = z0 + dz * (u + a) + dx * d * lado; return [x, Math.max(alturaEn(x, z), 0.02) + h, z]; };
          const m = pt(largo / 2, (d0 + d1) / 2, 0); if (I.ocupado(m[0], m[2], null) || alturaEn(m[0], m[2]) < 0.25 || Math.hypot(m[0] + 1012, m[2] + 4722) < 48) continue;
          const casa = pt(largo / 2, d1 + 1.6, 0), casa2 = pt(largo / 2, d1 + 3.4, 0); if (!real && !I.ocupado(casa[0], casa[2], null) && !I.ocupado(casa2[0], casa2[2], null)) continue;
          const g = 0, a = pt(0, d0, alto), b = pt(largo, d0, alto + g), c = pt(largo, d1, alto + g), d = pt(0, d1, alto);
          quad([a, b, c, d], [0, 1, 0], [[u, 0], [u + largo, 0], [u + largo, 0.95], [u, 0.95]]);
          quad([pt(0, d0, -0.03), pt(largo, d0, -0.03), b, a], [dz * lado, 0, -dx * lado], [[u, 0], [u + largo, 0], [u + largo, 0.18], [u, 0.18]]);
          quad([pt(largo, d1, -0.03), pt(0, d1, -0.03), d, c], [-dz * lado, 0, dx * lado], [[u, 0], [u + largo, 0], [u + largo, 0.18], [u, 0.18]]);
          quad([pt(0, d1, -0.03), pt(0, d0, -0.03), a, d], [-dx, 0, -dz], [[0, 0], [0.95, 0], [0.95, 0.18], [0, 0.18]]);
          quad([pt(largo, d0, -0.03), pt(largo, d1, -0.03), c, b], [dx, 0, dz], [[0, 0], [0.95, 0], [0.95, 0.18], [0, 0.18]]);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uvm', new THREE.Float32BufferAttribute(U, 2));
    const m = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });
    m.customProgramCacheKey = () => 'anden';
    m.onBeforeCompile = (sh) => {
      unifPBR(sh);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uvm; varying vec2 vU; varying vec3 vWa;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU = uvm; vWa = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
        .replace('#include <common>', `#include <common>\nvarying vec2 vU; varying vec3 vWa;\n${PBR_GLSL}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 cc = pC(21, vWa.xz * 0.5 + vWa.y);
        diffuseColor.rgb = vec3(0.56, 0.42, 0.30) * clamp(pow(lumOf(cc) / uLumA[21], 0.7), 0.5, 1.4);
        // la tierra de la calle se le monta encima, sobre todo en los bordes
        vec3 ar = pC(26, vWa.xz * 0.27);
        float borde = smoothstep(0.72, 1.0, abs(fract(vU.y / 2.3) - 0.5) * 2.0);
        float tierra = smoothstep(0.75, 1.2, lumOf(pC(12, vWa.xz * 0.17)) / uLumA[12] + borde * 0.45);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.47, 0.262, 0.122) * clamp(pow(lumOf(ar) / uLumA[26], 0.7), 0.42, 1.75), tierra * 0.85);`);
    };
    const me = new THREE.Mesh(g, m); me.castShadow = me.receiveShadow = true; me.renderOrder = 2; this.escena.add(me);
  }

  material(capa) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, transparent: true, depthWrite: false });
    m.customProgramCacheKey = () => 'vias-arena-' + capa;
    m.onBeforeCompile = (sh) => {
      unifPBR(sh);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
attribute float aA; attribute float aT; varying float vA; varying float vT; varying vec3 vWw;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vA = aA; vT = aT; vWw = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
varying float vA; varying float vT; varying vec3 vWw;
${PBR_GLSL}
float hV(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnV(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hV(i), hV(i + vec2(1, 0)), f.x), mix(hV(i + vec2(0, 1)), hV(i + vec2(1, 1)), f.x), f.y); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 tpv = vWw.xz * 0.37; vec3 rN = pN(${capa}, tpv); vec3 rC = pC(${capa}, tpv);
        float dfar = length(vViewPosition);
        float kv = 1.0 - smoothstep(25.0, 260.0, dfar);
        diffuseColor.rgb *= mix(1.0, clamp(lumOf(rC) / uLumA[${capa}], 0.45, 1.7), 0.9 * kv);
        float cerca = 1.0;
        float arenoso = ${capa === 7 ? '1.0' : 'smoothstep(0.34, 0.55, vnV(vWw.xz * 0.3 + 2.0) * 0.65 + vnV(vWw.xz * 2.1) * 0.35)'};
        vec3 cc = pC(21, vWw.xz * 0.4), ca = pC(25, vWw.xz * 0.45), nb = mix(pN(21, vWw.xz * 0.4), pN(26, vWw.xz * 0.27), arenoso);
        vec3 cemento = vec3(0.42, 0.39, 0.32) * clamp(pow(lumOf(cc) / uLumA[21], 0.55), 0.55, 1.35);
        vec2 losa = abs(fract(vWw.xz / 3.0) - 0.5) * 3.0; cemento *= 1.0 - 0.35 * (1.0 - smoothstep(0.004, 0.018, min(losa.x, losa.y)));
        float tl = lumOf(pC(26, vWw.xz * 0.27)) / uLumA[26], tg = vnV(vWw.xz * 0.11) * 0.65 + vnV(vWw.xz * 0.47) * 0.35;
        vec3 arena = vec3(0.47, 0.262, 0.122) * clamp(pow(tl, 0.7), 0.42, 1.75);
        arena = mix(arena, vec3(0.46, 0.40, 0.31) * clamp(pow(tl, 0.4), 0.6, 1.5), smoothstep(2.1, 3.6, tl) * 0.8);          // piedras
        arena *= mix(1.0, 0.55, smoothstep(0.60, 0.76, tg));                                                                  // manchas húmedas
        arena = mix(arena, vec3(0.62, 0.45, 0.27), smoothstep(0.55, 0.30, tg) * 0.45);                                        // polvo claro
        float huella = 1.0 - smoothstep(0.05, 0.22, abs(abs(vT + (vnV(vWw.xz * 0.2) - 0.5) * 0.5) - 0.42));
        arena *= 1.0 - 0.22 * huella * (0.5 + vnV(vWw.xz * 1.7));
        float punta = step(-1450.0, vWw.x) * step(vWw.x, -450.0) * step(-4900.0, vWw.z) * step(vWw.z, -3900.0);
        arena = mix(arena, vec3(0.30, 0.228, 0.148) * clamp(pow(lumOf(pC(27, vWw.xz * 0.42)) / uLumA[27], 1.15), 0.4, 1.8) * (0.85 + 0.3 * tg), punta * 0.9);
        float monte = smoothstep(0.62, 0.95, abs(vT)) * smoothstep(0.48, 0.68, vnV(vWw.xz * 0.9) * 0.6 + vnV(vWw.xz * 3.7) * 0.4);
        arena = mix(arena, vec3(0.085, 0.13, 0.028) * clamp(tl, 0.5, 1.8), monte);                                           // pasto en la orilla
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(cemento, arena, arenoso), cerca);
        diffuseColor.a *= smoothstep(0.0, 1.0, vA) * (1.0 - 0.75 * smoothstep(140.0, 650.0, dfar));`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = clamp(nb.z * 1.1, 0.55, 1.0);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal = normalize(normal + (viewMatrix * vec4(nb.x * 2.0 - 1.0, 0.0, nb.y * 2.0 - 1.0, 0.0)).xyz * 1.1 * cerca);`);
    };
    return m;
  }
}
