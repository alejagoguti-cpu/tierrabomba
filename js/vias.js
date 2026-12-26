import * as THREE from 'three';
import { alturaEn } from './geo.js';

const ANCHO = { secondary: 6.6, tertiary: 5.6, residential: 4.4, unclassified: 3.8, service: 3.2, track: 3.2, pedestrian: 3.2, path: 1.1, footway: 1.3, steps: 1.5 };
const lin = (v) => Math.pow(v / 255, 2.2);

function promedio(img) {                       // color medio (lineal) de una textura, para que el detalle no cambie el tono
  const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 16, 16);
  const d = x.getImageData(0, 0, 16, 16).data; let r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += lin(d[i]); g += lin(d[i + 1]); b += lin(d[i + 2]); }
  const n = d.length / 4; return [r / n, g / n, b / n];
}

// Cintas de via apoyadas en el relieve, con el color real que se ve en la imagen y el detalle del material.
export class Vias {
  constructor(escena, datos) {
    const cargador = new THREE.TextureLoader();
    const tex = (u) => new Promise((res) => cargador.load(u, (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; res(t); }));
    this.escena = escena; this.datos = datos; this.listo = Promise.all([tex('g/tex/concreto_diff.jpg'), tex('g/tex/laterita_diff.jpg'), tex('g/tex/adoquin_diff.jpg')]).then(([c, l, a]) => { this.armar(c, l, a); });
  }

  armar(tc, tl, ta) {
    const mats = { concreto: this.material(tc), tierra: this.material(tl), adoquin: this.material(ta) };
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
      const m = mats[k]; const media = m.userData.media;
      const pos = [], nor = [], uv = [], col = [], al = [], idx = [];
      for (const { v, w, peatonal } of acum[k]) {
        // remuestrear cada 2,5 m
        const P = []; for (let i = 0; i + 1 < v.p.length; i += 2) P.push([v.p[i] / 10, v.p[i + 1] / 10]);
        const S = [P[0]];
        for (let i = 1; i < P.length; i++) { const [x0, z0] = P[i - 1], [x1, z1] = P[i], L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / 2.5)); for (let q = 1; q <= n; q++) S.push([x0 + ((x1 - x0) * q) / n, z0 + ((z1 - z0) * q) / n]); }
        if (S.length < 2) continue;
        const sat = [lin(v.c[0]) * 1.18, lin(v.c[1]) * 1.18, lin(v.c[2]) * 1.18];
        const cf = [Math.min(1.6, sat[0] / media[0]) * 0.92, Math.min(1.6, sat[1] / media[1]) * 0.92, Math.min(1.6, sat[2] / media[2]) * 0.92];
        const base = pos.length / 3; let d = 0;
        for (let i = 0; i < S.length; i++) {
          const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)];
          let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
          const nx = -tz, nz = tx; if (i > 0) d += Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1]);
          const hw = (peatonal ? w * 0.5 : w * 0.5), bor = peatonal ? 0.35 : 0.3;
          const offs = [-(hw + bor), -hw, hw, hw + bor], alfa = [0, 1, 1, 0];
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

  material(tex) {
    const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.95, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    m.userData.media = promedio(tex.image);
    m.customProgramCacheKey = () => 'vias-tb';
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aA; varying float vA;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = aA;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vA;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= smoothstep(0.0, 1.0, vA) * (1.0 - 0.7 * smoothstep(120.0, 600.0, length(vViewPosition)));');
    };
    return m;
  }
}
