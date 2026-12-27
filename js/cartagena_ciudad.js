// Cartagena (Bocagrande, El Laguito, Castillogrande) al otro lado de la bahía.
// Huellas, pisos, alturas, nombres, calles y árboles reales de Overture Maps (scripts/ciudad_overture.py); donde no hay dato de altura es estimada.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { alturaEn, G } from './geo.js';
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
  const cielo = (x, y, w, h, fuerte) => { const g = gc.createLinearGradient(0, y * k, 0, (y + h) * k); g.addColorStop(0, fuerte ? '#bcd5e6' : '#8fb0c6'); g.addColorStop(0.55, fuerte ? '#7b9bb4' : vidrio); g.addColorStop(1, vidrio); gc.globalAlpha = 1; gc.fillStyle = g; gc.fillRect(x * k, y * k, w * k, h * k); };
  r(0, 0, 512, 512, muro, 0.9, 128, 0);
  for (let p = 0; p < 8; p++) for (let q = 0; q < 8; q++) {
    const x = q * 64, y = p * 64, a = azar(i * 97 + p, q), b = azar(i * 53 + q, p + 7), c = azar(i * 31 + p * 3, q * 5);
    if (tipo === 'muro') {       // pared de vidrio con perfiles y antepecho opaco
      r(x, y, 64, 64, '#5e676c', 0.3, 90, 0.9);
      for (let m = 0; m < 2; m++) { cielo(x + 2 + m * 32, y + 3, 30, 46, a < 0.35); r(x + 2 + m * 32, y + 3, 30, 46, vidrio, 0.04, 60, 0.35, 0.01); gr.globalAlpha = 1; gr.fillStyle = 'rgb(0,10,110)'; gr.fillRect((x + 2 + m * 32) * k, (y + 3) * k, 30 * k, 46 * k); gb.fillStyle = 'rgb(50,50,50)'; gb.globalAlpha = 1; gb.fillRect((x + 2 + m * 32) * k, (y + 3) * k, 30 * k, 46 * k); }
      r(x, y + 51, 64, 13, muro, 0.5, 120, 0.4); r(x, y + 51, 64, 1.5, '#e8e8e8', 0.4, 200, 0.8);
      if (c < 0.2) r(x + 4 + b * 20, y + 8, 18, 40, '#e0d8c6', 0.9, 110, 0, 0.7);        // persiana
      continue;
    }
    const bal = tipo === 'balcon' && (q % 4 === 1 || q % 4 === 2), wx = bal ? x + 3 : x + 10, ww = bal ? 58 : 44, wy = y + 8, wh = bal ? 38 : 33;
    r(wx - 2.5, wy - 2.5, ww + 5, wh + 5, '#6a6f72', 0.4, 85, 0.85);                   // marco de aluminio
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

export async function cargarCiudad(escena, casas) {
  const D = await (await fetch('datos/ciudad2.json')).json();
  const O = await (await fetch('datos/cartagena/orto.json')).json();    // ortofoto real (Esri) de Bocagrande y El Laguito
  const ox0 = Math.min(...O.map(p => p.x)), oz0 = Math.min(...O.map(p => p.z)), ox1 = Math.max(...O.map(p => p.x + p.m)), oz1 = Math.max(...O.map(p => p.z + p.m));
  const enOrto = (x, z) => x > ox0 && x < ox1 && z > oz0 && z < oz1;
  const mats = [fachada(0, '#f2f0ea', '#6b8798', 'balcon'), fachada(1, '#e8dfcc', '#6b8294', 'balcon'), fachada(2, '#cfd9de', '#6d8ea3', 'muro'), fachada(3, '#f1efe9', '#6f8798', 'ventana'), fachada(4, '#dcc6a8', '#667d8e', 'balcon'), fachada(5, '#cdd1d2', '#5f7686', 'muro'),
    fachada(6, '#eee5d0', '#6a7d8c', 'ventana'), fachada(7, '#dcc7a3', '#6a7d8c', 'ventana'), fachada(8, '#cfdcdc', '#6a7d8c', 'ventana'), fachada(9, '#f3eee5', '#6a7d8c', 'ventana')];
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
    const mi = h >= 28 ? (r < 0.1 ? 2 : r < 0.16 ? 5 : [0, 1, 0, 3, 4, 0][(r * 100 | 0) % 6]) : h >= 12 ? [0, 1, 3, 4][(r * 100 | 0) % 4] : 6 + ((r * 100 | 0) % 4);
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
  // se puede caminar: el suelo sube a 1,3 m donde hay tierra (dibujo los polígonos en una imagen del tamaño de la malla de relieve)
  { const { w, h: H, mpp, cell } = G.meta, cv = document.createElement('canvas'); cv.width = G.gw; cv.height = G.gh; const c = cv.getContext('2d'); c.fillStyle = '#fff';
    const px = (x) => ((x / mpp + w / 2) / cell) - 0.5, py = (z) => ((z / mpp + H / 2) / cell) - 0.5;
    for (const r of D.a) { c.beginPath(); for (let i = 0; i < r.length; i += 2) i ? c.lineTo(px(r[i]), py(r[i + 1])) : c.moveTo(px(r[i]), py(r[i + 1])); c.fill(); }
    const im = c.getImageData(0, 0, G.gw, G.gh).data; for (let i = 0; i < G.gw * G.gh; i++) if (im[i * 4] > 127 && G.h[i] < 1.3) G.h[i] = 1.3; }
  // los edificios son macizos: no se atraviesan
  if (casas) for (const b of D.b) { const pts = b[5], m = pts.length / 2; if (MOVIL && !b[2] && b[0] < 5) continue; for (let i = 0; i < m; i++) { const j = (i + 1) % m; casas.bardas.push([pts[2 * i], pts[2 * i + 1], pts[2 * j], pts[2 * j + 1]]); } }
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
  plano(D.a, 1.15, '#cdb98f', 1); plano(D.l, 1.27, '#a8a398', 0.95);
  const zon = { arena: ['#d6c59c', 1.3], pasto: ['#5b7a3a', 1.31], cancha: ['#8c6a58', 1.31], plaza: ['#b5ad9f', 1.31] };
  for (const [k, [col, y]] of Object.entries(zon)) { const r = D.z.filter(z => z[0] === k).map(z => z[1]); if (r.length) plano(r, y, col); }
  // ortofoto real encima del suelo: calles, andenes, parqueaderos, palmas y arena tal como son (el mar se recorta con la transparencia)
  const ortoMallas = [];
  { const L = new THREE.TextureLoader(), detalle = L.load('g/pbr/concrete_pavement_c.webp'); detalle.wrapS = detalle.wrapT = THREE.RepeatWrapping; detalle.colorSpace = THREE.SRGBColorSpace; detalle.anisotropy = MOVIL ? 2 : 8;
    for (const p of O) {
      const t = L.load('datos/cartagena/' + p.f); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = MOVIL ? 2 : 8;
      const g = new THREE.PlaneGeometry(p.m, p.m); g.rotateX(-Math.PI / 2); g.translate(p.x + p.m / 2, 1.325, p.z + p.m / 2);
      const mt = new THREE.MeshStandardMaterial({ map: t, roughness: 0.96, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
      mt.customProgramCacheKey = () => 'orto-detalle';
      mt.onBeforeCompile = (sh) => {   // grano fino de asfalto/concreto encima de la foto, para que de cerca no se vea borroso
        sh.uniforms.tDet = { value: detalle }; sh.uniforms.uEsc = { value: p.m / 2.2 };
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tDet; uniform float uEsc;')
          .replace('#include <map_fragment>', `#include <map_fragment>
            { vec3 d1 = texture2D(tDet, vMapUv * uEsc).rgb, d2 = texture2D(tDet, vMapUv * uEsc * 0.23 + 0.37).rgb; float l = dot(d1, vec3(0.333)) * 0.65 + dot(d2, vec3(0.333)) * 0.35;
              diffuseColor.rgb *= clamp(0.55 + 0.95 * l, 0.5, 1.45); }`);
      };
      ortoMallas.push(malla(g, mt));
    } }
  // ----- calle para caminar: calzada con asfalto real, andenes con bordillo, cebras, rayas, semáforos y postes (datos reales de Overture) -----
  const C = await (await fetch('datos/cartagena/calles.json')).json(), pie = new THREE.Group(); grupo.add(pie);
  { const Lc = new THREE.TextureLoader(), tx = (u, srgb, rep = 1) => { const t = Lc.load(u); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = MOVIL ? 2 : 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    const mAsf = new THREE.MeshStandardMaterial({ map: tx('g/pbr/asfalto_c.webp', true), normalMap: tx('g/pbr/asfalto_n.webp'), roughnessMap: tx('g/pbr/asfalto_r.webp'), roughness: 1, normalScale: new THREE.Vector2(1.2, 1.2) });
    const mAce = new THREE.MeshStandardMaterial({ map: tx('g/pbr/anden_c.webp', true), normalMap: tx('g/pbr/anden_n.webp'), roughnessMap: tx('g/pbr/anden_r.webp'), roughness: 1, color: '#d9d6cf' });
    mAce.customProgramCacheKey = () => 'anden-juntas';
    mAce.onBeforeCompile = (sh) => {   // juntas de losa cada 1,2 m (en coordenadas del mundo; uv = metros / 2,2)
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vU2;').replace('#include <map_fragment>', `#include <map_fragment>
        { vec2 q = vMapUv * 2.2 / 1.2, f = abs(fract(q) - 0.5); float j = smoothstep(0.455, 0.5, max(f.x, f.y)); diffuseColor.rgb *= 1.0 - 0.38 * j; }`).replace('varying vec2 vU2;', '');
    };
    const lleva = (g, m) => { const me = new THREE.Mesh(g, m); me.matrixAutoUpdate = false; me.receiveShadow = true; pie.add(me); return me; };
    const superficie = (o, y, esc) => {   // polígonos triangulados; el sentido de cada triángulo se corrige para que miren hacia arriba
      const P = [], U = [], I = o.i.slice();
      for (let k = 0; k < o.p.length; k += 2) { P.push(o.p[k], y, o.p[k + 1]); U.push(o.p[k] / esc, o.p[k + 1] / esc); }
      for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2], cy = (o.p[2 * b] - o.p[2 * a]) * (o.p[2 * c + 1] - o.p[2 * a + 1]) - (o.p[2 * b + 1] - o.p[2 * a + 1]) * (o.p[2 * c] - o.p[2 * a]); if (cy > 0) { I[t + 1] = c; I[t + 2] = b; } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
      const nn = g.attributes.normal; for (let i = 0; i < nn.count; i++) if (nn.getY(i) < 0) nn.setY(i, -nn.getY(i)); return g;
    };
    lleva(superficie(C.asf, 1.30, 5), mAsf); lleva(superficie(C.ace, 1.46, 2.2), mAce);
    // bordillo: pared vertical de 16 cm entre la calzada y el andén (se dibuja por los dos lados)
    { const P = [], U = [], N = []; for (const [x0, z0, x1, z1] of C.bor) { const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l, u1 = l / 2.2;
        for (const sg of [1, -1]) { const q = sg > 0 ? [[x0, 1.3, z0, 0, 0], [x1, 1.3, z1, u1, 0], [x1, 1.46, z1, u1, 0.07], [x0, 1.3, z0, 0, 0], [x1, 1.46, z1, u1, 0.07], [x0, 1.46, z0, 0, 0.07]] : [[x0, 1.3, z0, 0, 0], [x1, 1.46, z1, u1, 0.07], [x1, 1.3, z1, u1, 0], [x0, 1.3, z0, 0, 0], [x0, 1.46, z0, 0, 0.07], [x1, 1.46, z1, u1, 0.07]]; for (const v of q) { P.push(v[0], v[1], v[2]); U.push(v[3], v[4]); N.push(nx * sg, 0, nz * sg); } } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); lleva(g, new THREE.MeshStandardMaterial({ map: mAce.map, color: '#bdb9b0', roughness: 0.9 })); }
    // pintura de la vía: cebras y raya central discontinua amarilla
    { const P = [], barra = (cx, cz, ux, uz, largo, ancho, y) => { const vx = -uz, vz = ux; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) P.push(cx + ux * a * largo / 2 + vx * b * ancho / 2, y, cz + uz * a * largo / 2 + vz * b * ancho / 2); };
      for (const [x, z, ang, w] of C.ceb) { const ux = Math.cos(ang), uz = Math.sin(ang), nx = -uz, nz = ux; for (let t = -w / 2 + 0.6; t < w / 2 - 0.3; t += 0.95) barra(x + nx * t, z + nz * t, ux, uz, 3.2, 0.5, 1.307); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); const nn = g.attributes.normal; for (let i = 0; i < nn.count; i++) if (nn.getY(i) < 0) nn.setY(i, -nn.getY(i));
      lleva(g, new THREE.MeshStandardMaterial({ color: '#e6e3da', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide }));
      const Q = []; const raya = (cx, cz, ux, uz) => { const vx = -uz, vz = ux; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) Q.push(cx + ux * a * 1.6 + vx * b * 0.08, 1.307, cz + uz * a * 1.6 + vz * b * 0.08); };
      for (const [cl, w, c] of D.v) { if (!['trunk', 'primary', 'secondary', 'tertiary'].includes(cl) || w < 7.5) continue; for (let i = 0; i < c.length / 2 - 1; i++) { const x0 = c[2 * i], z0 = c[2 * i + 1], dx = c[2 * i + 2] - x0, dz = c[2 * i + 3] - z0, l = Math.hypot(dx, dz); if (l < 8 || x0 < ox0 || x0 > ox1 || z0 < oz0 || z0 > oz1) continue; const ux = dx / l, uz = dz / l; for (let d = 6; d + 4 < l - 5; d += 8) raya(x0 + ux * (d + 1.6), z0 + uz * (d + 1.6), ux, uz); } }
      const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); g2.computeVertexNormals(); const n2 = g2.attributes.normal; for (let i = 0; i < n2.count; i++) if (n2.getY(i) < 0) n2.setY(i, -n2.getY(i));
      lleva(g2, new THREE.MeshStandardMaterial({ color: '#d9b92a', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide })); }
    // semáforos y postes de luz (cuerpo gris oscuro, luces con color propio)
    { const cuerpo = [], luces = [], col = new THREE.Color(), poner = (g, x, y, z, rot, arr) => { g.rotateY(rot); g.translate(x, y, z); arr.push(g.index ? g.toNonIndexed() : g); };
      const pinta = (g, c) => { col.set(c); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[3 * i] = col.r; a[3 * i + 1] = col.g; a[3 * i + 2] = col.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
      const hierro = '#3a3d3f', yb = 1.46;
      C.sem.forEach(([x, z, ang], k) => { const r = -ang + Math.PI / 2;   // el brazo apunta hacia la bocacalle
        poner(pinta(new THREE.CylinderGeometry(0.07, 0.09, 4.6, 8).translate(0, 2.3, 0), hierro), x, yb, z, 0, cuerpo);
        poner(pinta(new THREE.BoxGeometry(0.08, 0.08, 3.2).translate(0, 4.5, 1.6), hierro), x, yb, z, r, cuerpo);
        for (const [dz, h] of [[3.0, 4.35], [1.7, 4.35]]) { poner(pinta(new THREE.BoxGeometry(0.34, 1.0, 0.3).translate(0, h, dz), '#202224'), x, yb, z, r, cuerpo);
          const est = (k + dz * 3) % 3 | 0, cc = ['#ff2a1a', '#ffc21a', '#2bff6a'][est === 1 ? 0 : est === 2 ? 2 : 0]; for (let j = 0; j < 3; j++) poner(pinta(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 12).rotateX(Math.PI / 2).translate(0, h + 0.3 - j * 0.3, dz - 0.17), j === (est === 2 ? 2 : 0) ? cc : '#2a2a2a'), x, yb, z, r, luces); }
        poner(pinta(new THREE.BoxGeometry(0.3, 0.9, 0.25).translate(0, 2.6, 0.2), '#202224'), x, yb, z, r - Math.PI / 2, cuerpo); });
      for (const [x, z, ang] of C.lam) { const r = -ang + Math.PI / 2; poner(pinta(new THREE.CylinderGeometry(0.06, 0.1, 8, 8).translate(0, 4, 0), '#4a4d50'), x, yb, z, 0, cuerpo); poner(pinta(new THREE.BoxGeometry(0.07, 0.07, 2.0).translate(0, 8, 1.0), '#4a4d50'), x, yb, z, r, cuerpo); poner(pinta(new THREE.BoxGeometry(0.4, 0.12, 0.8).translate(0, 7.95, 2.0), '#2d2f31'), x, yb, z, r, cuerpo); poner(pinta(new THREE.BoxGeometry(0.34, 0.04, 0.7).translate(0, 7.88, 2.0), '#fff1c8'), x, yb, z, r, luces); }
      if (cuerpo.length) lleva(mergeGeometries(cuerpo), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.6 })).castShadow = true;
      if (luces.length) lleva(mergeGeometries(luces), new THREE.MeshBasicMaterial({ vertexColors: true })); }
  }
  // ----- árboles reales (OSM): copas de hojas fotografiadas, tres variantes instanciadas -----
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let v = 0; v < 3; v++) {
    const mia = D.t.filter((_, k) => k % 3 === v); if (!mia.length) continue;
    const hojas = copa(MOVIL ? 22 : 36, 0, 4.4, 0, 2.3, 1.9, 2.0, 700 + v), tr = new THREE.CylinderGeometry(0.12, 0.24, 4.2, 6); tr.translate(0, 2.1, 0);
    const H = new THREE.InstancedMesh(hojas, materialHojas(), mia.length), Tr = new THREE.InstancedMesh(tr, materialTronco(), mia.length);
    mia.forEach(([x, z], k) => { const s = 1.1 + azar(x, z) * 1.1; M.compose(p.set(x, base(x, z) + 0.3, z), q.setFromAxisAngle(up, azar(z, x) * 6.28), e.set(s, s * (0.9 + azar(z, x) * 0.3), s)); H.setMatrixAt(k, M); Tr.setMatrixAt(k, M); });
    H.computeBoundingSphere(); Tr.computeBoundingSphere(); grupo.add(H, Tr);
  }
  // punto de partida a pie: la esquina de calle más cercana al Laguito
  let ini = null, md = 1e18; for (const [cl, , c] of D.v) { if (cl === 'service' || cl === 'pedestrian') continue; for (let i = 0; i < c.length; i += 2) { const d = Math.hypot(c[i] - 1337, c[i + 1] + 7193); if (d < md) { md = d; ini = [c[i], c[i + 1]]; } } }
  const ver = (cam) => { grupo.visible = cam.position.y < 900; const aPie = cam.position.y < 75; pie.visible = aPie; for (const m of ortoMallas) m.visible = !aPie; }; ver.inicio = ini; ver.datos = D;
  return ver;
}
