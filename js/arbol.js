// Árbol frondoso (almendro, mango, matarratón) hecho en código: tronco con ramas y copa de ramilletes de hojas.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const azar = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

let _hojas, _mat;
// ramillete armado con hojas fotografiadas (ambientCG, CC0)
function texHojas() {
  if (_hojas) return _hojas;
  _hojas = new THREE.TextureLoader().load('g/arb/ramillete.webp'); _hojas.colorSpace = THREE.SRGBColorSpace; _hojas.anisotropy = 8; return _hojas;
}
let _corteza;
// corteza fotografiada (Poly Haven bark_brown_02, CC0)
export function materialTronco() {
  if (_corteza) return _corteza;
  const t = (u, srgb) => { const x = new THREE.TextureLoader().load(u); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.repeat.set(2, 3); x.anisotropy = 8; if (srgb) x.colorSpace = THREE.SRGBColorSpace; return x; };
  _corteza = new THREE.MeshStandardMaterial({ map: t('g/arb/corteza_diff.jpg', true), normalMap: t('g/arb/corteza_nor_gl.jpg'), color: 0xd8cfc2, roughness: 0.95 });
  return _corteza;
}
export function materialHojas() {
  if (_mat) return _mat;
  _mat = new THREE.MeshStandardMaterial({ map: texHojas(), vertexColors: true, alphaTest: 0.42, roughness: 0.6, side: THREE.DoubleSide });
  _mat.customProgramCacheKey = () => 'ramillete';
  _mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader
    .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * vec3(0.10, 0.13, 0.05);   // luz que atraviesa las hojas'); };
  return _mat;
}

// n ramilletes (cuadros de hojas) repartidos en un elipsoide; la normal sale del centro para que la copa se lea redonda
export function copa(n, cx, cy, cz, rx, ry, tam, semilla) {
  const R = azar(semilla), P = [], N = [], U = [], C = [], I = [], v = new THREE.Vector3(), e = new THREE.Euler(), q = new THREE.Quaternion(), nor = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const a = R() * 6.283, h = R() * 2 - 1, r = 0.35 + 0.72 * Math.sqrt(R()), s = Math.sqrt(1 - h * h);
    const x = Math.cos(a) * s * r * rx, y = h * r * ry, z = Math.sin(a) * s * r * rx, t = tam * (0.7 + R() * 0.6), tono = (0.55 + R() * 0.45 + 0.3 * Math.max(h, -0.4)) * (0.6 + 0.4 * r), calido = (R() - 0.4) * 0.22, b = P.length / 3;
    q.setFromEuler(e.set((R() - 0.5) * 1.6 - (R() < 0.45 ? 1.3 : 0), R() * 6.283, (R() - 0.5) * 1.2));
    nor.set(x / rx, y / ry + 0.35, z / rx).normalize();
    for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { v.set(u * t / 2, w * t / 2, 0).applyQuaternion(q); P.push(cx + x + v.x, cy + y + v.y, cz + z + v.z); N.push(nor.x, nor.y, nor.z); U.push((u + 1) / 2, (w + 1) / 2); C.push(tono * (1 + calido), tono, tono * (0.85 - calido)); }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  return g;
}

// rama o tronco: tubo que sigue una curva, se adelgaza, con la sección irregular y la corteza a escala
function rama(puntos, r0, r1, R, raiz = 0, lados = 11) {
  const curva = new THREE.CatmullRomCurve3(puntos), n = Math.max(4, Math.ceil(curva.getLength() * 3.2)), T = curva.computeFrenetFrames(n, false);
  const P = [], U = [], I = [], v = new THREE.Vector3(), d = new THREE.Vector3(), L = curva.getLength(), fase = R() * 6.283;
  for (let i = 0; i <= n; i++) {
    const t = i / n, c = curva.getPointAt(t), base = r0 + (r1 - r0) * Math.pow(t, 0.8);
    for (let j = 0; j <= lados; j++) {
      const a = j / lados * Math.PI * 2;
      const bulto = 1 + 0.13 * Math.sin(a * 3 + fase + t * 7) + 0.08 * Math.sin(a * 5 - t * 17 + fase * 2) + raiz * Math.exp(-t * L * 3.2) * (0.6 + 0.6 * Math.max(0, Math.sin(a * 4 + fase)));
      d.copy(T.normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(T.binormals[i], Math.sin(a));
      v.copy(c).addScaledVector(d, base * bulto); P.push(v.x, v.y, v.z); U.push(j / lados, t * L * 0.28);
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < lados; j++) { const a = i * (lados + 1) + j, b = a + lados + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  return { g, curva };
}

export function crearArbol(semilla) {
  const R = azar(semilla * 331), H = 8, palos = [], hojas = [];
  const v = (x, y, z) => new THREE.Vector3(x, y, z), j = (k) => (R() - 0.5) * k;
  const lx = j(0.9), lz = j(0.9);
  const tronco = rama([v(0, -0.15, 0), v(lx * 0.15 + j(0.12), 0.9, lz * 0.15 + j(0.12)), v(lx * 0.5 + j(0.2), 2.1, lz * 0.5 + j(0.2)), v(lx + j(0.2), 3.5, lz + j(0.2))], 0.25, 0.11, R, 0.7, 14);
  palos.push(tronco.g);
  for (let k = 0; k < 5; k++) {
    const sale = k === 4 ? tronco.curva.getPointAt(1) : tronco.curva.getPointAt(0.5 + k * 0.12 + R() * 0.06), a = k * 2.4 + R() * 0.7, r = k === 4 ? 0.4 : 1.5 + R();
    const fin = v(lx + Math.cos(a) * r, k === 4 ? 6.2 : 4.2 + R() * 1.3, lz + Math.sin(a) * r);
    const medio = sale.clone().lerp(fin, 0.45).add(v(j(0.4), 0.2 + R() * 0.4, j(0.4)));
    const b = rama([sale, medio, fin], k === 4 ? 0.11 : 0.1, 0.025, R, 0, 8); palos.push(b.g);
    hojas.push(copa(30, fin.x, fin.y + 0.35, fin.z, 1.45, 1.05, 0.95, semilla * 17 + k));
    for (let m = 0; m < 4; m++) {
      const de = b.curva.getPointAt(0.45 + m * 0.15), g = m * 1.57 + R() * 2, l = 0.9 + R() * 0.9, p = v(de.x + Math.cos(g) * l, de.y + R() * 0.9, de.z + Math.sin(g) * l);
      palos.push(rama([de, de.clone().lerp(p, 0.5).add(v(j(0.25), 0.15, j(0.25))), p], 0.04, 0.008, R, 0, 5).g);
      hojas.push(copa(13, p.x, p.y, p.z, 0.8, 0.55, 0.8, semilla * 97 + k * 4 + m));
    }
  }
  return { alto: H, madera: mergeGeometries(palos), hojas: mergeGeometries(hojas) };
}
