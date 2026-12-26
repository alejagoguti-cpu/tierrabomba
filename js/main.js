import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { cargarGeo, G, aEscena, alturaEn, sol } from './geo.js';
import { Terreno } from './terreno.js';
import { Agua } from './agua.js';
import { Controles } from './controles.js';
import { Casas } from './casas.js';
import { Vias } from './vias.js';
import { Interiores } from './interiores.js';
import { Calle } from './calle.js';
import { Vida } from './vida.js';
import { Acabado } from './post.js';
import { Arboles } from './arboles.js';
import { cargarPBR } from './pbr.js';

const $ = (s) => document.querySelector(s);
const q = new URLSearchParams(location.search);
const estado = $('#carga');
const dice = (t) => { if (estado) estado.textContent = t; };

const LUGARES = [
  ['Toda la isla', -75.5665, 10.3385, 9000, 0.9, 0.62],
  ['Bocachica', -75.5818, 10.3198, 900, 0.5, 0.45],
  ['Fuerte San Fernando', -75.5810, 10.3192, 420, 0.9, 0.4],
  ['Caño del Oro', -75.5500, 10.3375, 900, 2.2, 0.45],
  ['Punta Arena', -75.5389, 10.3585, 1000, 2.6, 0.45],
  ['Humedal y manglar del norte', -75.5780, 10.3810, 1600, 0.2, 0.55],
];

