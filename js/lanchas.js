// Lanchas y botes en la orilla de los pueblos, fondeados o varados en la arena, y muelles de madera.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { alturaEn } from './geo.js';
import { MOVIL } from './movil.js';
import { lanchasBC } from './bocachica.js';
import { PBR_GLSL, unifPBR } from './pbr.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
// el mismo oleaje que dibuja el mar (agua.js), para que las lanchas suban y bajen con él
export const ola = (x, z, t) => { const px = x + Math.sin(z * 0.083 + x * 0.031) * 7, pz = z + Math.sin(x * 0.067 - z * 0.047) * 8; return Math.sin(px * 0.34 + pz * 0.21 + t * 1.55) * 0.11 + Math.sin(-px * 0.17 + pz * 0.52 + t * 2.1) * 0.06 + Math.sin(px * 0.71 - pz * 0.33 + t * 2.7) * 0.035; };

const azar = (s, k) => { const x = Math.sin(s * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const tinta = (g, c) => { const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };

// Lancha costeña de fibra (7 a 9 m): proa alta y afilada, casco en V, franjas pintadas, bancas, cubierta de proa,
// motor fuera de borda, tanque, chalecos y en las de pasajeros toldo plano sobre tubos.
const COLORES = [['#dcdad2', '#1b4a92'], ['#dcdad2', '#a42a1f'], ['#dcdad2', '#1f6a52'], ['#2a6f9e', '#dcdad2'], ['#d8d5ca', '#c8952a'], ['#8e241c', '#dcdad2'], ['#e6e4dc', '#1673b8'], ['#e9e7e0', '#1673b8']];
function forma(i) {
  const L = 6.8 + azar(i, 1) * 2.0, B = 2.05 + azar(i, 2) * 0.4, H = 0.72;
  const manga = (u) => B / 2 * (u < 0.6 ? 0.82 + 0.18 * Math.sin(u / 0.6 * Math.PI / 2) : Math.max(0, Math.cos((u - 0.6) / 0.4 * Math.PI / 2)) ** 0.75);
  const borda = (u) => H * (1 + 0.75 * Math.max(0, u - 0.45) ** 2 * 2.4);
  const quilla = (u) => borda(u) * 0.92 * Math.max(0, (u - 0.7) / 0.3) ** 2.4;
  // v de 0 (borda de estribor) a 1 (borda de babor), pasando por la quilla; el pantoque hace un quiebre
  const punto = (u, v, gr = 0) => {
    const t = v * 2 - 1, a = Math.abs(t), w = Math.max(0, manga(u) - gr), y0 = quilla(u) + gr, yb = borda(u), pant = y0 + (yb - y0) * 0.3;
    const y = a < 0.55 ? y0 + (pant - y0) * (a / 0.55) ** 1.25 : pant + (yb - pant) * ((a - 0.55) / 0.45);
    const z = a < 0.55 ? w * 0.86 * (a / 0.55) ** 0.9 : w * (0.86 + 0.14 * Math.sqrt((a - 0.55) / 0.45));
    return [(u - 0.5) * L, y, Math.sign(t) * z];
  };
  return { L, B, H, manga, borda, quilla, punto };
}
export function modelo(i) {
  const { L, B, H, manga, borda, punto } = forma(i), [fuera, franja] = COLORES[i], P = [], NU = 36, NV = 24;
  const lamina = (pos, col) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); P.push(g); };
  const c = new THREE.Color(), cara = (arr, col, q, orden) => { for (const k of orden) { arr.push(...q[k]); col.push(c.r, c.g, c.b); } };
  for (const [gr, dentro] of [[0, null], [0.05, '#b9b6aa']]) {
    const pos = [], col = [];
    for (let iu = 0; iu < NU; iu++) for (let j = 0; j < NV; j++) {
      const u0 = iu / NU, u1 = (iu + 1) / NU, v0 = j / NV, v1 = (j + 1) / NV, a = Math.abs(v0 + v1 - 1);
      c.set(dentro || (a < 0.55 ? (i > 5 ? franja : '#4a2a22') : i > 5 ? (a > 0.93 ? '#1c1c1d' : a > 0.68 ? fuera : franja) : a > 0.9 ? franja : a > 0.83 ? '#dcdad2' : a > 0.76 ? franja : fuera));
      cara(pos, col, [punto(u0, v0, gr), punto(u1, v0, gr), punto(u1, v1, gr), punto(u0, v1, gr)], gr ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]);
    }
    c.set(dentro || fuera);
    for (let j = 0; j < NV; j++) { const a = punto(0, j / NV, gr), b = punto(0, (j + 1) / NV, gr); cara(pos, col, [a, b, [a[0], borda(0), 0]], gr ? [0, 1, 2] : [0, 2, 1]); }
    lamina(pos, col);
  }
  // cubierta de proa y regala plana
  { const pos = [], col = []; c.set('#d5d2c6');
    for (let iu = 0; iu < 8; iu++) { const u0 = 0.8 + iu * 0.025, u1 = u0 + 0.025; cara(pos, col, [punto(u0, 0), punto(u1, 0), punto(u1, 1), punto(u0, 1)], [0, 2, 1, 0, 3, 2]); }
    for (const l of [0, 1]) for (let iu = 0; iu < NU; iu++) { const a = punto(iu / NU, l), b = punto((iu + 1) / NU, l), s = l ? 1 : -1, m = (p, u) => [p[0], p[1] + 0.012, p[2] + s * Math.min(0.13, manga(u))];
      cara(pos, col, [a, b, m(b, (iu + 1) / NU), m(a, iu / NU)], l ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]); }
    lamina(pos, col); }
  // piso de tablas
  { const pos = [], col = []; c.set('#7a6a55');
    for (let iu = 0; iu < NU * 0.86; iu++) { const u0 = iu / NU, u1 = (iu + 1) / NU, q = (u, s) => [(u - 0.5) * L, 0.44, s * manga(u) * 0.86]; cara(pos, col, [q(u0, -1), q(u1, -1), q(u1, 1), q(u0, 1)], [0, 2, 1, 0, 3, 2]); }
    lamina(pos, col); }
  // red de pesca y cabos revueltos
  for (let k = 0; k < 3; k++) { const x = L * (0.04 + 0.05 * k), pts = [...Array(16)].map((_, j) => new THREE.Vector3(x + (azar(i * 7 + k, j) - 0.5) * 0.9, 0.47 + azar(i + k, j + 40) * 0.2, (azar(i * 3 + k, j + 80) - 0.5) * manga(0.55) * 1.2)); P.push(tinta(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 90, 0.012, 4), k === 1 ? '#8c7b52' : '#1f4a40')); }
  // defensa negra a lo largo de la borda
  for (const l of [0, 1]) P.push(tinta(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...Array(19)].map((_, k) => new THREE.Vector3(...punto(k / 18, l)))), 48, 0.04, 6), '#1c1c1d'));
  const caja = (color, w, h, d, x, y, z = 0, giro = 0) => P.push(tinta(new THREE.BoxGeometry(w, h, d).rotateY(giro).translate(x, y, z), color));
  const tubo = (color, r, a, b) => { const d = new THREE.Vector3().subVectors(b, a), g = new THREE.CylinderGeometry(r, r, d.length(), 7); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); P.push(tinta(g, color)); };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const u of [0.14, 0.3, 0.46, 0.62, 0.74]) { caja(i % 2 ? '#2d5f8f' : '#7d6244', 0.3, 0.055, manga(u) * 1.82, (u - 0.5) * L, borda(u) * 0.82); caja('#a9a69a', 0.12, borda(u) * 0.3, 0.08, (u - 0.5) * L, borda(u) * 0.66); }
  // carga: tanque rojo, pimpina, chalecos naranja y cabo enrollado
  caja('#9c2318', 0.55, 0.26, 0.38, -L * 0.42, 0.57, B * 0.16); caja('#c9b21f', 0.3, 0.36, 0.2, -L * 0.34, 0.62, -B * 0.2);
  P.push(tinta(new THREE.TorusGeometry(0.2, 0.03, 6, 20).rotateX(Math.PI / 2).translate(L * 0.33, borda(0.83) + 0.04, 0.05), '#b8a67e'));
  // motor fuera de borda: cubierta redondeada, pata, aleta y hélice
  { const x = -L / 2 - 0.24, yb = borda(0);
    P.push(tinta(new THREE.SphereGeometry(1, 16, 12).scale(0.31, 0.22, 0.17).translate(x, yb + 0.28, 0), i === 4 ? '#2c2d31' : '#17181b'));
    caja('#b9bcc0', 0.36, 0.03, 0.345, x, yb + 0.25); caja('#1d1e21', 0.24, 0.2, 0.22, x + 0.02, yb + 0.08);
    caja('#232427', 0.11, 0.95, 0.07, x - 0.02, yb - 0.4); caja('#232427', 0.3, 0.035, 0.24, x - 0.02, yb - 0.55);
    P.push(tinta(new THREE.CylinderGeometry(0.06, 0.045, 0.26, 10).rotateZ(Math.PI / 2).translate(x - 0.04, yb - 0.86, 0), '#232427'));
    for (let k = 0; k < 3; k++) P.push(tinta(new THREE.BoxGeometry(0.02, 0.17, 0.08).translate(0, 0.1, 0).rotateY(0.5).rotateX(k * 2.094).translate(x - 0.19, yb - 0.86, 0), '#5a5d60'));
    caja('#35373a', 0.2, 0.22, 0.12, -L / 2 - 0.04, yb + 0.02); tubo('#17181b', 0.025, V(x + 0.15, yb + 0.24, 0.05), V(x + 0.78, yb + 0.2, 0.18));
  }
  if (i % 2 === 0) {       // toldo plano de lona sobre seis tubos, con faldón
    const x0 = -L * 0.3, x1 = L * 0.16, yt = H + 1.45, z = B * 0.45, lona = i === 2 ? '#d9d6cc' : '#1c4f96';
    for (const x of [x0, (x0 + x1) / 2, x1]) for (const s of [-1, 1]) tubo('#c4c7ca', 0.022, V(x, H * 0.95, s * z), V(x, yt, s * z * 0.93));
    for (const s of [-1, 1]) { tubo('#c4c7ca', 0.022, V(x0, yt, s * z * 0.93), V(x1, yt, s * z * 0.93)); caja(lona, x1 - x0 + 0.3, 0.11, 0.015, (x0 + x1) / 2, yt - 0.02, s * z * 0.99); }
    for (let k = 0; k < 6; k++) { const za = -z + k * z / 3, zb = za + z / 3, yy = (q) => yt + 0.05 + 0.11 * (1 - (q / z) ** 2); const pos = [], col = []; c.set(lona); cara(pos, col, [[x0 - 0.15, yy(za), za], [x1 + 0.15, yy(za), za], [x1 + 0.15, yy(zb), zb], [x0 - 0.15, yy(zb), zb]], [0, 2, 1, 0, 3, 2]); lamina(pos, col); }
  }
  return mergeGeometries(P.map(g => g.index ? g.toNonIndexed() : g));
}

