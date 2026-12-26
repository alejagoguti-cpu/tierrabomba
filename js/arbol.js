// Árbol frondoso (almendro, mango, matarratón) hecho en código: tronco con ramas y copa de ramilletes de hojas.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const azar = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

let _hojas, _mat;
function texHojas() {
  if (_hojas) return _hojas;
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), R = azar(5);
  for (let i = 0; i < 430; i++) {
    const a = R() * 6.283, r = Math.pow(R(), 0.6) * 232, px = 256 + Math.cos(a) * r, py = 256 + Math.sin(a) * r, L = 17 + R() * 15, g = R() * 6.283, luz = 15 + R() * 17 + (256 - py) * 0.022;
    x.save(); x.translate(px, py); x.rotate(g);
    x.fillStyle = `hsl(${76 + R() * 30},${42 + R() * 18}%,${luz}%)`; x.beginPath(); x.moveTo(-L, 0); x.quadraticCurveTo(0, -L * 0.62, L, 0); x.quadraticCurveTo(0, L * 0.62, -L, 0); x.fill();
    x.strokeStyle = 'rgba(190,200,110,0.35)'; x.lineWidth = 1.3; x.beginPath(); x.moveTo(-L, 0); x.lineTo(L * 0.8, 0); x.stroke(); x.restore();
  }
  _hojas = new THREE.CanvasTexture(c); _hojas.colorSpace = THREE.SRGBColorSpace; _hojas.anisotropy = 8; return _hojas;
}
export function materialHojas() {
  if (_mat) return _mat;
  _mat = new THREE.MeshStandardMaterial({ map: texHojas(), vertexColors: true, alphaTest: 0.4, roughness: 0.72, side: THREE.DoubleSide });
  _mat.customProgramCacheKey = () => 'ramillete';
  _mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); };
  return _mat;
}

// n ramilletes (cuadros de hojas) repartidos en un elipsoide; la normal sale del centro para que la copa se lea redonda
export function copa(n, cx, cy, cz, rx, ry, tam, semilla) {
  const R = azar(semilla), P = [], N = [], U = [], C = [], I = [], v = new THREE.Vector3(), e = new THREE.Euler(), q = new THREE.Quaternion(), nor = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const a = R() * 6.283, h = R() * 2 - 1, r = 0.45 + 0.55 * Math.sqrt(R()), s = Math.sqrt(1 - h * h);
    const x = Math.cos(a) * s * r * rx, y = h * r * ry, z = Math.sin(a) * s * r * rx, t = tam * (0.7 + R() * 0.6), tono = 0.75 + R() * 0.3 + 0.25 * Math.max(h, -0.4), b = P.length / 3;
    q.setFromEuler(e.set((R() - 0.5) * 1.6 - (R() < 0.45 ? 1.3 : 0), R() * 6.283, (R() - 0.5) * 1.2));
    nor.set(x / rx, y / ry + 0.35, z / rx).normalize();
    for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { v.set(u * t / 2, w * t / 2, 0).applyQuaternion(q); P.push(cx + x + v.x, cy + y + v.y, cz + z + v.z); N.push(nor.x, nor.y, nor.z); U.push((u + 1) / 2, (w + 1) / 2); C.push(tono, tono, tono * 0.92); }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  return g;
}

export function crearArbol(semilla) {
  const R = azar(semilla * 331), H = 8;
  const palos = [], palo = (a, b, r0, r1) => { const d = new THREE.Vector3().subVectors(b, a), L = d.length(), g = new THREE.CylinderGeometry(r1, r0, L, 7, 1, true); g.translate(0, L / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(a.x, a.y, a.z); palos.push(g); };
  const base = new THREE.Vector3(), cruz = new THREE.Vector3((R() - 0.5) * 0.5, 2.2 + R() * 0.6, (R() - 0.5) * 0.5), hojas = [];
  palo(base, cruz, 0.24, 0.17);
  for (let k = 0; k < 5; k++) {
    const a = k * 1.256 + R() * 0.7, r = k === 4 ? 0.3 : 1.4 + R(), fin = new THREE.Vector3(cruz.x + Math.cos(a) * r, (k === 4 ? 6.2 : 4.3 + R() * 1.2), cruz.z + Math.sin(a) * r);
    palo(cruz, fin, 0.13, 0.05); hojas.push(copa(16, fin.x, fin.y + 0.35, fin.z, 1.3, 1.0, 1.25, semilla * 17 + k));
    for (let j = 0; j < 3; j++) { const b = j * 2.1 + R() * 2, m = 1.1 + R() * 0.9, p = new THREE.Vector3(fin.x + Math.cos(b) * m, fin.y + R() * 1.1 - 0.2, fin.z + Math.sin(b) * m); palo(fin, p, 0.045, 0.012); hojas.push(copa(8, p.x, p.y, p.z, 0.75, 0.55, 1.05, semilla * 97 + k * 3 + j)); }
  }
  return { alto: H, madera: mergeGeometries(palos), hojas: mergeGeometries(hojas) };
}
