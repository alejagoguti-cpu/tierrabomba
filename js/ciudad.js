// Cartagena (Bocagrande) al otro lado de la bahía: es lo que se ve desde el muelle.
// Torres donde están las huellas calcadas (alturas estimadas), sobre su península con playa, árboles y construcciones bajas.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { alturaEn } from './geo.js';
import { MOVIL } from './movil.js';
import { copa, materialHojas, materialTronco } from './arbol.js';

const azar = (s, k) => { const x = Math.sin(s * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

// Fachada con el detalle de un edificio de verdad: marcos de aluminio, vidrio que refleja el cielo, cortinas, losas, barandas de vidrio,
// aires acondicionados, matas, manchas de lluvia y moho. Un mapa de color, uno de relieve y uno de rugosidad/metal (el vidrio brilla, el muro no).
const lienzo = (n) => { const c = document.createElement('canvas'); c.width = c.height = n; return [c, c.getContext('2d')]; };
function fachada(i, muro, vidrio, tipo) {
  const N = MOVIL ? 256 : 512, k = N / 512, [cc, gc] = lienzo(N), [cr, gr] = lienzo(N), [cb, gb] = lienzo(N);
  // coordenadas en 512 unidades: 8 pisos x 8 módulos de 64
  const r = (x, y, w, h, col, ro, bu, me, a = 1) => {
    gc.globalAlpha = a; gc.fillStyle = col; gc.fillRect(x * k, y * k, w * k, h * k);
    gr.globalAlpha = a; gr.fillStyle = `rgb(0,${ro * 255 | 0},${me * 255 | 0})`; gr.fillRect(x * k, y * k, w * k, h * k);
    gb.globalAlpha = a; gb.fillStyle = `rgb(${bu},${bu},${bu})`; gb.fillRect(x * k, y * k, w * k, h * k);
  };
  const cielo = (x, y, w, h, fuerte) => { const g = gc.createLinearGradient(0, y * k, 0, (y + h) * k); g.addColorStop(0, fuerte ? '#a9c8e0' : '#6f8fa8'); g.addColorStop(0.55, fuerte ? '#7b9bb4' : vidrio); g.addColorStop(1, vidrio); gc.globalAlpha = 1; gc.fillStyle = g; gc.fillRect(x * k, y * k, w * k, h * k); };
  r(0, 0, 512, 512, muro, 0.9, 128, 0);
  for (let p = 0; p < 8; p++) for (let q = 0; q < 8; q++) {
    const x = q * 64, y = p * 64, a = azar(i * 97 + p, q), b = azar(i * 53 + q, p + 7), c = azar(i * 31 + p * 3, q * 5);
    if (tipo === 'muro') {       // pared de vidrio con perfiles y antepecho opaco
      r(x, y, 64, 64, '#222b30', 0.3, 90, 0.9);
      for (let m = 0; m < 2; m++) { cielo(x + 2 + m * 32, y + 3, 30, 46, a < 0.35); r(x + 2 + m * 32, y + 3, 30, 46, vidrio, 0.04, 60, 0.35, 0.01); gr.globalAlpha = 1; gr.fillStyle = 'rgb(0,10,110)'; gr.fillRect((x + 2 + m * 32) * k, (y + 3) * k, 30 * k, 46 * k); gb.fillStyle = 'rgb(50,50,50)'; gb.globalAlpha = 1; gb.fillRect((x + 2 + m * 32) * k, (y + 3) * k, 30 * k, 46 * k); }
      r(x, y + 51, 64, 13, muro, 0.5, 120, 0.4); r(x, y + 51, 64, 1.5, '#e8e8e8', 0.4, 200, 0.8);
      if (c < 0.2) r(x + 4 + b * 20, y + 8, 18, 40, '#e0d8c6', 0.9, 110, 0, 0.7);        // persiana
      continue;
    }
    const bal = tipo === 'balcon' && (q % 4 === 1 || q % 4 === 2), wx = bal ? x + 3 : x + 10, ww = bal ? 58 : 44, wy = y + 8, wh = bal ? 38 : 33;
    r(wx - 2.5, wy - 2.5, ww + 5, wh + 5, '#2a2d2f', 0.4, 85, 0.85);                   // marco de aluminio
    cielo(wx, wy, ww, wh, a < 0.3);
    gr.globalAlpha = 1; gr.fillStyle = 'rgb(0,12,70)'; gr.fillRect(wx * k, wy * k, ww * k, wh * k);   // el vidrio brilla
    gb.globalAlpha = 1; gb.fillStyle = 'rgb(45,45,45)'; gb.fillRect(wx * k, wy * k, ww * k, wh * k);   // y queda hundido
    r(wx + ww / 2 - 1, wy, 2, wh, '#2a2d2f', 0.4, 90, 0.85);                             // perfil central
    if (bal) r(wx + ww / 4 - 0.7, wy, 1.4, wh, '#2a2d2f', 0.4, 90, 0.85), r(wx + ww * 0.75 - 0.7, wy, 1.4, wh, '#2a2d2f', 0.4, 90, 0.85);
    if (b < 0.38) { r(wx + 2, wy + 1, ww * (0.3 + c * 0.3), wh - 2, '#dcd3bf', 0.92, 118, 0, 0.82); for (let f = 0; f < 4; f++) r(wx + 3 + f * 6, wy + 1, 1, wh - 2, '#8d8573', 0.9, 112, 0, 0.35); }   // cortina
    else if (b < 0.5) r(wx, wy, ww, wh * 0.4, '#58503f', 0.9, 110, 0, 0.55);          // persiana a medias
    r(wx - 3, wy + wh + 2.5, ww + 6, 3, '#d3cec3', 0.85, 175, 0);                           // alféizar
    r(wx - 3, wy + wh + 5.5, ww + 6, 1.6, '#000', 0.9, 90, 0, 0.25);
    if (bal) {
      r(x, y + 47, 64, 8, '#d6d2c8', 0.88, 205, 0); r(x, y + 55, 64, 3, '#000', 0.9, 80, 0, 0.3);     // losa del balcón y su sombra
      r(x, y + 31, 64, 16, '#a9c7c0', 0.07, 135, 0.2, 0.42);                                             // baranda de vidrio
      r(x, y + 30, 64, 1.6, '#dcdcdc', 0.3, 225, 0.9); r(x, y + 46, 64, 1.4, '#9a9a96', 0.5, 190, 0.8);
      if (c > 0.72) r(x + 8 + b * 20, y + 38, 15, 9, '#c4c6c2', 0.55, 195, 0.35); else if (c < 0.2) r(x + 40, y + 38, 11, 9, '#3f5d30', 0.95, 165, 0);
      if (b > 0.85) r(x + 6, y + 40, 12, 7, '#b64a3a', 0.9, 170, 0);                       // ropa o toldo
    } else if (c > 0.82) r(wx + ww - 12 + 4, y + 49, 14, 9, '#c2c4c0', 0.55, 195, 0.35);      // aire acondicionado de ventana
    r(x, y + 58, 64, 6, '#fff', 0.88, 150, 0, 0.18); r(x, y + 62.5, 64, 1.5, '#000', 0.9, 95, 0, 0.3);   // losa de piso
  }
  gb.globalAlpha = gc.globalAlpha = gr.globalAlpha = 1;
  const R = (n) => azar(i * 13 + n, n * 0.37);
  for (let n = 0; n < 150; n++) { const x = R(n) * 512, w = 1.5 + R(n + 400) * 5, y = R(n + 800) * 512, h = 30 + R(n + 1200) * 140; const g = gc.createLinearGradient(0, y * k, 0, (y + h) * k); g.addColorStop(0, 'rgba(45,38,30,0)'); g.addColorStop(0.2, `rgba(45,38,30,${0.07 + R(n + 1600) * 0.12})`); g.addColorStop(1, 'rgba(45,38,30,0)'); gc.fillStyle = g; gc.fillRect(x * k, y * k, w * k, h * k); }   // chorreados de lluvia
  for (let n = 0; n < 1800; n++) { gc.fillStyle = R(n + 3000) < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)'; gc.fillRect(R(n + 5000) * N, R(n + 7000) * N, 1 + R(n + 9000) * 2, 1 + R(n + 11000) * 2); }   // grano
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = MOVIL ? 2 : 8; return t; };
  const orm = tex(cr);
  return new THREE.MeshStandardMaterial({ map: tex(cc, true), roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, bumpMap: tex(cb), bumpScale: MOVIL ? 0 : 2.2, envMapIntensity: 1.15 });
}

export async function cargarCiudad(escena) {
  const D = await (await fetch('datos/ciudad.json')).json();
  const mats = [fachada(0, '#ece9e2', '#34495a', 'balcon'), fachada(1, '#d9d2c4', '#3b4650', 'balcon'), fachada(2, '#9fb6c4', '#2a5570', 'muro'), fachada(3, '#e4e2de', '#4a5c6c', 'ventana'), fachada(4, '#b98d74', '#323c46', 'balcon'), fachada(5, '#b8bcbd', '#26323a', 'muro')];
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
  // tanques, cuartos de máquinas y antena en la azotea
  const equipos = (x, z, l, w, giro, y0, i, antena) => {
    const ca = Math.cos(giro), sa = Math.sin(giro), pone = (g, dx, dz, dy) => { g.rotateY(giro); g.translate(x + dx * ca + dz * sa, y0 + dy, z - dx * sa + dz * ca); T.push(g.index ? g.toNonIndexed() : g); };
    for (let n = 0; n < 2 + (azar(i, 40) * 3 | 0); n++) { const bx = 2 + azar(i, 41 + n) * 4, bz = 2 + azar(i, 45 + n) * 3, bh = 1.5 + azar(i, 49 + n) * 2; pone(new THREE.BoxGeometry(bx, bh, bz), (azar(i, 53 + n) - 0.5) * l * 0.5, (azar(i, 57 + n) - 0.5) * w * 0.5, bh / 2); }
    if (azar(i, 61) < 0.7) pone(new THREE.CylinderGeometry(1.2, 1.2, 2.6, 12), (azar(i, 62) - 0.5) * l * 0.4, (azar(i, 63) - 0.5) * w * 0.4, 1.3);
    if (antena) pone(new THREE.BoxGeometry(0.35, 22, 0.35), 0, 0, 11);
  };
  D.forEach(([x, z, L, W, giro, h, tono], i) => {
    const l = Math.max(17, L * 1.35), w = Math.max(14, W * 1.7), y = base(x, z) - 0.3, r = azar(i, 1), m = r < 0.1 ? 4 : r < 0.28 ? 2 : (tono + (r > 0.7 ? 3 : 0)) % 4, du = azar(i, 2);
    const alto = h * (0.82 + 0.3 * azar(i, 3));
    if (alto > 45) { bloque(x, z, l * 1.35, w * 1.3, giro, y, 9 + azar(i, 4) * 6, 5, du); bloque(x, z, l, w, giro, y, alto, m, du); bloque(x, z, l * 0.62, w * 0.65, giro, y + alto, 3 + azar(i, 5) * 9, m, du + 0.3); if (alto > 70 && azar(i, 6) < 0.6) bloque(x, z, l * 0.34, w * 0.38, giro, y + alto + 6, 5 + azar(i, 7) * 8, m, du + 0.6); equipos(x, z, l, w, giro, y + alto + 2.8, i, alto > 120); }
    else { bloque(x, z, l, w, giro, y, alto, m, du); bloque(x, z, l * 0.25, w * 0.4, giro, y + alto, 2.6, 3, du); equipos(x, z, l, w, giro, y + alto, i, false); }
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
  // árboles: copas de ramilletes con hojas fotografiadas y tronco con corteza (3 variantes, instanciadas)
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let v = 0; v < 3; v++) {
    const mia = arboles.filter((_, n) => n % 3 === v); if (!mia.length) continue;
    const hojas = copa(MOVIL ? 22 : 36, 0, 4.4, 0, 2.3, 1.9, 2.0, 700 + v), tr = new THREE.CylinderGeometry(0.12, 0.24, 4.2, 6); tr.translate(0, 2.1, 0);
    const H = new THREE.InstancedMesh(hojas, materialHojas(), mia.length), Tr = new THREE.InstancedMesh(tr, materialTronco(), mia.length);
    mia.forEach(([x, z, r], n) => { const s = r / 3.6; M.compose(p.set(x, 1.3, z), q.setFromAxisAngle(up, azar(x, z) * 6.28), e.set(s, s * (0.9 + azar(z, x) * 0.3), s)); H.setMatrixAt(n, M); Tr.setMatrixAt(n, M); });
    H.computeBoundingSphere(); Tr.computeBoundingSphere(); grupo.add(H, Tr);
  }
  // solo se ve desde abajo: desde muy arriba el mapa termina antes
  return (cam) => { grupo.visible = cam.position.y < 900; };
}