// nombre pintado en las dos amuras, pegado a la curva del casco
const NOMBRES = ['LA BENDICIÓN', 'BRISA DEL MAR', 'DIOS CON NOSOTROS', 'LA ESPERANZA', 'MI FE', 'EL NAVEGANTE'];
function rotulo(i) {
  const { punto } = forma(i), pos = [], uv = [], N = 12;
  for (const l of [0, 1]) for (let k = 0; k < N; k++) {
    const u = (j) => 0.56 + 0.24 * j / N, lado = l ? 1 : -1, q = (j, v) => { const p = punto(u(j), l ? 1 - v : v); p[2] += lado * 0.012; return p; };
    const tx = (j) => l ? j / N : 1 - j / N, c = [[q(k, 0.035), tx(k), 1], [q(k + 1, 0.035), tx(k + 1), 1], [q(k + 1, 0.105), tx(k + 1), 0], [q(k, 0.105), tx(k), 0]];
    for (const j of [0, 1, 2, 0, 2, 3]) { pos.push(...c[j][0]); uv.push(c[j][1], c[j][2]); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 64; const x = cv.getContext('2d'); x.font = 'italic bold 46px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = i === 3 || i === 5 ? '#f2efe6' : COLORES[i][1]; x.fillText(NOMBRES[i], 256, 34, 500);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ map: t, transparent: true, side: THREE.DoubleSide, roughness: 0.35, depthWrite: false }), 1);
}

// gelcoat brillante, sucio y gastado: verdín en la línea de flotación, chorreos y rayones
export function fibra() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, side: THREE.DoubleSide, envMapIntensity: 0.9 });
  m.customProgramCacheKey = () => 'lancha';
  m.onBeforeCompile = (sh) => {
    unifPBR(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vL;
${PBR_GLSL}
float hL(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float nL(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hL(i), hL(i + vec2(1, 0)), f.x), mix(hL(i + vec2(0, 1)), hL(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float mug = nL(vL.xz * 2.3) * 0.6 + nL(vL.xz * 9.0 + vL.y * 7.0) * 0.4;
  float chorro = smoothstep(0.55, 0.85, nL(vec2(vL.x * 11.0, vL.y * 1.3))) * smoothstep(0.75, 0.3, vL.y);
  float linea = smoothstep(0.46, 0.24, vL.y + (mug - 0.5) * 0.18);
  vec2 uvL = vec2(vL.x, vL.y + vL.z * 0.8);
  float lm = lumOf(pC(22, uvL * 0.55)) / uLumA[22], ls = lumOf(pC(12, uvL * 0.4 + 0.3)) / uLumA[12];
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33))), 0.22);          // pintura desteñida por el sol
  diffuseColor.rgb *= clamp(pow(lm, 0.55), 0.55, 1.35) * clamp(pow(ls, 0.6), 0.6, 1.2);
  float pelado = smoothstep(0.58, 0.74, nL(uvL * 1.7) * 0.55 + nL(uvL * 7.0) * 0.45);
  diffuseColor.rgb = mix(diffuseColor.rgb, pC(22, uvL * 0.9) * 0.9 + 0.03, pelado * 0.85);
  diffuseColor.rgb *= 0.82 + 0.3 * mug;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.12, 0.05), chorro * 0.45);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.075, 0.035), linea * 0.8);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.28, 0.75, smoothstep(0.35, 0.7, nL(vL.xz * 3.1 + vL.y * 5.0)));');
  };
  return m;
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
    const lista = [...lanchasBC(), ...agua.slice(0, MOVIL ? 45 : 420), ...arena.slice(0, MOVIL ? 25 : 260)], mats = fibra();
    this.mallas = []; this.chalecos = []; this.tripulacion = [];
    for (let v = 0; v < 6; v++) {
      const mias = lista.filter(o => Math.floor(azar(o[3], 9) * 6) === v); if (!mias.length) continue;
      const nombre = rotulo(v), letra = new THREE.InstancedMesh(nombre.geometry, nombre.material, mias.length);
      for (const im of [new THREE.InstancedMesh(modelo(v), mats, mias.length), letra]) { im.castShadow = im !== letra; im.userData.letra = im === letra; im.receiveShadow = true; im.userData.lista = mias; im.frustumCulled = false; this.grupo.add(im); this.mallas.push(im); }
    }
    this.poner(0);
    // chalecos salvavidas (modelo escaneado, Poly Haven CC0) tirados en el piso de las lanchas
    new GLTFLoader().load('g/obj/chaleco/chaleco.gltf', (g) => {
      g.scene.updateMatrixWorld(true);
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        const geo = o.geometry.clone().applyMatrix4(o.matrixWorld); geo.computeBoundingBox(); const t0 = geo.boundingBox.getSize(new THREE.Vector3()); if (t0.y > Math.min(t0.x, t0.z)) geo.rotateX(-Math.PI / 2); geo.computeBoundingBox(); const bb = geo.boundingBox; geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
        for (const base of this.mallas.filter((m) => !m.userData.letra)) {
          const im = new THREE.InstancedMesh(geo, o.material, MOVIL ? 16 : 50); im.frustumCulled = false; this.grupo.add(im); this.chalecos.push([im, base]);
        }
      });
      this.poner(0);
    });
    // gente a bordo de algunas
    for (const [x, z, g, s] of lista) if (alturaEn(x, z) < -0.3 && azar(s, 21) < 0.3 && this.tripulacion.length < 90) { const u = -1.6 + azar(s, 22) * 3; this.tripulacion.push([x + Math.cos(g) * u, z - Math.sin(g) * u, ['Male_Adult_04', 'Male_Adult_12', 'Male_Adult_18', 'Female_Adult_07'][Math.floor(azar(s, 23) * 4)], g + azar(s, 24) * 6, false, 0.2]); }
    // muelles de tablas sobre pilotes
    const piezas = [], pilotes = [];
    const muelle = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 2 || L > 120) return; const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L; for (let u = 0; u < L; u += 0.3) piezas.push([a[0] + dx * u, a[1] + dz * u, Math.atan2(-dz, dx), u]); for (let u = 0; u < L; u += 2.4) for (const l of [-0.75, 0.75]) pilotes.push([a[0] + dx * u - dz * l, a[1] + dz * u + dx * l]); };
    for (const m of muelles) { const p = m.p || m; if (!Array.isArray(p) || m.t === 'breakwater' || (p[0] < -5500 && p[1] < -39500)) continue; for (let k = 0; k + 3 < p.length; k += 2) muelle([p[k] / 10, p[k + 1] / 10], [p[k + 2] / 10, p[k + 3] / 10]); }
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
        M.compose(p.set(x, flota ? -0.24 + ola(x, z, t) : Math.max(h, 0) - 0.05, z), q, e); im.setMatrixAt(i, M);
      });
      im.instanceMatrix.needsUpdate = true;
    }
    const B = new THREE.Matrix4(), R = new THREE.Matrix4(), Y = new THREE.Vector3(0, 1, 0);
    for (const [im, base] of this.chalecos) {
      let n = 0; base.userData.lista.forEach((o, i) => { if (n >= im.instanceMatrix.count || !this.ojo || Math.hypot(o[0] - this.ojo.x, this.ojo.y, o[1] - this.ojo.z) > 80) return; base.getMatrixAt(i, B); for (let k = 0; k < 2; k++) { R.compose(p.set(0.9 + k * 0.55 + azar(o[3], 30 + k) * 0.4, 0.45, (azar(o[3], 32 + k) - 0.5) * 0.7), q.setFromAxisAngle(Y, azar(o[3], 34 + k) * 6.28), e); im.setMatrixAt(n++, M.multiplyMatrices(B, R)); } });
      im.count = n;
      im.instanceMatrix.needsUpdate = true;
    }
  }
  actualizar(t, cam) { this.ojo = cam.position; if (cam.position.y < 400 && (this.k = (this.k || 0) + 1) % 2 === 0) this.poner(t); }
}
