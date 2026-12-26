// Institución Etnoeducativa de Tierra Bomba, bloques de techo azul.
// Calcado de una foto: cada elemento se marca en píxeles de la foto (700×465) y se proyecta a metros
// sobre el plano vertical de su fachada. Desde el punto donde se tomó, coincide con ella.
import * as THREE from 'three';
import { alturaEn } from './geo.js';

export const FOTO = { ancho: 700, alto: 465, f: 750, cx: 350, horizonte: 276, ojo: 1.9 };
// centro de la obra en el mundo y dirección en la que mira la cámara de la foto
export const SITIO = { x: -1025.7, z: -4737.8, giro: 0.414, fondo: 36 };
const F = [-Math.sin(SITIO.giro), -Math.cos(SITIO.giro)], R = [-F[1], F[0]];
export const camaraFoto = () => { const x = SITIO.x - F[0] * SITIO.fondo, z = SITIO.z - F[1] * SITIO.fondo; return { x, z, y: Math.max(alturaEn(SITIO.x, SITIO.z), 0.5) + FOTO.ojo, F }; };
// (x, profundidad) de la cámara de la foto → mundo
const enMundo = (px, py) => { const z = FOTO.ojo * FOTO.f / (py - FOTO.horizonte), x = z * (px - FOTO.cx) / FOTO.f, cx = SITIO.x - F[0] * SITIO.fondo, cz = SITIO.z - F[1] * SITIO.fondo; return [cx + R[0] * x + F[0] * z, cz + R[1] * x + F[1] * z, z]; };
export const manchasPasto = () => [[505, 411, 30], [580, 454, 44], [645, 427, 34], [662, 447, 44], [606, 365, 16], [598, 383, 13], [175, 353, 13], [210, 351, 10]].map(([px, py, ancho]) => { const [x, z, d] = enMundo(px, py); return [x, z, d * ancho / FOTO.f]; });
// los estudiantes, donde están parados en la foto
export const estudiantes = () => [[24, 332], [34, 330], [47, 333], [75, 329], [121, 331], [200, 340], [207, 327], [214, 326], [375, 330], [465, 323], [548, 336], [607, 342], [617, 340], [630, 343], [645, 341], [652, 344], [663, 340]].map(([px, py], i) => { const [x, z] = enMundo(px, py); return [x, z, [5, 7, 13].includes(i) || i > 10 ? 'Female_Child_01' : 'Male_Child_02', SITIO.giro + (i * 2.39) % 6.28, true]; });
export const PLANTA = { x: SITIO.x, z: SITIO.z, a: SITIO.giro, w: 34, d: 24 };

