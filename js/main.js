import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { cargarGeo, G, aEscena, alturaEn, sol, nivelar, aplanar, barrancos, emparejar } from './geo.js';
import { Terreno } from './terreno.js';
import { Agua } from './agua.js';
import { Controles } from './controles.js';
import { Casas } from './casas.js';
import { Vias } from './vias.js';
import { Interiores } from './interiores.js';
import { Calle } from './calle.js';
import { cargarFuertes } from './fuerte.js';
import { Cano, ocupaCano } from './cano.js';
import { Pueblo, ocupaPueblo, obrasPueblo, MUELLE } from './pueblo.js';
import { estudiantes } from './colegio.js';
import { separar } from './separar.js';
import { cargarCiudad } from './ciudad.js';
import { construirBocachica } from './bocachica.js';
import { preparar, construir, enSitio, SITIOS } from './equip.js';
import { Vida } from './vida.js';
import { sembrarMonte } from './monte.js';
import { Lanchas } from './lanchas.js';
import { Rapidas } from './rapidas.js';
import { Porches } from './porches.js';
import { ferry } from './ferry.js';
import { Acabado } from './post.js';
import { Arboles } from './arboles.js';
import { PUNTOS, crearRotulos } from './rotulos.js';
import { cargarPBR } from './pbr.js';
import { MOVIL, achicar } from './movil.js';

const $ = (s) => document.querySelector(s);
const q = new URLSearchParams(location.search);
const estado = $('#carga');
const dice = (t) => { if (estado) estado.textContent = t; };

// vista de toda la isla (norte arriba) y los cinco lugares principales
const LUGARES = [
  ['Toda la isla', 100, -1350, innerWidth < innerHeight ? 13500 : 8600, 0, 0.98, true],
  ...PUNTOS.map(([n, x, z, d, yaw, pitch]) => [n, x, z, d, yaw, pitch, true]),
];

