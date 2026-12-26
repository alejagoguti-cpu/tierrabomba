// Porches frente a las casas (piso de cemento, dos columnas, techo de lámina o palma y murito para sentarse),
// con la gente que pasa el día en ellos, y los grupos que conversan en los callejones.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { alturaEn } from './geo.js';
import { MOVIL } from './movil.js';

const azar = (s, k) => { const x = Math.sin(s * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const ADULTOS = ['Male_Adult_04', 'Male_Adult_12', 'Male_Adult_18', 'Female_Adult_01', 'Female_Adult_07', 'Female_Adult_08', 'Female_Adult_14'];
const NINOS = ['Male_Child_02', 'Female_Child_01'];
const quien = (s, ninos = 0.25) => azar(s, 1) < ninos ? NINOS[Math.floor(azar(s, 2) * 2)] : ADULTOS[Math.floor(azar(s, 2) * 7)];
const caja = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

export class Porches {
  constructor(escena, casas, vias, vida) {
    this.grupo = new THREE.Group(); escena.add(this.grupo); this.mallas = [];
    const L = new THREE.TextureLoader(), tex = (n, rx, ry) => { const t = L.load(`g/pbr/${n}_c.webp`); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; };
    const mat = (o) => new THREE.MeshStandardMaterial({ roughness: 0.92, ...o });
    // en coordenadas del porche: +z sale de la casa, x va a lo largo de la fachada
    const piezas = {
      piso: [caja(2.9, 0.22, 1.65, 0, -0.02, 0.82), mat({ map: tex('damaged_concrete_floor', 1.5, 1) })],
      columnas: [mergeGeometries([-1.36, 1.36].map(x => caja(0.17, 2.3, 0.17, x, 1.15, 1.55)).concat([caja(2.9, 0.14, 0.14, 0, 2.3, 1.55)])), mat({ map: tex('concrete_wall_008', 0.5, 2) })],
      lamina: [new THREE.BoxGeometry(3.1, 0.04, 1.95).rotateX(0.14).translate(0, 2.42, 0.9), mat({ map: tex('rusty_corrugated_iron', 2, 1.3), roughness: 0.7, metalness: 0.2 })],
      palma: [new THREE.BoxGeometry(3.15, 0.13, 2.0).rotateX(0.2).translate(0, 2.45, 0.9), mat({ map: tex('brown_mud_leaves_01', 2, 1.3), color: '#c9a468' })],
      murito: [caja(1.15, 0.44, 0.28, -0.72, 0.22, 1.5), mat({ map: tex('worn_plaster_wall', 1, 0.5) })],
    };
    const sitios = [];
    let s = 900;
    for (const c of casas.lista) {
      const d = c.int && c.int.puerta; if (!d) continue; s++;
      // corrillo delante de la puerta, con o sin porche
      if (azar(s, 2) < 0.3) { const n = 2 + Math.floor(azar(s, 12) * 3), cx = d.x + d.nx * 2.6, cz = d.z + d.nz * 2.6; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + azar(s, 13 + i), x = cx + Math.cos(a) * 0.65, z = cz + Math.sin(a) * 0.65; if (vida.libre(x, z)) vida.sitios.push({ x, z, mod: quien(s * 13 + i, 0.3), giro: Math.atan2(cx - x, cz - z), anda: false, ropa: Math.floor(azar(s, 60 + i) * 8), s: s + 0.3 + i / 20 }); } }
      if (azar(s, 3) > 0.75) continue;
      const tx = d.nz, tz = -d.nx, P = (u, v) => [d.x + tx * u + d.nx * v, d.z + tz * u + d.nz * v];
      if (![[-1.45, 0.5], [1.45, 0.5], [-1.45, 1.75], [1.45, 1.75], [0, 1.2]].every(([u, v]) => { const [x, z] = P(u, v); return alturaEn(x, z) > 0.25 && !casas.ocupado(x, z, c); })) continue;
      const y = alturaEn(...P(0, 0.9)) + 0.06, giro = Math.atan2(d.nx, d.nz);
      sitios.push({ x: d.x, y, z: d.z, giro, palma: azar(s, 4) < 0.18, s });
      const pone = (u, v, extra, k) => { const [x, z] = P(u, v); vida.sitios.push({ x, z, mod: quien(s * 7 + k, extra.sienta ? 0.15 : 0.35), giro: giro + (azar(s, 20 + k) - 0.5) * (extra.sienta ? 0.5 : 4), anda: false, ropa: Math.floor(azar(s, 30 + k) * 8), s: s + k / 10, ...extra }); };
      const r = azar(s, 5);
      if (r < 0.75) pone(-0.95, 1.5, { sienta: true, y: y + 0.44 }, 1);
      if (r < 0.45) pone(-0.42, 1.5, { sienta: true, y: y + 0.44 }, 2);
      if (azar(s, 6) < 0.55) pone(0.75, 0.75 + azar(s, 7) * 0.6, { y: y + 0.09 }, 3);
      if (azar(s, 8) < 0.3) pone(0.3, 2.3, {}, 4);
    }
    // corrillos en las calles
    for (const v of vias) for (let k = 0; k + 3 < v.p.length; k += 2) {
      const x0 = v.p[k] / 10, z0 = v.p[k + 1] / 10, x1 = v.p[k + 2] / 10, z1 = v.p[k + 3] / 10; s++;
      if (azar(s, 1) > 0.75) continue;
      const f = azar(s, 2), x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f;
      if (!casas.cercaDe(x, z, 14) || !vida.libre(x, z)) continue;
      const n = 3 + Math.floor(azar(s, 3) * 5);
      for (let i = 0; i < n; i++) {
        const a = i / n * 6.283 + azar(s, 4 + i), r = 0.55 + azar(s, 9 + i) * 0.45, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (vida.libre(px, pz)) vida.sitios.push({ x: px, z: pz, mod: quien(s * 11 + i), giro: Math.atan2(x - px, z - pz), anda: false, ropa: Math.floor(azar(s, 40 + i) * 8), s: s + i / 10 });
      }
    }
    // y en los patios y callejones entre casas, por cuadrícula
    const vistas = new Set();
    for (const c of casas.lista) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const gx = Math.floor(c.bb[0] / 8) + i, gz = Math.floor(c.bb[2] / 8) + j, k = gx + ',' + gz; if (vistas.has(k)) continue; vistas.add(k);
      const h = gx * 71 + gz; if (azar(h, 1) > 0.22) continue;
      const x = gx * 8 + azar(h, 2) * 8, z = gz * 8 + azar(h, 3) * 8; if (!vida.libre(x, z)) continue;
      const n = 2 + Math.floor(azar(h, 4) * 4);
      for (let q = 0; q < n; q++) { const a = q / n * 6.283 + azar(h, 5 + q), r = 0.5 + azar(h, 10 + q) * 0.55, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (vida.libre(px, pz)) vida.sitios.push({ x: px, z: pz, mod: quien(h * 17 + q, 0.3), giro: Math.atan2(x - px, z - pz), anda: false, ropa: Math.floor(azar(h, 20 + q) * 8), s: 5000 + h + q / 10 }); }
    }
    // la plaza de la iglesia y las canchas de Caño del Oro y del corregimiento nunca están solas
    for (const [cx, cz, radio, grupos] of [[2350, -540, 26, 14], [2318, -515, 22, 9], [-950, -4480, 30, 12]]) for (let g = 0; g < grupos; g++) {
      const h = Math.round(cx + cz) + g * 37, x = cx + (azar(h, 1) - 0.5) * 2 * radio, z = cz + (azar(h, 2) - 0.5) * 2 * radio, n = 2 + Math.floor(azar(h, 3) * 4);
      for (let q = 0; q < n; q++) { const a = q / n * 6.283 + azar(h, 4 + q), px = x + Math.cos(a) * 0.8, pz = z + Math.sin(a) * 0.8; if (vida.libre(px, pz)) vida.sitios.push({ x: px, z: pz, mod: quien(h * 19 + q, 0.4), giro: Math.atan2(x - px, z - pz), anda: false, ropa: Math.floor(azar(h, 20 + q) * 8), s: 9000 + h + q / 10 }); }
    }
    // una malla por pieza y por cuadro de 200 m, para dibujar solo lo cercano
    const cuadros = new Map();
    for (const p of sitios) { const k = Math.floor(p.x / 200) + ',' + Math.floor(p.z / 200); (cuadros.get(k) || cuadros.set(k, []).get(k)).push(p); }
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), uno = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3(), col = new THREE.Color();
    const PINTA = ['#7fb8b0', '#d9a441', '#c9c4b4', '#6d94c4', '#b8705c', '#8fae6a', '#d58fa6'];
    for (const lista of cuadros.values()) for (const [nombre, [geo, m]] of Object.entries(piezas)) {
      const mias = lista.filter(p => nombre === 'palma' ? p.palma : nombre === 'lamina' ? !p.palma : true); if (!mias.length) continue;
      const im = new THREE.InstancedMesh(geo, m, mias.length);
      mias.forEach((p, i) => { im.setMatrixAt(i, M.compose(pos.set(p.x, p.y, p.z), q.setFromAxisAngle(Y, p.giro), uno)); if (nombre === 'murito') im.setColorAt(i, col.set(PINTA[Math.floor(azar(p.s, 50) * PINTA.length)])); });
      im.computeBoundingSphere(); im.castShadow = im.receiveShadow = true; this.grupo.add(im); this.mallas.push(im);
    }
    this.n = sitios.length;
  }
  actualizar(cam) { for (const m of this.mallas) m.visible = m.boundingSphere.center.distanceTo(cam.position) < m.boundingSphere.radius + (MOVIL ? 260 : 600); }
}
