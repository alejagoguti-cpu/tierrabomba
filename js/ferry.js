// El ferry del muelle del corregimiento, como se ve en la foto de dron: casco largo y bajo azul petróleo,
// salón abierto bajo un techo gris, puente con parabrisas inclinado, llantas de defensa y pasajeros.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fibra } from './lanchas.js';

const L = 15.5, B = 4.3;
const manga = (u) => B / 2 * (u < 0.55 ? 0.86 + 0.14 * Math.sin(u / 0.55 * Math.PI / 2) : Math.max(0.02, Math.cos((u - 0.55) / 0.45 * Math.PI / 2)) ** 0.7);
const borda = (u) => 0.95 + 1.1 * Math.max(0, u - 0.4) ** 2 * 2.2;
const X = (u) => (u - 0.5) * L;

export function ferry(escena, vida, x, z, giro) {
  const P = [], c = new THREE.Color();
  const malla = (color, quads) => {                       // cuadriláteros sueltos con color propio
    const pos = []; for (const q of quads) for (const k of [0, 1, 2, 0, 2, 3]) pos.push(...q[k]);
    c.set(color); const col = []; for (let i = 0; i < pos.length / 3; i++) col.push(c.r, c.g, c.b);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); P.push(g);
  };
  const tinta = (g, color) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); c.set(color); const n = g.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); P.push(g); };
  const caja = (color, w, h, d, px, py, pz = 0) => tinta(new THREE.BoxGeometry(w, h, d).translate(px, py, pz), color);
  // casco: secciones con quilla, pantoque y borda; la proa sube y se afila
  const seccion = (u, s) => { const w = manga(u), h = borda(u), q = -0.55 + 0.55 * Math.max(0, (u - 0.72) / 0.28) ** 2; return [[X(u), q, 0], [X(u), q + 0.18, s * w * 0.72], [X(u), 0.22, s * w * 0.95], [X(u), h - 0.22, s * w], [X(u), h, s * w * 1.02]]; };
  const N = 40, tonos = ['#1c2b33', '#2b4a5c', '#345a70', '#c9cbc6'];
  for (const s of [-1, 1]) for (let i = 0; i < N; i++) {
    const a = seccion(i / N, s), b = seccion((i + 1) / N, s);
    for (let k = 0; k < 4; k++) malla(tonos[k], [s > 0 ? [a[k], b[k], b[k + 1], a[k + 1]] : [a[k], a[k + 1], b[k + 1], b[k]]]);
  }
  { const a = seccion(0, -1), b = seccion(0, 1); for (let k = 0; k < 4; k++) malla(tonos[k], [[a[k], a[k + 1], b[k + 1], b[k]]]); }
  for (let i = 0; i < N; i++) { const u0 = i / N, u1 = (i + 1) / N; malla('#6c716f', [[[X(u0), borda(u0) - 0.3, -manga(u0)], [X(u0), borda(u0) - 0.3, manga(u0)], [X(u1), borda(u1) - 0.3, manga(u1)], [X(u1), borda(u1) - 0.3, -manga(u1)]]]); }
  const piso = 0.65;
  // salón: parales, baranda, bancas y techo apenas curvo
  const x0 = X(0.07), x1 = X(0.6), techo = 2.75, ancho = B * 0.47;
  for (let px = x0; px <= x1 + 0.01; px += (x1 - x0) / 6) for (const s of [-1, 1]) tinta(new THREE.CylinderGeometry(0.035, 0.035, techo - piso, 8).translate(px, (techo + piso) / 2, s * ancho), '#aeb2b3');
  for (const s of [-1, 1]) { caja('#aeb2b3', x1 - x0, 0.05, 0.05, (x0 + x1) / 2, piso + 0.95, s * ancho); caja('#2b4a5c', x1 - x0, 0.35, 0.05, (x0 + x1) / 2, techo - 0.17, s * (ancho + 0.02)); }
  const zs = [...Array(9)].map((_, k) => -ancho - 0.2 + k * (ancho + 0.2) / 4), alto = (q) => techo + 0.06 + 0.16 * (1 - (q / (ancho + 0.2)) ** 2);
  for (let k = 0; k < 8; k++) malla('#8f9597', [[[x0 - 0.3, alto(zs[k]), zs[k]], [x0 - 0.3, alto(zs[k + 1]), zs[k + 1]], [x1 + 0.5, alto(zs[k + 1]), zs[k + 1]], [x1 + 0.5, alto(zs[k]), zs[k]]]]);
  const bancas = [...Array(5)].map((_, k) => x0 + 0.7 + k * 1.45);
  for (const px of bancas) for (const s of [-1, 1]) { caja('#1f5f8a', 0.42, 0.07, ancho * 0.75, px, piso + 0.45, s * ancho * 0.52); caja('#1f5f8a', 0.07, 0.45, ancho * 0.75, px - 0.22, piso + 0.72, s * ancho * 0.52); }
  // puente de mando: paredes, parabrisas inclinado y techo
  const c0 = x1 + 0.35, c1 = c0 + 2.0, w = ancho * 0.86, yb = piso + 1.0, yt = techo - 0.05;
  for (const s of [-1, 1]) {
    malla('#aab1b4', [[[c0, piso, s * w], [c1 + 0.5, piso, s * w], [c1 + 0.45, yb, s * w], [c0, yb, s * w]]]);
    malla('#0e1a22', [[[c0 + 0.15, yb, s * w], [c1 + 0.45, yb, s * w], [c1, yt - 0.18, s * w], [c0 + 0.15, yt - 0.18, s * w]]]);
    malla('#aab1b4', [[[c0, yt - 0.18, s * w], [c1, yt - 0.18, s * w], [c1 - 0.1, yt, s * w], [c0, yt, s * w]]]);
  }
  malla('#aab1b4', [[[c1 + 0.5, piso, -w], [c1 + 0.5, piso, w], [c1 + 0.45, yb, w], [c1 + 0.45, yb, -w]]]);
  malla('#13222c', [[[c1 + 0.45, yb, -w], [c1 + 0.45, yb, w], [c1, yt - 0.1, w], [c1, yt - 0.1, -w]]]);
  for (const pz of [-w / 3, w / 3]) tinta(new THREE.CylinderGeometry(0.025, 0.025, 1.0, 6).rotateZ(0.42).translate(c1 + 0.235, (yb + yt) / 2 - 0.05, pz), '#c4c8c8');
  malla('#8f9597', [[[c0 - 0.1, yt + 0.02, -w - 0.12], [c0 - 0.1, yt + 0.02, w + 0.12], [c1 + 0.2, yt - 0.06, w + 0.12], [c1 + 0.2, yt - 0.06, -w - 0.12]]]);
  // mástil, bandera, barandilla de proa, llantas y cabos
  tinta(new THREE.CylinderGeometry(0.03, 0.04, 1.6, 8).translate(c0, yt + 0.8, 0), '#d8dad8');
  for (const [k, col] of [['#f2c200'], ['#1c3f94'], ['#b3202a']].entries()) caja(col[0], 0.55, 0.11, 0.015, c0 - 0.3, yt + 1.5 - k * 0.11, 0);
  for (const s of [-1, 1]) { const pts = [0.76, 0.82, 0.88, 0.94, 0.985].map(u => new THREE.Vector3(X(u), borda(u) + 0.55, s * manga(u) * 0.95)); tinta(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.03, 6), '#c4c8c8'); for (const p of pts) tinta(new THREE.CylinderGeometry(0.02, 0.02, 0.55, 6).translate(p.x, p.y - 0.27, p.z), '#c4c8c8');
    for (const u of [0.12, 0.3, 0.48, 0.66]) tinta(new THREE.TorusGeometry(0.27, 0.1, 8, 18).translate(X(u), 0.5, s * (manga(u) + 0.09)), '#111213'); }
  const g = new THREE.Group(), m = new THREE.Mesh(mergeGeometries(P), fibra()); m.castShadow = m.receiveShadow = true; g.add(m);
  g.position.set(x, -0.05, z); g.rotation.y = giro; escena.add(g);
  // pasajeros sentados en las bancas y el capitán
  const co = Math.cos(giro), si = Math.sin(giro), en = (u, v) => [x + co * u + si * v, z - si * u + co * v];
  const quien = ['Male_Adult_04', 'Female_Adult_01', 'Male_Adult_12', 'Female_Adult_07', 'Male_Adult_18', 'Female_Adult_14', 'Female_Child_01', 'Female_Adult_08', 'Male_Child_02'];
  let k = 0;
  for (const px of bancas) for (const s of [-1, 1]) if ((k * 7) % 5 !== 2) { const [wx, wz] = en(px + 0.02, s * ancho * (0.3 + (k % 3) * 0.2)); vida.sitios.push({ x: wx, z: wz, y: piso - 0.05 + 0.47, mod: quien[k++ % 9], giro: giro + Math.PI / 2, sienta: true, fijo: true, anda: false, ropa: k % 8, s: 700 + k }); } else k++;
}
