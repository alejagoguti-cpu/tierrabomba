// Cartagena (Bocagrande) al otro lado de la bahía: es lo que se ve desde el muelle.
// Torres donde están las huellas calcadas (alturas estimadas), sobre su península con playa, árboles y construcciones bajas.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { alturaEn } from './geo.js';

const azar = (s, k) => { const x = Math.sin(s * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

// fachada: 8 pisos en 16 x 24,8 m; losas, ventanas con reflejos y cortinas, y balcones con su sombra
function fachada(i, muro, vidrio, balcon) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = muro; g.fillRect(0, 0, 256, 256);
  for (let p = 0; p < 8; p++) {
    const y = p * 32;
    for (let q = 0; q < 8; q++) {
      const x = q * 32, a = azar(i * 97 + p, q), conBalcon = balcon && (q % 4 === 1 || q % 4 === 2);
      g.fillStyle = vidrio; g.fillRect(x + (conBalcon ? 1 : 5), y + 6, conBalcon ? 30 : 22, 20);
      if (a < 0.25) { g.fillStyle = 'rgba(190,215,235,0.45)'; g.fillRect(x + 6, y + 7, 20, 8); }        // reflejo del cielo
      else if (a < 0.4) { g.fillStyle = 'rgba(235,228,210,0.6)'; g.fillRect(x + 6, y + 7, 9, 18); }       // cortina
      if (conBalcon) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x, y + 6, 32, 6); g.fillStyle = 'rgba(240,240,236,0.85)'; g.fillRect(x, y + 19, 32, 3); g.fillStyle = 'rgba(150,185,200,0.55)'; g.fillRect(x, y + 22, 32, 6); }
    }
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(0, y + 28, 256, 3); g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, y + 31, 256, 1);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.45, metalness: 0.1, envMapIntensity: 0.9 });
}

