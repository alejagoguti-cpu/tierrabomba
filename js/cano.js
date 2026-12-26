// Caño del Oro: la iglesia amarilla con su plaza, la fachada gótica en ruinas y la casona sin techo.
// Posiciones calcadas sobre la foto aérea; formas tomadas de fotos de dron (solo como referencia).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { alturaEn } from './geo.js';
import { PBR_GLSL, unifPBR } from './pbr.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { copa, crearArbol, materialHojas } from './arbol.js';

const azar = (s) => () => { const v = Math.sin((s += 1) * 127.1) * 43758.5453; return v - Math.floor(v); };

const IG = { x: 2347, z: -552, fx: -0.77, fz: 0.64 }, GOT = { x: 2503, z: -527, fx: 1, fz: 0.1 }, CASONA = { x: 2400, z: -485, a: -0.45 };
export const ocupaCano = (x, z) => Math.hypot(x - IG.x, z - IG.z) < 13 || Math.hypot(x - (IG.x + IG.fx * 17), z - (IG.z + IG.fz * 17)) < 13 || Math.hypot(x - (IG.x + IG.fx * 29), z - (IG.z + IG.fz * 29)) < 7 || Math.hypot(x - GOT.x, z - GOT.z) < 11 || Math.hypot(x - CASONA.x, z - CASONA.z) < 13;