async function iniciar() {
  dice('Leyendo el relieve…');
  await cargarGeo();
  for (const f of await (await fetch('datos/fuertes.json')).json()) if (f.caja) nivelar(f.caja, f.tierra);
  barrancos();
  const calc = await (await fetch('datos/calcado.json')).json();
  emparejar(calc.casas.map(d => d.p), (await (await fetch('datos/fuertes.json')).json()).map(f => f.caja).filter(Boolean));
  aplanar(2334, -541, 36);   // plaza de la iglesia de Caño del Oro
  aplanar(-1022, -4728, 46, 26);   // patio del colegio de Tierra Bomba
  dice('Cargando materiales…');
  await cargarPBR();
  const canvas = $('#c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, q.has('cal') ? [1, 1.5, 2][+q.get('cal')] : MOVIL ? 1.6 : 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.5;
  renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = !MOVIL; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // si el celular le quita la memoria gráfica a la página, se recarga (si no, quedan manchas grises)
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); dice('Recargando…'); setTimeout(() => location.reload(), 1200); });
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
  luzSol.castShadow = true; luzSol.shadow.mapSize.setScalar(MOVIL ? 1024 : 2048);
  const sc = luzSol.shadow.camera; sc.near = 1; sc.far = 900; sc.left = sc.bottom = -170; sc.right = sc.top = 170;
  luzSol.shadow.bias = -0.0004; luzSol.shadow.normalBias = 0.6;
  escena.add(luzSol, luzSol.target);
  const hemi = new THREE.HemisphereLight(0xdde6ee, 0x8f7e5e, 0.55); escena.add(hemi);
  const pm = new THREE.PMREMGenerator(renderer);
  const sunV = new THREE.Vector3();
  const mundo = { hora: +(q.get('h') || 9.5), dia: new Date(Date.UTC(2026, 11, 26)) };
  // cielo fotográfico con nubes (Poly Haven): es el fondo y también la luz que llega de todos lados
  const fondo = await new RGBELoader().setDataType(THREE.FloatType).loadAsync('g/cielo/nubes.hdr');
  fondo.mapping = THREE.EquirectangularReflectionMapping;
  const tope = fondo.clone(); tope.image = { width: fondo.image.width, height: fondo.image.height, data: fondo.image.data.map(v => Math.min(v, 6)) }; tope.needsUpdate = true;   // el disco del sol lo pone la luz direccional
  escena.environment = pm.fromEquirectangular(tope).texture; tope.dispose();
  escena.background = fondo; cielo.visible = false;
  function ponerSol() {
    const h = mundo.hora, f = new Date(mundo.dia.getTime() + (h + 5) * 3600e3);
    const s = sol(f, 10.34, -75.57);
    // azimut desde el norte hacia el este; +x este, -z norte
    sunV.set(Math.sin(s.az) * Math.cos(s.el), Math.sin(s.el), -Math.cos(s.az) * Math.cos(s.el));
    const el = Math.max(s.el, -0.1), dia = Math.min(1, Math.max(0, (Math.sin(el) + 0.06) / 0.5));
    luzSol.intensity = 2.7 * Math.pow(dia, 0.8); luzSol.color.setHSL(0.09, 0.45 + (1 - dia) * 0.45, 0.62 + dia * 0.3);
    hemi.intensity = 0.04 + 0.08 * dia;
    const giro = 0.595 - Math.atan2(sunV.z, sunV.x);              // el sol de la foto queda donde va el de verdad
    escena.backgroundRotation.set(0, giro, 0); escena.environmentRotation.set(0, giro, 0);
    escena.backgroundIntensity = 0.12 + 0.95 * dia; escena.environmentIntensity = 0.14 + 0.98 * dia;
    escena.fog.color.setRGB(0.52 * dia + 0.02, 0.57 * dia + 0.03, 0.63 * dia + 0.05);
    renderer.toneMappingExposure = 0.42 + 0.27 * dia; luzSol.userData.exp = renderer.toneMappingExposure;
  }
  ponerSol();

  dice('Armando el relieve…');
  const terreno = new Terreno(escena, renderer, calc.casas);
  const agua = new Agua(escena);
  dice('Levantando las casas…');
  const [casasD, viasD] = await Promise.all([fetch('datos/casas.json').then(r => r.json()), fetch('datos/vias.json').then(r => r.json())]);
  // donde los techos ya se calcaron uno por uno sobre la foto, mandan esos y no las huellas automáticas
  const hechas = new Set(calc.celdas.map(([r, c]) => c + ',' + r));
  const enCalco = (d) => { let x = 0, z = 0; for (let k = 0; k < d.p.length; k += 2) { x += d.p[k]; z += d.p[k + 1]; } const n = d.p.length / 2; return hechas.has(Math.floor((x / n / 10 - 2020) / 90) + ',' + Math.floor((z / n / 10 + 960) / 70)); };
  const calcadas = calc.casas.map(d => ({ p: d.p, c: [150, 140, 125], s: 1, a: d.a, tec: d.t, pisos: d.n, ...('vm'.includes(d.t) ? { tipo: 'aula', color: [0.80, 0.50, 0.08] } : {}) }));
  // las de dos pisos que se ven en las fotos de dron junto a la iglesia
  for (const [x, z] of [[2364, -531], [2369, -580]]) { let m = null, md = 1e9; for (const d of calcadas) { const h = Math.hypot((d.p[0] + d.p[4]) / 20 - x, (d.p[1] + d.p[5]) / 20 - z); if (h < md) { md = h; m = d; } } m.pisos = 2; }
  // al norte de z = -5790 ya no es la isla sino Bocagrande: ahí no van casas de pueblo
  const isla = (d) => d.p[1] / 10 > -5790;
  const todas = casasD.filter(d => isla(d) && !enCalco(d)).concat(calcadas);
  const fuertes = await cargarFuertes(escena);
  const casas = new Casas(escena, separar(preparar(todas, viasD, (x, z) => fuertes.contiene(x, z) || ocupaCano(x, z) || ocupaPueblo(x, z)), obrasPueblo()), viasD);
  const verSitios = construir(escena, casas);
  const cano = new Cano(escena); casas.bardas.push(...cano.muros);
  const pueblo = new Pueblo(escena); casas.bardas.push(...pueblo.muros);
  const verCiudad = await cargarCiudad(escena, casas);
  construirBocachica(escena);
  casas.bardas.push(...fuertes.muros); fuertes.muros = { push: (m) => casas.bardas.push(m) };
  const vias = new Vias(escena, viasD, casas);
  const arboles = new Arboles(escena, renderer, { sol: luzSol, hemi });
  const enPunta = (x, z) => x > -1450 && x < -480 && z > -4900 && z < -3900;   // ahí los árboles van donde la foto los muestra
  const arbPunta = await (await fetch('datos/arboles_punta.json')).json();
  arboles.veto = (x, z) => enPunta(x, z) || enSitio(x, z) || fuertes.contiene(x, z) || ocupaCano(x, z) || ocupaPueblo(x, z);
  const ctl = new Controles(cam, canvas, terreno);
  ctl.colision = (a, b, c, d) => casas.colision(a, b, c, d);
  const interiores = new Interiores(escena, casas);
  ctl.piso = (x, z) => fuertes.suelo(x, z) ?? cano.suelo(x, z) ?? pueblo.suelo(x, z) ?? interiores.suelo(x, z);
  const calle = new Calle(escena, casas, viasD);
  vias.andenes(calle.zx, calle.zz, calle.R);
  const vida = new Vida(escena, casas, viasD);
  for (const e of estudiantes()) vida.agregar(...e);
  // niños jugando en las canchas y gente en el muelle
  [[-1045, -4772], [-1036, -4765], [-1031, -4770], [-1050, -4763], [-1072, -4753], [-1067, -4748], [-1076, -4747]].forEach(([x, z], i) => vida.agregar(x, z, i % 2 ? 'Female_Child_01' : 'Male_Child_02', i * 1.7, false));
  [[-857, -4554, 'Male_Adult_04'], [-852, -4553, 'Female_Adult_07'], [-830, -4562.5, 'Male_Adult_18'], [-805, -4566.3, 'Female_Adult_14']].forEach(([x, z, m], i) => vida.agregar(x, z, m, i * 2.1, false));
  const monte = sembrarMonte(casas, viasD, (x, z) => enPunta(x, z) || fuertes.contiene(x, z) || ocupaCano(x, z) || ocupaPueblo(x, z));
  const enBocachica = (a) => a[0] > -1700 && a[0] < -850 && a[1] > 950 && a[1] < 1800;
  const todosArb = monte.filter((a, i) => !enBocachica(a) || i % 3 === 0).concat(arbPunta.filter(a => alturaEn(a[0], a[1]) > 0.7 && !ocupaPueblo(a[0], a[1]) && !enSitio(a[0], a[1])));
  arboles.agregar(MOVIL ? todosArb.filter((_, i) => i % 2 === 0) : todosArb);
  const muellesD = await (await fetch('datos/muelles.json')).json();
  const lanchas = new Lanchas(escena, casas, muellesD, (x, z) => fuertes.contiene(x, z));
  for (const t of lanchas.tripulacion) vida.agregar(...t);
  const rapidas = new Rapidas(escena, vida);
  { const { a, b } = MUELLE, g = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); ferry(escena, vida, b[0] + 9, b[1] + 1.5, g); }
  const porches = new Porches(escena, casas, viasD, vida);
  const mundoObj = { fuertes, vida, calle, interiores, vias, arboles, casas, escena, cam, renderer, terreno, agua, ctl, mundo, luzSol, ponerSol, G };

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

  const pintar = () => { if (ctl.modo === 'caminar' && !MOVIL && !q.has('plano')) { acabado.U.uExp.value = renderer.toneMappingExposure * 2.15; acabado.dibujar(escena, cam); renderer.setRenderTarget(null); } else renderer.render(escena, cam); };

  // vista inicial
  ctl.t.set(LUGARES[0][1], 0, LUGARES[0][2]); [ctl.dist, ctl.yaw, ctl.pitch] = LUGARES[0].slice(3, 6);
  const rotulos = crearRotulos(ctl, cam);
  if (q.has('v')) { const L = LUGARES[+q.get('v')]; const [x, z] = L[6] ? [L[1], L[2]] : aEscena(L[1], L[2]); ctl.t.set(x, 0, z); ctl.dist = L[3]; ctl.yaw = L[4]; ctl.pitch = L[5]; }

  // interfaz
  for (const S of SITIOS) LUGARES.push([S.corto, ...(S.xz ? [S.x, S.z] : S.ll), S.tipo === 'cancha' ? 75 : 55, Math.atan2(-S.vx, -S.vz) + 0.45, 0.42, !!S.xz]);
  for (const f of fuertes.lista) LUGARES.push([f.corto, ...f.p.reduce((s, q) => [s[0] + q[0], s[1] + q[1]], [0, 0]).map(v => v / f.p.length), f.patio ? 150 : 110, 1.1, 0.55, true, f.patio ? [f.x + 4, f.z + 16, 0.3] : null]);
  LUGARES.push(['Colegio de Tierra Bomba (como en la foto)', -1025.7, -4737.8, 36.2, 0.414, 0.03, true]);
  LUGARES.push(['Canchas de Tierra Bomba', -1052, -4762, 100, 0.414, 0.55, true]);
  LUGARES.push(['Corregimiento de Tierra Bomba (muelle)', -850, -4560, 130, Math.PI / 2 + 0.3, 0.34, true]);
  LUGARES.push(['Iglesia de Caño del Oro', 2344, -549, 45, -0.66, 0.42, true], ['Ruina gótica (Caño del Oro)', 2486, -538, 40, 1.45, 0.2, true]);
  if (verCiudad.inicio) LUGARES.push(['Cartagena: El Laguito (a pie)', verCiudad.inicio[0], verCiudad.inicio[1], 260, 0.2, 0.35, true, [verCiudad.inicio[0], verCiudad.inicio[1], 0.2]]);
  const sel = $('#lugares');
  LUGARES.forEach((L, i) => { const o = document.createElement('option'); o.value = i; o.textContent = L[0]; sel.appendChild(o); });
  sel.addEventListener('change', () => { const L = LUGARES[+sel.value]; const [x, z] = L[6] ? [L[1], L[2]] : aEscena(L[1], L[2]); if (ctl.modo === 'caminar') ctl.volar(); ctl.irA(x, z, L[3], L[4], L[5], 2.4); sel.blur(); if (L[7]) { setTimeout(() => { ctl.caminar(L[7][0], L[7][1]); ctl.yaw = L[7][2]; }, 2600); } });
  $('#modo').addEventListener('click', () => { ctl.alternar(); });
  const hs = $('#hora'), ht = $('#horat');
  const fmt = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
  hs.value = mundo.hora; ht.textContent = fmt(mundo.hora);
  hs.addEventListener('input', () => { mundo.hora = +hs.value; ht.textContent = fmt(mundo.hora); ponerSol(); });
  $('#foto').addEventListener('click', () => { pintar(); const a = document.createElement('a'); a.download = 'tierra-bomba.png'; a.href = canvas.toDataURL('image/png'); a.click(); });

  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); ajustar(); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); });

  const ultimaSombra = new THREE.Vector3(1e9, 0, 0); let cuentaSombra = 0;
  let t0 = performance.now(), tt = 0, ya = false, ojo = 1;
  function cuadro(dtForzado) {
    const t1 = performance.now(); const dt = dtForzado ?? Math.min(0.1, (t1 - t0) / 1000); t0 = t1; tt += dt;
    ctl.actualizar(dt); terreno.actualizar(cam, dt);
    const enCasa = ctl.modo === 'caminar' && interiores.suelo(cam.position.x, cam.position.z) !== null;
    if (ctl.modo === 'caminar') interiores.actualizar(cam.position.x, cam.position.z, dt);
    ojo += ((enCasa ? 1.75 : 1) - ojo) * Math.min(1, dt * 2.5);      // el ojo se acostumbra a la penumbra
    renderer.toneMappingExposure = luzSol.userData.exp * ojo; agua.actualizar(tt, cam); arboles.actualizar(cam, dt); casas.actualizar(cam, ctl.modo === 'caminar'); verSitios(cam); fuertes.actualizar(cam); cano.actualizar(cam); lanchas.actualizar(tt, cam); porches.actualizar(cam); rapidas.actualizar(tt, cam, 0.35 + 0.65 * Math.min(1, luzSol.intensity / 2.7), renderer.domElement.height); calle.actualizar(cam, tt); vida.actualizar(cam, dt, ctl.modo === 'caminar'); sombra();
    // en el celular las sombras se recalculan solo cuando la cámara se ha movido
    if (MOVIL && (cam.position.distanceTo(ultimaSombra) > Math.max(4, cam.position.y * 0.05) || ++cuentaSombra > 40)) { renderer.shadowMap.needsUpdate = true; ultimaSombra.copy(cam.position); cuentaSombra = 0; }
    rotulos(); verCiudad(cam);
    pintar();
    $('#info').textContent = ctl.modo === 'caminar' ? `A pie · ${Math.max(0, fuertes.suelo(cam.position.x, cam.position.z) ?? alturaEn(cam.position.x, cam.position.z)).toFixed(0)} m s. n. m.` : `Vuelo · ${(cam.position.y).toFixed(0)} m de altura`;
    if (!ya && terreno.listo()) { ya = true; document.body.classList.add('listo'); }
  }
  let revisa = 0;
  renderer.setAnimationLoop(() => { cuadro(); if (MOVIL && ++revisa % 45 === 1) achicar(escena); });
  window.__visor = {
    M: mundoObj, cuadro, lanchas, rapidas, porches,
    poner(ojo, mira) { ctl.anim = null; ctl.modo = 'vuelo'; const o = new THREE.Vector3(...ojo), m = new THREE.Vector3(...mira); ctl.t.copy(m); const d = o.clone().sub(m); ctl.dist = d.length(); ctl.yaw = Math.atan2(d.x, d.z); ctl.pitch = Math.asin(d.y / ctl.dist); },
    irA(i) { const L = LUGARES[i]; const [x, z] = L[6] ? [L[1], L[2]] : aEscena(L[1], L[2]); ctl.t.set(x, 0, z); ctl.dist = L[3]; ctl.yaw = L[4]; ctl.pitch = L[5]; },
    verCasa(k, dist = 9, alto = 1.7) { const c = casas.lista[k]; const [x, z] = c.pts[0]; let cx = 0, cz = 0; c.pts.forEach(p => { cx += p[0]; cz += p[1]; }); cx /= c.pts.length; cz /= c.pts.length;
      const [d, vx, vz] = casas.cercaVia(cx, cz, 80); let dx = (d < 1e8 ? vx - cx : 1), dz = (d < 1e8 ? vz - cz : 0); const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      ctl.caminar(cx + dx * dist, cz + dz * dist); ctl.yaw = Math.atan2(dx, dz); ctl.pitch = 0.02; return [cx, cz, c.ar, casas.triangulos]; },
    casasAbiertas() { return casas.lista.filter(c => c.int && c.int.puerta); },
    caminarEn(lon, lat, yaw = 0) { const [x, z] = aEscena(lon, lat); ctl.caminar(x, z); ctl.yaw = yaw; },
  };
  dice('');
}
iniciar().catch(e => { console.error(e); const c = $('#carga'); if (c) c.textContent = 'No se pudo cargar: ' + e.message; });
