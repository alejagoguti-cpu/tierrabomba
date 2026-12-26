import { MOVIL, soltar } from './movil.js';
import * as THREE from 'three';
import { G, alturaEn } from './geo.js';
import { PBR_GLSL, unifPBR } from './pbr.js';
import { manchasPasto } from './colegio.js';

// Relieve en piezas de 2048 px (~2,4 km). Cada pieza lleva su imagen satelital: miniatura (1024) siempre,
// 2048 solo cuando la camara esta cerca, para no pasar de la memoria de video.
export class Terreno {
  constructor(escena, renderer, casas = []) {
    // máscara borrosa de dónde hay pueblo: ahí el suelo es tierra; el resto, monte y pasto
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1216; const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1216);
    const liso = document.createElement('canvas'); liso.width = 1024; liso.height = 1216; const l = liso.getContext('2d'); l.fillStyle = '#fff'; l.beginPath();
    for (const d of casas) { const x = ((d.p[0] + d.p[4]) / 20 + 3000) / 6.25, z = ((d.p[1] + d.p[5]) / 20 + 5100) / 6.25; l.moveTo(x + 4.6, z); l.arc(x, z, 4.6, 0, 7); }
    l.fill(); g.filter = 'blur(3px)'; g.drawImage(liso, 0, 0);                     // el desenfoque, una sola vez
    this.pueblo = new THREE.CanvasTexture(cv); this.pueblo.flipY = false;
    this.escena = escena; this.renderer = renderer;
    this.piezas = [];
    this.cargador = new THREE.TextureLoader();
    this.aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const m = G.meta;
    this.S = m.pieza * m.mpp;                    // lado de una pieza (m)
    const N = MOVIL ? 128 : 256, step = m.pieza / N; G.mallaN = N;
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
      unifPBR(sh); sh.uniforms.tPueblo = { value: this.pueblo }; sh.uniforms.uMatas = { value: manchasPasto().map(([x, z, r]) => new THREE.Vector3(x, z, r)) };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
varying vec2 vWXZ; varying float vDst; varying float vAlt; varying float vNy;`)
        .replace('#include <project_vertex>', `#include <project_vertex>
vWXZ = position.xz; vAlt = position.y; vNy = normal.y; vDst = length(mvPosition.xyz);`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec2 vWXZ; varying float vDst; varying float vAlt; varying float vNy; uniform vec3 uMatas[8]; uniform sampler2D tPueblo;
${PBR_GLSL}
float vnT(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1, 0), vec2(127.1, 311.7)), dot(i + vec2(0, 1), vec2(127.1, 311.7)), dot(i + vec2(1, 1), vec2(127.1, 311.7)))) * 43758.5453); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 nmT = vec2(0.0); float kRt = 0.96, vCharco = 0.0;
        {
          // la foto aérea no se ve: solo dice, muy borrosa, dónde hay monte y dónde tierra
          float alto = smoothstep(900.0, 4000.0, vDst);
          vec3 cl = texture2D(map, vMapUv + (vec2(vnT(vWXZ * 0.09), vnT(vWXZ * 0.09 + 7.0)) - 0.5) * 0.004, mix(3.5, 1.0, alto)).rgb;
          float verde = max(smoothstep(0.78, 0.98, cl.g / (cl.r + 0.002)) * (1.0 - smoothstep(0.20, 0.36, lumOf(cl))), 1.0 - smoothstep(0.085, 0.16, lumOf(cl)));   // la tierra es rojiza y clara; el monte no
          // en la punta del corregimiento la orilla es arena y piedra, no pasto
          if (vWXZ.x > -1350.0 && vWXZ.x < -550.0 && vWXZ.y > -4900.0 && vWXZ.y < -3950.0) verde *= smoothstep(0.7, 1.8, vAlt);
          float cerca = 1.0 - smoothstep(30.0, 260.0, vDst);
          float m1 = vnT(vWXZ * 0.14) * 0.7 + vnT(vWXZ * 0.8) * 0.3, m3 = vnT(vWXZ * 0.19 + 5.0) * 0.65 + vnT(vWXZ * 1.1) * 0.35;
          float grande = vnT(vWXZ * 0.018) * 0.55 + vnT(vWXZ * 0.0047 + 3.0) * 0.45;   // manchones que se ven desde el aire

          vec2 g1 = vWXZ * 0.45, g2 = vWXZ * 0.33, h1 = vWXZ * 0.45, h2 = vWXZ * 0.38;
          float s1 = smoothstep(0.40, 0.66, m1), s3 = smoothstep(0.4, 0.62, m3);
          vec3 cA = pC(25, g1), cB = pC(7, g2);
          float lA = lumOf(cA) / uLumA[25], lB = lumOf(cB) / uLumA[7];
          vec3 suelo = mix(vec3(0.66, 0.43, 0.22) * clamp(pow(lA, 1.25), 0.35, 1.9), vec3(0.46, 0.36, 0.22) * clamp(pow(lB, 1.2), 0.3, 2.0), s1);
          suelo = mix(suelo, vec3(0.36, 0.23, 0.12) * clamp(lA, 0.4, 1.7), smoothstep(0.5, 0.72, grande));
          // tierra adentro el suelo es rojizo y con piedras; la arena queda en la orilla
          float tl = lumOf(pC(26, vWXZ * 0.27)) / uLumA[26];
          vec3 roja = vec3(0.44, 0.245, 0.115) * clamp(pow(tl, 0.7), 0.42, 1.75);
          roja = mix(roja, vec3(0.44, 0.38, 0.30) * clamp(pow(tl, 0.4), 0.6, 1.5), smoothstep(2.1, 3.6, tl) * 0.8);
          roja *= mix(1.0, 0.6, smoothstep(0.55, 0.75, m1)); roja = mix(roja, vec3(0.58, 0.43, 0.26), smoothstep(0.5, 0.7, m3) * 0.4);
          float adentro = smoothstep(0.55, 1.8, vAlt + (m1 - 0.5) * 0.8);
          suelo = mix(suelo, roja, adentro * 0.9);
          float hoja = lumOf(pC(20, h1)) / uLumA[20] * (1.0 - s3) + lumOf(pC(10, h2)) / uLumA[10] * s3;      // el relieve de la foto, en verde
          vec3 monte = mix(vec3(0.045, 0.085, 0.022), vec3(0.135, 0.150, 0.050), smoothstep(0.25, 0.75, grande * 0.6 + vnT(vWXZ * 0.07) * 0.4)) * clamp(pow(hoja, 0.9), 0.35, 1.8);
          monte = mix(monte, pC(20, h1) * 1.6, 0.35 * cerca);
          diffuseColor.rgb = mix(suelo * (0.82 + 0.36 * vnT(vWXZ * 0.35 + 11.0)), monte, verde) * (0.85 + 0.3 * vnT(vWXZ * 0.06 + 20.0));

          vec3 nS = mix(pN(25, g1), pN(7, g2), s1), nM = mix(pN(20, h1), pN(10, h2), s3), nb = mix(nS, nM, verde);
          nmT = (nb.xy * 2.0 - 1.0) * 1.25 * cerca; kRt = mix(0.95, nb.z, cerca);

          float kc = cerca * (1.0 - verde);
          // pared de los barrancos: caliza clara en capas, con matorral colgando
          float punta = step(-1450.0, vWXZ.x) * step(vWXZ.x, -450.0) * step(-4900.0, vWXZ.y) * step(vWXZ.y, -3900.0);
          float roca = punta * (1.0 - smoothstep(0.80, 0.93, vNy)) * smoothstep(0.4, 1.5, vAlt);
          if (roca > 0.01) {
            vec2 pr = vec2(vWXZ.x + vWXZ.y, vAlt * 2.2) * 0.14;
            float lr = lumOf(pC(11, pr)) / uLumA[11], capa = vnT(vec2(vAlt * 1.7, (vWXZ.x + vWXZ.y) * 0.04));
            vec3 cal = mix(vec3(0.55, 0.45, 0.30), vec3(0.36, 0.25, 0.15), capa) * clamp(pow(lr, 0.9), 0.4, 1.6);
            float mata = smoothstep(0.50, 0.68, vnT(vWXZ * 0.16 + vAlt * 0.2) * 0.65 + vnT(vWXZ * 0.7 + vAlt) * 0.35);
            cal = mix(cal, vec3(0.055, 0.095, 0.025) * clamp(lumOf(pC(10, pr * 3.0)) / uLumA[10], 0.4, 2.0), mata);
            diffuseColor.rgb = mix(diffuseColor.rgb, cal, roca);
            nmT += (pN(11, pr).xy * 2.0 - 1.0) * 1.5 * roca;
          }
          // en el corregimiento el suelo es arena de coral, casi blanca
          float blanca = step(-1450.0, vWXZ.x) * step(vWXZ.x, -450.0) * step(-4900.0, vWXZ.y) * step(vWXZ.y, -3900.0) * (1.0 - verde);
          if (blanca > 0.01) {
            // tierra del corregimiento: grava fotografiada en dos escalas, huellas, polvo y piedritas
            vec2 t1 = vWXZ * 0.42, t2 = mat2(0.8, -0.6, 0.6, 0.8) * vWXZ * 0.093;
            vec3 g1 = pC(27, t1), g2 = pC(27, t2);
            float lg = lumOf(g1) / uLumA[27], lg2 = lumOf(g2) / uLumA[27];
            vec3 tierra = vec3(0.30, 0.228, 0.148) * clamp(pow(lg, 1.15), 0.4, 1.8) * clamp(pow(lg2, 0.7), 0.7, 1.3);
            tierra *= 0.86 + 0.28 * vnT(vWXZ * 0.16 + 4.0);
            tierra = mix(tierra, vec3(0.37, 0.305, 0.21), smoothstep(0.5, 0.75, vnT(vWXZ * 0.055)) * 0.5);
            tierra *= 1.0 - 0.22 * smoothstep(0.62, 0.78, vnT(vWXZ * 0.33 + 17.0));
            float piedra = smoothstep(0.80, 0.92, vnT(mat2(0.6, -0.8, 0.8, 0.6) * vWXZ * 13.0)) * (1.0 - smoothstep(4.0, 14.0, vDst));
            tierra *= 1.0 - 0.35 * piedra;
            diffuseColor.rgb = mix(diffuseColor.rgb, tierra, blanca);
            nmT = mix(nmT, (pN(27, t1).xy * 2.0 - 1.0) * 1.3 * cerca, blanca);
          }
          // desde arriba: copas de árboles, oscuras y apretadas
          float copas = verde * smoothstep(400.0, 2500.0, vDst);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.014, 0.036, 0.010), vec3(0.070, 0.115, 0.028), smoothstep(0.3, 0.75, vnT(vWXZ * 0.075) * 0.6 + vnT(vWXZ * 0.022) * 0.4)), copas * 0.85);
          float fuera = (1.0 - smoothstep(0.1, 0.55, texture2D(tPueblo, (vWXZ + vec2(3000.0, 5100.0)) / vec2(6400.0, 7600.0)).r)) * smoothstep(0.9, 2.2, vAlt) * smoothstep(0.82, 0.93, vNy);
          if (fuera > 0.01) {
            float n1 = vnT(vWXZ * 0.011) * 0.6 + vnT(vWXZ * 0.037) * 0.4;
            vec3 potrero = mix(vec3(0.050, 0.105, 0.016), vec3(0.085, 0.150, 0.026), vnT(vWXZ * 0.21)) * clamp(lumOf(pC(10, vWXZ * 0.33)) / uLumA[10], 0.6, 1.5);
            vec3 monteM = mix(vec3(0.012, 0.032, 0.009), vec3(0.055, 0.095, 0.022), smoothstep(0.3, 0.75, vnT(vWXZ * 0.075) * 0.6 + vnT(vWXZ * 0.022) * 0.4));
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(monteM, potrero, smoothstep(0.60, 0.70, n1)), fuera);
          }
          float mata = 0.0;
          for (int i = 0; i < 8; i++) { float d = length(vWXZ - uMatas[i].xy) / max(uMatas[i].z, 0.01) + (vnT(vWXZ * 3.1) - 0.5) * 1.1 + (vnT(vWXZ * 9.0) - 0.5) * 0.5; mata = max(mata, 1.0 - smoothstep(0.55, 1.15, d)); }
          if (mata > 0.01) { float lh = lumOf(pC(10, vWXZ * 1.3)) / uLumA[10]; vec3 verdeM = mix(vec3(0.035, 0.055, 0.016), vec3(0.095, 0.10, 0.038), vnT(vWXZ * 4.0)) * clamp(lh, 0.45, 1.8); diffuseColor.rgb = mix(diffuseColor.rgb, verdeM, 0.6 * mata * smoothstep(0.42, 0.72, vnT(vWXZ * 14.0) * 0.55 + vnT(vWXZ * 4.5) * 0.45)); }
          float m2 = vnT(vWXZ * 0.13 + 3.0) * 0.68 + vnT(vWXZ * 0.75) * 0.32 - (lA - 1.0) * 0.045;
          float orilla = smoothstep(0.70, 0.80, m2) * kc, charco = smoothstep(0.795, 0.815, m2) * kc;
          diffuseColor.rgb *= 1.0 - 0.4 * orilla;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.07, 0.04), charco);
          nmT *= 1.0 - charco; kRt = mix(kRt, 0.12, charco); vCharco = charco;
        }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(clamp(kRt * 1.1, 0.5, 1.0), 0.12, vCharco);`)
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
    soltar(g);
    const malla = new THREE.Mesh(g, this.material(tex));
    malla.receiveShadow = true; malla.matrixAutoUpdate = false;
    const cx = x0 + S / 2, cz = z0 + S / 2;
    this.piezas.push({ pi, pj, malla, cx, cz, alta: false, cargando: false });
  }

  textura(url, cb) {
    const t = this.cargador.load(url, (x) => {
      if (MOVIL) { const c = document.createElement('canvas'); c.width = c.height = 256; c.getContext('2d').drawImage(x.image, 0, 0, 256, 256); x.image = c; x.needsUpdate = true; }
      if (cb) cb(x);
    });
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
      const cerca = !MOVIL && Math.hypot(dx, dz) < ancho && cam.position.y < 3000;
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
