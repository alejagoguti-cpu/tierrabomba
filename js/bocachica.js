// Bocachica como se ve desde el dron: rompeolas en L, muelles, orilla de piedra, lanchas,
// la choza de palma de la punta, el hotel del fondo y el coliseo de techo blanco.
// Posiciones tomadas de la foto aérea; formas de fotos (solo como referencia).
import * as THREE from 'three';
import { alturaEn } from './geo.js';
import { fusionar } from './fusionar.js';

const azar = (s) => () => { const v = Math.sin((s += 1) * 127.1) * 43758.5453; return v - Math.floor(v); };
export const ESPOLONES_BC = [[[-1221, 1597], [-1108, 1518]], [[-1125, 1488], [-1058, 1526]]];
// lanchas amarradas en las dos ensenadas: [x, z, rumbo]
export const lanchasBC = () => { const r = azar(71), L = []; for (const [x0, z0, x1, z1, n] of [[-1100, 1045, -925, 1060, 30], [-1200, 1500, -1140, 1545, 16], [-1175, 960, -1120, 1035, 14]]) for (let i = 0; i < n; i++) { const t = (i + r()) / n; L.push([x0 + (x1 - x0) * t + (r() - 0.5) * 10, z0 + (z1 - z0) * t + (r() - 0.5) * 16, Math.PI / 2 + (r() - 0.5) * 0.7, 500 + L.length]); } return L; };

export function construirBocachica(escena) {
  const g = new THREE.Group(); escena.add(g);
  const m = (c, rug = 0.85, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: rug, ...extra });
  const madera = m('#7a6a54'), palma = m('#8a7048', 1), blanco = m('#e6e6e2', 0.5), rosado = m('#c98a86'), teja = m('#8c3a30', 0.8), vidrio = m('#3a4248', 0.3), muro = m('#d8d3c6'), espuma = m('#dfe4e2', 0.9, { transparent: true, opacity: 0.55, depthWrite: false });
  const pon = (geo, mat, x, y, z, giro = 0) => { const me = new THREE.Mesh(geo, mat); me.position.set(x, y, z); me.rotation.y = giro; me.castShadow = me.receiveShadow = true; g.add(me); return me; };
  const caja = (mat, w, h, d, x, y, z, giro = 0) => pon(new THREE.BoxGeometry(w, h, d), mat, x, y, z, giro);
  const agua = (x, z) => alturaEn(x, z) < -0.15;
  // muelles de tablas: desde la orilla hacia el agua
  for (const [x, z] of [[-1028, 1282], [-983, 1270], [-957, 1233], [-1158, 1490], [-1200, 1520], [-1018, 1062], [-985, 1068], [-945, 1072], [-920, 1068], [-1110, 1052], [-1452, 1732], [-1330, 1650]]) {
    let mejor = null; for (let a = 0; a < 16; a++) { const dx = Math.cos(a * 0.3927), dz = Math.sin(a * 0.3927); let n = 0; for (let d = 3; d < 30; d += 3) if (agua(x + dx * d, z + dz * d)) n++; if (!mejor || n > mejor.n) mejor = { dx, dz, n }; }
    let u = 0; while (u < 40 && !agua(x + mejor.dx * u, z + mejor.dz * u)) u++;
    const largo = 16 + (Math.abs(x * 7) % 12), cx = x + mejor.dx * (u + largo / 2 - 3), cz = z + mejor.dz * (u + largo / 2 - 3), giro = Math.atan2(-mejor.dz, mejor.dx);
    caja(madera, largo, 0.25, 2.2, cx, 0.6, cz, giro);
    for (let k = -largo / 2; k <= largo / 2; k += 3) caja(madera, 0.25, 2, 0.25, cx + mejor.dx * k, -0.3, cz + mejor.dz * k);
  }
  // choza grande de palma en la punta
  { const x = -893, z = 1086, y = Math.max(alturaEn(x, z), 0.5);
    for (const [u, v] of [[-7, -5], [7, -5], [7, 5], [-7, 5], [0, -5], [0, 5]]) caja(madera, 0.35, 4.5, 0.35, x + u, y + 2.2, z + v);
    const c = new THREE.ConeGeometry(12.5, 6, 4, 4, true); c.rotateY(Math.PI / 4); c.scale(1, 1, 0.72); pon(c, palma, x, y + 7.2, z, 0.25); }
  // hotel rosado de techos a dos aguas, al fondo sobre la otra costa
  { const x = -2335, z = 1735, y = Math.max(alturaEn(x, z), 1);
    caja(rosado, 30, 22, 18, x, y + 11, z); for (let p = 0; p < 6; p++) caja(vidrio, 30.4, 1.2, 18.4, x, y + 3 + p * 3.4, z);
    for (const [dx, dz, w, h] of [[0, 0, 22, 9], [-30, 14, 26, 12]]) { if (dx) caja(rosado, 24, 10, 16, x + dx, y + 5, z + dz); const c = new THREE.ConeGeometry(w * 0.72, h, 4, 1); c.rotateY(Math.PI / 4); pon(c, teja, x + dx, y + (dx ? 10 : 22) + h / 2, z + dz); } }
  // coliseo de cubierta blanca curva
  { const x = -1462, z = 1276, y = Math.max(alturaEn(x, z), 1), R = 20, a = Math.asin(14 / R);
    caja(muro, 27, 7, 36, x, y + 3.5, z, 0.72);
    const c = new THREE.CylinderGeometry(R, R, 37, 30, 1, true, Math.PI - a, a * 2); c.rotateX(-Math.PI / 2); pon(c, m('#eef0ee', 0.4, { side: THREE.DoubleSide }), x, y + 7 - R * Math.cos(a), z, 0.72); }
  // una lancha rápida cruzando la bahía, con su estela
  { const x = -800, z = 1360, giro = -2.3, c = Math.cos(giro), s = Math.sin(giro);
    caja(blanco, 9, 1.2, 2.6, x, 0.4, z, giro); caja(vidrio, 3, 0.8, 2.2, x - c, 1.3, z + s, giro);
    for (let i = 1; i < 14; i++) { const d = 4 + i * 5.5; for (const l of [-1, 1]) { const e = caja(espuma, 6, 0.04, 1.6 - i * 0.07, x - c * d + s * l * i * 0.9, 0.08, z + s * d + c * l * i * 0.9, giro + l * 0.16); e.castShadow = false; } } }
  fusionar(g);
}