export async function cargarCiudad(escena) {
  const D = await (await fetch('datos/ciudad.json')).json();
  const mats = [fachada(0, '#ece9e2', '#34495a', true), fachada(1, '#d9d2c4', '#3b4650', true), fachada(2, '#9fb6c4', '#2a5570', false), fachada(3, '#e4e2de', '#4a5c6c', false), fachada(4, '#b98d74', '#323c46', true)];
  const azotea = new THREE.MeshStandardMaterial({ color: '#8d8b86', roughness: 0.9 }), G = mats.map(() => []), T = [];
  const base = (x, z) => Math.max(alturaEn(x, z), 1.3);
  // caja con las ventanas a escala real en las cuatro caras y la azotea aparte
  const bloque = (x, z, L, W, giro, y0, h, m, du) => {
    const g = new THREE.BoxGeometry(L, h, W).toNonIndexed(), uv = g.attributes.uv, muros = [], tapa = [];
    for (let i = 0; i < uv.count; i++) { const cara = Math.floor(i / 6), ancho = cara < 2 ? W : L; uv.setXY(i, uv.getX(i) * ancho / 16 + du, uv.getY(i) * h / 24.8); }
    for (let cara = 0; cara < 6; cara++) {
      const parte = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) parte.setAttribute(n, new THREE.BufferAttribute(a.array.slice(cara * 6 * a.itemSize, (cara + 1) * 6 * a.itemSize), a.itemSize));
      parte.rotateY(giro); parte.translate(x, y0 + h / 2, z); if (cara === 2) tapa.push(parte); else if (cara !== 3) muros.push(parte);
    }
    G[m].push(...muros); T.push(...tapa);
  };
  D.forEach(([x, z, L, W, giro, h, tono], i) => {
    const l = Math.max(17, L * 1.35), w = Math.max(14, W * 1.7), y = base(x, z) - 0.3, r = azar(i, 1), m = r < 0.1 ? 4 : r < 0.28 ? 2 : (tono + (r > 0.7 ? 3 : 0)) % 4, du = azar(i, 2);
    const alto = h * (0.82 + 0.3 * azar(i, 3));
    if (alto > 45) { bloque(x, z, l * 1.35, w * 1.3, giro, y, 9 + azar(i, 4) * 6, m, du); bloque(x, z, l, w, giro, y, alto, m, du); bloque(x, z, l * 0.62, w * 0.65, giro, y + alto, 3 + azar(i, 5) * 9, m, du + 0.3); }
    else { bloque(x, z, l, w, giro, y, alto, m, du); bloque(x, z, l * 0.25, w * 0.4, giro, y + alto, 2.6, 3, du); }
  });
  // la península: celdas de 22 m alrededor de los edificios, con orilla de arena
  const P = 22, tierra = new Map();
  for (const [x, z] of D) for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { if (i * i + j * j > 14 + azar(x + i, z + j) * 6) continue; const a = Math.round(x / P) + i, b = Math.round(z / P) + j; tierra.set(a + ',' + b, [a, b]); }
  // los grupos de torres se unen en una sola franja de tierra (árbol de enlaces más cortos)
  { const d = D.map(() => 1e18), de = D.map(() => 0), listo = D.map(() => false); d[0] = 0;
    for (let n = 0; n < D.length; n++) {
      let m = -1; for (let i = 0; i < D.length; i++) if (!listo[i] && (m < 0 || d[i] < d[m])) m = i; listo[m] = true;
      const [x0, z0] = D[m], [x1, z1] = D[de[m]], L = Math.hypot(x1 - x0, z1 - z0);
      if (L > 80) for (let u = 0; u <= L; u += P) for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { if (i * i + j * j > 12 + azar(i + u, j) * 6) continue; const a = Math.round((x0 + (x1 - x0) * u / L) / P) + i, b = Math.round((z0 + (z1 - z0) * u / L) / P) + j; tierra.set(a + ',' + b, [a, b]); }
      for (let i = 0; i < D.length; i++) if (!listo[i]) { const q = (D[i][0] - x0) ** 2 + (D[i][1] - z0) ** 2; if (q < d[i]) { d[i] = q; de[i] = m; } }
    } }
  const suelo = [], colores = [], c = new THREE.Color(), arboles = [];
  const cara = (col, q) => { c.set(col); for (const k of [0, 1, 2, 0, 2, 3]) { suelo.push(...q[k]); colores.push(c.r, c.g, c.b); } };
  for (const [a, b] of tierra.values()) {
    const x = a * P, z = b * P, h = P / 2, y = 1.3, borde = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([u, v]) => !tierra.has((a + u) + ',' + (b + v)));
    cara(borde.length ? '#cdb588' : azar(a, b) < 0.5 ? '#77736a' : '#5f6a45', [[x - h, y, z - h], [x - h, y, z + h], [x + h, y, z + h], [x + h, y, z - h]]);
    for (const [u, v] of borde) { const p = [x + u * h - v * h, z + v * h + u * h], q = [x + u * h + v * h, z + v * h - u * h]; cara('#b49c72', [[p[0], y, p[1]], [p[0] + u * 6, -0.6, p[1] + v * 6], [q[0] + u * 6, -0.6, q[1] + v * 6], [q[0], y, q[1]]]); }
    const s = a * 911 + b;
    for (let k = 0; k < 2; k++) {
      const px = x + (azar(s, 10 + k) - 0.5) * P, pz = z + (azar(s, 12 + k) - 0.5) * P; if (D.some(([ex, ez]) => Math.hypot(ex - px, ez - pz) < 17)) continue;
      if (azar(s, 14 + k) < 0.45) bloque(px, pz, 9 + azar(s, 16 + k) * 9, 8 + azar(s, 18 + k) * 6, -0.95 + (azar(s, 20 + k) < 0.5 ? 1.571 : 0), y - 0.2, 4 + azar(s, 22 + k) * 12, Math.floor(azar(s, 24 + k) * 5), azar(s, 26));
      else arboles.push([px, pz, 3 + azar(s, 28 + k) * 3.5]);
    }
  }
  const grupo = new THREE.Group(); escena.add(grupo);
  const fijo = (g, m) => { const me = new THREE.Mesh(g, m); me.matrixAutoUpdate = false; grupo.add(me); };
  G.forEach((g, i) => { if (g.length) fijo(mergeGeometries(g), mats[i]); });
  fijo(mergeGeometries(T), azotea);
  const piso = new THREE.BufferGeometry(); piso.setAttribute('position', new THREE.Float32BufferAttribute(suelo, 3)); piso.setAttribute('color', new THREE.Float32BufferAttribute(colores, 3)); piso.computeVertexNormals();
  fijo(piso, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }));
  const copa = new THREE.IcosahedronGeometry(1, 1), verdes = new THREE.InstancedMesh(copa, new THREE.MeshStandardMaterial({ color: '#2f4a26', roughness: 1, flatShading: true }), arboles.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Vector3(), p = new THREE.Vector3();
  arboles.forEach(([x, z, r], i) => verdes.setMatrixAt(i, M.compose(p.set(x, 1.3 + r * 0.8, z), q, e.set(r, r * 0.8, r)))); verdes.computeBoundingSphere(); grupo.add(verdes);
  // solo se ve desde abajo: desde muy arriba el mapa termina antes
  return (cam) => { grupo.visible = cam.position.y < 900; };
}
