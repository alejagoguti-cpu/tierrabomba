// Lanchas y botes en la orilla de los pueblos, fondeados o varados en la arena, y muelles de madera.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { alturaEn } from './geo.js';

const azar = (s, k) => { const x = Math.sin(s * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const tinta = (g, c) => { const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };

// casco de lancha: proa afilada y levantada, popa plana, forro por fuera y por dentro
function casco(L, B, H, fuera, franja, dentro) {
  const NU = 44, NV = 20, partes = [];
  const manga = (u) => B / 2 * (u < 0.55 ? 0.86 + 0.14 * Math.sin(u / 0.55 * Math.PI / 2) : Math.cos((u - 0.55) / 0.45 * Math.PI / 2) ** 0.62);
  const borda = (u) => H * (1 + 0.55 * Math.max(0, u - 0.6) ** 1.6 * 3);
  const quilla = (u) => H * 0.9 * Math.max(0, u - 0.72) ** 2 / 0.0784;
  const punto = (u, v, grosor) => { const t = v * 2 - 1, a = Math.abs(t), w = Math.max(0, manga(u) - grosor), y0 = quilla(u) + grosor; return [(u - 0.5) * L, y0 + (borda(u) - y0) * Math.pow(a, 2.6), Math.sign(t) * w * Math.pow(a, 0.55)]; };
  for (const [grosor, color] of [[0, null], [0.045, dentro]]) {
    const P = [], C = [], cf = new THREE.Color();
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
      const u0 = i / NU, u1 = (i + 1) / NU, v0 = j / NV, v1 = (j + 1) / NV, q = [punto(u0, v0, grosor), punto(u1, v0, grosor), punto(u1, v1, grosor), punto(u0, v1, grosor)];
      const alto = Math.abs((v0 + v1) - 1); cf.set(color || (alto > 0.86 ? franja : alto > 0.78 ? '#e8e6de' : fuera));
      for (const k of grosor ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) { P.push(...q[k]); C.push(cf.r, cf.g, cf.b); }
    }
    // espejo de popa
    for (let j = 0; j < NV; j++) { const a = punto(0, j / NV, grosor), b = punto(0, (j + 1) / NV, grosor), c = [a[0], borda(0), 0]; cf.set(color || fuera); for (const q of grosor ? [a, b, c] : [a, c, b]) { P.push(...q); C.push(cf.r, cf.g, cf.b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); partes.push(g);
  }
  for (const l of [0, 1]) partes.push(tinta(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...Array(23)].map((_, i) => new THREE.Vector3(...punto(i / 22, l, 0)))), 60, 0.045, 8), franja));
  for (const u of [0.16, 0.36, 0.56, 0.74]) partes.push(tinta(new THREE.BoxGeometry(0.28, 0.05, manga(u) * 1.85).translate((u - 0.5) * L, borda(u) * 0.66, 0), '#8a6a45'));
  return partes;
}
function modelo(i) {
  const colores = [['#e9e7e0', '#1c4fa0'], ['#9c1c18', '#e9e7e0'], ['#2a8fb0', '#e9e7e0'], ['#e9e7e0', '#b8271e'], ['#1d3f7a', '#e0b32a'], ['#2f6b46', '#e9e7e0']][i], L = 5.2 + azar(i, 1) * 2.6, B = 1.7 + azar(i, 2) * 0.5, H = 0.62;
  const P = casco(L, B, H, colores[0], colores[1], i % 2 ? '#8fb6c4' : '#d8d5cc');
  if (i !== 5) {      // motor fuera de borda
    P.push(tinta(new THREE.CapsuleGeometry(0.17, 0.24, 6, 16).rotateZ(Math.PI / 2).translate(-L / 2 - 0.2, H + 0.16, 0), '#17181a'), tinta(new THREE.CylinderGeometry(0.055, 0.045, 0.85, 10).translate(-L / 2 - 0.22, H - 0.32, 0), '#2b2d30'), tinta(new THREE.CylinderGeometry(0.025, 0.025, 0.6, 8).rotateZ(Math.PI / 2.4).translate(-L / 2 + 0.1, H + 0.14, 0.04), '#17181a'));
  }
  if (i % 3 === 0) {  // toldo
    for (const x of [-L * 0.22, L * 0.12]) for (const z of [-B * 0.4, B * 0.4]) P.push(tinta(new THREE.CylinderGeometry(0.022, 0.022, 1.25, 8).translate(x, H + 0.6, z), '#c9ccd0'));
    P.push(tinta(new THREE.CylinderGeometry(B * 0.9, B * 0.9, L * 0.42, 24, 1, true, -0.55, 1.1).rotateZ(Math.PI / 2).translate(-L * 0.05, H + 1.22 - B * 0.9 * 0.85, 0), i ? '#1d4f9c' : '#e6e4dc'));
  }
  return mergeGeometries(P.map(g => g.index ? g.toNonIndexed() : g));
}

