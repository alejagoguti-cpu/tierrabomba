// Las calles de Bocachica: basura, escombro, maleza, objetos junto a las casas, postes con cables y ropa tendida.
// Objetos y plantas escaneados de Poly Haven (CC0). Solo se dibuja lo que está cerca.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { G, alturaEn, aEscena } from './geo.js';
import { enSitio } from './equip.js';
import { MOVIL } from './movil.js';

const azar = (s, k) => { const x = Math.sin(s * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
// nombre, alcance (m), cupo dibujado, sombra
const TIPOS = {
  trashbag: [75, 420, true], compost_bags: [75, 40, true], old_tyre: [70, 110, true], cement_bag: [60, 100, true], barrel_03: [90, 60, true], plastic_jerrycan: [50, 90, true],
  plastic_bottle_gallon: [32, 90, false], bleach_bottle: [28, 140, false], rock_09: [55, 160, true], metal_trash_can: [70, 24, true], plastic_crate_02: [55, 80, true], wooden_bucket_02: [50, 60, true],
  plastic_monobloc_chair_01: [70, 50, true], planter_pot_clay: [50, 60, true], potted_plant_04: [60, 60, true],
  shrub_sorrel_01: [38, 420, false], weed_plant_02: [42, 150, false], shrub_03: [80, 110, true], nettle_plant: [40, 40, false],
};
const CARPETA = (n) => `g/int/${n}/m.gltf`;

export class Calle {
  constructor(escena, casas, vias) {
    this.escena = escena; this.casas = casas; this.vias = vias;
    [this.zx, this.zz] = aEscena(-75.5818, 10.3198); this.R = 1e6;                              // toda la isla
    this.grupo = new THREE.Group(); escena.add(this.grupo);
    this.lotes = new Map(); Object.keys(TIPOS).concat(['retal', 'botellita', 'llantaTecho', 'pasto']).forEach(n => this.lotes.set(n, new Map()));
    this.tipos = new Map(); this.ultimo = new THREE.Vector2(1e9, 1e9); this.uT = { value: 0 };
    this.retales(); this.matas(); this.sembrar(); this.postes(); this.tendederos();
    const L = new GLTFLoader();
    this.listo = Promise.all(Object.keys(TIPOS).map(async (n) => {
      const g = (await L.loadAsync(CARPETA(n))).scene; g.updateMatrixWorld(true);
      const partes = []; g.traverse(o => { if (o.isMesh) partes.push(o); });
      // las matas vienen como varias muestras en fila: cada malla se usa como una variante centrada
      const variantes = /shrub|weed|nettle|potted|compost/.test(n) && partes.length > 1 ? partes.map(p => [p]) : [partes];
      const [alc, cupo, sombra] = TIPOS[n];
      this.tipos.set(n, { alc, variantes: variantes.map(v => {
        const geos = v.map(p => { const q = p.geometry.clone().applyMatrix4(p.matrixWorld); return { q, m: p.material }; });
        const caja = new THREE.Box3(); geos.forEach(x => { x.q.computeBoundingBox(); caja.union(x.q.boundingBox); });
        const c = caja.getCenter(new THREE.Vector3()), alto = caja.max.y - caja.min.y;
        return { alto, mallas: geos.map(({ q, m }) => {
          q.translate(-c.x, -caja.min.y, -c.z); if (m.alphaMap || m.transparent || m.alphaTest > 0 || /shrub|weed|nettle/.test(n)) { m.transparent = false; m.alphaTest = 0.45; m.side = THREE.DoubleSide; }
          const im = new THREE.InstancedMesh(q, m, Math.ceil(cupo / variantes.length)); im.count = 0; im.frustumCulled = false; im.castShadow = sombra; im.receiveShadow = true; this.grupo.add(im); return im;
        }) };
      }) });
      this.ultimo.set(1e9, 1e9);
    })).catch(e => console.error('calle', e));
  }

  // bolsas, papeles y plástico tirado: láminas arrugadas, y botellas de gaseosa
  retales() {
    const geo = new THREE.PlaneGeometry(0.24, 0.19, 9, 8).rotateX(-Math.PI / 2), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, 0.012 + 0.016 * Math.sin(x * 61 + z * 23) * Math.cos(z * 73 - x * 31) + 0.01 * azar(i, 3)); p.setX(i, x * (0.75 + 0.45 * azar(i, 1))); p.setZ(i, z * (0.75 + 0.45 * azar(i, 2))); }
    geo.computeVertexNormals();
    const bot = new THREE.LatheGeometry([[0, 0], [0.032, 0], [0.036, 0.015], [0.033, 0.05], [0.036, 0.09], [0.036, 0.15], [0.028, 0.19], [0.013, 0.22], [0.013, 0.235], [0.016, 0.238], [0.016, 0.255], [0, 0.255]].map(q => new THREE.Vector2(...q)), 14).rotateZ(Math.PI / 2).translate(0.12, 0.034, 0);
    const crear = (n, g, m, cupo, alc) => { const im = new THREE.InstancedMesh(g, m, cupo); im.count = 0; im.frustumCulled = false; im.receiveShadow = true; this.grupo.add(im); this['im_' + n] = im; this['alc_' + n] = alc; };
    crear('retal', geo, new THREE.MeshStandardMaterial({ roughness: 0.55, side: THREE.DoubleSide }), 2600, 34);
    crear('botellita', bot, new THREE.MeshStandardMaterial({ roughness: 0.18, metalness: 0.1, transparent: true, opacity: 0.8 }), 420, 34);
  }

  // matas de pasto: hojas finas y curvas, una por una
  matas() {
    const P = [], N = [], C = [], tono = [[0.10, 0.17, 0.035], [0.17, 0.23, 0.05], [0.30, 0.26, 0.09]];
    for (let h = 0; h < 70; h++) {
      const a = azar(h, 1) * 6.283, r = Math.sqrt(azar(h, 2)) * 0.11, alto = 0.07 + azar(h, 3) * 0.2, cae = 0.04 + azar(h, 4) * 0.14, ancho = 0.0035 + azar(h, 5) * 0.003, col = tono[Math.floor(azar(h, 6) * 3)];
      const dx = Math.cos(a), dz = Math.sin(a), pt = (t, lado) => { const w = ancho * (1 - t * 0.9) * lado; return [dx * (r + cae * t * t) - dz * w, alto * (t - 0.35 * t * t * t), dz * (r + cae * t * t) + dx * w]; };
      for (let k = 0; k < 4; k++) { const t0 = k / 4, t1 = (k + 1) / 4, q = [pt(t0, -1), pt(t0, 1), pt(t1, 1), pt(t1, -1)];
        for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...q[i]); N.push(dx * 0.35, 0.9, dz * 0.35); const l = 0.55 + 0.6 * (i < 2 ? t0 : t1); C.push(col[0] * l, col[1] * l, col[2] * l); } }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    const im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), 1100); im.count = 0; im.frustumCulled = false; im.receiveShadow = true; this.grupo.add(im); this.imPasto = im;
  }

  anotar(nombre, x, z, giro, esc, extra = null, y = null) {
    const k = Math.floor(x / 20) + ',' + Math.floor(z / 20), L = this.lotes.get(nombre);
    if (!L.has(k)) L.set(k, []);
    L.get(k).push([x, y ?? Math.max(alturaEn(x, z), 0.02), z, giro, esc, extra]);
  }
  libre(x, z, r = 0.25) { return Math.abs(alturaEn(x + 4, z) - alturaEn(x - 4, z)) + Math.abs(alturaEn(x, z + 4) - alturaEn(x, z - 4)) < 2.2 && !enSitio(x, z) && Math.hypot(x + 1012, z + 4722) > 52 && alturaEn(x, z) > 0.25 && !this.casas.ocupado(x, z, null) && !this.casas.ocupado(x + r, z, null) && !this.casas.ocupado(x - r, z, null) && !this.casas.ocupado(x, z + r, null) && !this.casas.ocupado(x, z - r, null); }
  // no tapar las puertas
  paso(x, z) { return this.puertas.every(([px, pz]) => (x - px) ** 2 + (z - pz) ** 2 > 1.7); }

  sembrar() {
    const casas = this.casas.lista.filter(c => c.int);
    this.puertas = []; for (const c of casas) if (c.int.puerta) { const d = c.int.puerta; this.puertas.push([d.x + d.nx * 0.7, d.z + d.nz * 0.7]); }
    const PLASTICOS = ['#d8d9d4', '#20242a', '#2d5fa8', '#c23b30', '#e3c23c', '#4b8c5a', '#b9b4a6', '#8d8578', '#e9e6dc'];
    const basura = (x, z, s) => {
      const r = azar(s, 1), giro = azar(s, 2) * 6.283;
      if (r < 0.66) this.anotar('retal', x, z, giro, 0.5 + azar(s, 3) * 1.1, PLASTICOS[Math.floor(azar(s, 4) * PLASTICOS.length)]);
      else if (r < 0.90) this.anotar('botellita', x, z, giro, 0.8 + azar(s, 3) * 0.6, azar(s, 4) < 0.5 ? '#cfe6ea' : azar(s, 5) < 0.5 ? '#3f7a45' : '#8a4a1c');
      else this.anotar(r < 0.95 ? 'bleach_bottle' : 'plastic_bottle_gallon', x, z, giro, 0.85 + azar(s, 3) * 0.3);
    };
    let s = 1;
    for (const c of casas) {
      for (const l of c.int.lados) {
        if (l.medianera) continue;
        const punto = (u, d) => [l.ax + l.dx * u + l.nx * d, l.az + l.dz * u + l.nz * d];
        // maleza al pie del muro
        for (let u = 0.2; u < l.L; u += 0.42) { s++; const [x, z] = punto(u + azar(s, 1) * 0.3, 0.08 + azar(s, 2) * 0.35); const r = azar(s, 3); if (r < 0.34 && this.libre(x, z, 0.02) && this.paso(x, z)) this.anotar(r < 0.25 ? 'shrub_sorrel_01' : r < 0.32 ? 'weed_plant_02' : 'nettle_plant', x, z, azar(s, 4) * 6.283, r < 0.25 ? 3.5 + azar(s, 5) * 4 : 2 + azar(s, 5) * 2.5); }
        // cosas arrimadas a la pared
        for (let u = 0.5; u < l.L - 0.3; u += 1.25) {
          s++; if (azar(s, 1) > 0.5) continue;
          const [x, z] = punto(u + azar(s, 2) * 0.5, 0.38 + azar(s, 3) * 0.2); if (!this.libre(x, z) || !this.paso(x, z)) continue;
          const r = azar(s, 4), n = r < 0.14 ? 'trashbag' : r < 0.23 ? 'plastic_jerrycan' : r < 0.31 ? 'plastic_crate_02' : r < 0.39 ? 'old_tyre' : r < 0.46 ? 'wooden_bucket_02' : r < 0.54 ? 'rock_09' : r < 0.60 ? 'cement_bag' : r < 0.65 ? 'barrel_03' : r < 0.72 ? 'plastic_monobloc_chair_01' : r < 0.77 ? 'planter_pot_clay' : r < 0.80 ? 'potted_plant_04' : r < 0.92 ? 'shrub_03' : 'compost_bags';
          this.anotar(n, x, z, azar(s, 5) * 6.283, n === 'shrub_03' ? 0.9 + azar(s, 6) * 1.1 : n === 'rock_09' ? 2 + azar(s, 6) * 4 : 0.85 + azar(s, 6) * 0.3);
        }
      }
      // basura regada alrededor de cada casa
      for (let i = 0; i < 44; i++) { s++; const x = c.bb[0] - 2.5 + azar(s, 6) * (c.bb[1] - c.bb[0] + 5), z = c.bb[2] - 2.5 + azar(s, 7) * (c.bb[3] - c.bb[2] + 5); if (this.libre(x, z, 0.1)) basura(x, z, s); }
      // montones de basura en los lotes
      s++; if (azar(s, 1) < 0.6) {
        const x = c.bb[1] + 0.5 + azar(s, 2) * 5 * (azar(s, 3) < 0.5 ? 1 : -1), z = c.bb[3] + 0.5 + azar(s, 4) * 5 * (azar(s, 5) < 0.5 ? 1 : -1);
        if (this.libre(x, z, 1) && this.paso(x, z)) {
          for (let i = 0; i < 7; i++) { s++; const a = azar(s, 1) * 6.283, d = azar(s, 2) * 1.1; this.anotar(azar(s, 3) < 0.7 ? 'trashbag' : azar(s, 4) < 0.5 ? 'old_tyre' : 'rock_09', x + Math.cos(a) * d, z + Math.sin(a) * d, a * 3, (azar(s, 3) >= 0.7 && azar(s, 4) >= 0.5 ? 3 : 0.55 + azar(s, 5) * 0.55), null, alturaEn(x, z) + (i > 4 ? 0.22 : -0.03)); }
          for (let i = 0; i < 45; i++) { s++; const a = azar(s, 1) * 6.283, d = Math.sqrt(azar(s, 2)) * 2.6, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (this.libre(px, pz, 0.05)) basura(px, pz, s); }
        }
      }
    }
    // pasto en manchones: en los lotes y al pie de los muros
    for (const c of casas) for (let m = 0; m < 5; m++) {
      s++; const mx = c.bb[0] - 4 + azar(s, 1) * (c.bb[1] - c.bb[0] + 8), mz = c.bb[2] - 4 + azar(s, 2) * (c.bb[3] - c.bb[2] + 8);
      for (let i = 0; i < 11; i++) { s++; const a = azar(s, 1) * 6.283, d = azar(s, 2) * 1.3, x = mx + Math.cos(a) * d, z = mz + Math.sin(a) * d; if (this.libre(x, z, 0.08) && this.paso(x, z)) this.anotar('pasto', x, z, a * 5, 0.6 + azar(s, 3) * 0.9 * (1.3 - d)); }
    }
    // llantas, piedras y sacos sobre las láminas
    for (const c of this.casas.lista) for (const [x, y, z, r] of c.sobre) { const n = r < 0.45 ? 'rock_09' : r < 0.82 ? 'old_tyre' : 'cement_bag'; this.anotar(n === 'old_tyre' ? 'llantaTecho' : n, x, z, r * 40, n === 'rock_09' ? 2.5 + r * 6 : 0.8 + r * 0.3, null, y); }
    // a los lados de las calles
    for (const v of this.vias) for (let k = 0; k + 3 < v.p.length; k += 2) {
      const x0 = v.p[k] / 10, z0 = v.p[k + 1] / 10, x1 = v.p[k + 2] / 10, z1 = v.p[k + 3] / 10, L = Math.hypot(x1 - x0, z1 - z0);
      if (L < 0.5 || Math.hypot(x0 - this.zx, z0 - this.zz) > this.R) continue;
      const dx = (x1 - x0) / L, dz = (z1 - z0) / L;
      for (let u = 0; u < L; u += 0.3) {
        s++; const lado = azar(s, 1) < 0.5 ? 1 : -1, d = (0.15 + azar(s, 2) * 3.6) * lado, x = x0 + dx * u - dz * d, z = z0 + dz * u + dx * d;
        if (!this.libre(x, z, 0.1)) continue;
        const r = azar(s, 4);
        if (Math.abs(d) < 1.6) { if (r < 0.7) basura(x, z, s); } else if (r < 0.55) basura(x, z, s); else if (r < 0.72) this.anotar('shrub_sorrel_01', x, z, r * 31, 3 + azar(s, 5) * 4); else if (r < 0.755) this.anotar('weed_plant_02', x, z, r * 31, 2 + azar(s, 5) * 2.5); else if (r < 0.80) this.anotar('rock_09', x, z, r * 31, 0.7 + azar(s, 5) * 2); else if (r < 0.86) this.anotar('trashbag', x, z, r * 31, 0.45 + azar(s, 5) * 0.55);
      }
    }
  }

  // postes de concreto a un lado de la calle, con crucetas, cables colgando y acometidas a las casas
  postes() {
    const puestos = [], cables = [], madera = [], concreto = [];
    const cerca = (x, z, d) => puestos.some(p => Math.hypot(p.x - x, p.z - z) < d);
    const cable = (a, b, comba) => { if (Math.hypot(a[0] + 1012, a[2] + 4722) < 60 || Math.hypot(b[0] + 1012, b[2] + 4722) < 60) return; let p = a; for (let i = 1, n = MOVIL ? 4 : 10; i <= n; i++) { const t = i / n, q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - comba * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; cables.push([p, q]); p = q; } };
    let s = 7;
    for (const v of this.vias) {
      if (/footway|path|steps/.test(v.t)) continue;
      let prev = null, falta = 3;
      for (let k = 0; k + 3 < v.p.length; k += 2) {
        const x0 = v.p[k] / 10, z0 = v.p[k + 1] / 10, x1 = v.p[k + 2] / 10, z1 = v.p[k + 3] / 10, L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.5) continue;
        const dx = (x1 - x0) / L, dz = (z1 - z0) / L;
        let u = falta;
        for (; u < L; u += 24) {
          s++; const x = x0 + dx * u - dz * 3.0, z = z0 + dz * u + dx * 3.0;
          if (Math.hypot(x - this.zx, z - this.zz) > this.R || !this.libre(x, z, 0.3) || !this.paso(x, z) || cerca(x, z, 12)) { continue; }
          const y = alturaEn(x, z), ld = 0.05 * (azar(s, 1) - 0.5), lz = 0.05 * (azar(s, 2) - 0.5), alto = 6.6 + azar(s, 3) * 0.8;
          const p = { x, z, y, top: [x + ld * alto, y + alto, z + lz * alto], dx, dz };
          concreto.push({ de: [x, y - 0.2, z], a: p.top, r0: 0.15, r1: 0.09 });
          for (const h of [0.12, 0.55]) madera.push({ de: [p.top[0] + dz * 0.65, p.top[1] - h, p.top[2] - dx * 0.65], a: [p.top[0] - dz * 0.65, p.top[1] - h, p.top[2] + dx * 0.65], r0: 0.035, r1: 0.035 });
          puestos.push(p);
          if (prev && Math.hypot(prev.x - x, prev.z - z) < 40) {
            for (const [o, h] of [[-0.55, 0.12], [0.55, 0.12], [-0.3, 0.55], [0.12, 0.55], [0, 1.25], [0.05, 1.5]]) cable([prev.top[0] + prev.dz * o, prev.top[1] - h + 0.05, prev.top[2] - prev.dx * o], [p.top[0] + dz * o, p.top[1] - h + 0.05, p.top[2] - dx * o], 0.18 + azar(s, 4 + h) * 0.45);
          }
          prev = p;
        }
        falta = u - L;
      }
    }
    // acometidas
    for (const c of this.casas.lista) {
      if (!c.int || !c.int.puerta) continue;
      const d = c.int.puerta; let m = null, md = 18;
      for (const p of puestos) { const q = Math.hypot(p.x - d.x, p.z - d.z); if (q < md) { md = q; m = p; } }
      if (m && azar(c.i, 3) < 0.8) cable([m.top[0], m.top[1] - 0.7 - azar(c.i, 4), m.top[2]], [d.x + d.nx * 0.03, c.int.piso + 2.45, d.z + d.nz * 0.03], 0.25 + azar(c.i, 5) * 0.6);
    }
    const tubos = (todos, color, lados, rug) => {
      const celdas = new Map(); for (const t of todos) { const k = Math.floor(t.de[0] / 200) + ',' + Math.floor(t.de[2] / 200); (celdas.get(k) || celdas.set(k, []).get(k)).push(t); }
      return [...celdas.values()].map(uno);
    };
    const uno = (lista) => { const [color, lados, rug] = estilo;
      const geo = new THREE.CylinderGeometry(1, 1, 1, lados, 1, false), p = geo.attributes.position;
      const mat = new THREE.MeshStandardMaterial({ color, roughness: rug });
      const im = new THREE.InstancedMesh(geo, mat, lista.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), esc = new THREE.Vector3();
      lista.forEach((t, i) => { a.fromArray(t.de); b.fromArray(t.a); const d = b.clone().sub(a), L = d.length(); q.setFromUnitVectors(Y, d.divideScalar(L)); M.compose(a.add(b).multiplyScalar(0.5), q, esc.set((t.r0 + t.r1) / 2, L, (t.r0 + t.r1) / 2)); im.setMatrixAt(i, M); });
      im.computeBoundingSphere(); im.castShadow = !MOVIL; im.receiveShadow = true; this.escena.add(im); return im;
    };
    let estilo;
    this.puestos = puestos;
    estilo = ['#8b877c', MOVIL ? 8 : 18, 0.92]; this.mPostes = tubos(concreto);
    estilo = ['#4a3a28', MOVIL ? 5 : 8, 0.9]; this.mCrucetas = tubos(madera);
    estilo = ['#141414', 3, 0.6]; this.mCables = tubos(cables.map(([de, a]) => ({ de, a, r0: 0.011, r1: 0.011 })));
  }

  // ropa tendida en los patios
  tendederos() {
    const prenda = (tipo, color) => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = color;
      const P = tipo === 0 ? [[30, 8], [52, 4], [64, 14], [76, 4], [98, 8], [124, 40], [106, 56], [94, 44], [96, 122], [32, 122], [34, 44], [22, 56], [4, 40]]
        : tipo === 1 ? [[30, 4], [98, 4], [108, 124], [74, 124], [64, 44], [54, 124], [20, 124]] : [[6, 4], [122, 4], [124, 116], [4, 124]];
      g.beginPath(); P.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.fill(); g.globalCompositeOperation = 'source-atop';
      for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${azar(i, 1) < 0.5 ? '255,255,255' : '40,30,20'},${0.04 + azar(i, 2) * 0.09})`; g.fillRect(azar(i, 3) * 128, azar(i, 4) * 128, 1 + azar(i, 5) * 5, 1 + azar(i, 6) * 3); }
      for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(12 + i * 19 + azar(i, 9) * 8, 0, 4, 128); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    };
    const COL = ['#d9d6cc', '#2f4f7f', '#a3332c', '#d9b13b', '#3c6e54', '#23252b', '#c4738e', '#7a8f9c', '#b96a2c'];
    const mats = [];
    for (let t = 0; t < 3; t++) for (let k = 0; k < 6; k++) {
      const m = new THREE.MeshStandardMaterial({ map: prenda(t, COL[(k * 2 + t * 3) % COL.length]), alphaTest: 0.5, roughness: 0.95, side: THREE.DoubleSide });
      m.onBeforeCompile = (sh) => { sh.uniforms.uT = this.uT; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
        { float cae = 0.5 - uv.y; float f = modelMatrix[3].x * 1.7 + modelMatrix[3].z; transformed.z += cae * (0.07 * sin(uT * 1.6 + f) + 0.03 * sin(uT * 3.7 + position.x * 9.0 + f)) + 0.012 * sin(position.x * 31.0); }`); };
      m.customProgramCacheKey = () => 'ropa'; mats.push(m);
    }
    const geo = new THREE.PlaneGeometry(1, 1, 10, 8), cuerdas = [];
    this.ropas = new THREE.Group(); this.escena.add(this.ropas);
    let s = 3;
    for (const c of this.casas.lista) {
      if (!c.int || azar(c.i, 11) > 0.42) continue;
      for (const l of c.int.lados) {
        if (l.medianera || l.L < 3 || l.vanos.some(h => h.tipo === 'puerta')) continue;
        const d = 1.15, largo = Math.min(l.L, 5), a = [l.ax + l.nx * d, l.az + l.nz * d], b = [a[0] + l.dx * largo, a[1] + l.dz * largo];
        if (![0, 0.5, 1].every(t => this.libre(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0.3))) continue;
        const y = c.int.piso + 1.72;
        for (const p of [a, b]) cuerdas.push([[p[0], alturaEn(p[0], p[1]) - 0.1, p[1]], [p[0], y + 0.06, p[1]], 0.03]);
        cuerdas.push([[a[0], y, a[1]], [b[0], y, b[1]], 0.004]);
        for (let u = 0.45; u < largo - 0.3; u += 0.55 + azar(s, 2) * 0.4) {
          s++; const tipo = Math.floor(azar(s, 1) * 3), w = tipo === 1 ? 0.5 : tipo === 2 ? 0.55 : 0.66, h = tipo === 1 ? 0.85 : tipo === 2 ? 0.75 : 0.68;
          const m = new THREE.Mesh(geo, mats[tipo * 6 + Math.floor(azar(s, 3) * 6)]);
          m.position.set(a[0] + l.dx * u, y - h / 2 + 0.02, a[1] + l.dz * u); m.scale.set(w, h, 1); m.rotation.y = Math.atan2(l.nx, l.nz); m.castShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); this.ropas.add(m);
        }
        break;
      }
    }
    const cg = new THREE.CylinderGeometry(1, 1, 1, 6), im = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ color: '#4d4236', roughness: 0.9 }), cuerdas.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    cuerdas.forEach(([de, a, r], i) => { const A = new THREE.Vector3(...de), B = new THREE.Vector3(...a), d = B.clone().sub(A), L = d.length(); q.setFromUnitVectors(Y, d.divideScalar(L)); M.compose(A.add(B).multiplyScalar(0.5), q, new THREE.Vector3(r, L, r)); im.setMatrixAt(i, M); });
    im.computeBoundingSphere(); im.castShadow = true; this.escena.add(im); this.mCuerdas = im;
  }

  actualizar(cam, t) {
    this.uT.value = t;
    for (const [lista, alc] of [[this.mPostes, MOVIL ? 250 : 900], [this.mCrucetas, MOVIL ? 180 : 600], [this.mCables, MOVIL ? 120 : 450]]) for (const m of lista) m.visible = cam.position.y < alc && Math.hypot(m.boundingSphere.center.x - cam.position.x, m.boundingSphere.center.z - cam.position.z) < alc + 140;
    const lejos = cam.position.y > 130 || Math.hypot(cam.position.x - this.zx, cam.position.z - this.zz) > this.R + 150;
    this.grupo.visible = !lejos; this.ropas.visible = cam.position.y < 350; this.mCuerdas.visible = this.ropas.visible;
    if (lejos) return;
    for (const m of this.ropas.children) m.visible = Math.abs(m.position.x - cam.position.x) + Math.abs(m.position.z - cam.position.z) < 220;
    const x = cam.position.x, z = cam.position.z;
    if (Math.hypot(x - this.ultimo.x, z - this.ultimo.y) < 4) return;
    this.ultimo.set(x, z);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Vector3(), p = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    const cercanos = (nombre, alc) => {
      const L = this.lotes.get(nombre), res = [], n = Math.ceil(alc / 20), i0 = Math.floor(x / 20), j0 = Math.floor(z / 20);
      for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const o of L.get((i0 + i) + ',' + (j0 + j)) || []) { const d = (o[0] - x) ** 2 + (o[2] - z) ** 2; if (d < alc * alc) res.push([d, o]); }
      return res.sort((a, b) => a[0] - b[0]);
    };
    const poner = (ims, o, escala) => { q.setFromAxisAngle(Y, o[3]); p.set(o[0], o[1], o[2]); M.compose(p, q, e.setScalar(escala)); for (const im of ims) { if (im.count >= im.instanceMatrix.count) continue; im.setMatrixAt(im.count, M); if (o[5]) im.setColorAt(im.count, col.set(o[5])); im.count++; } };
    for (const n of ['retal', 'botellita']) { const im = this['im_' + n]; im.count = 0; for (const [, o] of cercanos(n, this['alc_' + n])) poner([im], o, o[4]); im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    this.imPasto.count = 0; for (const [, o] of cercanos('pasto', 40)) poner([this.imPasto], o, o[4]); this.imPasto.instanceMatrix.needsUpdate = true;
    const llanta = this.tipos.get('old_tyre');
    if (llanta) { if (!this.tumbadas) this.tumbadas = llanta.variantes[0].mallas.map(m => { const g = m.geometry.clone(); g.rotateX(Math.PI / 2); g.computeBoundingBox(); g.translate(0, -g.boundingBox.min.y, -(g.boundingBox.min.z + g.boundingBox.max.z) / 2); const im = new THREE.InstancedMesh(g, m.material, 200); im.frustumCulled = false; im.castShadow = true; this.grupo.add(im); return im; });
      for (const im of this.tumbadas) im.count = 0; for (const [, o] of cercanos('llantaTecho', 110)) poner(this.tumbadas, o, o[4]); for (const im of this.tumbadas) im.instanceMatrix.needsUpdate = true; }
    for (const [n, T] of this.tipos) {
      for (const v of T.variantes) for (const im of v.mallas) im.count = 0;
      for (const [, o] of cercanos(n, T.alc)) poner(T.variantes[Math.floor(Math.abs(o[3] * 997)) % T.variantes.length].mallas, o, o[4]);
      for (const v of T.variantes) for (const im of v.mallas) im.instanceMatrix.needsUpdate = true;
    }
  }
}
