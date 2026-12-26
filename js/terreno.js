import * as THREE from 'three';
import { G, alturaEn } from './geo.js';
import { PBR_GLSL, unifPBR } from './pbr.js';

// Relieve en piezas de 2048 px (~2,4 km). Cada pieza lleva su imagen satelital: miniatura (1024) siempre,
// 2048 solo cuando la camara esta cerca, para no pasar de la memoria de video.
export class Terreno {
  constructor(escena, renderer) {
    this.escena = escena; this.renderer = renderer;
    this.piezas = [];
    this.cargador = new THREE.TextureLoader();
    this.aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const m = G.meta;
    this.S = m.pieza * m.mpp;                    // lado de una pieza (m)
    const N = 256, step = m.pieza / N;           // 8 px
    // topologia comun
    const idx = new Uint32Array(N * N * 6); let k = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
      idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d;
    }
    this.idx = new THREE.BufferAttribute(idx, 1);
    const det = (n) => { const t = this.cargador.load(n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.aniso; return t; };
    this.detPasto = det('g/tex/cesped_diff.jpg');
    this.detArena = det('g/tex/laterita_diff.jpg');
    for (let pj = 0; pj < m.pny; pj++) for (let pi = 0; pi < m.pnx; pi++) this.crear(pi, pj, N);
    this.grupo = new THREE.Group(); this.piezas.forEach(p => this.grupo.add(p.malla)); escena.add(this.grupo);
    this.t = 0;
  }

  material(tex) {
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.96, metalness: 0 });
    mat.customProgramCacheKey = () => 'terreno-pbr';
    mat.onBeforeCompile = (sh) => {
      unifPBR(sh);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
varying vec2 vWXZ; varying float vDst;`)
        .replace('#include <project_vertex>', `#include <project_vertex>
vWXZ = position.xz; vDst = length(mvPosition.xyz);`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec2 vWXZ; varying float vDst;
${PBR_GLSL}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 nmT = vec2(0.0); float kRt = 0.96;
        {
          float Ls = lumOf(diffuseColor.rgb);
          float verde = clamp((diffuseColor.g - max(diffuseColor.r, diffuseColor.b)) * 7.0, 0., 1.);
          float wS = smoothstep(0.16, 0.36, Ls) * (1.0 - verde), wF = verde, wD = max(0.0, 1.0 - wS - wF);
          vec2 p1 = vWXZ * 0.42, p2 = vWXZ * 0.061 + 0.37;
          vec3 cS = pC(8, p1), cD = pC(9, p1 * 0.85), cF = pC(10, p1 * 0.9);
          vec3 nS = pN(8, p1), nD = pN(9, p1 * 0.85), nF = pN(10, p1 * 0.9);
          float d1 = wS * lumOf(cS) / uLumA[8] + wD * lumOf(cD) / uLumA[9] + wF * lumOf(cF) / uLumA[10];
          float d2 = wS * lumOf(pC(8, p2)) / uLumA[8] + wD * lumOf(pC(9, p2)) / uLumA[9] + wF * lumOf(pC(10, p2)) / uLumA[10];
          float k = 1.0 - smoothstep(30., 420., vDst), k2 = 1.0 - smoothstep(200., 2400., vDst);
          diffuseColor.rgb *= mix(1.0, clamp(d1, 0.4, 1.9), 0.85 * k) * mix(1.0, clamp(d2, 0.55, 1.6), 0.5 * k2);
          nmT = ((wS * nS.xy + wD * nD.xy + wF * nF.xy) * 2.0 - 1.0) * k;
          kRt = wS * nS.z + wD * nD.z + wF * nF.z;
          diffuseColor.rgb = pow(diffuseColor.rgb, vec3(1.10)) * vec3(0.90, 0.85, 0.77);
        }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = clamp(kRt * 1.1, 0.6, 1.0);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal = normalize(normal + (viewMatrix * vec4(nmT.x, 0.0, nmT.y, 0.0)).xyz * 0.9);`);
    };
    return mat;
  }

  crear(pi, pj, N) {
    const m = G.meta, S = this.S, step = m.pieza / N;
    const x0 = (pi * m.pieza - m.w / 2) * m.mpp, z0 = (pj * m.pieza - m.h / 2) * m.mpp;
    const n = (N + 1) * (N + 1);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    const d = step * m.mpp;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const o = j * (N + 1) + i, x = x0 + i * d, z = z0 + j * d;
      pos[o * 3] = x; pos[o * 3 + 1] = alturaEn(x, z); pos[o * 3 + 2] = z;
      const hx = alturaEn(x + d, z) - alturaEn(x - d, z), hz = alturaEn(x, z + d) - alturaEn(x, z - d);
      const l = Math.hypot(hx, 2 * d, hz);
      nor[o * 3] = -hx / l; nor[o * 3 + 1] = (2 * d) / l; nor[o * 3 + 2] = -hz / l;
      uv[o * 2] = i / N; uv[o * 2 + 1] = 1 - j / N;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(this.idx);
    g.computeBoundingSphere(); g.computeBoundingBox();
    const tex = this.textura(`datos/sat/b${pi}${pj}.webp`);
    const malla = new THREE.Mesh(g, this.material(tex));
    malla.receiveShadow = true; malla.matrixAutoUpdate = false;
    const cx = x0 + S / 2, cz = z0 + S / 2;
    this.piezas.push({ pi, pj, malla, cx, cz, alta: false, cargando: false });
  }

  textura(url, cb) {
    const t = this.cargador.load(url, cb);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.aniso; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.flipY = true;
    return t;
  }

  // sube a 2048 las piezas cercanas y baja las lejanas
  actualizar(cam, dt) {
    this.t += dt; if (this.t < 0.6) return; this.t = 0;
    const ancho = cam.position.y < 600 ? 1700 : cam.position.y < 2500 ? 1900 : 1200;
    for (const p of this.piezas) {
      const dx = Math.max(Math.abs(cam.position.x - p.cx) - this.S / 2, 0), dz = Math.max(Math.abs(cam.position.z - p.cz) - this.S / 2, 0);
      const cerca = Math.hypot(dx, dz) < ancho && cam.position.y < 3000;
      if (cerca && !p.alta && !p.cargando && this.cuantasCargando() < 2) {
        p.cargando = true;
        const t = this.textura(`datos/sat/a${p.pi}${p.pj}.webp`, () => {
          const v = p.malla.material.map; p.malla.material.map = t; p.malla.material.needsUpdate = true; v.dispose();
          p.alta = true; p.cargando = false;
        });
      } else if (!cerca && p.alta) {
        const v = p.malla.material.map;
        p.malla.material.map = this.textura(`datos/sat/b${p.pi}${p.pj}.webp`); p.malla.material.needsUpdate = true; v.dispose();
        p.alta = false;
      }
    }
  }
  cuantasCargando() { return this.piezas.filter(p => p.cargando).length; }
  listo() { return this.piezas.every(p => p.malla.material.map.image); }
}
