// Lanchas rápidas que dan la vuelta a la isla: casco blanco y azul, gente sentada, estela de espuma y agua que salpica.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { alturaEn } from './geo.js';
import { modelo, ola } from './lanchas.js';
import { MOVIL } from './movil.js';

const azar = (s, k) => { const x = Math.sin(s * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

// contorno de la isla (inundando la tierra desde el pueblo) y, mar adentro, la vuelta que hacen las lanchas
function ruta() {
  const P = 30, vistos = new Set(), cola = [[Math.round(-950 / P), Math.round(-4480 / P)]], tierra = [];
  vistos.add(cola[0] + '');
  while (cola.length && vistos.size < 60000) {
    const [i, j] = cola.pop(); tierra.push([i * P, j * P]);
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) { const k = a + ',' + b; if (!vistos.has(k) && alturaEn(a * P, b * P) > 0.15) { vistos.add(k); cola.push([a, b]); } }
  }
  tierra.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const giro = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const media = (L) => { const h = []; for (const p of L) { while (h.length > 1 && giro(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  const casco = [...media(tierra), ...media([...tierra].reverse())];
  const cx = casco.reduce((s, p) => s + p[0], 0) / casco.length, cz = casco.reduce((s, p) => s + p[1], 0) / casco.length;
  const pts = [];
  for (let k = 0; k < casco.length; k++) {
    const a = casco[k], b = casco[(k + 1) % casco.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 60));
    for (let q = 0; q < n; q++) {
      const x = a[0] + (b[0] - a[0]) * q / n, z = a[1] + (b[1] - a[1]) * q / n, d = Math.hypot(x - cx, z - cz), ux = (x - cx) / d, uz = (z - cz) / d;
      let o = 130; while (o < 600 && alturaEn(x + ux * o, z + uz * o) > -0.6) o += 25;
      pts.push([x + ux * o, z + uz * o]);
    }
  }
  for (let v = 0; v < 6; v++) { const c = pts.map(p => p.slice()); for (let i = 0; i < pts.length; i++) { const a = c[(i + pts.length - 1) % pts.length], b = c[(i + 1) % pts.length]; const m = [(a[0] + b[0] + 2 * c[i][0]) / 4, (a[1] + b[1] + 2 * c[i][1]) / 4]; if (alturaEn(m[0], m[1]) < -0.5) pts[i] = m; } }
  const largo = [0]; for (let i = 1; i <= pts.length; i++) { const a = pts[i - 1], b = pts[i % pts.length]; largo.push(largo[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const L = largo[pts.length];
  return { L, pts, en(s) { s = ((s % L) + L) % L; let lo = 0, hi = pts.length; while (lo + 1 < hi) { const m = (lo + hi) >> 1; if (largo[m] <= s) lo = m; else hi = m; } const a = pts[lo], b = pts[(lo + 1) % pts.length], f = (s - largo[lo]) / (largo[lo + 1] - largo[lo] || 1); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; } };
}

// gotas: cada una nace junto al casco, sale hacia atrás y afuera, sube y cae
function salpicadura() {
  const N = MOVIL ? 900 : 3200, s = new Float32Array(N * 4);
  for (let i = 0; i < N * 4; i++) s[i] = Math.random();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('a', new THREE.BufferAttribute(s, 4));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(-6, 1, 0), 18);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uPx: { value: 600 }, uLuz: { value: 1 } },
    vertexShader: `attribute vec4 a; uniform float uTime, uPx; varying float vA;
      void main(){
        float v = fract(uTime * (0.9 + a.y * 0.8) + a.x), lado = a.z < 0.5 ? -1.0 : 1.0;
        float cola = step(0.72, a.w);                 // parte sale alta detrás del motor, el resto por los costados
        vec3 p = vec3(mix(0.6 - a.w * 4.5 - v * 6.0, -3.9 - v * 7.5, cola),
          0.12 + 4.0 * v * (1.0 - v) * mix(0.35 + a.y * 0.9, 0.9 + a.y * 1.3, cola),
          mix(lado * (0.95 + v * (1.0 + 2.4 * a.y)), (a.z - 0.5) * (0.5 + v * 3.0), cola));
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = min(48.0, uPx * (0.055 + v * 0.20 + a.y * 0.05) / -mv.z); vA = (1.0 - v) * 0.75;
      }`,
    fragmentShader: `uniform float uLuz; varying float vA;
      void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(vec3(0.82, 0.85, 0.87) * uLuz, vA * (1.0 - d * d)); }` });
  const p = new THREE.Points(g, m); p.renderOrder = 4; return p;      // después del mar: si no, el agua las tapa
}

const NE = 40;
export class Rapidas {
  constructor(escena, vida) {
    this.vida = vida; this.ruta = ruta(); this.botes = [];
    const geo = modelo(7), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, side: THREE.DoubleSide, envMapIntensity: 0.9 }), n = MOVIL ? 8 : 16;
    this.mEstela = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uLuz: { value: 1 } },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uTime, uLuz; varying vec2 vUv; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main(){ float e = n(vW.xz * 1.7 + uTime * 0.6) * 0.6 + n(vW.xz * 6.0 - uTime) * 0.4, borde = abs(vUv.y);
          float forma = max(smoothstep(0.55, 0.85, borde) * (1.0 - smoothstep(0.85, 1.0, borde)), (1.0 - smoothstep(0.1, 0.6, borde)) * (1.0 - smoothstep(0.0, 0.55, vUv.x)));
          float a = smoothstep(0.30, 0.72, e + forma * 0.35) * forma * pow(1.0 - vUv.x, 1.4);
          gl_FragColor = vec4(vec3(0.72, 0.76, 0.77) * uLuz, a); }` });
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group(), casco = new THREE.Mesh(geo, mat); casco.castShadow = true; g.add(casco);
      const gotas = salpicadura(); g.add(gotas);
      const eg = new THREE.BufferGeometry(), idx = [], uv = [];
      for (let k = 0; k < NE; k++) { uv.push(k / (NE - 1), -1, k / (NE - 1), 1); if (k) { const a = k * 2 - 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      eg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NE * 6), 3)); eg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); eg.setIndex(idx);
      const estela = new THREE.Mesh(eg, this.mEstela); estela.frustumCulled = false; estela.renderOrder = 3;
      escena.add(g, estela);
      this.botes.push({ g, gotas, estela, s0: this.ruta.L * (i + azar(i, 1) * 0.6) / n, v: 8.5 + azar(i, 2) * 3.5, gente: null, i });
    }
  }
  // pasajeros sentados (las piernas quedan dentro del casco) y el motorista de pie atrás
  subir(b) {
    const M = this.vida.modelos; b.gente = [];
    const nombres = ['Male_Adult_04', 'Male_Adult_12', 'Male_Adult_18', 'Female_Adult_01', 'Female_Adult_07', 'Female_Adult_14'];
    for (const [x, z, y] of [[-2.5, 0.1, 0.1], [-0.9, -0.42, -0.45], [0.1, 0.4, -0.45], [1.1, -0.2, -0.42]]) {
      const g = M[nombres[Math.floor(azar(b.i, x + 9) * nombres.length)]]; if (!g) { b.gente = null; return; }
      const c = clone(g.scene); c.position.set(x, y, z); c.rotation.y = Math.PI / 2; b.g.add(c); b.gente.push(c);
      const mez = new THREE.AnimationMixer(c), clip = g.animations.find(a => a.name === 'idle') || g.animations[0]; mez.clipAction(clip).play(); mez.update(azar(b.i, y + x) * 5);
    }
  }
  actualizar(t, cam, luz, alto) {
    this.mEstela.uniforms.uTime.value = t; this.mEstela.uniforms.uLuz.value = luz;
    for (const b of this.botes) {
      const s = b.s0 + t * b.v, p = this.ruta.en(s), q = this.ruta.en(s + 14), a = this.ruta.en(s - 14);
      const rumbo = Math.atan2(-(q[1] - a[1]), q[0] - a[0]), y = -0.12 + ola(p[0], p[1], t) * 0.6;
      b.g.position.set(p[0], y, p[1]); b.g.rotation.set(Math.sin(t * 2.3 + b.i) * 0.03, rumbo, 0.075 + Math.sin(t * 3.1 + b.i) * 0.025, 'YXZ');
      const d = Math.hypot(p[0] - cam.position.x, cam.position.y, p[1] - cam.position.z);
      const u = b.gotas.material.uniforms; u.uTime.value = t; u.uPx.value = alto * 1.2; u.uLuz.value = luz; b.gotas.visible = d < 900;
      if (d < (MOVIL ? 160 : 320) && !b.gente) this.subir(b);
      if (b.gente) for (const c of b.gente) c.visible = d < (MOVIL ? 200 : 380);
      b.estela.visible = d < 4000;
      if (!b.estela.visible) continue;
      const pos = b.estela.geometry.attributes.position;
      for (let k = 0; k < NE; k++) {
        const atras = 3 + k * 2.4, c = this.ruta.en(s - atras), e = this.ruta.en(s - atras + 3), dx = e[0] - c[0], dz = e[1] - c[1], l = Math.hypot(dx, dz) || 1, w = 1.2 + k * 0.2, h = ola(c[0], c[1], t) + 0.07;
        pos.setXYZ(k * 2, c[0] - dz / l * w, h, c[1] + dx / l * w); pos.setXYZ(k * 2 + 1, c[0] + dz / l * w, h, c[1] - dx / l * w);
      }
      pos.needsUpdate = true; b.estela.geometry.computeBoundingSphere();
    }
  }
}