async function iniciar() {
  dice('Leyendo el relieve…');
  await cargarGeo();
  dice('Cargando materiales…');
  await cargarPBR();
  const canvas = $('#c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, q.has('cal') ? [1, 1.5, 2][+q.get('cal')] : 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.5;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const escena = new THREE.Scene();
  // acabado de Unicentro (sombra en rincones, resplandor, revelado fílmico y nitidez), solo a pie
  const acabado = new Acabado(renderer, 1), medida = new THREE.Vector2();
  acabado.U.uClaro.value = 1;
  const ajustar = () => { renderer.getDrawingBufferSize(medida); acabado.medida(medida.x, medida.y); };
  ajustar();
  const cam = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 1, 90000);
  escena.fog = new THREE.FogExp2(0xa9c4d8, 0.000045);

  // cielo con el sol real de Bogota... de Cartagena: lat 10.34, lon -75.57, UTC-5
  const cielo = new Sky(); cielo.scale.setScalar(40000); escena.add(cielo);
  const su = cielo.material.uniforms;
  su.turbidity.value = 5; su.rayleigh.value = 1.4; su.mieCoefficient.value = 0.004; su.mieDirectionalG.value = 0.82;
  const luzSol = new THREE.DirectionalLight(0xfff1dc, 3.2);
  luzSol.castShadow = true; luzSol.shadow.mapSize.set(2048, 2048);
  const sc = luzSol.shadow.camera; sc.near = 1; sc.far = 900; sc.left = sc.bottom = -170; sc.right = sc.top = 170;
  luzSol.shadow.bias = -0.0004; luzSol.shadow.normalBias = 0.6;
  escena.add(luzSol, luzSol.target);
  const hemi = new THREE.HemisphereLight(0xdde6ee, 0x8f7e5e, 0.55); escena.add(hemi);
  const pm = new THREE.PMREMGenerator(renderer);
  const sunV = new THREE.Vector3();
  const mundo = { hora: +(q.get('h') || 9.5), dia: new Date(Date.UTC(2026, 11, 26)) };
  let pmTimer = 0;
  function ponerSol() {
    const h = mundo.hora, f = new Date(mundo.dia.getTime() + (h + 5) * 3600e3);
    const s = sol(f, 10.34, -75.57);
    // azimut desde el norte hacia el este; +x este, -z norte
    sunV.set(Math.sin(s.az) * Math.cos(s.el), Math.sin(s.el), -Math.cos(s.az) * Math.cos(s.el));
    su.sunPosition.value.copy(sunV);
    const el = Math.max(s.el, -0.1), dia = Math.min(1, Math.max(0, (Math.sin(el) + 0.06) / 0.5));
    luzSol.intensity = 2.5 * Math.pow(dia, 0.8); luzSol.color.setHSL(0.09, 0.5 + (1 - dia) * 0.4, 0.55 + dia * 0.4);
    hemi.intensity = 0.10 + 0.42 * dia;
    escena.fog.color.setRGB(0.66 * dia + 0.03, 0.77 * dia + 0.04, 0.86 * dia + 0.07);
    renderer.toneMappingExposure = 0.2 + 0.2 * dia; luzSol.userData.exp = renderer.toneMappingExposure;
    clearTimeout(pmTimer);
    pmTimer = setTimeout(() => {
      const ant = escena.environment;
      const esc = new THREE.Scene(); const sk = new Sky(); sk.scale.setScalar(10000); esc.add(sk);
      Object.keys(su).forEach(k => { sk.material.uniforms[k].value = su[k].value; });
      const rt = pm.fromScene(esc); escena.environment = rt.texture; escena.environmentIntensity = 0.35 + 0.3 * dia;
      if (ant && escena.userData.rt) escena.userData.rt.dispose(); escena.userData.rt = rt;
      sk.material.dispose();
    }, 120);
  }
  ponerSol();

  dice('Armando el relieve…');
  const terreno = new Terreno(escena, renderer);
  const agua = new Agua(escena);
  dice('Levantando las casas…');
  const [casasD, viasD] = await Promise.all([fetch('datos/casas.json').then(r => r.json()), fetch('datos/vias.json').then(r => r.json())]);
  const casas = new Casas(escena, casasD, viasD);
  const vias = new Vias(escena, viasD, casas);
  const arboles = new Arboles(escena, renderer, { sol: luzSol, hemi });
  const ctl = new Controles(cam, canvas, terreno);
  ctl.colision = (a, b, c, d) => casas.colision(a, b, c, d);
  const interiores = new Interiores(escena, casas);
  ctl.piso = (x, z) => interiores.suelo(x, z);
  const calle = new Calle(escena, casas, viasD);
  vias.andenes(calle.zx, calle.zz, calle.R);
  const vida = new Vida(escena, casas, viasD);
  const mundoObj = { vida, calle, interiores, vias, arboles, casas, escena, cam, renderer, terreno, agua, ctl, mundo, luzSol, ponerSol, G };

  // sombra: sigue a la camara (solo cuando esta cerca del suelo)
  function sombra() {
    const fx = ctl.modo === 'caminar' ? cam.position.x : ctl.t.x, fz = ctl.modo === 'caminar' ? cam.position.z : ctl.t.z;
    const alt = cam.position.y;
    luzSol.castShadow = alt < 700 && sunV.y > 0.05;
    const medio = ctl.modo === 'caminar' ? 32 : 170;
    if (sc.right !== medio) { sc.left = sc.bottom = -medio; sc.right = sc.top = medio; sc.updateProjectionMatrix(); luzSol.shadow.normalBias = medio < 100 ? 0.035 : 0.6; luzSol.shadow.bias = medio < 100 ? -0.00015 : -0.0004; }
    luzSol.position.set(fx + sunV.x * 500, Math.max(alturaEn(fx, fz), 0) + sunV.y * 500, fz + sunV.z * 500);
    luzSol.target.position.set(fx, Math.max(alturaEn(fx, fz), 0), fz); luzSol.target.updateMatrixWorld();
  }

  const pintar = () => { if (ctl.modo === 'caminar' && !q.has('plano')) { acabado.U.uExp.value = renderer.toneMappingExposure * 2.5; acabado.dibujar(escena, cam); renderer.setRenderTarget(null); } else renderer.render(escena, cam); };

  // vista inicial
  const [lx, lz] = aEscena(LUGARES[0][1], LUGARES[0][2]);
  ctl.t.set(lx, 0, lz); ctl.dist = 12500; ctl.yaw = 0.55; ctl.pitch = 0.55;
  if (q.has('v')) { const L = LUGARES[+q.get('v')]; const [x, z] = aEscena(L[1], L[2]); ctl.t.set(x, 0, z); ctl.dist = L[3]; ctl.yaw = L[4]; ctl.pitch = L[5]; }

  // interfaz
  const sel = $('#lugares');
  LUGARES.forEach((L, i) => { const o = document.createElement('option'); o.value = i; o.textContent = L[0]; sel.appendChild(o); });
  sel.addEventListener('change', () => { const L = LUGARES[+sel.value]; const [x, z] = aEscena(L[1], L[2]); if (ctl.modo === 'caminar') ctl.volar(); ctl.irA(x, z, L[3], L[4], L[5], 2.4); sel.blur(); });
  $('#modo').addEventListener('click', () => { ctl.alternar(); });
  const hs = $('#hora'), ht = $('#horat');
  const fmt = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
  hs.value = mundo.hora; ht.textContent = fmt(mundo.hora);
  hs.addEventListener('input', () => { mundo.hora = +hs.value; ht.textContent = fmt(mundo.hora); ponerSol(); });
  $('#foto').addEventListener('click', () => { pintar(); const a = document.createElement('a'); a.download = 'tierra-bomba.png'; a.href = canvas.toDataURL('image/png'); a.click(); });

  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); ajustar(); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); });

  let t0 = performance.now(), tt = 0, ya = false, ojo = 1;
  function cuadro(dtForzado) {
    const t1 = performance.now(); const dt = dtForzado ?? Math.min(0.1, (t1 - t0) / 1000); t0 = t1; tt += dt;
    ctl.actualizar(dt); terreno.actualizar(cam, dt);
    const enCasa = ctl.modo === 'caminar' && interiores.suelo(cam.position.x, cam.position.z) !== null;
    if (ctl.modo === 'caminar') interiores.actualizar(cam.position.x, cam.position.z, dt);
    ojo += ((enCasa ? 1.75 : 1) - ojo) * Math.min(1, dt * 2.5);      // el ojo se acostumbra a la penumbra
    renderer.toneMappingExposure = luzSol.userData.exp * ojo; agua.actualizar(tt, cam); arboles.actualizar(cam, dt); casas.actualizar(cam); calle.actualizar(cam, tt); vida.actualizar(cam, dt, ctl.modo === 'caminar'); sombra();
    pintar();
    $('#info').textContent = ctl.modo === 'caminar' ? `A pie · ${Math.max(0, alturaEn(cam.position.x, cam.position.z)).toFixed(0)} m s. n. m.` : `Vuelo · ${(cam.position.y).toFixed(0)} m de altura`;
    if (!ya && terreno.listo()) { ya = true; document.body.classList.add('listo'); }
  }
  renderer.setAnimationLoop(() => cuadro());
  window.__visor = {
    M: mundoObj, cuadro,
    poner(ojo, mira) { ctl.anim = null; ctl.modo = 'vuelo'; const o = new THREE.Vector3(...ojo), m = new THREE.Vector3(...mira); ctl.t.copy(m); const d = o.clone().sub(m); ctl.dist = d.length(); ctl.yaw = Math.atan2(d.x, d.z); ctl.pitch = Math.asin(d.y / ctl.dist); },
    irA(i) { const L = LUGARES[i]; const [x, z] = aEscena(L[1], L[2]); ctl.t.set(x, 0, z); ctl.dist = L[3]; ctl.yaw = L[4]; ctl.pitch = L[5]; },
    verCasa(k, dist = 9, alto = 1.7) { const c = casas.lista[k]; const [x, z] = c.pts[0]; let cx = 0, cz = 0; c.pts.forEach(p => { cx += p[0]; cz += p[1]; }); cx /= c.pts.length; cz /= c.pts.length;
      const [d, vx, vz] = casas.cercaVia(cx, cz, 80); let dx = (d < 1e8 ? vx - cx : 1), dz = (d < 1e8 ? vz - cz : 0); const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      ctl.caminar(cx + dx * dist, cz + dz * dist); ctl.yaw = Math.atan2(dx, dz); ctl.pitch = 0.02; return [cx, cz, c.ar, casas.triangulos]; },
    casasAbiertas() { return casas.lista.filter(c => c.int && c.int.puerta); },
    caminarEn(lon, lat, yaw = 0) { const [x, z] = aEscena(lon, lat); ctl.caminar(x, z); ctl.yaw = yaw; },
  };
  dice('');
}
iniciar().catch(e => { console.error(e); const c = $('#carga'); if (c) c.textContent = 'No se pudo cargar: ' + e.message; });
