// Cartagena (Bocagrande, El Laguito, Castillogrande) al otro lado de la bahía.
// Huellas, pisos, alturas, nombres, calles y árboles reales de Overture Maps (scripts/ciudad_overture.py); donde no hay dato de altura es estimada.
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
  const D = await (await fetch('datos/ciudad2.json')).json();
  const mats = [fachada(0, '#ece9e2', '#34495a', 'balcon'), fachada(1, '#d9d2c4', '#3b4650', 'balcon'), fachada(2, '#9fb6c4', '#2a5570', 'muro'), fachada(3, '#e4e2de', '#4a5c6c', 'ventana'), fachada(4, '#b98d74', '#323c46', 'balcon'), fachada(5, '#b8bcbd', '#26323a', 'muro'),
    fachada(6, '#e6dcc6', '#3a4650', 'ventana'), fachada(7, '#d6bf9b', '#3a4650', 'ventana'), fachada(8, '#c4d3d4', '#3a4650', 'ventana'), fachada(9, '#efe9df', '#3a4650', 'ventana')];
  const azotea = new THREE.MeshStandardMaterial({ color: '#8d8b86', roughness: 0.9 });
  const W = mats.map(() => ({ p: [], n: [], u: [] })), techo = { p: [], n: [] }, extra = [];
  const base = (x, z) => Math.max(alturaEn(x, z), 1.3) - 0.3;
  const cuerpo = (cx, cz, giro, l, w, y0, h, dh) => {   // caja de equipos en la azotea
    const g = new THREE.BoxGeometry(l, h, w); g.rotateY(giro); g.translate(cx, y0 + dh + h / 2, cz); extra.push(g.toNonIndexed());
  };
  let n = 0;
  for (const [h0, nf, real, nom, clase, pts] of D.b) {
    n++;
    const m = pts.length / 2; let area = 0, cx = 0, cz = 0;
    for (let i = 0; i < m; i++) { const j = (i + 1) % m; area += pts[2 * i] * pts[2 * j + 1] - pts[2 * j] * pts[2 * i + 1]; cx += pts[2 * i]; cz += pts[2 * i + 1]; }
    cx /= m; cz /= m; const ar = Math.abs(area) / 2;
    if (MOVIL && !real && ar < 90) continue;
    const y0 = base(cx, cz), h = h0 * (real ? 1 : 0.94 + 0.12 * azar(n, 3)), fh = Math.min(4.4, Math.max(2.8, h / Math.max(1, nf))), vH = h / (fh * 8), r = azar(n, 1);
    const mi = h >= 28 ? (r < 0.3 ? 2 : r < 0.42 ? 5 : [0, 1, 4, 3][(r * 100 | 0) % 4]) : h >= 12 ? [0, 1, 3, 4][(r * 100 | 0) % 4] : 6 + ((r * 100 | 0) % 4);
    const G = W[mi], du = azar(n, 2) * 16; let cum = du;
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m, x0 = pts[2 * i], z0 = pts[2 * i + 1], x1 = pts[2 * j], z1 = pts[2 * j + 1], dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz); if (L < 0.4) continue;
      const nx = area > 0 ? dz / L : -dz / L, nz = area > 0 ? -dx / L : dx / L, u0 = cum / 16, u1 = (cum + L) / 16; cum += L;
      const A = [x0, y0, z0, u0, 0], B = [x1, y0, z1, u1, 0], C = [x1, y0 + h, z1, u1, vH], Dd = [x0, y0 + h, z0, u0, vH];
      for (const t of (area > 0 ? [[A, C, B], [A, Dd, C]] : [[A, B, C], [A, C, Dd]])) for (const v of t) { G.p.push(v[0], v[1], v[2]); G.n.push(nx, 0, nz); G.u.push(v[3], v[4]); }
    }
    const tri = THREE.ShapeUtils.triangulateShape(Array.from({ length: m }, (_, i) => new THREE.Vector2(pts[2 * i], pts[2 * i + 1])), []);
    for (const t of tri) for (const k of (area > 0 ? [t[0], t[2], t[1]] : t)) { techo.p.push(pts[2 * k], y0 + h, pts[2 * k + 1]); techo.n.push(0, 1, 0); }
    // equipos en la azotea (tanques, cuartos de máquinas, antena)
    if (h > 20 && ar > 150) {
      const giro = Math.atan2(pts[3] - pts[1], pts[2] - pts[0]), cu = Math.min(5, Math.round(ar / 250) + 1);
      for (let k = 0; k < cu; k++) cuerpo(cx + (azar(n, 40 + k) - 0.5) * Math.sqrt(ar) * 0.5, cz + (azar(n, 50 + k) - 0.5) * Math.sqrt(ar) * 0.5, -giro, 2.5 + azar(n, 60 + k) * 4, 2 + azar(n, 70 + k) * 3, y0, 1.4 + azar(n, 80 + k) * 2, h);
      if (h > 110) { const g = new THREE.BoxGeometry(0.35, 24, 0.35); g.translate(cx, y0 + h + 12, cz); extra.push(g.toNonIndexed()); }
    }
  }
  const grupo = new THREE.Group(); escena.add(grupo);
  const malla = (g, mt) => { const me = new THREE.Mesh(g, mt); me.matrixAutoUpdate = false; grupo.add(me); return me; };
  const buf = (o, uv) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); return g; };
  W.forEach((o, i) => { if (o.p.length) malla(buf(o, true), mats[i]); });
  malla(buf(techo), azotea); if (extra.length) malla(mergeGeometries(extra), azotea);

  // ----- suelo: arena, tierra, zonas y calles -----
  const plano = (anillos, y, col, ro = 0.95) => {   // polígonos planos a una altura
    const P = [], C = []; const c = new THREE.Color(col);
    for (const r of anillos) {
      const m = r.length / 2 - 1, v = Array.from({ length: m }, (_, i) => new THREE.Vector2(r[2 * i], r[2 * i + 1]));
      for (const t of THREE.ShapeUtils.triangulateShape(v, [])) for (const k of t) { P.push(v[k].x, y, v[k].y); C.push(c.r, c.g, c.b); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
    const nn = g.attributes.normal; for (let i = 0; i < nn.count; i++) if (nn.getY(i) < 0) nn.setY(i, -nn.getY(i));   // siempre mira arriba
    return malla(g, new THREE.MeshStandardMaterial({ color: col, roughness: ro, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -Math.round(y * 4), side: THREE.DoubleSide }));
  };
  // orilla: la arena baja hasta el agua
  { const P = []; for (const r of D.a) for (let i = 0; i < r.length / 2 - 1; i++) { const x0 = r[2 * i], z0 = r[2 * i + 1], x1 = r[2 * i + 2], z1 = r[2 * i + 3], dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz) || 1, ox = dz / L * 7, oz = -dx / L * 7; P.push(x0, 1.15, z0, x1, 1.15, z1, x1 + ox, -0.7, z1 + oz, x0, 1.15, z0, x1 + ox, -0.7, z1 + oz, x0 + ox, -0.7, z0 + oz); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); malla(g, new THREE.MeshStandardMaterial({ color: '#cdb98f', roughness: 1, side: THREE.DoubleSide })); }
  plano(D.a, 1.15, '#cdb98f', 1); plano(D.l, 1.27, '#77746c', 0.95);
  const zon = { arena: ['#d6c59c', 1.3], pasto: ['#5b7a3a', 1.31], cancha: ['#8c6a58', 1.31], plaza: ['#b5ad9f', 1.31] };
  for (const [k, [col, y]] of Object.entries(zon)) { const r = D.z.filter(z => z[0] === k).map(z => z[1]); if (r.length) plano(r, y, col); }
  // calles: acera clara debajo y asfalto encima
  const cinta = (ancho, y, pasa) => {
    const P = [], cuad = (x0, z0, x1, z1, w) => { const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz); if (L < 0.01) return; const nx = dz / L * w / 2, nz = -dx / L * w / 2; P.push(x0 - nx, y, z0 - nz, x0 + nx, y, z0 + nz, x1 + nx, y, z1 + nz, x0 - nx, y, z0 - nz, x1 + nx, y, z1 + nz, x1 - nx, y, z1 - nz); };
    for (const [cl, w, c] of D.v) { if (!pasa(cl)) continue; for (let i = 0; i < c.length / 2 - 1; i++) { cuad(c[2 * i], c[2 * i + 1], c[2 * i + 2], c[2 * i + 3], w + ancho); if (i > 0) { const a = 6, rr = (w + ancho) / 2; for (let k = 0; k < a; k++) P.push(c[2 * i], y, c[2 * i + 1], c[2 * i] + Math.cos(k / a * 6.283) * rr, y, c[2 * i + 1] + Math.sin(k / a * 6.283) * rr, c[2 * i] + Math.cos((k + 1) / a * 6.283) * rr, y, c[2 * i + 1] + Math.sin((k + 1) / a * 6.283) * rr); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); const nn = g.attributes.normal; for (let i = 0; i < nn.count; i++) if (nn.getY(i) < 0) nn.setY(i, -nn.getY(i)); return g;
  };
  malla(cinta(3.4, 1.32, () => true), new THREE.MeshStandardMaterial({ color: '#a9a69e', roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }));
  malla(cinta(0, 1.34, (c) => c !== 'pedestrian'), new THREE.MeshStandardMaterial({ color: '#3d3d3f', roughness: 0.88, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 }));

  // ----- árboles reales (OSM): copas de hojas fotografiadas, tres variantes instanciadas -----
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let v = 0; v < 3; v++) {
    const mia = D.t.filter((_, k) => k % 3 === v); if (!mia.length) continue;
    const hojas = copa(MOVIL ? 22 : 36, 0, 4.4, 0, 2.3, 1.9, 2.0, 700 + v), tr = new THREE.CylinderGeometry(0.12, 0.24, 4.2, 6); tr.translate(0, 2.1, 0);
    const H = new THREE.InstancedMesh(hojas, materialHojas(), mia.length), Tr = new THREE.InstancedMesh(tr, materialTronco(), mia.length);
    mia.forEach(([x, z], k) => { const s = 1.1 + azar(x, z) * 1.1; M.compose(p.set(x, base(x, z) + 0.3, z), q.setFromAxisAngle(up, azar(z, x) * 6.28), e.set(s, s * (0.9 + azar(z, x) * 0.3), s)); H.setMatrixAt(k, M); Tr.setMatrixAt(k, M); });
    H.computeBoundingSphere(); Tr.computeBoundingSphere(); grupo.add(H, Tr);
  }
  return (cam) => { grupo.visible = cam.position.y < 900; };
}
