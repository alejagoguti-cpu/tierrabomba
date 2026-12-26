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
      const pos = [], nor = [], uv = [], col = [], al = [], idx = [];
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
          const alfa = tapada ? [0, 0, 0, 0] : [0, 1, 1, 0];
          for (let q = 0; q < 4; q++) {
            const x = S[i][0] + nx * offs[q], z = S[i][1] + nz * offs[q];
            const y = Math.max(alturaEn(x, z), 0.02) + 0.045;
            pos.push(x, y, z);
            const e = 1.2; const hx = alturaEn(x + e, z) - alturaEn(x - e, z), hz = alturaEn(x, z + e) - alturaEn(x, z - e); const nl = Math.hypot(hx, 2 * e, hz);
            nor.push(-hx / nl, (2 * e) / nl, -hz / nl); uv.push(x * 0.32, z * 0.32); col.push(cf[0], cf[1], cf[2]); al.push(alfa[q]);
          }
          if (i > 0) { const a0 = base + (i - 1) * 4, b0 = base + i * 4; for (let q = 0; q < 3; q++) { idx.push(a0 + q, b0 + q, b0 + q + 1, a0 + q, b0 + q + 1, a0 + q + 1); } }
        }
      }
      if (!pos.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(al, 1));
      g.setIndex(idx); g.computeBoundingSphere();
      const me = new THREE.Mesh(g, m); me.renderOrder = 1; me.receiveShadow = true; me.matrixAutoUpdate = false; this.escena.add(me); this.mallas.push(me);
    }
  }

  material(capa) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    m.customProgramCacheKey = () => 'vias-pbr-' + capa;
    m.onBeforeCompile = (sh) => {
      unifPBR(sh);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
attribute float aA; varying float vA; varying vec3 vWw;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vA = aA; vWw = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
varying float vA; varying vec3 vWw;
${PBR_GLSL}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 tpv = vWw.xz * 0.37; vec3 rN = pN(${capa}, tpv); vec3 rC = pC(${capa}, tpv);
        float dfar = length(vViewPosition);
        float kv = 1.0 - smoothstep(25.0, 260.0, dfar);
        diffuseColor.rgb *= mix(1.0, clamp(lumOf(rC) / uLumA[${capa}], 0.45, 1.7), 0.9 * kv);
        diffuseColor.a *= smoothstep(0.0, 1.0, vA) * (1.0 - 0.75 * smoothstep(140.0, 650.0, dfar));`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = clamp(rN.z * 1.1, 0.55, 1.0);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal = normalize(normal + (viewMatrix * vec4(rN.x * 2.0 - 1.0, 0.0, rN.y * 2.0 - 1.0, 0.0)).xyz * 0.9 * kv);`);
    };
    return m;
  }
}