export class Lanchas {
  constructor(escena, casas, muelles, veto) {
    this.grupo = new THREE.Group(); escena.add(this.grupo);
    const agua = [], arena = [], tabla = [], vistas = new Set();
    for (const c of casas.lista) {
      for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
        const gx = Math.floor(c.bb[0] / 11) + i, gz = Math.floor(c.bb[2] / 11) + j, k = gx + ',' + gz; if (vistas.has(k)) continue; vistas.add(k);
        const x = gx * 11 + azar(gx * 31 + gz, 1) * 8, z = gz * 11 + azar(gx * 17 + gz, 2) * 8, h = alturaEn(x, z), s = gx * 53 + gz; if (veto(x, z)) continue;
        // hacia dónde queda el mar
        let mx = 0, mz = 0, tierra = 0; for (let a = 0; a < 8; a++) { const hx = alturaEn(x + 14 * Math.cos(a * 0.785), z + 14 * Math.sin(a * 0.785)); if (hx < -0.1) { mx += Math.cos(a * 0.785); mz += Math.sin(a * 0.785); } else if (hx > 0.3) tierra++; }
        const rumbo = Math.atan2(-mz, mx);
        if (h < -0.35 && tierra > 0 && azar(s, 3) < 0.45) agua.push([x, z, rumbo + Math.PI + (azar(s, 4) - 0.5) * 1.6, s]);
        else if (h > 0.0 && h < 0.9 && (mx || mz) && !casas.ocupado(x, z, null) && !casas.ocupado(x + 3, z, null) && !casas.ocupado(x - 3, z, null) && azar(s, 3) < 0.3) arena.push([x, z, rumbo + (azar(s, 4) - 0.5) * 0.5, s]);
      }
    }
    const lista = [...agua.slice(0, 420), ...arena.slice(0, 260)], mats = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide });
    this.mallas = []; this.flota = [];
    for (let v = 0; v < 6; v++) {
      const mias = lista.filter(o => Math.floor(azar(o[3], 9) * 6) === v), im = new THREE.InstancedMesh(modelo(v), mats, mias.length); im.castShadow = im.receiveShadow = true; im.userData.lista = mias; im.frustumCulled = false; this.grupo.add(im); this.mallas.push(im);
    }
    this.poner(0);
    // muelles de tablas sobre pilotes
    const piezas = [], pilotes = [];
    const muelle = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 2 || L > 120) return; const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L; for (let u = 0; u < L; u += 0.3) piezas.push([a[0] + dx * u, a[1] + dz * u, Math.atan2(-dz, dx), u]); for (let u = 0; u < L; u += 2.4) for (const l of [-0.75, 0.75]) pilotes.push([a[0] + dx * u - dz * l, a[1] + dz * u + dx * l]); };
    for (const m of muelles) { const p = m.p || m; if (!Array.isArray(p)) continue; for (let k = 0; k + 3 < p.length; k += 2) muelle([p[k] / 10, p[k + 1] / 10], [p[k + 2] / 10, p[k + 3] / 10]); }
    for (let i = 0; i < agua.length; i += 17) { const [x, z, r] = agua[i], dx = Math.cos(r), dz = -Math.sin(r); muelle([x + dx * 12, z + dz * 12], [x + dx * 2.5 + 1.8, z + dz * 2.5 + 1.8]); }
    const madera = new THREE.MeshStandardMaterial({ color: '#7d6a50', roughness: 0.9 });
    const tablas = new THREE.InstancedMesh(new THREE.BoxGeometry(0.27, 0.07, 1.8), madera, piezas.length), palos = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.11, 2.4, 10), madera, pilotes.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), e = new THREE.Vector3(1, 1, 1);
    piezas.forEach(([x, z, g, u], i) => { q.setFromAxisAngle(Y, g + (azar(i, 5) - 0.5) * 0.06); M.compose(new THREE.Vector3(x, 0.62 + azar(i, 6) * 0.025, z), q, e); tablas.setMatrixAt(i, M); });
    pilotes.forEach(([x, z], i) => palos.setMatrixAt(i, M.makeTranslation(x, -0.45, z)));
    for (const m of [tablas, palos]) { m.computeBoundingSphere(); m.castShadow = true; this.grupo.add(m); }
  }
  poner(t) {
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), p = new THREE.Vector3(), e = new THREE.Vector3(1, 1, 1);
    for (const im of this.mallas) {
      im.userData.lista.forEach(([x, z, g, s], i) => {
        const h = alturaEn(x, z), flota = h < -0.3;
        q.setFromEuler(eu.set(flota ? Math.sin(t * 1.3 + s) * 0.04 : (azar(s, 7) - 0.5) * 0.25, g, flota ? Math.sin(t * 0.9 + s * 2) * 0.02 : 0, 'YXZ'));
        M.compose(p.set(x, flota ? -0.2 + Math.sin(t * 1.1 + s) * 0.05 : Math.max(h, 0) - 0.05, z), q, e); im.setMatrixAt(i, M);
      });
      im.instanceMatrix.needsUpdate = true;
    }
  }
  actualizar(t, cam) { if (cam.position.y < 400 && (this.k = (this.k || 0) + 1) % 2 === 0) this.poner(t); }
}
