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

// hojuelas largas y puntiagudas a los dos lados del nervio
function texFronda() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'), R = mulberry(99);
  for (let i = 0; i < 92; i++) for (const lado of [-1, 1]) {
    const t = (i + R() * 0.6) / 94, u = 20 + t * 930;
    const largo = 250 * (0.6 + 0.4 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.85))) * (0.85 + R() * 0.2), ang = (58 - 30 * t + (R() - 0.5) * 9) * Math.PI / 180;
    const ex = u + Math.cos(ang) * largo, ey = 256 + lado * Math.sin(ang) * largo, ancho = 6 + R() * 4;
    const g = x.createLinearGradient(u, 256, ex, ey), h = 72 + R() * 22, l = 17 + R() * 13;
    g.addColorStop(0, `hsl(${h},48%,${l * 0.8}%)`); g.addColorStop(0.75, `hsl(${h},52%,${l + 4}%)`); g.addColorStop(1, `hsl(${h - 32 * R()},50%,${l + 12}%)`);
    x.fillStyle = g; x.beginPath(); x.moveTo(u - ancho, 256);
    x.quadraticCurveTo((u + ex) / 2 - ancho * 0.6, (256 + ey) / 2 + lado * 8, ex, ey);
    x.quadraticCurveTo((u + ex) / 2 + ancho * 1.4, (256 + ey) / 2, u + ancho, 256); x.fill();
  }
  x.strokeStyle = '#8a8a3a'; x.lineCap = 'round';
  for (let i = 0; i < 20; i++) { x.lineWidth = 15 * (1 - i / 23); x.beginPath(); x.moveTo(i * 50, 256); x.lineTo((i + 1) * 50, 256); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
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

  // ----- frondas: cada una es una lamina curvada y plegada en V invertida, con la textura de las hojuelas -----
  const top = centro(1), P = [], U = [], C = [], I = [];
  const nF = 22 + Math.floor(R() * 5), NT = 14;
  for (let f = 0; f < nF; f++) {
    const seca = f >= nF - 3;                                                      // las viejas cuelgan secas bajo la copa
    const az = f * 2.39996 + R() * 0.5, k = f / (nF - 3);
    const elev = seca ? -0.55 - R() * 0.5 : 1.25 - 1.35 * k + (R() - 0.5) * 0.3;   // cogollo parado, hojas medias abiertas, bajas caidas
    const L = (seca ? 3.0 : 3.9) + R() * 1.3 - (k < 0.2 ? 0.9 : 0), caida = seca ? 0.5 : 1.0 + R() * 0.7 + k * 0.5;
    const dx = Math.cos(az), dz = Math.sin(az), giro = (R() - 0.5) * 0.7;
    const raq = (t) => { const hor = Math.cos(elev) * t * L, ver = Math.sin(elev) * t * L - caida * t * t * L * 0.38; return [top[0] + dx * hor, top[1] + 0.1 + ver, top[2] + dz * hor]; };
    const tono = 0.75 + R() * 0.45, col = seca ? [1.9, 0.85, 0.45] : [tono * (1 + 0.25 * k), tono, tono * 0.9];
    const base = P.length / 3;
    for (let i = 0; i <= NT; i++) {
      const t = i / NT, p = raq(t), w = 1.15 * Math.pow(Math.sin(Math.PI * Math.min(0.97, 0.06 + t * 0.92)), 0.6);
      for (const lado of [-1, 0, 1]) {
        const h = w * Math.abs(lado);
        P.push(p[0] - dz * lado * w * 0.8, p[1] - h * (0.5 + giro * lado), p[2] + dx * lado * w * 0.8); U.push(t, 0.5 + lado * 0.5); C.push(...col);
      }
      if (i > 0) { const q = base + (i - 1) * 3, r = base + i * 3; I.push(q, r, q + 1, q + 1, r, r + 1, q + 1, r + 1, q + 2, q + 2, r + 1, r + 2); }
    }
  }
  const frondas = new THREE.BufferGeometry();
  frondas.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); frondas.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); frondas.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); frondas.setIndex(I);
  frondas.computeVertexNormals();
  // normales abiertas hacia afuera y arriba: la copa se lee redonda y no sale negra de canto
  const nn = frondas.attributes.normal, pa = frondas.attributes.position, v3 = new THREE.Vector3();
  for (let i = 0; i < nn.count; i++) { v3.set(pa.getX(i) - top[0], pa.getY(i) - top[1] + 1.6, pa.getZ(i) - top[2]).normalize(); nn.setXYZ(i, v3.x, v3.y, v3.z); }

  // ----- cocos -----
  const cocos = []; for (let k = 0; k < 7; k++) { const g = new THREE.IcosahedronGeometry(0.11 + 0.02 * R(), 1); const a = R() * 6.283; g.translate(top[0] + Math.cos(a) * 0.26, top[1] - 0.05 - R() * 0.2, top[2] + Math.sin(a) * 0.26); cocos.push(g); }
  const nuts = new THREE.BufferGeometry(); { const pp = [], ii = []; let off = 0; for (const g of cocos) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) pp.push(p.getX(i), p.getY(i), p.getZ(i)); const ix = g.index ? [...g.index.array] : [...Array(p.count).keys()]; ix.forEach(v => ii.push(v + off)); off += p.count; }
    nuts.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); nuts.setIndex(ii); nuts.computeVertexNormals(); }
  return { tronco, frondas, nuts, alto: H };
}

export function materialesPalma(uTime) {
  const tr = new THREE.MeshStandardMaterial({ map: texTronco(), roughness: 0.92, metalness: 0 });
  const fr = new THREE.MeshStandardMaterial({ map: texFronda(), vertexColors: true, alphaTest: 0.35, roughness: 0.62, metalness: 0, side: THREE.DoubleSide });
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
      transformed.z += cos(uT * 1.05 + fase * 1.3) * amp * 0.7;`);
    if (k === 1) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; };
  viento(tr, 0); viento(fr, 1); viento(nu, 0);
  return { tr, fr, nu };
}
