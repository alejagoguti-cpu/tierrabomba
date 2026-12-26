// Árboles y palmas entre las casas y en los cerros que rodean los pueblos, como se ve en las fotos aéreas.
// Entran al mismo sistema de árboles: de lejos como estampa, de cerca en 3D.
import { alturaEn } from './geo.js';
import { enSitio } from './equip.js';

const azar = (s, k) => { const x = Math.sin(s * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

export function sembrarMonte(casas, vias, veto) {
  const via = new Set();
  for (const v of vias) for (let k = 0; k + 3 < v.p.length; k += 2) {
    const x0 = v.p[k] / 10, z0 = v.p[k + 1] / 10, x1 = v.p[k + 2] / 10, z1 = v.p[k + 3] / 10, n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 2) || 1;
    for (let q = 0; q <= n; q++) via.add(Math.round((x0 + (x1 - x0) * q / n) / 4) + ',' + Math.round((z0 + (z1 - z0) * q / n) / 4));
  }
  const libre = (x, z, r) => alturaEn(x, z) > 0.5 && !via.has(Math.round(x / 4) + ',' + Math.round(z / 4)) && !enSitio(x, z) && !veto(x, z) && [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => !casas.ocupado(x + a, z + b, null));
  const T = [], puestos = new Set();
  const poner = (x, z, tipo, escala, v, r) => { const k = Math.round(x / 4.5) + ',' + Math.round(z / 4.5); if (puestos.has(k) || !libre(x, z, r)) return; puestos.add(k); T.push([x, z, tipo, v, escala]); };
  let s = 11;
  for (const c of casas.lista) {
    const x = (c.bb[0] + c.bb[1]) / 2, z = (c.bb[2] + c.bb[3]) / 2;
    for (let i = 0; i < 7; i++) { s++; const a = azar(s, 1) * 6.283, d = 5 + azar(s, 2) * 9, palma = azar(s, 3) < 0.28; poner(x + Math.cos(a) * d, z + Math.sin(a) * d, palma ? 1 : 0, palma ? 0.7 + azar(s, 4) * 0.6 : 0.55 + azar(s, 4) * 0.75, Math.floor(azar(s, 5) * 4), palma ? 0.6 : 1.6); }
  }
  // monte cerrado en las laderas alrededor de cada pueblo
  const celdas = new Set();
  for (const c of casas.lista) for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) celdas.add((Math.floor(c.bb[0] / 9) + i) + ',' + (Math.floor(c.bb[2] / 9) + j));
  for (const k of celdas) {
    const [i, j] = k.split(',').map(Number); s++;
    const x = i * 9 + azar(i * 31 + j, 1) * 8, z = j * 9 + azar(i * 17 + j, 2) * 8;
    if (alturaEn(x, z) > 5.5) poner(x, z, azar(s, 3) < 0.08 ? 1 : 0, 0.8 + azar(s, 4) * 0.7, Math.floor(azar(s, 5) * 4), 3);
  }
  return T;
}
