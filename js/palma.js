import * as THREE from 'three';

// Palma de coco modelada en codigo: tronco curvo con anillos, frondas con hojuelas individuales y cocos.
const mulberry = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

function texTronco() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#6b6252'; x.fillRect(0, 0, 128, 512);
  for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(${40 + Math.random() * 40},${35 + Math.random() * 35},${25 + Math.random() * 25},${0.08 + Math.random() * 0.14})`; x.fillRect(Math.random() * 128, Math.random() * 512, 1 + Math.random() * 2, 4 + Math.random() * 18); }
  for (let y = 0; y < 512; y += 13 + Math.random() * 3) { x.fillStyle = 'rgba(30,25,18,0.55)'; x.fillRect(0, y, 128, 2.2); x.fillStyle = 'rgba(150,138,115,0.35)'; x.fillRect(0, y + 2.2, 128, 1.6); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function crearPalma(semilla) {
  const R = mulberry(semilla * 7919 + 13), H = 9.0;
  const lean = (0.5 + R() * 1.4) * (R() < 0.5 ? -1 : 1), leanDir = R() * 6.283, lx = Math.cos(leanDir), lz = Math.sin(leanDir);
  const centro = (t) => { const o = lean * t * t; return [lx * o, t * H, lz * o]; };
  // ----- tronco -----
  const NS = 22, NR = 14, pos = [], nor = [], uv = [], idx = [];
  for (let s = 0; s <= NS; s++) {
    const t = s / NS, c = centro(t), c2 = centro(Math.min(1, t + 0.02)), c1 = centro(Math.max(0, t - 0.02));
    let tx = c2[0] - c1[0], ty = c2[1] - c1[1], tz = c2[2] - c1[2]; const tl = Math.hypot(tx, ty, tz); tx /= tl; ty /= tl; tz /= tl;
    // base ensanchada (bulbo) y adelgazamiento hacia la copa
    const rad = (0.17 - 0.05 * t + 0.20 * Math.exp(-t * 26)) * (1 + 0.05 * Math.sin(t * 40 + R()));
    // ejes perpendiculares
    let ax = 0, ay = 1, az = 0; if (Math.abs(ty) > 0.95) { ax = 1; ay = 0; }
    let bx = ty * az - tz * ay, by = tz * ax - tx * az, bz = tx * ay - ty * ax; const bl = Math.hypot(bx, by, bz); bx /= bl; by /= bl; bz /= bl;
    const cx2 = by * tz - bz * ty, cy2 = bz * tx - bx * tz, cz2 = bx * ty - by * tx;
    for (let r = 0; r <= NR; r++) {
      const a = (r / NR) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const nx = bx * ca + cx2 * sa, ny = by * ca + cy2 * sa, nz = bz * ca + cz2 * sa;
      pos.push(c[0] + nx * rad, c[1] + ny * rad, c[2] + nz * rad); nor.push(nx, ny, nz); uv.push(r / NR * 1.0, t * 9.0);
    }
  }
  for (let s = 0; s < NS; s++) for (let r = 0; r < NR; r++) { const a = s * (NR + 1) + r, b = a + 1, c = a + NR + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const tronco = new THREE.BufferGeometry();
  tronco.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tronco.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); tronco.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); tronco.setIndex(idx);

  // ----- frondas -----
  const top = centro(1), P = [], N = [], C = [], I = [];
  const verde = (v, t) => { const g = 0.22 + 0.10 * v + 0.05 * t; return [0.06 + 0.05 * v + 0.05 * t, g, 0.03 + 0.02 * v]; };
  const nF = 13 + Math.floor(R() * 4);
  for (let f = 0; f < nF; f++) {
    const az = (f / nF) * 6.283 + R() * 0.4, elev = (f % 3 === 0 ? 0.95 : f % 3 === 1 ? 0.5 : 0.1) + R() * 0.25;   // elevacion inicial (rad)
    const L = 3.4 + R() * 1.3, caida = 1.6 + R() * 1.4;
    const dx = Math.cos(az), dz = Math.sin(az);
    const raq = (t) => { const hor = Math.cos(elev) * t * L, ver = Math.sin(elev) * t * L - caida * t * t * L * 0.35; return [top[0] + dx * hor, top[1] + 0.15 + ver, top[2] + dz * hor]; };
    const nL = 34;
    // raquis (tira delgada)
    for (let i = 0; i < 12; i++) {
      const t0 = i / 12, t1 = (i + 1) / 12, a = raq(t0), b = raq(t1), w0 = 0.035 * (1 - t0 * 0.7), w1 = 0.035 * (1 - t1 * 0.7);
      const nx = -dz, nz = dx;
      const base = P.length / 3; P.push(a[0] + nx * w0, a[1], a[2] + nz * w0, a[0] - nx * w0, a[1], a[2] - nz * w0, b[0] - nx * w1, b[1], b[2] - nz * w1, b[0] + nx * w1, b[1], b[2] + nz * w1);
      for (let k = 0; k < 4; k++) { N.push(0, 1, 0); C.push(0.16, 0.20, 0.06); }
      I.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    // hojuelas a ambos lados
    for (let i = 3; i < nL; i++) {
      const t = i / nL, p = raq(t), pn = raq(Math.min(1, t + 0.03)); let tx = pn[0] - p[0], ty = pn[1] - p[1], tz = pn[2] - p[2]; const tl = Math.hypot(tx, ty, tz); tx /= tl; ty /= tl; tz /= tl;
      const largo = (0.55 + 1.05 * Math.pow(Math.sin(Math.min(1, t * 1.05) * Math.PI), 0.75)) * (0.85 + 0.3 * R()), ancho = 0.055 + 0.02 * R();
      for (const lado of [-1, 1]) {
        // direccion de la hojuela: hacia el lado, un poco hacia adelante y caida
        const sx = -dz * lado, sz = dx * lado, v = verde(R(), t);
        const dir = [sx * 0.85 + tx * 0.42, -0.34 - 0.15 * R() + ty * 0.30, sz * 0.85 + tz * 0.42];
        const dl = Math.hypot(dir[0], dir[1], dir[2]); dir[0] /= dl; dir[1] /= dl; dir[2] /= dl;
        // dos tramos con caida creciente
        const m1 = [p[0] + dir[0] * largo * 0.5, p[1] + dir[1] * largo * 0.5, p[2] + dir[2] * largo * 0.5];
        const m2 = [p[0] + dir[0] * largo * 0.95, p[1] + dir[1] * largo * 0.95 - 0.10 * largo, p[2] + dir[2] * largo * 0.95];
        const wx = tx * ancho, wy = ty * ancho, wz = tz * ancho;
        const b0 = P.length / 3;
        P.push(p[0] - wx, p[1] - wy, p[2] - wz, p[0] + wx, p[1] + wy, p[2] + wz, m1[0] + wx, m1[1] + wy, m1[2] + wz, m1[0] - wx, m1[1] - wy, m1[2] - wz,
          m2[0] + wx * 0.2, m2[1] + wy * 0.2, m2[2] + wz * 0.2, m2[0] - wx * 0.2, m2[1] - wy * 0.2, m2[2] - wz * 0.2);
        for (let k = 0; k < 6; k++) { N.push(0, 1, 0); C.push(v[0] * (k < 2 ? 0.7 : 1.0), v[1] * (k < 2 ? 0.7 : 1.0), v[2]); }
        I.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3, b0 + 3, b0 + 2, b0 + 4, b0 + 3, b0 + 4, b0 + 5);
      }
    }
  }
  const frondas = new THREE.BufferGeometry();
  frondas.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); frondas.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); frondas.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); frondas.setIndex(I);
  frondas.computeVertexNormals();
  // las normales de hojuela apuntan arriba para que la luz las llene (sin esto salen casi negras de canto)
  const nn = frondas.attributes.normal; for (let i = 0; i < nn.count; i++) { nn.setXYZ(i, nn.getX(i) * 0.4, Math.abs(nn.getY(i)) * 0.8 + 0.6, nn.getZ(i) * 0.4); }

  // ----- cocos -----
  const cocos = []; for (let k = 0; k < 7; k++) { const g = new THREE.IcosahedronGeometry(0.11 + 0.02 * R(), 1); const a = R() * 6.283; g.translate(top[0] + Math.cos(a) * 0.26, top[1] - 0.05 - R() * 0.2, top[2] + Math.sin(a) * 0.26); cocos.push(g); }
  const nuts = new THREE.BufferGeometry(); { const pp = [], ii = []; let off = 0; for (const g of cocos) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) pp.push(p.getX(i), p.getY(i), p.getZ(i)); const ix = g.index ? [...g.index.array] : [...Array(p.count).keys()]; ix.forEach(v => ii.push(v + off)); off += p.count; }
    nuts.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); nuts.setIndex(ii); nuts.computeVertexNormals(); }
  return { tronco, frondas, nuts, alto: H };
}

export function materialesPalma(uTime) {
  const tr = new THREE.MeshStandardMaterial({ map: texTronco(), roughness: 0.92, metalness: 0 });
  const fr = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0, side: THREE.DoubleSide });
  const nu = new THREE.MeshStandardMaterial({ color: 0x4a6a1c, roughness: 0.7 });
  // brisa: las frondas y la copa se mecen; el tronco apenas
  const viento = (m, k) => { m.customProgramCacheKey = () => 'palma-viento-' + k; m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float fase = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17;
      #else
        float fase = 0.0;
      #endif
      float h = clamp(position.y / 9.0, 0.0, 1.0);
      float amp = ${k === 0 ? '0.05' : '0.16'} * h * h;
      transformed.x += sin(uT * 1.25 + fase) * amp + sin(uT * 2.9 + fase * 1.7 + position.x * 2.0) * amp * 0.45 * ${k === 0 ? '0.0' : '1.0'};
      transformed.z += cos(uT * 1.05 + fase * 1.3) * amp * 0.7;`); }; };
  viento(tr, 0); viento(fr, 1); viento(nu, 0);
  return { tr, fr, nu };
}
