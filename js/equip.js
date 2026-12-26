// Colegios, iglesia y canchas de la isla. Las posiciones son de OpenStreetMap; el aspecto del colegio y la cancha sigue las fotos de Tierra Bomba.
import * as THREE from 'three';
import { alturaEn, aEscena } from './geo.js';

export const SITIOS = [
  { tipo: 'colegio', nombre: 'INSTITUCIÓN ETNOEDUCATIVA DE TIERRA BOMBA', corto: 'Colegio de Tierra Bomba', ll: [-75.54912, 10.36418] },
  { tipo: 'colegio', nombre: 'INSTITUCIÓN EDUCATIVA ASISCLO DE ÁVILA TORRES', corto: 'Colegio Asisclo (Bocachica)', ll: [-75.5796, 10.32497] },
  { tipo: 'colegio', nombre: 'GIMNASIO CRISTIANO DE BOCACHICA', corto: 'Gimnasio Cristiano (Bocachica)', ll: [-75.58198, 10.32393] },
  { tipo: 'colegio', nombre: 'INSTITUCIÓN EDUCATIVA SAN JOSÉ DE CAÑO DEL ORO', corto: 'Colegio de Caño del Oro', ll: [-75.54434, 10.34222], xz: [2458, -488], color: [0.80, 0.48, 0.03] },
  { tipo: 'colegio', nombre: 'FUNDACIÓN AMIGOS DEL MAR', corto: 'Fundación Amigos del Mar', ll: [-75.57528, 10.37778] },
  { tipo: 'cancha', corto: 'Cancha de Tierrabomba', ll: [-75.55451, 10.36516] },
  { tipo: 'cancha', corto: 'Placa de Caño del Oro', ll: [-75.54567, 10.34252], xz: [2303, -516], placa: true },
  { tipo: 'cancha', corto: 'Cancha sur de Caño del Oro', ll: [-75.54869, 10.33812] },
];
const MEDIO = { colegio: [15, 13], iglesia: [7, 11], cancha: [20, 13] };
const azar = (s, k) => { const x = Math.sin(s * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const P = (S, u, v) => [S.x + S.ux * u + S.vx * v, S.z + S.uz * u + S.vz * v];

// ubica cada sitio mirando a la calle, quita las casas que estorban y agrega aulas e iglesia como construcciones
export function preparar(casas, vias, veto = () => false) {
  for (const S of SITIOS) {
    [S.x, S.z] = S.xz || aEscena(...S.ll); [S.hu, S.hv] = S.placa ? [10, 7] : MEDIO[S.tipo];
    let md = 1e9, dx = 1, dz = 0, px = S.x, pz = S.z - 1;
    for (const v of vias) for (let k = 0; k + 3 < v.p.length; k += 2) {
      const ax = v.p[k] / 10, az = v.p[k + 1] / 10, bx = v.p[k + 2] / 10, bz = v.p[k + 3] / 10, ex = bx - ax, ez = bz - az, L = ex * ex + ez * ez; if (L < 9) continue;
      const t = Math.max(0, Math.min(1, ((S.x - ax) * ex + (S.z - az) * ez) / L)), d = Math.hypot(S.x - ax - ex * t, S.z - az - ez * t);
      if (d < md) { md = d; const l = Math.sqrt(L); dx = ex / l; dz = ez / l; px = ax + ex * t; pz = az + ez * t; }
    }
    // v se aleja de la calle
    let vx = -dz, vz = dx; if ((S.x - px) * vx + (S.z - pz) * vz < 0) { vx = -vx; vz = -vz; }
    Object.assign(S, { ux: dx, uz: dz, vx, vz });
    if (!S.xz && md < S.hv + 3 && md > 0.1) { const corre = S.hv + 3 - md; S.x += vx * corre; S.z += vz * corre; }   // que no quede encima de la calle
  }
  const dentro = (x, z) => SITIOS.some(S => Math.abs((x - S.x) * S.ux + (z - S.z) * S.uz) < S.hu + 4 && Math.abs((x - S.x) * S.vx + (z - S.z) * S.vz) < S.hv + 4);
  const quedan = casas.filter(d => { let x = 0, z = 0; for (let k = 0; k < d.p.length; k += 2) { x += d.p[k]; z += d.p[k + 1]; } const n = d.p.length / 2; return !dentro(x / n / 10, z / n / 10) && !veto(x / n / 10, z / n / 10); });
  const obra = (S, u, v, ancho, fondo, tipo) => {
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => P(S, u + a * ancho / 2, v + b * fondo / 2));
    quedan.push({ p: q.flatMap(([x, z]) => [Math.round(x * 10), Math.round(z * 10)]), c: [170, 170, 170], s: 1, a: ancho * fondo, tipo, f: [-S.vx, -S.vz], color: S.color });
  };
  for (const S of SITIOS) {
    if (S.tipo === 'colegio') { obra(S, -1, 7.5, 21, 7, 'aula'); obra(S, 10.5, -2.5, 7, 9.5, 'aula'); }
    if (S.tipo === 'iglesia') obra(S, 0, 1.5, 9, 15, 'iglesia');
  }
  return quedan;
}
export const enSitio = (x, z) => SITIOS.some(S => Math.abs((x - S.x) * S.ux + (z - S.z) * S.uz) < S.hu + 1 && Math.abs((x - S.x) * S.vx + (z - S.z) * S.vz) < S.hv + 1);

const lienzo = (w, h, f, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t; };
const mancha = (g, w, h, n, s) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${60 + azar(i, s) * 60},${45 + azar(i, s + 1) * 40},25,${0.03 + azar(i, s + 2) * 0.1})`; g.beginPath(); g.ellipse(azar(i, s + 3) * w, h - azar(i, s + 4) ** 2 * h, 2 + azar(i, s + 5) * 14, 2 + azar(i, s + 6) * 8, i, 0, 7); g.fill(); } };

// cercas, letrero, bandera, cancha, arcos, malla y gradería
export function construir(escena, casas) {
  casas.bardas = [];
  const est = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
  const muro = est('#cfcbbd'), azul = est('#2c5391'), verde = est('#2e6b48', { roughness: 0.6 }), blanco = est('#d8d8d2', { roughness: 0.5 }), cemento = est('#8d897e'), zinc = est('#7d8285', { metalness: 0.5, roughness: 0.55 });
  const cadena = lienzo(64, 64, (g) => { g.strokeStyle = '#8b9092'; g.lineWidth = 2.2; for (let i = -64; i < 128; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); } });
  const caja = (grupo, mat, w, h, d, x, y, z, giro = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.y = giro; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); grupo.add(m); return m; };
  const tubo = (grupo, mat, a, b, r) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length(), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 10), mat); m.position.copy(A.add(B).multiplyScalar(0.5)); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(L)); m.castShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); grupo.add(m); };
  const grupos = [];
  for (const S of SITIOS) {
    const G = new THREE.Group(); G.userData = { x: S.x, z: S.z }; escena.add(G); grupos.push(G);
    const h = (x, z) => Math.max(alturaEn(x, z), 0.05), giro = Math.atan2(-S.uz, S.ux), frente = Math.atan2(-S.vx, -S.vz);
    const tramo = (a, b, f) => { const A = P(S, ...a), B = P(S, ...b), L = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.max(1, Math.round(L / 2.5)); for (let i = 0; i < n; i++) f([A[0] + (B[0] - A[0]) * i / n, A[1] + (B[1] - A[1]) * i / n], [A[0] + (B[0] - A[0]) * (i + 1) / n, A[1] + (B[1] - A[1]) * (i + 1) / n], L / n, Math.atan2(-(B[1] - A[1]), B[0] - A[0]), i); };
    const u = S.hu, v = S.hv;
    if (S.tipo === 'colegio') {
      const malla = new THREE.MeshStandardMaterial({ map: cadena, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.4 });
      for (const [a, b] of [[[-u, -v], [-1.8, -v]], [[1.8, -v], [u, -v]], [[u, -v], [u, v]], [[u, v], [-u, v]], [[-u, v], [-u, -v]]]) tramo(a, b, (p, q, L, ang) => {
        const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, y = h(mx, mz);
        caja(G, muro, L + 0.02, 1.15, 0.16, mx, y + 0.5, mz, ang); tubo(G, azul, [p[0], h(...p), p[1]], [p[0], h(...p) + 2.45, p[1]], 0.06);
        const g = new THREE.PlaneGeometry(L, 1.2), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * L * 3, uv.getY(i) * 3.6);
        cadena.wrapS = cadena.wrapT = THREE.RepeatWrapping; const m = new THREE.Mesh(g, malla); m.position.set(mx, y + 1.68, mz); m.rotation.y = ang; G.add(m);
        casas.bardas.push([p[0], p[1], q[0], q[1]]);
      });
      // letrero pintado sobre el muro, a los dos lados de la entrada
      const palabras = S.nombre.split(' '), corte = Math.ceil(palabras.length / 2);
      [palabras.slice(0, corte).join(' '), palabras.slice(corte).join(' ')].forEach((texto, i) => {
        const t = lienzo(2048, 160, (g, w, a) => { g.fillStyle = '#d9d6ca'; g.fillRect(0, 0, w, a); g.fillStyle = '#a81f1c'; g.font = '900 116px Arial Narrow, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(texto, w / 2, a / 2 + 4, w - 40); mancha(g, w, a, 500, i + 3); });
        const [x, z] = P(S, i ? 8.4 : -8.4, -v - 0.095), m = new THREE.Mesh(new THREE.PlaneGeometry(12.8, 0.98), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 })); m.position.set(x, h(x, z) + 0.55, z); m.rotation.y = frente; G.add(m);
      });
      // bandera de Cartagena en su asta
      const [fx, fz] = P(S, -6, -3), y = h(fx, fz); tubo(G, blanco, [fx, y, fz], [fx, y + 6, fz], 0.05);
      const bandera = lienzo(300, 200, (g) => { g.fillStyle = '#c4202a'; g.fillRect(0, 0, 300, 200); g.fillStyle = '#f2c519'; g.fillRect(30, 26, 240, 148); g.fillStyle = '#1f7a47'; g.fillRect(80, 62, 140, 76); g.fillStyle = '#fff'; g.font = '56px serif'; g.textAlign = 'center'; g.fillText('✶', 150, 120); });
      const gb = new THREE.PlaneGeometry(1.5, 1, 14, 6), pb = gb.attributes.position; for (let i = 0; i < pb.count; i++) pb.setZ(i, 0.09 * Math.sin((pb.getX(i) + 0.75) * 5) * (pb.getX(i) + 0.75)); gb.computeVertexNormals(); gb.translate(0.75, 0, 0);
      const mb = new THREE.Mesh(gb, new THREE.MeshStandardMaterial({ map: bandera, side: THREE.DoubleSide, roughness: 0.8 })); mb.position.set(fx, y + 5.4, fz); mb.rotation.y = giro; G.add(mb);
    }
    if (S.tipo === 'cancha') {
      const w = S.placa ? 18 : 34, d = S.placa ? 11 : 20;
      const pasto = lienzo(1024, 600, (g, W, H) => { g.fillStyle = S.placa ? '#b9b2a0' : '#3f7a35'; g.fillRect(0, 0, W, H); for (let i = 0; i < 90000; i++) { g.fillStyle = S.placa ? 'rgba(90,80,65,.18)' : azar(i, 1) < 0.5 ? 'rgba(150,190,90,.35)' : 'rgba(20,45,15,.4)'; g.fillRect(azar(i, 2) * W, azar(i, 3) * H, 1.4, 3); } for (let i = 0; i < 10; i += 2) { g.fillStyle = 'rgba(0,0,0,.07)'; g.fillRect(i * W / 10, 0, W / 10, H); }
        g.strokeStyle = '#e8e8e2'; g.lineWidth = 5; g.strokeRect(22, 22, W - 44, H - 44); g.beginPath(); g.moveTo(W / 2, 22); g.lineTo(W / 2, H - 22); g.stroke(); g.beginPath(); g.arc(W / 2, H / 2, 82, 0, 7); g.stroke(); for (const x of [22, W - 172]) g.strokeRect(x, H / 2 - 130, 150, 260); mancha(g, W, H, 700, 9); });
      const g = new THREE.PlaneGeometry(w, d, 34, 20), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const [x, z] = P(S, p.getX(i), p.getY(i)); p.setXYZ(i, x, h(x, z) + 0.07, z); }
      g.computeVertexNormals(); const nrm = g.attributes.normal; if (nrm.getY(0) < 0) for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, -nrm.getX(i), -nrm.getY(i), -nrm.getZ(i));
      const cm = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: pasto, roughness: 0.95, side: THREE.DoubleSide })); cm.receiveShadow = true; G.add(cm);
      const red = lienzo(64, 64, (c) => { c.strokeStyle = '#e4e4de'; c.lineWidth = 2; c.strokeRect(0, 0, 64, 64); c.beginPath(); c.moveTo(32, 0); c.lineTo(32, 64); c.moveTo(0, 32); c.lineTo(64, 32); c.stroke(); }, [14, 7]); const matRed = new THREE.MeshStandardMaterial({ map: red, alphaTest: 0.3, side: THREE.DoubleSide });
      for (const s of [-1, 1]) {
        const pt = (a, y, fondo = 0) => { const [x, z] = P(S, s * (w / 2 - 0.4 + fondo), a); return [x, h(x, z) + y, z]; };
        for (const a of [-2.4, 2.4]) { tubo(G, blanco, pt(a, 0), pt(a, 2.1), 0.055); tubo(G, blanco, pt(a, 2.1), pt(a, 1.6, 1.1), 0.025); tubo(G, blanco, pt(a, 1.6, 1.1), pt(a, 0, 1.3), 0.025); }
        tubo(G, blanco, pt(-2.4, 2.1), pt(2.4, 2.1), 0.055);
        const [x, z] = P(S, s * (w / 2 + 0.75), 0), m = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.95), matRed); m.position.set(x, h(x, z) + 0.95, z); m.rotation.y = giro + Math.PI / 2; m.rotation.order = 'YXZ'; G.add(m);
      }
      // malla metálica verde de 3 m, con un paso en el frente
      const barras = [];
      for (const [a, b] of [[[-u, -v], [-2, -v]], [[2, -v], [u, -v]], [[u, -v], [u, v]], [[u, v], [-u, v]], [[-u, v], [-u, -v]]]) tramo(a, b, (p, q) => {
        const y = h(...p); const verde = S.placa ? azul : est('#2e6b48'); tubo(G, verde, [p[0], y, p[1]], [p[0], y + 3.1, p[1]], 0.04);
        for (let k = 0; k < 16; k++) { const t = k / 16, x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t; barras.push([x, h(x, z) + 1.55, z]); }
        for (const alt of [0.25, 1.1, 2.05, 2.95]) tubo(G, verde, [p[0], h(...p) + alt, p[1]], [q[0], h(...q) + alt, q[1]], 0.012);
        casas.bardas.push([p[0], p[1], q[0], q[1]]);
      });
      const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.006, 0.006, 3, 5), verde, barras.length), M = new THREE.Matrix4(); barras.forEach((b, i) => im.setMatrixAt(i, M.makeTranslation(...b))); im.computeBoundingSphere(); G.add(im);
      // gradería con techo de lámina
      if (!S.placa) {
      for (let k = 0; k < 3; k++) tramo([-9, d / 2 + 0.55 + k * 0.6], [9, d / 2 + 0.55 + k * 0.6], (p, q, L, ang) => { const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2; caja(G, k ? cemento : verde, L + 0.01, 0.36 * (k + 1), 0.6, mx, h(mx, mz) + 0.18 * (k + 1), mz, ang); });
      for (const a of [-9, -3, 3, 9]) for (const b of [d / 2 + 0.3, d / 2 + 2.3]) { const [x, z] = P(S, a, b), y = h(x, z); tubo(G, blanco, [x, y, z], [x, y + (b > d / 2 + 1 ? 3.5 : 3.0), z], 0.05); }
      tramo([-9.4, d / 2 + 1.3], [9.4, d / 2 + 1.3], (p, q, L, ang) => { const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, m = caja(G, zinc, L + 0.02, 0.05, 2.6, mx, h(mx, mz) + 3.28, mz, ang); m.rotateX(Math.atan2(0.5, 2) * ((Math.cos(ang) * S.vz - -Math.sin(ang) * S.vx) > 0 ? -1 : 1)); m.updateMatrix(); });
      }
    }
  }
  return (cam) => { for (const G of grupos) G.visible = Math.hypot(G.userData.x - cam.position.x, G.userData.z - cam.position.z) < 700; };
}
