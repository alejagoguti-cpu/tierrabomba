// Cartagena (Bocagrande, El Laguito, Castillogrande) en su propia página: no toca el visor de Tierra Bomba.
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { cargarGeo, G, aEscena, alturaEn, sol } from './geo.js';
import { Agua } from './agua.js';
import { Controles } from './controles.js';
import { cargarCiudad } from './cartagena_ciudad.js';
import { MOVIL } from './movil.js';

const $ = (s) => document.querySelector(s), q = new URLSearchParams(location.search), estado = $('#carga');
const dice = (t) => { if (estado) estado.textContent = t; };
const LUGARES = [
  ['Bocagrande desde la bahía', 1500, -6900, 2600, 0.15, 0.1],
  ['Bocagrande desde el aire', 1500, -7100, 900, 0.5, 0.62],
  ['El Laguito (a pie)', null, null, 300, 0.2, 0.35],
  ['Castillogrande desde el aire', 1500, -6450, 700, 0.3, 0.55],
];

async function iniciar() {
  dice('Leyendo el relieve…');
  await cargarGeo();
  const canvas = $('#c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, MOVIL ? 1.6 : 1.5)); renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.5;
  renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = !MOVIL; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setTimeout(() => location.reload(), 1200); });
  const escena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 1, 90000);
  escena.fog = new THREE.FogExp2(0xa9c4d8, 0.000045);
  const luzSol = new THREE.DirectionalLight(0xfff1dc, 3.2); luzSol.castShadow = true; luzSol.shadow.mapSize.setScalar(MOVIL ? 1024 : 2048);
  const sc = luzSol.shadow.camera; sc.near = 1; sc.far = 900; sc.left = sc.bottom = -170; sc.right = sc.top = 170; luzSol.shadow.bias = -0.0004; luzSol.shadow.normalBias = 0.6;
  escena.add(luzSol, luzSol.target); const hemi = new THREE.HemisphereLight(0xdde6ee, 0x8f7e5e, 0.55); escena.add(hemi);
  const pm = new THREE.PMREMGenerator(renderer), sunV = new THREE.Vector3(), mundo = { hora: +(q.get('h') || 9.5), dia: new Date(Date.UTC(2026, 11, 26)) };
  dice('Cargando el cielo…');
  const fondo = await new RGBELoader().setDataType(THREE.FloatType).loadAsync('g/cielo/nubes.hdr'); fondo.mapping = THREE.EquirectangularReflectionMapping;
  const tope = fondo.clone(); tope.image = { width: fondo.image.width, height: fondo.image.height, data: fondo.image.data.map(v => Math.min(v, 6)) }; tope.needsUpdate = true;
  escena.environment = pm.fromEquirectangular(tope).texture; tope.dispose(); escena.background = fondo;
  function ponerSol() {
    const h = mundo.hora, s = sol(new Date(mundo.dia.getTime() + (h + 5) * 3600e3), 10.4, -75.55);
    sunV.set(Math.sin(s.az) * Math.cos(s.el), Math.sin(s.el), -Math.cos(s.az) * Math.cos(s.el));
    const el = Math.max(s.el, -0.1), dia = Math.min(1, Math.max(0, (Math.sin(el) + 0.06) / 0.5));
    luzSol.intensity = 2.7 * Math.pow(dia, 0.8); luzSol.color.setHSL(0.09, 0.45 + (1 - dia) * 0.45, 0.62 + dia * 0.3); hemi.intensity = 0.04 + 0.08 * dia;
    const giro = 0.595 - Math.atan2(sunV.z, sunV.x); escena.backgroundRotation.set(0, giro, 0); escena.environmentRotation.set(0, giro, 0);
    escena.backgroundIntensity = 0.12 + 0.95 * dia; escena.environmentIntensity = 0.14 + 0.98 * dia;
    escena.fog.color.setRGB(0.52 * dia + 0.02, 0.57 * dia + 0.03, 0.63 * dia + 0.05); renderer.toneMappingExposure = 0.42 + 0.27 * dia;
  }
  ponerSol();

  // choques: los muros de los edificios (segmentos en una rejilla de 30 m)
  const bardas = { push(...ss) { for (const s of ss) bardas.l.push(s); }, l: [] };
  dice('Levantando Bocagrande…');
  const ver = await cargarCiudad(escena, { bardas });
  const rej = new Map(), K = 30, clave = (i, j) => i * 100003 + j;
  for (const s of bardas.l) { const x0 = Math.floor(Math.min(s[0], s[2]) / K), x1 = Math.floor(Math.max(s[0], s[2]) / K), z0 = Math.floor(Math.min(s[1], s[3]) / K), z1 = Math.floor(Math.max(s[1], s[3]) / K); for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = clave(i, j); (rej.get(k) || rej.set(k, []).get(k)).push(s); } }
  const dist = (s, px, pz) => { const dx = s[2] - s[0], dz = s[3] - s[1], t = Math.max(0, Math.min(1, ((px - s[0]) * dx + (pz - s[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(px - s[0] - dx * t, pz - s[1] - dz * t); };
  const choca = (x0, z0, x, z) => { for (const s of rej.get(clave(Math.floor(x / K), Math.floor(z / K))) || []) { const d = dist(s, x, z); if (d < 0.45 && d < dist(s, x0, z0) - 1e-5) return true; } return false; };
  const agua = new Agua(escena);
  const ctl = new Controles(cam, canvas, null);
  ctl.colision = (a, b, c, d) => choca(a, b, c, d) ? (!choca(a, b, c, b) ? [c, b] : !choca(a, b, a, d) ? [a, d] : [a, b]) : [c, d];

  const lug = $('#lugares'); LUGARES.forEach((L, i) => { const o = document.createElement('option'); o.value = i; o.textContent = L[0]; lug.appendChild(o); });
  const ir = (i) => { const L = LUGARES[i]; if (ctl.modo === 'caminar') ctl.volar(); const [x, z] = L[1] === null ? ver.inicio : [L[1], L[2]]; ctl.irA(x, z, L[3], L[4], L[5], 2.4); if (L[1] === null) setTimeout(() => { ctl.caminar(x, z); ctl.yaw = 0.2; }, 2600); };
  lug.addEventListener('change', () => { ir(+lug.value); lug.blur(); });
  ctl.t.set(LUGARES[0][1], 0, LUGARES[0][2]); [ctl.dist, ctl.yaw, ctl.pitch] = LUGARES[0].slice(3, 6); if (q.has('v')) { lug.value = q.get('v'); ir(+q.get('v')); }
  $('#modo').addEventListener('click', () => ctl.alternar());
  const hs = $('#hora'), ht = $('#horat'), fmt = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
  hs.value = mundo.hora; ht.textContent = fmt(mundo.hora); hs.addEventListener('input', () => { mundo.hora = +hs.value; ht.textContent = fmt(mundo.hora); ponerSol(); });
  $('#foto').addEventListener('click', () => { renderer.render(escena, cam); const a = document.createElement('a'); a.download = 'cartagena.png'; a.href = canvas.toDataURL('image/png'); a.click(); });
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); });

  let t0 = performance.now(), tt = 0, ya = false;
  function cuadro(dtForzado) {
    const t1 = performance.now(), dt = dtForzado ?? Math.min(0.1, (t1 - t0) / 1000); t0 = t1; tt += dt;
    ctl.actualizar(dt); agua.actualizar(tt, cam);
    const fx = ctl.modo === 'caminar' ? cam.position.x : ctl.t.x, fz = ctl.modo === 'caminar' ? cam.position.z : ctl.t.z, medio = ctl.modo === 'caminar' ? 40 : 200;
    luzSol.castShadow = cam.position.y < 700 && sunV.y > 0.05;
    if (sc.right !== medio) { sc.left = sc.bottom = -medio; sc.right = sc.top = medio; sc.updateProjectionMatrix(); luzSol.shadow.normalBias = medio < 100 ? 0.035 : 0.6; }
    luzSol.position.set(fx + sunV.x * 500, 1.3 + sunV.y * 500, fz + sunV.z * 500); luzSol.target.position.set(fx, 1.3, fz); luzSol.target.updateMatrixWorld();
    ver(cam); renderer.render(escena, cam);
    $('#info').textContent = ctl.modo === 'caminar' ? 'A pie' : `Vuelo · ${cam.position.y.toFixed(0)} m de altura`;
    if (!ya) { ya = true; document.body.classList.add('listo'); }
  }
  renderer.setAnimationLoop(() => cuadro());
  window.__visor = { cuadro, ctl, poner(ojo, mira) { ctl.anim = null; ctl.modo = 'vuelo'; const o = new THREE.Vector3(...ojo), m = new THREE.Vector3(...mira); ctl.t.copy(m); const d = o.clone().sub(m); ctl.dist = d.length(); ctl.yaw = Math.atan2(d.x, d.z); ctl.pitch = Math.asin(d.y / ctl.dist); } };
}
iniciar().catch(e => { console.error(e); const c = $('#carga'); if (c) c.textContent = 'No se pudo cargar: ' + e.message; });