const azar = (s) => () => { const v = Math.sin((s += 1) * 127.1) * 43758.5453; return v - Math.floor(v); };
function texturaBloque() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), r = azar(61);
  g.fillStyle = '#77725f'; g.fillRect(0, 0, 1024, 1024);
  for (let f = 0; f < 16; f++) for (let k = -1; k < 8; k++) { g.fillStyle = `hsl(${40 + r() * 8},${9 + r() * 5}%,${50 + r() * 8}%)`; g.fillRect(k * 128 + (f % 2) * 64 + 3, f * 64 + 3, 122, 58); }
  for (let i = 0; i < 26000; i++) { g.fillStyle = `rgba(${r() < 0.55 ? '50,46,38' : '230,226,214'},${0.05 + r() * 0.17})`; g.fillRect(r() * 1024, r() * 1024, 1 + r() * 4, 1 + r() * 4); }
  for (let i = 0; i < 26; i++) { const x = r() * 1024, y = r() * 700, q = g.createLinearGradient(0, y, 0, y + 320); q.addColorStop(0, 'rgba(60,58,44,0.16)'); q.addColorStop(1, 'rgba(60,58,44,0)'); g.fillStyle = q; g.fillRect(x, y, 10 + r() * 40, 320); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function construirColegio(escena) {
  const grupo = new THREE.Group(); escena.add(grupo);
  const muros = [], y0 = Math.max(alturaEn(SITIO.x, SITIO.z), 0.5), cam = camaraFoto();
  const m = (color, rug = 0.8, metal = 0.05, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rug, metalness: metal, side: THREE.DoubleSide, ...extra });
  const bloque = m('#ffffff', 0.95, 0, { map: texturaBloque() });
  const grano = (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), r = azar(9); g.fillStyle = '#a19c8c'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 14000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '80,76,66' : '228,224,212'},${0.06 + r() * 0.16})`; g.fillRect(r() * 512, r() * 512, 1 + r() * 5, 1 + r() * 5); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const concreto = m('#ffffff', 0.95, 0, { map: grano }), blanco = m('#e9e9e4', 0.45, 0.4), vidrio = m('#46525a', 0.12, 0.6), negro = m('#15171a', 0.9), azul = m('#3f6cc4', 0.42, 0.45), alero = m('#b9b4a6', 0.8), palo = m('#8a7a62', 0.95), hoja = m('#3f6b2a', 0.9);

  // (x de la cámara, profundidad) en metros → mundo
  const mundo = (xc, zc, y) => new THREE.Vector3(cam.x + R[0] * xc + F[0] * zc, y0 + y, cam.z + R[1] * xc + F[1] * zc);
  // una fachada: dos puntos de la foto [px, profundidad]; devuelve la función píxel → [xc, zc, altura]
  const plano = (a, b) => {
    const ax = a[1] * (a[0] - FOTO.cx) / FOTO.f, bx = b[1] * (b[0] - FOTO.cx) / FOTO.f, ex = bx - ax, ez = b[1] - a[1], L = Math.hypot(ex, ez);
    const nx = ez / L, nz = -ex / L;                                  // normal hacia la cámara
    const P = (px, py, sale = 0) => {
      const dx = (px - FOTO.cx) / FOTO.f, t = ((ax + nx * sale) * ez - (a[1] + nz * sale) * ex) / (dx * ez - ex);
      return [t * dx, t, FOTO.ojo + t * (FOTO.horizonte - py) / FOTO.f];
    };
    return { P, A: [ax, a[1]], B: [bx, b[1]], n: [nx, nz], ex: ex / L, ez: ez / L };
  };
  const cara = (mat, puntos, escala = 3.2) => {
    const P = [], U = [];
    for (let i = 1; i + 1 < puntos.length; i++) for (const q of [puntos[0], puntos[i], puntos[i + 1]]) { const v = mundo(...q); P.push(v.x, v.y, v.z); U.push((q[0] * 0.8 + q[1] * 0.6) / escala, q[2] / escala); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals();
    const me = new THREE.Mesh(g, mat); me.castShadow = me.receiveShadow = true; grupo.add(me); return me;
  };
  // rectángulo de la foto sobre una fachada, con relieve
  const rect = (pl, mat, x0, x1, ya, yb, sale = 0, escala) => {
    const q = [[x0, yb], [x1, yb], [x1, ya], [x0, ya]].map(p => pl.P(p[0], p[1], sale));
    cara(mat, q, escala);
    if (sale > 0.01) { const f = q.map((v, i) => pl.P(...[[x0, yb], [x1, yb], [x1, ya], [x0, ya]][i], 0)); for (let i = 0; i < 4; i++) cara(mat, [q[i], q[(i + 1) % 4], f[(i + 1) % 4], f[i]], escala); }
  };
  const barra = (a, b, r = 0.035, mat = blanco) => { const p = mundo(...a), q = mundo(...b), d = q.clone().sub(p), me = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), mat); me.position.copy(p).addScaledVector(d, 0.5); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); me.castShadow = true; grupo.add(me); };
  const linea = (pl, a, b, r, mat, sale = 0.05) => barra(pl.P(a[0], a[1], sale), pl.P(b[0], b[1], sale), r, mat);
  const choca = (a, b) => { const p = mundo(a[0], a[1], 0), q = mundo(b[0], b[1], 0), n = Math.ceil(p.distanceTo(q) / 2.5) || 1; for (let i = 0; i < n; i++) muros.push([p.x + (q.x - p.x) * i / n, p.z + (q.z - p.z) * i / n, p.x + (q.x - p.x) * (i + 1) / n, p.z + (q.z - p.z) * (i + 1) / n]); };
  // paredes de atrás y de los lados de un bloque (no se ven en la foto)
  const cuerpo = (pl, hondo, alto) => {
    const A = pl.A, B = pl.B, A2 = [A[0] - pl.n[0] * hondo, A[1] - pl.n[1] * hondo], B2 = [B[0] - pl.n[0] * hondo, B[1] - pl.n[1] * hondo];
    for (const [p, q] of [[A2, B2], [A, A2], [B2, B]]) { cara(bloque, [[...p, -0.4], [...q, -0.4], [...q, alto], [...p, alto]]); choca(p, q); }
    choca(A, B);
  };
  // persiana de tablillas blancas sobre hueco oscuro
  const persiana = (pl, x0, x1, ya, yb) => {
    rect(pl, negro, x0, x1, ya, yb, 0.02);
    const n = Math.max(5, Math.round((yb - ya) / 3.4));
    for (let k = 0; k <= n; k++) { const y = ya + (yb - ya) * k / n; rect(pl, blanco, x0, x1, y - 0.75, y + 0.75, 0.09); }
    for (const x of [x0, (x0 + x1) / 2, x1]) linea(pl, [x, ya], [x, yb], 0.035, concreto, 0.11);
  };
  // ventanal corrido bajo el techo
  const ventanal = (pl, x0, x1, ya, yb, cortes) => {
    rect(pl, vidrio, x0, x1, ya, yb, 0.03);
    for (const x of [x0, ...cortes, x1]) rect(pl, blanco, x - 0.8, x + 0.8, ya, yb, 0.08);
    for (const y of [ya, yb]) rect(pl, blanco, x0, x1, y - 0.7, y + 0.7, 0.08);
  };
  // techo azul a cuatro aguas: alero (puntos de la foto) y cumbrera
  const lamina = (a, b, c) => { cara(azul, [a, b, c]); for (let k = 1; k < 18; k++) { const p = a.map((v, i) => v + (b[i] - v) * k / 18), q = p.map((v, i) => v + (c[i] - v) * 0.86); barra([p[0], p[1], p[2] + 0.03], [q[0], q[1], q[2] + 0.03], 0.028, azul); } };
  const techo = (esq, punta) => { for (let i = 0; i < 4; i++) { const a = esq[i], b = esq[(i + 1) % 4]; lamina(a, b, punta); barra(a, punta, 0.09, azul); barra(a, b, 0.08, alero); cara(alero, [a, b, [b[0], b[1], b[2] - 0.18], [a[0], a[1], a[2] - 0.18]]); } };

  // ── bloque izquierdo ──
  const izq = plano([40, 31], [231, 29.3]), lado = plano([231, 29.3], [273, 33.7]);
  cara(bloque, [izq.P(40, 323), izq.P(231, 325), izq.P(231, 139), izq.P(40, 149)]);
  cuerpo(izq, 8.5, 7.15);
  rect(izq, concreto, 40, 50, 149, 322, 0.1); rect(izq, concreto, 216, 231, 141, 325, 0.1);
  rect(izq, concreto, 40, 231, 141, 158, 0.12); rect(izq, concreto, 40, 231, 223, 238, 0.14);
  rect(izq, concreto, 14, 41, 225, 240, 0.5);                                            // voladizo de la esquina
  ventanal(izq, 49, 222, 131, 147, [76, 102, 130, 157, 191]);
  rect(izq, concreto, 216, 229, 118, 145, 0.14); rect(izq, concreto, 43, 49, 129, 149, 0.14);
  cara(bloque, [lado.P(231, 325), lado.P(273, 312), lado.P(273, 158), lado.P(231, 139)]); choca(lado.A, lado.B);
  rect(lado, concreto, 231, 240, 141, 325, 0.08); cara(concreto, [lado.P(231, 141, 0.1), lado.P(273, 160, 0.1), lado.P(273, 170, 0.1), lado.P(231, 156, 0.1)]);
  cara(concreto, [lado.P(231, 223, 0.1), lado.P(273, 228, 0.1), lado.P(273, 240, 0.1), lado.P(231, 238, 0.1)]);
  ventanal(lado, 233, 270, 135, 153, [247, 260]);
  persiana(lado, 239, 259, 157, 204); persiana(lado, 238, 253, 240, 283);
  { const e = [izq.P(25, 126, 1.0), izq.P(233, 113, 1.0), lado.P(300, 147, 0.6)]; const d = [e[0][0] + (e[2][0] - e[1][0]), e[0][1] + (e[2][1] - e[1][1]), e[0][2] + (e[2][2] - e[1][2])]; techo([e[0], e[1], e[2], d], izq.P(178, 101, -3.6)); }

  // ── corredor del medio: losas, baranda y fondo oscuro ──
  const fondo = plano([262, 37], [350, 37]), frente = plano([268, 33.4], [350, 33.8]);
  cara(negro, [fondo.P(262, 320), fondo.P(350, 320), fondo.P(350, 168), fondo.P(262, 168)]); choca(fondo.A, fondo.B);
  for (const x of [278, 283, 300, 326]) linea(fondo, [x, 172], [x, 305], 0.12, concreto);
  rect(frente, concreto, 273, 338, 226, 241, 0.12);
  rect(frente, concreto, 274, 342, 303, 314, 0.2);
  rect(frente, concreto, 314, 347, 154, 172, 0.45);
  cara(concreto, [frente.P(278, 149), lado.P(295, 147, 0.3), frente.P(336, 154), frente.P(336, 160)]);
  for (const y of [204, 210, 216]) linea(frente, [275, y], [335, y], 0.035, blanco, 0.2);
  for (const x of [275, 304, 332]) linea(frente, [x, 204], [x, 227], 0.04, blanco, 0.2);
  rect(frente, concreto, 339, 345, 172, 228, 0.1);

  // ── bloque derecho ──
  const der = plano([337, 34.5], [522, 32.8]);
  cara(bloque, [der.P(337, 316), der.P(522, 318), der.P(522, 156), der.P(337, 161)]);
  cuerpo(der, 8.5, 7.15);
  rect(der, concreto, 337, 348, 160, 316, 0.1); rect(der, concreto, 508, 522, 157, 318, 0.1);
  rect(der, concreto, 337, 522, 158, 170, 0.12); rect(der, concreto, 337, 522, 227, 240, 0.14);
  ventanal(der, 347, 512, 144, 159, [372, 399, 425, 451, 481]);
  rect(der, concreto, 512, 521, 134, 157, 0.14); rect(der, concreto, 340, 347, 144, 161, 0.14);
  { const a = der.P(326, 144, 1.0), b = der.P(534, 133, 1.0), h = 9.5, c = [b[0] - der.n[0] * h, b[1] - der.n[1] * h, b[2]], d = [a[0] - der.n[0] * h, a[1] - der.n[1] * h, a[2]]; techo([a, b, c, d], der.P(434, 119, -4)); }

  // ── ala que se va hacia atrás ──
  const ala = plano([522, 33], [620, 42.4]);
  cara(bloque, [ala.P(522, 318), ala.P(620, 303), ala.P(620, 188), ala.P(522, 163)]);
  cuerpo(ala, 7, 6.6);
  for (const x of [524, 537, 560, 582, 601, 618]) rect(ala, concreto, x - 1.6, x + 1.6, 172 + (x - 522) * 0.24, 306 - (x - 522) * 0.04, 0.08);
  cara(concreto, [ala.P(522, 167, 0.1), ala.P(620, 192, 0.1), ala.P(620, 199, 0.1), ala.P(522, 175, 0.1)]);
  cara(concreto, [ala.P(522, 228, 0.1), ala.P(620, 237, 0.1), ala.P(620, 245, 0.1), ala.P(522, 239, 0.1)]);
  for (const [x0, x1, ya, yb] of [[525, 533, 186, 217], [540, 556, 191, 221], [563, 577, 196, 224], [586, 598, 199, 227], [604, 615, 202, 229], [540, 566, 247, 261], [587, 598, 249, 277], [604, 615, 250, 275]]) persiana(ala, x0, x1, ya, yb);
  rect(ala, negro, 568, 579, 248, 292, 0.03); for (let x = 569; x < 579; x += 2.4) linea(ala, [x, 249], [x, 291], 0.015, blanco, 0.07);
  cara(alero, [ala.P(520, 160, 0.9), ala.P(624, 186, 0.9), ala.P(624, 190, 0.9), ala.P(520, 165, 0.9)]);
  cara(azul, [ala.P(520, 160, 0.9), ala.P(624, 186, 0.9), ala.P(618, 180, -3.5), ala.P(524, 152, -3.5)]);

  // ── escalera de dos tramos con descanso, delante del bloque derecho ──
  const esc = plano([320, 30.6], [450, 31.4]);
  const tramo = (rb0, rb1, sb0, sb1, pasos, hondo) => {
    for (const s of [0, -hondo]) {
      cara(concreto, [esc.P(sb0[0], sb0[1], s), esc.P(sb1[0], sb1[1], s), esc.P(sb1[0], sb1[1] - 9, s), esc.P(sb0[0], sb0[1] - 9, s)]);
      for (const k of [0, 6, 12, 18]) linea(esc, [rb0[0], rb0[1] + k], [rb1[0], rb1[1] + k], 0.032, blanco, s);
      for (let i = 0; i <= 3; i++) { const x = rb0[0] + (rb1[0] - rb0[0]) * i / 3, y = rb0[1] + (rb1[1] - rb0[1]) * i / 3; linea(esc, [x, y], [x, y + 25], 0.038, blanco, s); }
    }
    for (let i = 0; i < pasos; i++) { const x = sb0[0] + (sb1[0] - sb0[0]) * (i + 0.5) / pasos, y = sb0[1] + (sb1[1] - sb0[1]) * (i + 0.5) / pasos - 9, w = Math.abs(sb1[0] - sb0[0]) / pasos / 2 + 0.6; const a = esc.P(x - w, y, 0), b = esc.P(x + w, y, 0), c = esc.P(x + w, y, -hondo), d = esc.P(x - w, y, -hondo); cara(concreto, [a, b, c, d]); cara(concreto, [a, b, esc.P(x + w, y + 4.5, 0), esc.P(x - w, y + 4.5, 0)]); }
  };
  tramo([336, 205], [392, 237], [337, 236], [392, 264], 9, 1.3);
  tramo([321, 280], [390, 241], [326, 318], [394, 267], 11, 1.3);
  rect(esc, concreto, 388, 447, 261, 267, 0.1);
  { const a = esc.P(388, 262, 0), b = esc.P(447, 262, 0), c = esc.P(447, 262, -1.8), d = esc.P(388, 262, -1.8); cara(concreto, [a, b, c, d]); }
  for (const y of [238, 244, 250, 256]) linea(esc, [392, y], [447, y], 0.032, blanco, 0.1);
  for (const x of [392, 435, 447]) linea(esc, [x, 238], [x, 262], 0.04, blanco, 0.1);
  for (const x of [401, 440]) { rect(esc, concreto, x - 3, x + 3, 266, 317, 0.05); }

  // ── detalles de la foto: la empalizada con el arbusto, el poste de luz y el otro palo ──
  const patio = plano([470, 30], [560, 30]), r = azar(5);
  for (let x = 485; x < 521; x += 1.7) linea(patio, [x + r() * 1.5, 270 + r() * 8], [x + (r() - 0.5) * 3, 315], 0.035 + r() * 0.02, palo, 0);
  linea(patio, [485, 292], [521, 290], 0.04, palo, 0.06);
  for (let i = 0; i < 220; i++) { const x = 492 + r() * 26, y = 244 + r() * 34, p = patio.P(x, y, -0.2 + r() * 0.3), v = mundo(...p), h = new THREE.Mesh(new THREE.CircleGeometry(0.09 + r() * 0.07, 5), hoja); h.position.copy(v); h.rotation.set(r() * 3, r() * 3, r() * 3); h.castShadow = true; grupo.add(h); }
  const calle = plano([600, 25], [690, 25]);
  linea(calle, [640, 315], [634, 50], 0.14, concreto, 0); linea(calle, [619, 62], [655, 52], 0.06, palo, 0); linea(calle, [622, 90], [652, 82], 0.05, palo, 0);
  linea(calle, [642, 138], [642, 155], 0.28, m('#7d8286', 0.5, 0.6), 0.2);
  linea(plano([560, 27], [650, 27]), [624, 318], [617, 158], 0.09, palo, 0);
  for (const [a, b] of [[[619, 62], [700, 20]], [[655, 52], [700, 40]], [[622, 90], [560, 150]], [[642, 135], [700, 190]]]) linea(calle, a, b, 0.012, negro, 0);
  // hojitas sueltas sobre las manchas de pasto que pinta el terreno (no son alfombras encima)
  const hojas = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d'), r = azar(4); for (let i = 0; i < 46; i++) { const x = 10 + r() * 108, h = 14 + r() * 46; g.strokeStyle = `hsl(${62 + r() * 34},${28 + r() * 24}%,${22 + r() * 24}%)`; g.lineWidth = 1 + r() * 2; g.beginPath(); g.moveTo(x, 64); g.quadraticCurveTo(x + (r() - 0.5) * 16, 64 - h * 0.6, x + (r() - 0.5) * 36, 64 - h); g.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const pasto = m('#ffffff', 0.95, 0, { map: hojas, alphaTest: 0.35 }), rp = azar(77), carta = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  for (const [cx, cz, radio] of manchasPasto()) for (let i = 0; i < radio * 80; i++) {
    const a = rp() * 6.28, d = Math.pow(rp(), 0.8) * radio * 1.15, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, h = new THREE.Mesh(carta, pasto);
    h.position.set(x, y0 - 0.005, z); h.rotation.y = rp() * 3.14; h.scale.set(0.1 + rp() * 0.2, 0.05 + rp() * 0.13, 1); h.receiveShadow = true; grupo.add(h);
  }
  return muros;
}
