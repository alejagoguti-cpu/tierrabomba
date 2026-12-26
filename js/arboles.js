import { MOVIL } from './movil.js';
import * as THREE from 'three';
import { G, alturaEn } from './geo.js';
import { crearPalma, materialesPalma } from './palma.js';
import { crearArbol, materialHojas } from './arbol.js';

const TALLA = [9.5, 8.5, 6.5];           // alto base (m) de isla, palma, seco
const CERCA = 52;                         // por debajo de esta distancia el sprite deja paso al modelo 3D
const MAX3D = MOVIL ? 90 : 700;
const PALMAS3D = MOVIL ? 55 : 170;

// Bosque lejano: sprites con el follaje de los modelos escaneados (siempre de cara a la camara en el eje vertical).
// Bosque cercano: modelos 3D reales (island_tree de Poly Haven, CC0) e instancias con sombra.
export class Arboles {
  constructor(escena, renderer, luz) {
    this.escena = escena; this.piezas = []; this.luz = luz; this.t = 0; this.ultimo = new THREE.Vector3(1e9, 0, 0);
    const m = G.meta; this.S = m.pieza * m.mpp;
    const atlas = new THREE.TextureLoader().load('g/arb/atlas.webp'); atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 8; atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter;
    this.uTime = { value: 0 };
    this.u = { uAtlas: { value: atlas }, uCam: { value: new THREE.Vector3() }, uCerca: { value: CERCA }, uCercaP: { value: 0 }, uLuz: { value: new THREE.Vector3(1, 1, 1) }, uSeco3d: { value: new THREE.Vector3(1, 0, 1) } };
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.geoBase = geo;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsLib.fog, ...this.u }, fog: true, side: THREE.DoubleSide, transparent: false,
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        #include <fog_pars_vertex>
        attribute vec3 iPos; attribute vec2 iInf; uniform vec3 uCam; uniform float uCerca; uniform float uCercaP; uniform vec3 uSeco3d;
        varying vec2 vUv; varying float vOk; varying float vCel; varying float vSh;
        void main() {
          float tipo = floor(iInf.x / 4.0); float d = distance(iPos, uCam);
          float tiene3d = tipo < 0.5 ? uSeco3d.x : (tipo < 1.5 ? uSeco3d.y : uSeco3d.z);
          vOk = (tiene3d > 0.5 && ((tipo > 0.5 && tipo < 1.5) ? distance(iPos.xz, uCam.xz) < uCercaP : d < uCerca)) ? 0.0 : 1.0;
          float talla = (tipo < 0.5 ? ${TALLA[0].toFixed(1)} : tipo < 1.5 ? ${TALLA[1].toFixed(1)} : ${TALLA[2].toFixed(1)}) * iInf.y;
          vec3 v = uCam - iPos; vec2 h = normalize(v.xz + 1e-5); vec3 right = vec3(h.y, 0.0, -h.x);
          vec3 vn3 = normalize(v + vec3(0.0, 1e-4, 0.0)); float arriba = smoothstep(0.35, 0.85, vn3.y);
          vec3 upc = normalize(cross(vn3, right)); vec3 upv = normalize(mix(vec3(0.0, 1.0, 0.0), upc * sign(upc.y + 1e-5), arriba));
          vec3 wp = iPos + vec3(0.0, talla * 0.5 * arriba, 0.0) + right * position.x * talla + upv * position.y * talla * (1.0 - 0.4 * arriba);
          vUv = uv; vCel = iInf.x; vSh = position.y;
          vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #include <logdepthbuf_vertex>
          #include <fog_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        #include <fog_pars_fragment>
        uniform sampler2D uAtlas; uniform vec3 uLuz;
        varying vec2 vUv; varying float vOk; varying float vCel; varying float vSh;
        void main() {
          #include <logdepthbuf_fragment>
          if (vOk < 0.5) discard;
          float cx = mod(vCel, 4.0), cy = floor(vCel / 4.0);
          vec2 uv = vec2((cx + vUv.x) / 4.0, 1.0 - (cy + 1.0 - vUv.y) / 3.0);
          vec4 t = texture2D(uAtlas, uv);
          if (t.a < 0.46) discard;
          vec3 c = t.rgb * uLuz * (0.85 + 0.75 * vSh) * 1.9;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    this.cargarPiezas();
    this.cargar3D();
    this.cel3d = new Map();
  }

  async cargarPiezas() {
    const m = G.meta; const lista = await (await fetch('datos/arb/lista.json')).json(); const hay = new Set(lista);
    for (let pj = 0; pj < m.pny; pj++) for (let pi = 0; pi < m.pnx; pi++) {
      if (!hay.has('' + pi + pj)) continue;
      let buf; try { const r = await fetch(`datos/arb/${pi}${pj}.bin`); if (!r.ok) continue; buf = await r.arrayBuffer(); } catch { continue; }
      const dv = new DataView(buf), n = buf.byteLength / 6;
      const x0 = (pi * m.pieza - m.w / 2) * m.mpp, z0 = (pj * m.pieza - m.h / 2) * m.mpp;
      const pos = new Float32Array(n * 3), inf = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        const x = x0 + (dv.getUint16(i * 6, true) / 65535) * this.S, z = z0 + (dv.getUint16(i * 6 + 2, true) / 65535) * this.S;
        pos[i * 3] = x; pos[i * 3 + 1] = this.veto && this.veto(x, z) ? -200 : Math.max(alturaEn(x, z), 0) - 0.2; pos[i * 3 + 2] = z;
        inf[i * 2] = dv.getUint8(i * 6 + 4); inf[i * 2 + 1] = dv.getUint8(i * 6 + 5) / 100;
      }
      const g = new THREE.InstancedBufferGeometry(); g.index = this.geoBase.index;
      g.setAttribute('position', this.geoBase.getAttribute('position')); g.setAttribute('uv', this.geoBase.getAttribute('uv'));
      g.setAttribute('iPos', new THREE.InstancedBufferAttribute(pos, 3)); g.setAttribute('iInf', new THREE.InstancedBufferAttribute(inf, 2)); g.instanceCount = n;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + this.S / 2, 20, z0 + this.S / 2), this.S * 0.72);
      const me = new THREE.Mesh(g, this.mat); me.frustumCulled = true; me.matrixAutoUpdate = false; this.escena.add(me);
      // rejilla de 64 m para buscar vecinos
      const cel = new Map();
      for (let i = 0; i < n; i++) { const k = Math.floor(pos[i * 3] / 64) + ',' + Math.floor(pos[i * 3 + 2] / 64); (cel.get(k) || cel.set(k, []).get(k)).push(i); }
      this.piezas.push({ me, pos, inf, n, cx: x0 + this.S / 2, cz: z0 + this.S / 2, cel });
    }
    this.lista3d = true; if (this.pendiente) this.agregar(this.pendiente);
  }

  // árboles extra (patios y laderas), repartidos en piezas de 800 m: [x, z, tipo, variante, escala]
  agregar(T) {
    if (!this.lista3d) { this.pendiente = T; return; }
    this.pendiente = null;
    const grupos = new Map(); for (const t of T) { const k = Math.floor(t[0] / 800) + ',' + Math.floor(t[1] / 800); (grupos.get(k) || grupos.set(k, []).get(k)).push(t); }
    for (const [k, L] of grupos) {
      const [i0, j0] = k.split(',').map(Number), n = L.length, pos = new Float32Array(n * 3), inf = new Float32Array(n * 2), cel = new Map();
      L.forEach(([x, z, tipo, v, esc], i) => { pos[i * 3] = x; pos[i * 3 + 1] = alturaEn(x, z) - 0.2; pos[i * 3 + 2] = z; inf[i * 2] = tipo * 4 + v; inf[i * 2 + 1] = esc; const c = Math.floor(x / 64) + ',' + Math.floor(z / 64); (cel.get(c) || cel.set(c, []).get(c)).push(i); });
      const g = new THREE.InstancedBufferGeometry(); g.index = this.geoBase.index;
      g.setAttribute('position', this.geoBase.getAttribute('position')); g.setAttribute('uv', this.geoBase.getAttribute('uv'));
      g.setAttribute('iPos', new THREE.InstancedBufferAttribute(pos, 3)); g.setAttribute('iInf', new THREE.InstancedBufferAttribute(inf, 2)); g.instanceCount = n;
      const cx = i0 * 800 + 400, cz = j0 * 800 + 400; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, 30, cz), 600);
      const me = new THREE.Mesh(g, this.mat); me.matrixAutoUpdate = false; this.escena.add(me);
      this.piezas.push({ me, pos, inf, n, cx, cz, cel });
    }
  }

  async cargar3D() {
    this.modelos = [];
    const madera = new THREE.MeshStandardMaterial({ color: 0x6a5844, roughness: 0.95 });
    for (let v = 0; v < 2; v++) {
      const a = crearArbol(v + 1);
      const insts = [[a.hojas, materialHojas()], [a.madera, madera]].map(([g, m]) => { const im = new THREE.InstancedMesh(g, m, MAX3D); im.count = 0; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; this.escena.add(im); return im; });
      this.modelos.push({ alto: a.alto, insts });
    }
    // palmas de coco: tres variantes
    this.palmas = [];
    const mats = materialesPalma(this.uTime);
    for (let v = 0; v < 3; v++) {
      const p = crearPalma(v + 1);
      const mk = (g, m) => { const im = new THREE.InstancedMesh(g, m, MOVIL ? 50 : 260); im.count = 0; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; this.escena.add(im); return im; };
      this.palmas.push({ alto: p.alto, insts: [mk(p.tronco, mats.tr), mk(p.frondas, mats.fr), mk(p.nuts, mats.nu)] });
    }
    this.u.uSeco3d.value.set(1, 1, 1);
    this.ultimo.set(1e9, 0, 0);
  }

  actualizar(cam, dt, sol) {
    this.u.uCam.value.copy(cam.position); this.uTime.value += dt;
    // luz de las hojas segun el sol
    const k = this.luz.sol.intensity / Math.PI * 0.62 + this.luz.hemi.intensity * 0.85;
    this.u.uLuz.value.set(this.luz.sol.color.r * k * 0.8 + 0.22 * this.luz.hemi.intensity, this.luz.sol.color.g * k * 0.8 + 0.25 * this.luz.hemi.intensity, this.luz.sol.color.b * k * 0.8 + 0.28 * this.luz.hemi.intensity);
    const alt = cam.position.y - Math.max(alturaEn(cam.position.x, cam.position.z), 0);
    this.u.uCercaP.value = this.palmas && alt <= 160 ? PALMAS3D : 0;
    for (const p of this.piezas) {
      const dx = Math.max(Math.abs(cam.position.x - p.cx) - this.S / 2, 0), dz = Math.max(Math.abs(cam.position.z - p.cz) - this.S / 2, 0);
      p.me.visible = Math.hypot(dx, dz) < (alt < 400 ? 3200 : alt < 1500 ? 2200 : 900) && alt < 3200;
    }
    this.t += dt; if (this.t < 0.35 || !this.modelos || !this.modelos.length || !this.palmas) return; this.t = 0;
    if (alt > 160) { this.modelos.forEach(m => m.insts.forEach(i => i.count = 0)); (this.palmas || []).forEach(m => m.insts.forEach(i => i.count = 0)); this.ultimo.set(1e9, 0, 0); return; }
    if (this.ultimo.distanceTo(cam.position) < 5) return; this.ultimo.copy(cam.position);
    // juntar arboles de isla/seco a menos de 70 m
    const cand = [], candP = []; const R = PALMAS3D, cx = cam.position.x, cz = cam.position.z;
    for (const p of this.piezas) {
      if (Math.abs(cx - p.cx) > this.S / 2 + R || Math.abs(cz - p.cz) > this.S / 2 + R) continue;
      for (let gx = Math.floor((cx - R) / 64); gx <= Math.floor((cx + R) / 64); gx++) for (let gz = Math.floor((cz - R) / 64); gz <= Math.floor((cz + R) / 64); gz++) {
        const L = p.cel.get(gx + ',' + gz); if (!L) continue;
        for (const i of L) {
          const tipo = Math.floor(p.inf[i * 2] / 4);
          const d = Math.hypot(p.pos[i * 3] - cx, p.pos[i * 3 + 2] - cz);
          if (tipo === 1) { if (d < PALMAS3D) candP.push([d, p, i]); } else if (d < (MOVIL ? 45 : 70)) cand.push([d, p, i]);
        }
      }
    }
    cand.sort((a, b) => a[0] - b[0]); if (cand.length > MAX3D) cand.length = MAX3D;
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pos = new THREE.Vector3(), col = new THREE.Color(), eje = new THREE.Vector3(0, 1, 0);
    const cuenta = this.modelos.map(() => 0);
    for (const [, p, i] of cand) {
      const info = p.inf[i * 2], tipo = Math.floor(info / 4), v = info % 4, escala = p.inf[i * 2 + 1];
      const mi = (v & 1) % this.modelos.length, mod = this.modelos[mi];
      const h = TALLA[tipo] * escala * (tipo === 2 ? 0.9 : 1.0), f = h / mod.alto;
      q.setFromAxisAngle(eje, (p.pos[i * 3] * 12.9898 + p.pos[i * 3 + 2] * 78.233) % 6.283);
      s.set(f * (0.9 + 0.2 * ((v * 0.37) % 1)), f, f * (0.9 + 0.2 * (((v + 1) * 0.37) % 1))); pos.set(p.pos[i * 3], p.pos[i * 3 + 1] + 0.2, p.pos[i * 3 + 2]);
      M.compose(pos, q, s);
      const n = cuenta[mi]++; mod.insts.forEach(im => { im.setMatrixAt(n, M); });
    }
    this.modelos.forEach((m, k) => m.insts.forEach(im => { im.count = cuenta[k]; im.instanceMatrix.needsUpdate = true; }));
    // palmas
    candP.sort((a, b) => a[0] - b[0]); if (candP.length > (MOVIL ? 120 : 600)) candP.length = MOVIL ? 120 : 600;
    const cp = [0, 0, 0];
    for (const [, p, i] of candP) {
      const info = p.inf[i * 2], v = (info % 4) % 3, mod = this.palmas[v], f = (TALLA[1] * p.inf[i * 2 + 1]) / mod.alto;
      q.setFromAxisAngle(eje, (p.pos[i * 3] * 3.7 + p.pos[i * 3 + 2] * 5.1) % 6.283); s.set(f, f, f); pos.set(p.pos[i * 3], p.pos[i * 3 + 1] + 0.2, p.pos[i * 3 + 2]); M.compose(pos, q, s);
      if (cp[v] >= (MOVIL ? 50 : 260)) continue; const n = cp[v]++; mod.insts.forEach(im => im.setMatrixAt(n, M));
    }
    this.palmas.forEach((m, k) => m.insts.forEach(im => { im.count = cp[k]; im.instanceMatrix.needsUpdate = true; }));
  }
}