// material fotografiado teñido, proyectado en metros
function mat(color, capa, escala, fuerza = 0.6, extra = '') {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.92, side: THREE.DoubleSide });
  m.customProgramCacheKey = () => 'cano-' + capa + '-' + escala + extra.length;
  m.onBeforeCompile = (sh) => {
    unifPBR(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vU; varying vec3 vWc;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec3 w = (modelMatrix * vec4(transformed, 1.0)).xyz, n = abs(normalize(mat3(modelMatrix) * objectNormal)); vU = n.y > 0.7 ? w.xz : vec2(n.x > n.z ? w.z : w.x, w.y); vWc = w; }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vU; varying vec3 vWc;\n${PBR_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n { float l = lumOf(pC(${capa}, vU * ${escala.toFixed(3)})) / uLumA[${capa}]; diffuseColor.rgb *= mix(1.0, clamp(l, 0.35, 1.7), ${fuerza.toFixed(2)}); ${extra} }`);
  };
  return m;
}
const MANCHA = 'float n = 1.0 - smoothstep(0.35, 1.05, lumOf(pC(12, vU * vec2(0.13, 0.08))) / uLumA[12]); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.28, 0.28, 0.24), n * 0.8);';

export class Cano {
  constructor(escena) {
    this.grupo = new THREE.Group(); escena.add(this.grupo); this.muros = [];
    this.pisoIg = Math.max(0.3, ...[0, 9, 18, 27, 33].flatMap(v => [-9, 0, 9].map(u => alturaEn(IG.x + IG.fx * v - IG.fz * u, IG.z + IG.fz * v + IG.fx * u)))) + 0.3;
    this.iglesia(); this.gotica(); this.casona(); this.arcada(); this.islotes();
  }
  suelo(x, z) {
    if (Math.hypot(x - IG.x, z - IG.z) < 9.6) return this.pisoIg;
    const u = (x - IG.x) * -IG.fz + (z - IG.z) * IG.fx, v = (x - IG.x) * IG.fx + (z - IG.z) * IG.fz;
    if (v > -9 && v < 34 && Math.abs(u) < (v < 15 ? 11.6 : Math.max(2.5, 11.6 - (v - 15) * 0.31))) return this.pisoIg - 0.1;
    return null;
  }
  poner(geo, m, x, y, z, giro = 0) { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.y = giro; me.castShadow = me.receiveShadow = true; this.grupo.add(me); return me; }
  muro(a, b) { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.5) || 1; for (let i = 0; i < n; i++) this.muros.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, a[0] + (b[0] - a[0]) * (i + 1) / n, a[1] + (b[1] - a[1]) * (i + 1) / n]); }

  iglesia() {
    const y0 = this.pisoIg, f = Math.atan2(IG.fx, IG.fz), P = (u, v) => [IG.x + Math.cos(f) * u + Math.sin(f) * v, IG.z - Math.sin(f) * u + Math.cos(f) * v];
    const amarillo = mat('#ffae00', 13, 0.3, 0.18), blanco = mat('#ecebe4', 13, 0.3, 0.3), teja = mat('#4d3c31', 16, 0.55, 0.7, `float ang = atan(vWc.z - (${IG.z.toFixed(1)}), vWc.x - (${IG.x.toFixed(1)})); diffuseColor.rgb *= 0.78 + 0.44 * smoothstep(-0.4, 0.4, sin(ang * 230.0)) * (1.0 - smoothstep(60.0, 200.0, length(vViewPosition))) + 0.1;`), zocalo = mat('#8a5438', 24, 0.7, 1), madera = mat('#6b3418', 22, 0.6, 0.8), piedra = mat('#b9b4a6', 21, 0.5, 0.7);
    const caja = (m, w, h, d, u, y, v, giro = 0) => { const [x, z] = P(u, v); return this.poner(new THREE.BoxGeometry(w, h, d), m, x, y, z, f + giro); };
    // planta octogonal: el lado del frente lleva la puerta
    const R = 9.6, V = [...Array(8)].map((_, i) => { const a = -Math.PI / 8 + i * Math.PI / 4; return [Math.sin(a) * R, Math.cos(a) * R]; });
    for (let i = 0; i < 8; i++) {
      const a = V[i], b = V[(i + 1) % 8], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], giro = Math.atan2(m[0], m[1]), tu = (b[0] - a[0]) / L, tv = (b[1] - a[1]) / L;
      const en = (k, y, sale = 0) => [m[0] + tu * k + Math.sin(giro) * sale, y, m[1] + tv * k + Math.cos(giro) * sale];
      const tramo = (k0, k1, h0, h1, mt = amarillo, sale = 0, d = 0.3) => { const c = en((k0 + k1) / 2, 0, sale); caja(mt, k1 - k0, h1 - h0, d, c[0], y0 + (h0 + h1) / 2, c[2], giro); };
      const puerta = i === 0;
      if (puerta) { tramo(-L / 2, -1.1, 0, 4.4); tramo(1.1, L / 2, 0, 4.4); tramo(-1.1, 1.1, 2.9, 4.4); this.muro(P(a[0], a[1]), P(...[en(-1.1, 0)[0], en(-1.1, 0)[2]])); this.muro(P(en(1.1, 0)[0], en(1.1, 0)[2]), P(b[0], b[1])); }
      else { tramo(-L / 2, L / 2, 0, 4.4); this.muro(P(a[0], a[1]), P(b[0], b[1])); }
      tramo(-L / 2, puerta ? -1.2 : L / 2, 0, 1.15, zocalo, 0.04); if (puerta) tramo(1.2, L / 2, 0, 1.15, zocalo, 0.04);
      for (const k of [-L / 2 + 0.16, L / 2 - 0.16]) tramo(k - 0.16, k + 0.16, 0, 4.75, blanco, 0.09);
      tramo(-L / 2, L / 2, 4.4, 4.62, blanco, 0.06);
      // ventanas en arco con calado blanco, por fuera y por dentro
      if (!puerta) for (const k of [-L / 4, L / 4]) for (const sale of [0.17, -0.17]) {
        const forma = new THREE.Shape(); forma.moveTo(-0.45, 0); forma.lineTo(-0.45, 1.15); forma.absarc(0, 1.15, 0.45, Math.PI, 0, true); forma.lineTo(0.45, 0);
        const c = en(k, 0, sale), [x, z] = P(c[0], c[2]); this.poner(new THREE.ShapeGeometry(forma, 16), new THREE.MeshStandardMaterial({ map: calado(), roughness: 0.8, side: THREE.DoubleSide }), x, y0 + 1.45, z, f + giro);
      }
    }
    // portada: cuatro pilastras, dos ventanales, remate curvo y espadaña con cruz
    const vf = R * Math.cos(Math.PI / 8) + 0.22;
    for (const u of [-3.6, -1.45, 1.45, 3.6]) { caja(blanco, 0.34, Math.abs(u) > 2 ? 6.0 : 6.3, 0.24, u, y0 + (Math.abs(u) > 2 ? 3.0 : 3.15), vf); if (Math.abs(u) > 2) { const [x, z] = P(u, vf); this.poner(new THREE.SphereGeometry(0.2, 16, 12), amarillo, x, y0 + 6.25, z); } }
    { const s = new THREE.Shape(); s.moveTo(-3.55, 4.6); s.lineTo(-3.55, 5.7); s.quadraticCurveTo(-2.3, 5.75, -2.1, 6.5); s.quadraticCurveTo(0, 7.5, 2.1, 6.5); s.quadraticCurveTo(2.3, 5.75, 3.55, 5.7); s.lineTo(3.55, 4.6); const [x, z] = P(0, vf - 0.2); this.poner(new THREE.ExtrudeGeometry(s, { depth: 0.28, bevelEnabled: false, curveSegments: 20 }), amarillo, x, y0, z, f); }
    for (const u of [-2.5, 2.5]) { caja(madera, 1.05, 2.6, 0.12, u, y0 + 2.5, vf - 0.02); for (const dy of [-0.65, 0, 0.65]) caja(blanco, 1.05, 0.06, 0.16, u, y0 + 2.5 + dy, vf); }
    caja(madera, 1.1, 2.9, 0.09, -0.55, y0 + 1.45, vf - 0.3); caja(madera, 1.05, 2.9, 0.09, 1.55, y0 + 1.45, vf - 0.85, 1.35);   // una hoja cerrada y la otra abierta, para entrar
    this.muro(P(-1.1, vf - 0.3), P(0, vf - 0.3));
    // limatesas de la cubierta
    for (let i = 0; i < 8; i++) { const [ax, az] = P(V[i][0] * 1.09, V[i][1] * 1.09), a = new THREE.Vector3(ax, y0 + 4.66, az), b = new THREE.Vector3(IG.x, y0 + 7.46, IG.z), d = b.clone().sub(a), g = new THREE.CylinderGeometry(0.1, 0.1, d.length(), 6); const me = this.poner(g, mat('#6b5a4c', 16, 1, 0.5), (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); }
    caja(blanco, 2.6, 0.3, 0.7, 0, y0 + 6.95, vf - 0.1); for (const u of [-1.05, 0, 1.05]) caja(blanco, 0.5, 1.3, 0.55, u, y0 + 7.75, vf - 0.1); caja(blanco, 2.8, 0.3, 0.75, 0, y0 + 8.5, vf - 0.1);
    { const s = new THREE.Shape(); s.moveTo(-1.5, 0); s.lineTo(1.5, 0); s.lineTo(0, 0.55); const [x, z] = P(0, vf - 0.4); this.poner(new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: false }), blanco, x, y0 + 8.65, z, f); }
    caja(blanco, 0.14, 1.3, 0.14, 0, y0 + 9.75, vf - 0.1); caja(blanco, 0.8, 0.14, 0.14, 0, y0 + 10.0, vf - 0.1);
    for (const u of [-0.52, 0.52]) { const [x, z] = P(u, vf - 0.1); this.poner(new THREE.SphereGeometry(0.22, 14, 10).scale(1, 1.3, 1), mat('#6e5a2c', 17, 0.8), x, y0 + 7.65, z); }
    // cubierta a ocho aguas, gris oscura
    { const P8 = [], c = [IG.x, y0 + 7.4, IG.z]; for (let i = 0; i < 8; i++) { const a = V[i], b = V[(i + 1) % 8], [ax, az] = P(a[0] * 1.09, a[1] * 1.09), [bx, bz] = P(b[0] * 1.09, b[1] * 1.09); P8.push(ax, y0 + 4.6, az, bx, y0 + 4.6, bz, ...c); this.muros; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P8, 3)); g.computeVertexNormals(); this.poner(g, teja, 0, 0, 0); }
    // piso, plaza de baldosa, jardineras y cruz de madera
    { const g = new THREE.CircleGeometry(R, 8, -Math.PI / 8 + Math.PI / 2).rotateX(-Math.PI / 2); this.poner(g, mat('#b9b2a2', 21, 0.45, 0.8), IG.x, y0 + 0.02, IG.z, f + Math.PI); }
    this.plaza(y0, f, P, caja, blanco, madera);
    // bancas y altar
    new GLTFLoader().loadAsync('g/int/painted_wooden_bench/m.gltf').then(g => { for (let v = -3.5; v < 6; v += 1.3) for (const u of [-3.1, -1.9, 1.9, 3.1]) { const c = g.scene.clone(), [x, z] = P(u, v); c.position.set(x, y0, z); c.rotation.y = f + Math.PI; c.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); this.grupo.add(c); } });
    caja(blanco, 3.2, 1.0, 1.0, 0, y0 + 0.5, -6.6); caja(madera, 0.16, 2.6, 0.12, 0, y0 + 3.0, -8.6); caja(madera, 1.3, 0.16, 0.12, 0, y0 + 3.6, -8.6); this.muro(P(-1.6, -6.6), P(1.6, -6.6));
  }

  // plaza de baldosa que se angosta hacia la cruz, con jardineras de piedra, matas, árboles y faroles
  plaza(y0, f, P, caja, blanco, madera) {
    const forma = (pts, hondo) => { const s = new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, -v))); return new THREE.ExtrudeGeometry(s, { depth: hondo, bevelEnabled: false }).rotateX(-Math.PI / 2); };
    const contorno = [[-6, -9], [6, -9], [11.6, -2], [11.6, 15], [6.4, 31], [2.5, 34], [-2.5, 34], [-6.4, 31], [-11.6, 15], [-11.6, -2]];
    const baldosa = texBaldosa(); baldosa.repeat.set(0.25, 0.25);
    const lados = mat('#9a9284', 21, 0.5, 0.8), remate = mat('#c9c0ac', 21, 0.9, 0.7, MANCHA), piedra = mat('#a39a86', 24, 0.55, 0.9, MANCHA), tierra = mat('#4f3d28', 20, 0.8, 1), pasto = mat('#55702a', 20, 1.2, 0.9);
    const piso = [new THREE.MeshStandardMaterial({ map: baldosa, roughness: 0.88 }), lados];
    this.poner(forma(contorno, 0.22), piso, IG.x, y0 - 0.32, IG.z, f);
    const grada = mat('#a4968a', 21, 0.6, 0.9, MANCHA);
    this.poner(forma(contorno.map(([u, v]) => [u * 1.05, 8 + (v - 8) * 1.03]), 1.2), grada, IG.x, y0 - 1.44, IG.z, f);
    const R = azar(41), matas = [], arboles = [];
    // jardinera: muro bajo siguiendo el contorno, tierra adentro y matas
    const jardinera = (pts, n, tam, suelo = tierra) => {
      const cu = pts.reduce((a, p) => a + p[0], 0) / pts.length, cv = pts.reduce((a, p) => a + p[1], 0) / pts.length;
      this.poner(forma(pts, 0.34), suelo, IG.x, y0 - 0.1, IG.z, f);
      pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length], du = b[0] - a[0], dv = b[1] - a[1], L = Math.hypot(du, dv); caja(piedra, L + 0.2, 0.55, 0.26, (a[0] + b[0]) / 2, y0 + 0.1, (a[1] + b[1]) / 2, -Math.atan2(dv, du)); caja(remate, L + 0.26, 0.08, 0.34, (a[0] + b[0]) / 2, y0 + 0.41, (a[1] + b[1]) / 2, -Math.atan2(dv, du)); this.muro(P(...a), P(...b)); });
      for (let i = 0; i < n; i++) { const p = pts[Math.floor(R() * pts.length)], k = R() * 0.75, [x, z] = P(cu + (p[0] - cu) * k, cv + (p[1] - cv) * k), r = tam * (0.5 + R() * 0.7); matas.push(copa(14, x, y0 + 0.25 + r * 0.55, z, r, r * 0.8, r * 0.95, 100 + matas.length)); }
    };
    for (const l of [-1, 1]) {
      jardinera([[l * 3.9, 11], [l * 10.9, 7.2], [l * 10.9, 9.6], [l * 4.4, 13]], 22, 0.22, pasto);
      jardinera([[l * 9.2, 13.6], [l * 11, 12.4], [l * 11, 15.2], [l * 9.6, 15.8]], 9, 0.26, pasto);
      jardinera([[l * 9.6, 16.5], [l * 8, 21.8], [l * 6.2, 20.6], [l * 7.4, 16.8]], 5, 0.5);
      jardinera([[l * 7.4, 23.5], [l * 5.4, 30.2], [l * 2.8, 28], [l * 3.6, 23.8]], 9, 0.6);
      arboles.push([l * 6.2, 27.5, 4.2]);
      caja(madera, 0.14, 4.2, 0.14, l * 8.2, y0 + 2, 15.4); const [x, z] = P(l * 8.2, 15.4); this.poner(new THREE.SphereGeometry(0.24, 12, 10), blanco, x, y0 + 4.25, z);
    }
    jardinera([[-1.8, 29.6], [1.8, 29.6], [1.8, 33], [-1.8, 33]], 4, 0.35);
    caja(madera, 0.24, 3.6, 0.24, 0, y0 + 1.9, 31.4); caja(madera, 1.8, 0.24, 0.24, 0, y0 + 2.95, 31.4);
    // dos gradas frente a la puerta
    caja(piedra, 6.4, 0.16, 1.6, 0, y0 - 0.06, 9.4); caja(piedra, 5.4, 0.16, 0.9, 0, y0 + 0.02, 9.05);
    // árboles de la plaza
    const tronco = mat('#6a5844', 22, 1.2, 0.9);
    for (const [u, v, alto] of arboles) { const a = crearArbol(Math.abs(Math.round(u)) + (u > 0 ? 1 : 2)), e = alto / a.alto * 1.15, [x, z] = P(u, v);
      for (const [g, m] of [[a.madera, tronco], [a.hojas, materialHojas()]]) this.poner(g, m, x, y0 + 0.1, z, u).scale.setScalar(e); }
    this.poner(mergeGeometries(matas), materialHojas(), 0, 0, 0);
  }

  // corredor de tejado amarillo y horcones rojos frente a la iglesia
  arcada() {
    const a = [2313.6, -551.8], b = [2327.4, -564.6], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, nx = -dz, nz = dx;
    const y = Math.max(alturaEn(...a), alturaEn(...b), 0.3), giro = Math.atan2(-dz, dx), W = (u, o) => [a[0] + dx * u + nx * o, a[1] + dz * u + nz * o];
    const lata = mat('#e8c410', 16, 0.8, 0.6, 'diffuseColor.rgb *= 0.85 + 0.3 * step(0.0, sin((vWc.x * 0.68 - vWc.z * 0.73) * 28.0));'), rojo = mat('#a3241c', 13, 0.6, 0.4);
    const [cx, cz] = W(L / 2, 1.1); const t = this.poner(new THREE.BoxGeometry(L + 0.6, 0.08, 2.8), lata, cx, y + 3.0, cz, giro); t.rotation.x = 0.13;
    for (let u = 0.2; u <= L; u += 2.7) { const [x, z] = W(u, 2.25); this.poner(new THREE.CylinderGeometry(0.07, 0.07, 2.9, 8), rojo, x, y + 1.4, z); }
  }

  // islotes de mangle de la bahía
  islotes() {
    const R = azar(91), matas = [];
    for (const [x, z, r, n] of [[2642, -663, 15, 34], [2668, -668, 7, 10], [2712, -762, 10, 18], [2690, -600, 5, 7]]) for (let i = 0; i < n; i++) {
      const a = R() * 6.283, k = Math.sqrt(R()) * r, t = 1.6 + R() * 2.2; matas.push(copa(26, x + Math.cos(a) * k, t * 0.55, z + Math.sin(a) * k * 0.7, t, t * 0.8, t * 0.75, 500 + matas.length));
    }
    this.poner(mergeGeometries(matas), materialHojas(), 0, 0, 0);
  }

  // fachada gótica que quedó en pie
  gotica() {
    const y0 = Math.max(alturaEn(GOT.x, GOT.z), 0.3), f = Math.atan2(GOT.fx, GOT.fz), P = (u, v = 0) => [GOT.x + Math.cos(f) * u + Math.sin(f) * v, GOT.z - Math.sin(f) * u + Math.cos(f) * v];
    const cal = mat('#c4b797', 13, 0.28, 0.85, MANCHA), oscuro = mat('#8d826b', 11, 0.6, 0.9, MANCHA);
    const ojiva = (u, y, w, h) => { const p = new THREE.Path(), r = h - w * 1.15; p.moveTo(u - w, y); p.lineTo(u - w, y + r); p.quadraticCurveTo(u - w, y + r + w * 0.75, u, y + h); p.quadraticCurveTo(u + w, y + r + w * 0.75, u + w, y + r); p.lineTo(u + w, y); p.lineTo(u - w, y); return p; };
    const s = new THREE.Shape(); s.moveTo(-6.6, 0); s.lineTo(6.6, 0); s.lineTo(6.6, 10.2); s.lineTo(6.0, 10.6); s.lineTo(2.6, 13.6); s.lineTo(2.6, 16.6); s.lineTo(-2.6, 16.6); s.lineTo(-2.6, 13.6); s.lineTo(-6.0, 10.6); s.lineTo(-6.6, 10.2); s.lineTo(-6.6, 0);
    const huecos = [ojiva(0, 0.1, 1.45, 7.0), ojiva(-4.4, 2.3, 0.62, 3.6), ojiva(4.4, 2.3, 0.62, 3.6), ojiva(-4.4, 8.2, 0.6, 2.6), ojiva(4.4, 8.2, 0.6, 2.6), ojiva(-0.62, 12.4, 0.55, 2.9), ojiva(0.62, 12.4, 0.55, 2.9)];
    const roseton = new THREE.Path(); roseton.absarc(0, 9.4, 1.3, 0, Math.PI * 2, true); s.holes.push(...huecos, roseton);
    const [x, z] = P(0, -0.35); this.poner(new THREE.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, curveSegments: 16 }), cal, x, y0, z, f);
    const caja = (m, w, h, d, u, y, v) => { const [a, b] = P(u, v); this.poner(new THREE.BoxGeometry(w, h, d), m, a, y0 + y, b, f); };
    for (const u of [-6.35, -2.35, 2.35, 6.35]) { caja(cal, 0.75, Math.abs(u) > 4 ? 10.4 : 16.6, 0.4, u, Math.abs(u) > 4 ? 5.2 : 8.3, 0.52); }
    for (const y of [7.4, 11.6]) caja(oscuro, y > 8 ? 5.6 : 13.4, 0.22, 0.95, 0, y, 0.1); caja(oscuro, 5.8, 0.45, 1.2, 0, 16.75, 0);
    { const [a, b] = P(0, 0.05); for (const r of [1.32, 0.95, 0.35]) this.poner(new THREE.TorusGeometry(r, 0.09, 8, 36), cal, a, y0 + 9.4, b, f); for (let k = 0; k < 8; k++) { const g = new THREE.BoxGeometry(0.09, 2.5, 0.12); g.rotateZ(k * Math.PI / 8); this.poner(g, cal, a, y0 + 9.4, b, f); } }
    for (const [u0, u1] of [[-6.6, -1.55], [1.55, 6.6]]) this.muro(P(u0), P(u1));
    // enredadera que trepa y una mata en lo alto
    const hoja = new THREE.PlaneGeometry(0.22, 0.16), verde = new THREE.MeshStandardMaterial({ color: '#3f6b22', roughness: 0.8, side: THREE.DoubleSide }), im = new THREE.InstancedMesh(hoja, verde, 2600), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), az = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
    const matas = [[3.4, 7.5, 2.6, 0.45, 0.45], [5.6, 6.6, 0.6, 1.6, 0.45], [-6.2, 0.6, 0.9, 1.0, 0.6], [0.3, 17.4, 0.9, 0.8, 0.3], [2.0, 0.4, 0.8, 0.6, 0.6], [-2.3, 0.3, 0.7, 0.5, 0.6]];
    for (let i = 0; i < im.count; i++) { const [u, y, rx, ry, v] = matas[i % matas.length], a = az(i, 1) * 6.283, r = Math.sqrt(az(i, 2)), [a1, b1] = P(u + Math.cos(a) * r * rx, v + az(i, 3) * 0.18); q.setFromEuler(e.set(az(i, 4) * 6, az(i, 5) * 6, az(i, 6) * 6)); M.compose(new THREE.Vector3(a1, y0 + y + Math.sin(a) * r * ry, b1), q, new THREE.Vector3().setScalar(0.7 + az(i, 7))); im.setMatrixAt(i, M); }
    im.computeBoundingSphere(); im.castShadow = true; this.grupo.add(im);
  }

  // casona de dos pisos sin techo
  casona() {
    const y0 = Math.max(alturaEn(CASONA.x, CASONA.z), 0.3), f = CASONA.a, P = (u, v) => [CASONA.x + Math.cos(f) * u + Math.sin(f) * v, CASONA.z - Math.sin(f) * u + Math.cos(f) * v];
    const cal = mat('#cfc9ba', 13, 0.28, 0.8, MANCHA + ' float az = smoothstep(1.05, 1.25, lumOf(pC(14, vU * 0.09)) / uLumA[14]); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.24, 0.42), az * 0.15);');
    const pared = (a, b, alto, vanos) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(L, 0); s.lineTo(L, alto); for (let u = L; u > 0; u -= 1.1) s.lineTo(u - 0.55, alto - 0.05 - 0.28 * Math.abs(Math.sin(u * 7.3))); s.lineTo(0, alto);
      if (vanos) for (let u = 1.1; u < L - 2; u += 3.2) for (const [y, h] of [[0.9, 1.6], [4.3, 1.6]]) if (y + h < alto) { const p = new THREE.Path(); p.moveTo(u, y); p.lineTo(u + 1.3, y); p.lineTo(u + 1.3, y + h); p.lineTo(u, y + h); p.lineTo(u, y); s.holes.push(p); }
      const A = P(...a), B = P(...b); this.poner(new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false }), cal, A[0], y0, A[1], Math.atan2(-(B[1] - A[1]), B[0] - A[0])); this.muro(A, B);
    };
    pared([-8, 5], [8, 5], 7.2, true); pared([8, 5], [8, -3], 7.2, true); pared([8, -3], [-8, -3], 6.8, true); pared([-8, -3], [-8, 5], 7.0, true); pared([-2.7, -3], [-2.7, 5], 6.6, false); pared([2.7, -3], [2.7, 5], 6.6, false);
    pared([-2.7, -3], [-2.7, -13], 7.6, true); pared([2.7, -13], [2.7, -3], 7.6, true); pared([-2.7, -13], [2.7, -13], 8.0, false);
  }
  actualizar(cam) { this.grupo.visible = Math.hypot(cam.position.x - 2400, cam.position.z + 520) < 1600; }
}
// baldosa salmón, cuadrada y gastada, con junta delgada (4 x 4 m)
function texBaldosa() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), R = azar(7);
  g.fillStyle = '#c3b4a4'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) { g.fillStyle = `hsl(${7 + R() * 9},${31 + R() * 10}%,${52 + R() * 9}%)`; g.fillRect(i * 512 / 7 + 1.5, j * 512 / 7 + 1.5, 512 / 7 - 3, 512 / 7 - 3); }
  for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '60,45,30' : '225,205,170'},${0.05 + R() * 0.16})`; g.fillRect(R() * 512, R() * 512, 1 + R() * 5, 1 + R() * 4); }
  for (let i = 0; i < 60; i++) { const x = R() * 512, y = R() * 512, r = 14 + R() * 55, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(150,115,75,0.28)'); q.addColorStop(1, 'rgba(150,115,75,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
let _c;
function calado() {
  if (_c) return _c;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#2a2016'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#e8e6dc'; g.lineWidth = 7; for (let i = -128; i < 256; i += 26) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.moveTo(i + 128, 0); g.lineTo(i, 128); g.stroke(); }
  _c = new THREE.CanvasTexture(c); _c.colorSpace = THREE.SRGBColorSpace; _c.wrapS = _c.wrapT = THREE.RepeatWrapping; _c.repeat.set(1.2, 0.9); return _c;
}
