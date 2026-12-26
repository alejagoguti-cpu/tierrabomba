// Corregimiento de Tierra Bomba: muelle flotante, bodega blanca, espolones y orilla de piedra.
// Posiciones tomadas de la foto aérea; formas de fotos del muelle (solo como referencia).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { alturaEn } from './geo.js';
import { copa, materialHojas } from './arbol.js';

const azar = (s) => () => { const v = Math.sin((s += 1) * 127.1) * 43758.5453; return v - Math.floor(v); };
const MUELLE = { a: [-856, -4558], b: [-787, -4569] }, BODEGA = { x: -879, z: -4550, a: -Math.PI / 2 };
const ESPOLONES = [[[-948, -4864], [-808, -4780]], [[-808, -4780], [-709, -4721]], [[-770, -4542], [-709, -4466]], [[-672, -4417], [-589, -4336]], [[-533, -4320], [-585, -4242]], [[-405, -4126], [-271, -4034]], [[-842, -4588], [-795, -4596]]];     // el último, el de al lado del muelle
const CAMPO = { x: -1095, z: -4297, a: 0.66, w: 78, d: 58 };     // cancha grande de tierra
// las dos canchas junto al mar, con el giro y el tamaño que se ven en la foto aérea
const SINTETICA = { x: -1039, z: -4768, a: 0.414, w: 39, d: 22 }, PLACA = { x: -1071, z: -4751, a: -1.25, w: 30, d: 18 };
// el colegio, al fondo de la sintética: los bloques de techo azul y el edificio viejo del balcón
const NUEVO = { x: -1025, z: -4750, a: 0.414 + Math.PI }, VIEJO = { x: -1048, z: -4740, a: 0.414 + Math.PI };     // pegado a la sintética, del lado del pueblo
const obraFija = (x, z, a, w, d) => ({ x, z, ux: Math.cos(a), uz: -Math.sin(a), hu: w / 2, hv: d / 2 });
// lo que no se puede pisar al poner casas
export const obrasPueblo = () => [obraFija(BODEGA.x, BODEGA.z, BODEGA.a, 24, 18), obraFija(NUEVO.x, NUEVO.z, NUEVO.a, 28, 15), obraFija(VIEJO.x, VIEJO.z, VIEJO.a, 21, 13),
  obraFija(SINTETICA.x, SINTETICA.z, SINTETICA.a, 43, 29), obraFija(PLACA.x, PLACA.z, PLACA.a, 33, 21), obraFija(-1031, -4734, 0.414, 17, 1.5), obraFija(-864, -4528, Math.PI / 2, 13, 5)];
export const ocupaPueblo = (x, z) => Math.hypot(x - NUEVO.x, z - NUEVO.z) < 19 || Math.hypot(x - VIEJO.x, z - VIEJO.z) < 16 || Math.hypot(x + 1031, z + 4735) < 11 || Math.hypot(x - BODEGA.x, z - BODEGA.z) < 16 || Math.hypot(x - CAMPO.x, z - CAMPO.z) < 34 || Math.hypot(x - SINTETICA.x, z - SINTETICA.z) < 24 || Math.hypot(x - PLACA.x, z - PLACA.z) < 18;

export class Pueblo {
  constructor(escena) {
    this.grupo = new THREE.Group(); escena.add(this.grupo); this.muros = [];
    this.piedras(); this.muelle(); this.bodega(); this.matorral(); this.campo(); this.pasarela(); this.barcos(); this.canchas(); this.colegio(); this.bienvenida();
  }
  suelo(x, z) {
    const { a, b } = MUELLE, dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), u = ((x - a[0]) * dx + (z - a[1]) * dz) / L, o = ((x - a[0]) * -dz + (z - a[1]) * dx) / L;
    if (u > -1 && u < L && Math.abs(o) < 1.7) return u < 6 ? Math.max(alturaEn(x, z), 0.55) : 0.55;
    for (const k of this.losas || []) { const c = Math.cos(k.a), s = Math.sin(k.a), px = (x - k.x) * c - (z - k.z) * s, pz = (x - k.x) * s + (z - k.z) * c; if (Math.abs(px) < k.w / 2 + 1 && Math.abs(pz) < k.d / 2 + 1) return k.y; }
    return null;
  }
  poner(g, m, x = 0, y = 0, z = 0, giro = 0) { const me = new THREE.Mesh(g, m); me.position.set(x, y, z); me.rotation.y = giro; me.castShadow = me.receiveShadow = true; this.grupo.add(me); return me; }

  piedras() {
    const tl = new THREE.TextureLoader(), t = (u, srgb) => { const x = tl.load(u); x.wrapS = x.wrapT = THREE.RepeatWrapping; if (srgb) x.colorSpace = THREE.SRGBColorSpace; return x; };
    const mat = new THREE.MeshStandardMaterial({ map: t('g/pbr/coral_fort_wall_01_c.webp', true), color: 0xf0d9a8, roughness: 0.95 });
    const R = azar(3), formas = [...Array(6)].map((_, k) => {
      const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 1 + 0.28 * Math.sin(v.x * 3.1 + k) * Math.sin(v.y * 2.7 + k * 2) + 0.18 * Math.sin(v.z * 5.3 + v.x * 4.1 + k * 3); v.multiplyScalar(n); p.setXYZ(i, v.x, v.y * 0.7, v.z); }
      g.computeVertexNormals(); return g;
    });
    const sitios = formas.map(() => []), dado = (x, y, z, s) => sitios[Math.floor(R() * 6)].push([x, y, z, s, R() * 6.28, R() * 0.8 - 0.4]);
    for (const [a, b] of ESPOLONES) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
      for (let u = 0; u < L; u += 0.55) for (let k = 0; k < 4; k++) { const o = (R() - 0.5) * 7, y = 1.0 - Math.abs(o) * 0.33 + (R() - 0.5) * 0.4; dado(a[0] + dx * u - dz * o, y, a[1] + dz * u + dx * o, 0.45 + R() * 0.65); }
    }
    // la orilla del pueblo, defendida con piedra por los dos lados de la punta
    for (let x = -1330; x < -560; x += 1.3) for (let z = -4900; z < -3950; z += 1.3) {
      const h = alturaEn(x, z); if (h < -0.25 || h > 0.7 || R() > 0.5) continue;
      if (![[4, 0], [-4, 0], [0, 4], [0, -4]].some(([i, k]) => alturaEn(x + i, z + k) < -0.3)) continue;
      dado(x + (R() - 0.5) * 1.6, Math.max(h, 0) * 0.6 + (R() - 0.3) * 0.5, z + (R() - 0.5) * 1.6, 0.35 + R() * 0.6);
    }
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    formas.forEach((g, k) => { const im = new THREE.InstancedMesh(g, mat, sitios[k].length); sitios[k].forEach(([x, y, z, e1, giro, inc], i) => { q.setFromEuler(e.set(inc, giro, inc * 0.6)); im.setMatrixAt(i, M.compose(p.set(x, y, z), q, s.setScalar(e1))); }); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); this.grupo.add(im); });
  }

  // pasarela blanca de celosía desde el estribo de concreto hasta el pontón, y faroles solares
  pasarela() {
    const { a, b } = MUELLE, L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    const blanco = new THREE.MeshStandardMaterial({ color: '#e4e4e0', roughness: 0.45, metalness: 0.4 }), piso = new THREE.MeshStandardMaterial({ color: '#8a5a42', roughness: 0.8 }), concreto = new THREE.MeshStandardMaterial({ color: '#b7ae9c', roughness: 0.95 });
    const V = (u, o, y) => new THREE.Vector3(a[0] + dx * u - dz * o, y, a[1] + dz * u + dx * o);
    const viga = (p, q, r = 0.05) => { const d = q.clone().sub(p), me = this.poner(new THREE.BoxGeometry(r * 2, d.length(), r * 2), blanco); me.position.copy(p).addScaledVector(d, 0.5); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); };
    const u0 = -9, u1 = 1.5, y = (u) => 1.35 + (0.58 - 1.35) * (u - u0) / (u1 - u0);
    const tabla = V((u0 + u1) / 2, 0, (y(u0) + y(u1)) / 2); const losa = this.poner(new THREE.BoxGeometry(u1 - u0, 0.1, 2.0), piso, tabla.x, tabla.y, tabla.z, Math.atan2(-dz, dx)); losa.rotation.order = 'YZX'; losa.rotation.z = Math.atan2(y(u1) - y(u0), u1 - u0);
    for (const o of [-1.05, 1.05]) {
      viga(V(u0, o, y(u0) + 0.05), V(u1, o, y(u1) + 0.05), 0.07); viga(V(u0, o, y(u0) + 1.15), V(u1, o, y(u1) + 1.15), 0.05); viga(V(u0, o, y(u0) + 0.6), V(u1, o, y(u1) + 0.6), 0.025);
      for (let k = 0; k <= 7; k++) { const u = u0 + (u1 - u0) * k / 7; viga(V(u, o, y(u)), V(u, o, y(u) + 1.15), 0.04); if (k < 7) { const w = u0 + (u1 - u0) * (k + 1) / 7; viga(V(u, o, k % 2 ? y(u) : y(u) + 1.15), V(w, o, k % 2 ? y(w) + 1.15 : y(w)), 0.035); } }
    }
    const e = V(u0 - 1.4, 0, 0.5); this.poner(new THREE.BoxGeometry(3.2, 1.7, 3.0), concreto, e.x, e.y, e.z, Math.atan2(-dz, dx));
    for (let u = 8; u < L; u += 14) { viga(V(u, 1.75, 0.5), V(u, 1.75, 3.6), 0.05); viga(V(u, 1.75, 3.6), V(u, 1.0, 3.8), 0.04); const f = V(u, 0.85, 3.78); this.poner(new THREE.BoxGeometry(0.5, 0.07, 0.22), blanco, f.x, f.y, f.z, Math.atan2(-dz, dx)); }
  }

  // el ferry azul al final del muelle y la lancha blanca de cabina junto al espolón
  barcos() {
    const mat = (c, r = 0.35) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0.15 });
    const azul = mat('#1d5a78'), blanco = mat('#e3e2dc'), vidrio = mat('#1c262e', 0.1), negro = mat('#17181a', 0.6);
    const barco = (x, z, giro, L, B, H, casco, cab) => {
      const c = Math.cos(giro), s = Math.sin(giro), P = (u, v) => [x + c * u + s * v, z - s * u + c * v];
      const planta = (k) => { const f = new THREE.Shape(); f.moveTo(-L / 2, -B / 2 * k); f.lineTo(L * 0.2, -B / 2 * k); f.quadraticCurveTo(L * 0.42, -B / 2 * k, L / 2, 0); f.quadraticCurveTo(L * 0.42, B / 2 * k, L * 0.2, B / 2 * k); f.lineTo(-L / 2, B / 2 * k); return f; };
      const capa = (m, k, y0, h) => this.poner(new THREE.ExtrudeGeometry(planta(k), { depth: h, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, curveSegments: 14 }).rotateX(-Math.PI / 2), m, x, y0, z, giro);
      capa(negro, 0.9, -0.3, 0.45); capa(casco, 1, 0.15, H); capa(blanco, 1.03, 0.15 + H, 0.1);
      const caja = (m, w, h, d, u, y, v = 0) => { const [px, pz] = P(u, v); this.poner(new THREE.BoxGeometry(w, h, d), m, px, y, pz, giro); };
      for (let k = 0; k < cab.length; k++) { const [u, w, h, d] = cab[k], y0 = 0.33 + H + cab.slice(0, k).reduce((t, q) => t + q[2] + 0.12, 0); caja(blanco, w, h, d, u, y0 + h / 2); caja(vidrio, w * 0.94, h * 0.45, d + 0.04, u, y0 + h * 0.62); caja(vidrio, w + 0.04, h * 0.45, d * 0.86, u, y0 + h * 0.62); caja(blanco, w + 0.5, 0.09, d + 0.4, u, y0 + h + 0.05); }
      for (const v of [-B / 2 + 0.1, B / 2 - 0.1]) { caja(blanco, L * 0.6, 0.04, 0.04, -L * 0.15, 1.2 + H, v); for (let u = -L * 0.45; u <= L * 0.15; u += 1.4) caja(blanco, 0.04, 0.9, 0.04, u, 0.75 + H, v); }
    };
    const { a, b } = MUELLE, giro = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    barco(b[0] + 8, b[1] + 1.5, giro, 14, 4.2, 1.1, azul, [[-1.5, 7.5, 1.9, 3.2], [-2.5, 3.5, 1.3, 2.4]]);
    barco(-800, -4603, giro + 0.4, 9, 2.8, 0.75, blanco, [[-0.8, 2.4, 1.3, 1.8]]);
    void L;
  }

  canchas() {
    this.losas = [];
    const R = azar(21), tela = (W, H, f) => { const c = document.createElement('canvas'); c.width = W; c.height = H; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
    const linea = (g, x, y, w, h) => g.strokeRect(x, y, w, h), circulo = (g, x, y, r, a = 0, b = 7) => { g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); };
    // sintética: césped verde oscuro con franjas y el caucho negro a la vista
    const verde = tela(1024, 576, (g) => {
      g.fillStyle = '#35603a'; g.fillRect(0, 0, 1024, 576);
      for (let i = 0; i < 8; i += 2) { g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(i * 128, 0, 128, 576); }
      for (let i = 0; i < 26000; i++) { g.fillStyle = R() < 0.55 ? `rgba(15,25,15,${0.2 + R() * 0.3})` : `rgba(130,160,100,${0.15 + R() * 0.25})`; g.fillRect(R() * 1024, R() * 576, 2, 2); }
      g.strokeStyle = 'rgba(232,234,226,0.85)'; g.lineWidth = 5; linea(g, 40, 36, 944, 504); g.beginPath(); g.moveTo(512, 36); g.lineTo(512, 540); g.stroke(); circulo(g, 512, 288, 70);
      linea(g, 40, 168, 120, 240); linea(g, 864, 168, 120, 240);
    });
    // baloncesto: piso naranja, zonas azules y rojas, pintura gastada
    const basket = tela(1024, 614, (g) => {
      g.fillStyle = '#3d5f8e'; g.fillRect(0, 0, 1024, 614); g.fillStyle = '#c4694a'; g.fillRect(48, 40, 928, 534);
      g.fillStyle = '#3f649a'; g.fillRect(48, 210, 190, 194); g.fillRect(786, 210, 190, 194); g.beginPath(); g.arc(512, 307, 92, 0, 7); g.fill();
      g.strokeStyle = 'rgba(235,232,222,0.9)'; g.lineWidth = 6; linea(g, 48, 40, 928, 534); g.beginPath(); g.moveTo(512, 40); g.lineTo(512, 574); g.stroke(); circulo(g, 512, 307, 92); linea(g, 48, 210, 190, 194); linea(g, 786, 210, 190, 194); circulo(g, 238, 307, 80, -1.57, 1.57); circulo(g, 786, 307, 80, 1.57, 4.71); circulo(g, 100, 307, 250, -1.25, 1.25); circulo(g, 924, 307, 250, 1.89, 4.39);
      for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '210,190,160' : '80,60,45'},${0.08 + R() * 0.2})`; g.fillRect(R() * 1024, R() * 614, 1 + R() * 4, 1 + R() * 3); }
    });
    // como en las fotos: malla verde de rejilla abajo y red arriba, gradería verde con techo a dos aguas,
    // arcos con red, postes de luz y mucho plástico alrededor
    const m = (c, r = 0.6, metal = 0.3) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: metal });
    const poste = m('#2f6b52'), acero = m('#a7acae', 0.45, 0.7), blanco = m('#e6e6e0'), verdeG = m('#2c5c47', 0.85, 0), lamina = m('#c4cacc', 0.4, 0.6), concreto = m('#b9b1a0', 0.95, 0);
    lamina.side = THREE.DoubleSide;
    const trama = (pasoX, pasoY, grosor, color) => { const t = tela(128, 128, (g) => { g.strokeStyle = color; g.lineWidth = grosor; for (let x = 0; x <= 128; x += pasoX) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); } for (let y = 0; y <= 128; y += pasoY) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
    const rejilla = trama(16, 64, 3, '#3d7a5f'), red = trama(32, 32, 1.6, '#4c6b60');
    for (const [k, t] of [[SINTETICA, verde], [PLACA, basket]]) {
      const c = Math.cos(k.a), s = Math.sin(k.a), P = (u, v) => [k.x + c * u + s * v, k.z - s * u + c * v];
      const y = Math.max(0.5, ...[[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([i, j]) => alturaEn(...P(i * k.w / 2, j * k.d / 2)))) + 0.12;
      this.losas.push({ ...k, y });
      const caja = (mat, w, h, d, u, yy, v) => { const [x, z] = P(u, v); return this.poner(new THREE.BoxGeometry(w, h, d), mat, x, y + yy, z, k.a); };
      const tubo = (mat, r, p, q) => { const d = q.clone().sub(p), me = this.poner(new THREE.CylinderGeometry(r, r, d.length(), 8), mat); me.position.copy(p).addScaledVector(d, 0.5); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); };
      const V = (u, v, yy) => { const [x, z] = P(u, v); return new THREE.Vector3(x, y + yy, z); };
      const pano = (tex, u0, v0, u1, v1, y0, y1, rx, ry) => { const L = Math.hypot(u1 - u0, v1 - v0), mm = new THREE.MeshStandardMaterial({ map: tex.clone(), transparent: true, depthWrite: false, alphaTest: 0.05, side: THREE.DoubleSide, roughness: 0.6 }); mm.map.repeat.set(L / rx, (y1 - y0) / ry); const [x, z] = P((u0 + u1) / 2, (v0 + v1) / 2); this.poner(new THREE.PlaneGeometry(L, y1 - y0), mm, x, y + (y0 + y1) / 2, z, k.a + Math.atan2(-(v1 - v0), u1 - u0)).castShadow = false; };
      caja(concreto, k.w + 2.4, 2.4, k.d + 2.4, 0, -1.22, 0);
      this.poner(new THREE.PlaneGeometry(k.w, k.d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, roughness: 0.92 }), k.x, y + 0.004, k.z, k.a);
      const sint = k === SINTETICA, A = k.w / 2 + 1.1, B = k.d / 2 + 1.1;
      for (const l of [-1, 1]) {
        if (sint) {       // arco con red
          const u = l * (k.w / 2 - 1.4), f = u + l * 1.1;
          for (const v of [-2.5, 2.5]) { tubo(blanco, 0.05, V(u, v, 0), V(u, v, 2.3)); tubo(blanco, 0.03, V(u, v, 2.3), V(f, v, 1.8)); tubo(blanco, 0.03, V(f, v, 0), V(f, v, 1.8)); pano(red, u, v, f, v, 0, 2.0, 0.6, 0.6); }
          tubo(blanco, 0.05, V(u, -2.5, 2.3), V(u, 2.5, 2.3)); pano(red, f, -2.5, f, 2.5, 0, 1.8, 0.6, 0.6);
        } else { caja(acero, 0.14, 3.2, 0.14, l * (k.w / 2 - 0.5), 1.6, 0); caja(acero, 0.9, 0.08, 0.08, l * (k.w / 2 - 0.95), 3.1, 0); caja(blanco, 0.07, 1.05, 1.8, l * (k.w / 2 - 1.4), 3.25, 0); const [x, z] = P(l * (k.w / 2 - 1.68), 0); this.poner(new THREE.TorusGeometry(0.23, 0.02, 8, 20).rotateX(Math.PI / 2), m('#c4451a'), x, y + 2.95, z); }
      }
      for (const [u0, v0, u1, v1] of [[-A, -B, A, -B], [A, -B, A, B], [A, B, -A, B], [-A, B, -A, -B]]) {
        const alto = sint ? 6 : 3, n = Math.round(Math.hypot(u1 - u0, v1 - v0) / 3);
        pano(rejilla, u0, v0, u1, v1, 0, sint ? 2.7 : alto, 2.4, 1.35); if (sint) pano(red, u0, v0, u1, v1, 2.7, alto, 1.0, 1.0);
        for (let q = 0; q <= n; q++) { const f = q / n, u = u0 + (u1 - u0) * f, v = v0 + (v1 - v0) * f; tubo(poste, 0.045, V(u, v, -0.1), V(u, v, alto)); }
        tubo(poste, 0.035, V(u0, v0, alto), V(u1, v1, alto)); tubo(poste, 0.03, V(u0, v0, 2.7), V(u1, v1, 2.7));
      }
      for (const [u, v] of [[-A + 0.3, -B - 0.4], [A - 0.3, -B - 0.4], [-A + 0.3, B + 0.4], [A - 0.3, B + 0.4]]) { tubo(acero, 0.11, V(u, v, -0.2), V(u, v, 10)); caja(blanco, 0.7, 0.18, 0.3, u, 10.05, v); }
      if (sint) {         // gradería verde con techo a dos aguas, al lado contrario del mar
        const sv = 1;
        const largo = k.w * 0.55, v0 = sv * (B + 0.9);
        for (let q = 0; q < 3; q++) caja(verdeG, largo, 0.4 + q * 0.4, 0.8, 0, (0.4 + q * 0.4) / 2 - 0.05, v0 + sv * q * 0.8);
        for (let u = -largo / 2; u <= largo / 2 + 0.1; u += largo / 6) for (const d of [0.1, 2.3]) tubo(acero, 0.06, V(u, v0 + sv * d, 0), V(u, v0 + sv * d, 3.6));
        for (const l of [-1, 1]) { const pa = V(0, v0 + sv * 1.2, 4.35), losa = caja(lamina, largo + 0.8, 0.05, 1.9, 0, 3.95, v0 + sv * (1.2 + l * 0.9)); losa.rotation.order = 'YXZ'; losa.rotation.x = l * sv * 0.42; void pa; }
        for (let u = -largo / 2; u <= largo / 2 + 0.1; u += largo / 6) { tubo(acero, 0.035, V(u, v0 + sv * 0.1, 3.6), V(u, v0 + sv * 1.2, 4.3)); tubo(acero, 0.035, V(u, v0 + sv * 2.3, 3.6), V(u, v0 + sv * 1.2, 4.3)); }
      }
    }
    // plástico botado: botellas, vasos y bolsas, amontonados junto a la malla y los postes
    const piezas = [new THREE.CylinderGeometry(0.045, 0.045, 0.24, 7).rotateZ(Math.PI / 2), new THREE.CylinderGeometry(0.05, 0.035, 0.1, 7), new THREE.IcosahedronGeometry(0.11, 0).scale(1.3, 0.35, 1)];
    const basura = [m('#dfe6e6', 0.15, 0), m('#e9e9e2', 0.35, 0), m('#2f74c4', 0.5, 0)], M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), es = new THREE.Vector3(1, 1, 1);
    const montones = [...Array(46)].map(() => { const k = R() < 0.7 ? SINTETICA : PLACA, l = R() < 0.5 ? -1 : 1, largo = R() < 0.6, u = largo ? (R() - 0.5) * (k.w + 3) : l * (k.w / 2 + 1.8), v = largo ? l * (k.d / 2 + 1.8) : (R() - 0.5) * (k.d + 3), c = Math.cos(k.a), s = Math.sin(k.a); return [k.x + c * u + s * v, k.z - s * u + c * v]; });
    piezas.forEach((g, i) => { const n = [700, 500, 300][i], im = new THREE.InstancedMesh(g, basura[i], n); for (let j = 0; j < n; j++) { const [mx, mz] = montones[Math.floor(R() * montones.length)], r = R() * R() * 2.2, a = R() * 6.28, x = mx + Math.cos(a) * r, z = mz + Math.sin(a) * r; let yy = alturaEn(x, z) + 0.05; const sobre = this.suelo(x, z); if (sobre !== null) yy = sobre + 0.04; M.compose(p.set(x, yy, z), q.setFromEuler(e.set((R() - 0.5) * 0.7, R() * 6.28, (R() - 0.5) * 0.7)), es); im.setMatrixAt(j, M); } im.computeBoundingSphere(); im.receiveShadow = true; this.grupo.add(im); });
  }

  colegio() {
    const tl = new THREE.TextureLoader(), tex = (u, rx, ry) => { const t = tl.load(u); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(rx, ry); t.anisotropy = 8; return t; };
    const bloques = (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), R = azar(61); g.fillStyle = '#8f8b80'; g.fillRect(0, 0, 512, 512);
      for (let f = 0; f < 16; f++) for (let k = -1; k < 8; k++) { const l = 66 + R() * 9; g.fillStyle = `hsl(48,${5 + R() * 6}%,${l}%)`; g.fillRect(k * 68 + (f % 2) * 34 + 2, f * 32 + 2, 64, 28); }
      for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '60,55,45' : '235,232,220'},${0.05 + R() * 0.15})`; g.fillRect(R() * 512, R() * 512, 1 + R() * 3, 1 + R() * 3); }
      for (let i = 0; i < 40; i++) { const x = R() * 512, w = 6 + R() * 22, q = g.createLinearGradient(0, 0, 0, 512); q.addColorStop(0, 'rgba(70,70,55,0.22)'); q.addColorStop(1, 'rgba(70,70,55,0)'); g.fillStyle = q; g.fillRect(x, R() * 200, w, 80 + R() * 250); }
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(2.5, 1.7); t.anisotropy = 8; return t; })();
    const bloque = new THREE.MeshStandardMaterial({ map: bloques, roughness: 0.95 }), concreto = new THREE.MeshStandardMaterial({ map: tex('g/pbr/damaged_concrete_floor_c.webp', 3, 1), color: 0xffffff, emissive: 0x2a2822, roughness: 0.95 });
    const m = (c, r = 0.6, metal = 0.2) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: metal, side: THREE.DoubleSide });
    const blanco = m('#e2e1da'), oscuro = m('#1c2126', 0.3), azul = m('#2456a8', 0.45, 0.45), oxido = m('#8a4a2c', 0.7, 0.5), lata = m('#9a9c9a', 0.5, 0.5), tubo_ = m('#b8b4a8', 0.5, 0.6);
    const obra = (O) => {
      const c = Math.cos(O.a), s = Math.sin(O.a), P = (u, v) => [O.x + c * u + s * v, O.z - s * u + c * v];
      const y = Math.max(0.5, ...[[-12, -6], [12, -6], [12, 6], [-12, 6]].map(([i, j]) => alturaEn(...P(i, j)))) + 0.1;
      const V = (u, yy, v) => { const [x, z] = P(u, v); return new THREE.Vector3(x, y + yy, z); };
      const caja = (mat, w, h, d, u, yy, v) => { const [x, z] = P(u, v); return this.poner(new THREE.BoxGeometry(w, h, d), mat, x, y + yy, z, O.a); };
      const tubo = (mat, r, p, q) => { const d = q.clone().sub(p), me = this.poner(new THREE.CylinderGeometry(r, r, d.length(), 6), mat); me.position.copy(p).addScaledVector(d, 0.5); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); };
      const muro = (p, q) => { const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2.5); for (let i = 0; i < n; i++) this.muros.push([p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n, p[0] + (q[0] - p[0]) * (i + 1) / n, p[1] + (q[1] - p[1]) * (i + 1) / n]); };
      return { c, s, P, V, y, caja, tubo, muro };
    };
    // ---- bloques nuevos (el frente mira a -v) ----
    { const { P, V, y, caja, tubo, muro } = obra(NUEVO);
      caja(concreto, 27, 2.6, 13, 0, -1.3, 0);
      for (const lado of [-1, 1]) {
        const u = lado * 7.2, w = 9.4, d = 10.5;
        caja(bloque, w, 6.6, d, u, 3.3, 0);
        for (const uu of [-w / 2, w / 2]) for (const vv of [-d / 2, d / 2]) caja(concreto, 0.4, 7.6, 0.4, u + uu, 3.8, vv);
        for (const yy of [3.3, 6.6]) caja(concreto, w + 0.3, 0.28, d + 0.3, u, yy, 0);
        caja(oscuro, w - 0.6, 0.8, d - 0.6, u, 7.15, 0); for (let k = -4; k <= 4; k++) for (const vv of [-d / 2 + 0.3, d / 2 - 0.3]) caja(blanco, 0.09, 0.8, 0.09, u + k * 1.05, 7.15, vv);
        // techo azul a cuatro aguas con alero
        { const R = (w + 2.0) / Math.SQRT2, g = new THREE.ConeGeometry(R, 2.2, 4, 1, true); g.rotateY(Math.PI / 4); g.scale(1, 1, (d + 2.0) / (w + 2.0)); const [x, z] = P(u, 0); this.poner(g, azul, x, y + 8.65, z, NUEVO.a); caja(azul, w + 2.0, 0.14, d + 2.0, u, 7.55, 0); }
        // persianas blancas del costado de afuera y una ventana al frente
        for (const piso of [0, 3.3]) for (const vv of [-2.6, 1.4]) { const uf = u + lado * (w / 2 + 0.04); caja(oscuro, 0.06, 1.7, 1.7, uf, piso + 1.9, vv); for (let k = 0; k < 9; k++) caja(blanco, 0.12, 0.07, 1.7, uf + lado * 0.04, piso + 1.12 + k * 0.19, vv); }
      }
      // corredor y escalera exterior del medio con baranda blanca
      caja(bloque, 5, 6.6, 0.3, 0, 3.3, 3.2); caja(concreto, 5.4, 0.22, 8.4, 0, 3.3, -0.8);
      for (let k = 0; k < 17; k++) caja(concreto, 0.3, 0.2, 1.5, 3.4 - k * 0.29, 0.1 + k * 0.19, -6.1);
      const baranda = (p, q) => { tubo(blanco, 0.04, p.clone().setY(p.y + 1.05), q.clone().setY(q.y + 1.05)); tubo(blanco, 0.025, p.clone().setY(p.y + 0.55), q.clone().setY(q.y + 0.55)); const n = Math.max(2, Math.round(p.distanceTo(q) / 0.8)); for (let i = 0; i <= n; i++) { const a = p.clone().lerp(q, i / n); tubo(blanco, 0.025, a, a.clone().setY(a.y + 1.05)); } };
      for (const v of [-6.85, -5.35]) baranda(V(3.5, 0.1, v), V(-1.45, 3.35, v));
      baranda(V(-2.5, 3.4, -5.0), V(2.5, 3.4, -5.0));
      muro(P(-11.9, -5.3), P(-2.5, -5.3)); muro(P(2.5, -5.3), P(11.9, -5.3)); muro(P(-11.9, -5.3), P(-11.9, 5.3)); muro(P(11.9, -5.3), P(11.9, 5.3)); muro(P(-11.9, 5.3), P(11.9, 5.3));
    }
    // ---- edificio viejo, con balcón corrido y la armadura del techo oxidada ----
    { const { V, caja, tubo, muro, P } = obra(VIEJO), W = 18, D = 7.5;
      caja(concreto, W + 2, 2.6, D + 5, 0, -1.3, -1);
      caja(bloque, W, 6.3, D, 0, 3.15, 0);
      caja(concreto, W + 0.6, 0.3, D + 2.4, 0, 3.15, -1.1); caja(concreto, W + 0.6, 0.7, 0.25, 0, 3.0, -D / 2 - 2.2); caja(concreto, W + 0.4, 0.32, D + 0.4, 0, 6.35, 0);
      for (let u = -W / 2; u <= W / 2 + 0.1; u += W / 4) { caja(concreto, 0.35, 6.4, 0.35, u, 3.2, -D / 2); caja(concreto, 0.3, 0.4, 2.3, u, 6.3, -D / 2 - 1.0); }
      for (const piso of [0, 3.3]) for (const u of [-6.6, -2.3, 2.3, 6.6]) { caja(oscuro, 1.9, 1.5, 0.08, u, piso + 1.75, -D / 2 - 0.02); for (const du of [-0.95, -0.32, 0.32, 0.95]) caja(blanco, 0.06, 1.5, 0.12, u + du, piso + 1.75, -D / 2 - 0.05); for (const dy of [-0.75, 0.3, 0.75]) caja(blanco, 1.96, 0.06, 0.12, u, piso + 1.75 + dy, -D / 2 - 0.05); }
      const v0 = -D / 2 - 2.2;
      for (const h of [3.65, 3.9, 4.15, 4.4]) tubo(tubo_, 0.02, V(-W / 2 - 0.3, h, v0), V(W / 2 + 0.3, h, v0));
      for (let u = -W / 2 - 0.3; u <= W / 2 + 0.3; u += 1.15) tubo(tubo_, 0.028, V(u, 3.3, v0), V(u, 4.45, v0));
      // armadura oxidada y láminas que quedan
      const R = azar(31);
      for (let u = -W / 2; u <= W / 2 + 0.1; u += 1.8) { tubo(oxido, 0.05, V(u, 6.5, -D / 2 - 1.8), V(u, 8.0, 0)); tubo(oxido, 0.05, V(u, 8.0, 0), V(u, 6.5, D / 2 + 0.6)); }
      for (const [vv, h] of [[-D / 2 - 1.8, 6.55], [-2.4, 7.35], [0, 8.02], [2.4, 7.3]]) tubo(oxido, 0.04, V(-W / 2, h, vv), V(W / 2, h, vv));
      for (let u = -W / 2 + 0.5; u < W / 2 - 0.5; u += 1.0) for (const l of [-1, 1]) if (R() < 0.62) { const l2 = Math.hypot(D / 2 + 1.0, 1.5), me = caja(R() < 0.3 ? oxido : lata, 0.98, 0.04, l2, u, 7.3, l * (D / 4 + 0.35)); me.rotation.order = 'YXZ'; me.rotation.x = l * Math.atan2(1.5, D / 2 + 1.0); }
      muro(P(-W / 2, -D / 2), P(W / 2, -D / 2)); muro(P(-W / 2, D / 2), P(W / 2, D / 2)); muro(P(-W / 2, -D / 2), P(-W / 2, D / 2)); muro(P(W / 2, -D / 2), P(W / 2, D / 2));
    }
    // muro de la entrada con el letrero y la reja azul
    { const t = document.createElement('canvas'); t.width = 1024; t.height = 96; const g = t.getContext('2d'); g.fillStyle = '#dedbd0'; g.fillRect(0, 0, 1024, 96); g.fillStyle = '#a3261c'; g.font = 'bold 50px Arial'; g.textAlign = 'center'; g.fillText('INSTITUCIÓN ETNOEDUCATIVA DE TIERRA BOMBA', 512, 66, 990);
      const tx = new THREE.CanvasTexture(t); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
      const { caja, tubo, V } = obra({ x: -1031, z: -4734, a: 0.414 }), lado = m('#dedbd0', 0.9, 0), reja = m('#1f4f9c', 0.5, 0.5);
      caja(new THREE.MeshStandardMaterial({ map: tx, roughness: 0.85 }), 16, 1.5, 0.18, 0, 0.7, 0); caja(lado, 16.2, 0.12, 0.24, 0, 1.5, 0);
      for (let u = -8; u <= 8; u += 2.67) tubo(reja, 0.06, V(u, 0, 0), V(u, 3.0, 0));
      for (let u = -8; u <= 8; u += 0.22) tubo(reja, 0.012, V(u, 1.5, 0), V(u, 2.85, 0));
    }
  }

  // la pared turquesa que saluda al que llega en lancha
  bienvenida() {
    const x = -864, z = -4528, y = Math.max(alturaEn(x, z), 0.6), t = document.createElement('canvas'); t.width = 1024; t.height = 256; const g = t.getContext('2d');
    g.fillStyle = '#59c8c4'; g.fillRect(0, 0, 1024, 256); g.fillStyle = '#fbfaf4'; g.fillRect(40, 24, 944, 66); g.fillStyle = '#c22a1e'; g.font = 'bold 54px "Comic Sans MS", Arial'; g.textAlign = 'center'; g.fillText('Bienvenidos a Tierra Bomba', 512, 76, 920);
    g.fillStyle = '#1f7a46'; g.beginPath(); g.ellipse(512, 180, 34, 42, 0, 0, 7); g.fill(); for (let k = -2; k <= 2; k++) { g.save(); g.translate(512, 172); g.rotate(k * 0.42); g.fillRect(-8, -78, 16, 56); g.restore(); }
    const R = azar(44); for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '255,255,255' : '60,70,60'},${0.06 + R() * 0.14})`; g.fillRect(R() * 1024, 100 + R() * 156, 2 + R() * 6, 2 + R() * 5); }
    const tx = new THREE.CanvasTexture(t); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
    const liso = new THREE.MeshStandardMaterial({ color: '#59c8c4', roughness: 0.9 }), cara = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.85 });
    this.poner(new THREE.BoxGeometry(12, 3.2, 3.5), [cara, liso, liso, liso, liso, liso], x, y + 1.3, z, Math.PI / 2);
  }

  // dos arcos de tubo, torcidos y oxidados
  campo() {
    const { x, z, a, w } = CAMPO, m = new THREE.MeshStandardMaterial({ color: '#b9b4a8', roughness: 0.6, metalness: 0.5 });
    const c = Math.cos(a), s = Math.sin(a), P = (u, v) => [x + c * u + s * v, z - s * u + c * v];
    const tubo = (p, q) => { const d = q.clone().sub(p), g = new THREE.CylinderGeometry(0.06, 0.06, d.length(), 10), me = this.poner(g, m); me.position.copy(p).addScaledVector(d, 0.5); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); };
    for (const l of [-1, 1]) {
      const V = (v, y) => { const [px, pz] = P(l * w / 2, v); return new THREE.Vector3(px, alturaEn(px, pz) + y, pz); };
      tubo(V(-3.6, -0.1), V(-3.6, 2.4)); tubo(V(3.6, -0.1), V(3.6, 2.4)); tubo(V(-3.6, 2.4), V(3.6, 2.4));
    }
  }

  // arbustos agarrados a la pared del barranco
  matorral() {
    const R = azar(57), matas = [];
    for (let x = -1420; x < -500; x += 4.5) for (let z = -4720; z < -3920; z += 4.5) {
      const xx = x + (R() - 0.5) * 4, zz = z + (R() - 0.5) * 4, h = alturaEn(xx, zz), p = Math.hypot(alturaEn(xx + 3, zz) - alturaEn(xx - 3, zz), alturaEn(xx, zz + 3) - alturaEn(xx, zz - 3)) / 6;
      if (h < 2 || p < 0.45 || R() > 0.45) continue;
      const t = 0.8 + R() * 1.6; matas.push(copa(10, xx, h + t * 0.35, zz, t, t * 0.7, t * 0.9, 900 + matas.length));
    }
    if (matas.length) this.poner(mergeGeometries(matas), materialHojas());
  }

  muelle() {
    const { a, b } = MUELLE, dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), giro = Math.atan2(-dz, dx), W = (u, o) => [a[0] + dx * u / L - dz * o / L, a[1] + dz * u / L + dx * o / L];
    const m = (color, r = 0.8, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: r, metalness: metal });
    const tabla = [m('#7c3f2c'), m('#8a4a33'), m('#6f3827'), m('#85503a')], negro = m('#141515', 0.5), blanco = m('#e9e8e2', 0.5), acero = m('#9aa0a2', 0.35, 0.8), azul = m('#1d63b8', 0.6);
    const caja = (mat, lx, ly, lz, u, y, o) => { const [x, z] = W(u, o); return this.poner(new THREE.BoxGeometry(lx, ly, lz), mat, x, y, z, giro); };
    const tablas = tabla.map(() => []), R = azar(8);
    for (let u = 0; u < L; u += 0.32) { const g = new THREE.BoxGeometry(0.29, 0.07, 3.0); g.translate(u, 0.5 + R() * 0.008, 0); tablas[Math.floor(R() * 4)].push(g); }
    tablas.forEach((g, i) => this.poner(mergeGeometries(g), tabla[i], a[0], 0, a[1], giro));
    for (const o of [-1.55, 1.55]) { caja(negro, L, 0.5, 0.22, L / 2, 0.24, o); caja(acero, L, 0.05, 0.05, L / 2, 1.45, o); caja(acero, L, 0.04, 0.04, L / 2, 1.0, o); for (let u = 0.5; u < L; u += 2) caja(acero, 0.06, 0.95, 0.06, u, 1.0, o); }
    for (let u = 4; u <= L; u += 9) for (const o of [-1.75, 1.75]) { const [x, z] = W(u, o); this.poner(new THREE.CylinderGeometry(0.26, 0.3, 1.2, 14), negro, x, 0.5, z); this.poner(new THREE.CylinderGeometry(0.2, 0.3, 0.2, 14), blanco, x, 1.2, z); }
    for (const u of [L * 0.66, L * 0.66 + 3]) for (const o of [-1.4, 1.4]) caja(acero, 0.08, 2.2, 0.08, u, 1.65, o);
    caja(azul, 3.6, 0.08, 3.4, L * 0.66 + 1.5, 2.8, 0);
  }

  bodega() {
    const { x, z, a } = BODEGA, y = Math.max(alturaEn(x, z), 0.6), c = Math.cos(a), s = Math.sin(a);
    const P = (u, v) => [x + c * u + s * v, z - s * u + c * v];
    const pared = new THREE.MeshStandardMaterial({ color: '#dcdbd3', roughness: 0.85 }), techo = new THREE.MeshStandardMaterial({ color: '#e8eaea', roughness: 0.45, metalness: 0.3, side: THREE.DoubleSide }), oscuro = new THREE.MeshStandardMaterial({ color: '#232527', roughness: 0.8 }), losa = new THREE.MeshStandardMaterial({ color: '#8f8a7e', roughness: 0.95 });
    const tl = new THREE.TextureLoader().load('g/pbr/concrete_wall_007_c.webp'); tl.wrapS = tl.wrapT = THREE.RepeatWrapping; tl.colorSpace = THREE.SRGBColorSpace; tl.repeat.set(3, 1); pared.map = tl;
    const caja = (m, w, h, d, u, yy, v) => { const [px, pz] = P(u, v); this.poner(new THREE.BoxGeometry(w, h, d), m, px, y + yy, pz, a); };
    const W = 22, D = 15, H = 5.6;       // el frente mira al mar (v negativa)
    caja(losa, W + 1, 1.6, D + 3, 0, -0.75, -1);
    caja(pared, W, H, 0.3, 0, H / 2, D / 2); caja(pared, 0.3, H, D, -W / 2, H / 2, 0); caja(pared, 0.3, H, D, W / 2, H / 2, 0);
    for (const u of [-W / 2, -5.5, 5.5, W / 2]) caja(pared, 0.45, H, 0.45, u, H / 2, -D / 2);
    caja(pared, W, 1.5, 0.3, 0, H - 0.75, -D / 2); caja(oscuro, W - 0.8, 0.14, 0.14, 0, H - 1.55, -D / 2);
    for (const u of [-8.4, -5.2, 7.4, 9.4]) caja(oscuro, 1.3, 1.1, 0.34, u, 2.6, D / 2);
    // cubierta curva de lámina blanca
    { const R = 15, ang = Math.asin((W / 2 + 0.6) / R), g = new THREE.CylinderGeometry(R, R, D + 1.2, 40, 1, true, Math.PI - ang, ang * 2); g.rotateX(-Math.PI / 2); this.poner(g, techo, x, y + H - R * Math.cos(ang), z, a); }
    { const R = 15, ang = Math.asin((W / 2 + 0.6) / R); for (const v of [-D / 2, D / 2]) { const sh = new THREE.Shape(); sh.moveTo(-W / 2, 0); sh.lineTo(W / 2, 0); for (let k = 0; k <= 16; k++) { const t = ang - 2 * ang * k / 16; sh.lineTo(Math.sin(t) * R * 0.97, R * (Math.cos(t) - Math.cos(ang))); } const [px, pz] = P(0, v); this.poner(new THREE.ShapeGeometry(sh), new THREE.MeshStandardMaterial({ color: '#dcdbd3', side: THREE.DoubleSide, roughness: 0.85 }), px, y + H, pz, a); } }
    const acero = new THREE.MeshStandardMaterial({ color: '#aeb2b2', roughness: 0.4, metalness: 0.7 });
    for (const v of [-D / 2 - 0.3, D / 2 + 0.3]) { caja(acero, W + 1.4, 0.12, 0.12, 0, H + 1.0, v); for (let u = -W / 2 - 0.6; u <= W / 2 + 0.6; u += 1.9) caja(acero, 0.09, 1.0, 0.09, u, H + 0.5, v); }
    for (const [c2, h, dy] of [['#f5cf14', 0.5, 0.25], ['#123a8c', 0.25, -0.125], ['#c8102e', 0.25, -0.375]]) caja(new THREE.MeshStandardMaterial({ color: c2, roughness: 0.8, side: THREE.DoubleSide }), 11, h, 0.06, 0, 3.6 + dy, -D / 2 - 0.3);
    const muro = (p, q) => { const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2.5); for (let i = 0; i < n; i++) this.muros.push([p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n, p[0] + (q[0] - p[0]) * (i + 1) / n, p[1] + (q[1] - p[1]) * (i + 1) / n]); };
    muro(P(-W / 2, D / 2), P(W / 2, D / 2)); muro(P(-W / 2, -D / 2), P(-W / 2, D / 2)); muro(P(W / 2, -D / 2), P(W / 2, D / 2));
  }
}
