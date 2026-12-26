// La gente y los animales de Bocachica. Modelos escaneados de Microsoft Rocketbox (MIT) con movimiento capturado en las personas.
// Los animales se mueven por sus huesos. Solo existen los que están cerca.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { alturaEn } from './geo.js';
import { SITIOS } from './equip.js';
import { MOVIL } from './movil.js';

const azar = (s, k) => { const x = Math.sin(s * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const ADULTOS = ['Male_Adult_04', 'Male_Adult_12', 'Male_Adult_18', 'Female_Adult_01', 'Female_Adult_07', 'Female_Adult_08', 'Female_Adult_14'];
const NINOS = ['Male_Child_02', 'Female_Child_01'];
// nombre, velocidad al andar (m/s), zancada (rad), cuadrúpedo
const ANIMALES = {
  Pig_Pink_01: [0.45, 0.42, true], Dog_Beagle_01: [0.9, 0.5, true], Dog_GermanShepard_01: [1.0, 0.5, true],
  Bird_Duck_Male_01: [0.35, 0.5, false], Bird_Duck_Female_01: [0.35, 0.5, false], Bird_Chicken_Brown_01: [0.3, 0.55, false], Bird_Chicken_White_01: [0.3, 0.55, false], Bird_Rooster_Brown_01: [0.3, 0.55, false],
};
const Y = new THREE.Vector3(0, 1, 0), eje = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();

export class Vida {
  constructor(escena, casas, vias) {
    this.escena = escena; this.casas = casas; this.vivos = new Map(); this.sitios = []; this.t = 0; this.modelos = {};
    this.sembrar(vias);
    const L = new GLTFLoader();
    this.listo = Promise.all([...ADULTOS, ...NINOS, ...Object.keys(ANIMALES)].map(async (n) => {
      const g = await L.loadAsync(`g/pe/${n}.glb`);
      g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; if (o.material.alphaTest) o.material.transparent = false; o.material.metalness = 0; } });
      this.modelos[n] = g;
    })).catch(e => console.error('gente', e));
  }

  agregar(x, z, mod, giro = 0, uniforme = false) { this.sitios.push({ x, z, mod, giro, uniforme, anda: false, fijo: true, s: this.sitios.length + 3 }); }

  // camisa blanca y falda o pantalón oscuro, pintados por altura sobre el cuerpo del modelo
  uniformar(cuerpo, mod) {
    this.unis = this.unis || new Map();
    cuerpo.traverse(o => {
      if (!o.isMesh || o.material.name !== 'body') return;
      let mm = this.unis.get(mod);
      if (!mm) {
        o.geometry.computeBoundingBox(); const alto = o.geometry.boundingBox.max.z, piernas = /Male/.test(mod) && !/Female/.test(mod) ? 0.06 : 0.3;
        mm = o.material.clone(); mm.customProgramCacheKey = () => 'uniforme-' + mod;
        mm.onBeforeCompile = (sh) => {
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = position;');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <map_fragment>', `#include <map_fragment>
          { float h = vB.z / ${alto.toFixed(1)}, l = 0.55 + 1.2 * dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
            if (h > 0.52 && h < 0.79 && abs(vB.x) < ${(alto * 0.17).toFixed(1)}) diffuseColor.rgb = vec3(0.62, 0.62, 0.60) * clamp(l, 0.7, 1.15);
            else if (h > ${piernas.toFixed(2)} && h <= 0.52 && abs(vB.x) < ${(alto * 0.16).toFixed(1)}) diffuseColor.rgb = vec3(0.045, 0.02, 0.05) * clamp(l, 0.6, 1.4); }`);
        };
        this.unis.set(mod, mm);
      }
      o.material = mm;
    });
  }

  libre(x, z) { return alturaEn(x, z) > 0.25 && !this.casas.ocupado(x, z, null) && !this.casas.ocupado(x + 0.4, z, null) && !this.casas.ocupado(x - 0.4, z, null) && !this.casas.ocupado(x, z + 0.4, null) && !this.casas.ocupado(x, z - 0.4, null); }

  sembrar(vias) {
    let s = 5;
    const zona = this.casas.lista.filter(c => c.int && c.int.puerta);
    for (const c of zona) {
      const d = c.int.puerta; s++;
      // alguien en la puerta de su casa
      if (azar(s, 1) < 0.22) { const x = d.x + d.nx * 1.0 - d.nz * 0.8, z = d.z + d.nz * 1.0 + d.nx * 0.8; if (this.libre(x, z)) this.sitios.push({ x, z, mod: azar(s, 2) < 0.28 ? NINOS[Math.floor(azar(s, 3) * 2)] : ADULTOS[Math.floor(azar(s, 3) * 7)], giro: Math.atan2(d.nx, d.nz) + (azar(s, 4) - 0.5) * 1.4, anda: false, s }); }
      // animales en los patios
      s++; const r = azar(s, 1);
      if (r < 0.34) {
        const x = d.x + d.nx * (1.6 + azar(s, 2) * 2) + (azar(s, 3) - 0.5) * 3, z = d.z + d.nz * (1.6 + azar(s, 2) * 2) + (azar(s, 4) - 0.5) * 3;
        const tipo = r < 0.07 ? 'pig' : r < 0.14 ? 'dog' : r < 0.23 ? 'duck' : 'hen';
        const n = tipo === 'duck' ? 2 + Math.floor(azar(s, 5) * 3) : tipo === 'hen' ? 2 + Math.floor(azar(s, 5) * 3) : 1;
        for (let i = 0; i < n; i++) {
          s++; const px = x + (azar(s, 1) - 0.5) * 1.8, pz = z + (azar(s, 2) - 0.5) * 1.8; if (!this.libre(px, pz)) continue;
          const mod = tipo === 'pig' ? 'Pig_Pink_01' : tipo === 'dog' ? (azar(s, 3) < 0.6 ? 'Dog_GermanShepard_01' : 'Dog_Beagle_01') : tipo === 'duck' ? (azar(s, 3) < 0.5 ? 'Bird_Duck_Male_01' : 'Bird_Duck_Female_01') : ['Bird_Chicken_Brown_01', 'Bird_Chicken_White_01', 'Bird_Rooster_Brown_01'][i === 0 && azar(s, 4) < 0.4 ? 2 : Math.floor(azar(s, 3) * 2)];
          this.sitios.push({ x: px, z: pz, mod, giro: azar(s, 6) * 6.283, anda: true, radio: 1.2 + azar(s, 7) * 2.5, s });
        }
      }
    }
    // niños en el patio de los colegios y en las canchas
    for (const S of SITIOS) { if (S.tipo === 'iglesia') continue; for (let i = 0; i < 9; i++) { s++; const u = (azar(s, 1) - 0.5) * S.hu * 1.3, v = S.tipo === 'colegio' ? -8 + azar(s, 2) * 9 : (azar(s, 2) - 0.5) * 16, x = S.x + S.ux * u + S.vx * v, z = S.z + S.uz * u + S.vz * v; if (this.libre(x, z)) this.sitios.push({ x, z, mod: i < 7 ? NINOS[i % 2] : ADULTOS[Math.floor(azar(s, 3) * 7)], giro: azar(s, 4) * 6.283, anda: false, s }); } }
    // gente que camina por las calles
    for (const v of vias) for (let k = 0; k + 3 < v.p.length; k += 2) {
      const x0 = v.p[k] / 10, z0 = v.p[k + 1] / 10, x1 = v.p[k + 2] / 10, z1 = v.p[k + 3] / 10, L = Math.hypot(x1 - x0, z1 - z0); s++;
      if (L < 8 || azar(s, 1) > 0.3 || !zona.some(c => Math.abs(c.bb[0] - x0) < 14 && Math.abs(c.bb[2] - z0) < 14)) continue;
      const lado = azar(s, 2) < 0.5 ? 0.9 : -0.9, dx = (x1 - x0) / L, dz = (z1 - z0) / L;
      const a = [x0 - dz * lado, z0 + dx * lado], b = [x1 - dz * lado, z1 + dx * lado];
      if (this.libre(a[0], a[1]) && this.libre((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) this.sitios.push({ x: a[0], z: a[1], a, b, L, mod: azar(s, 3) < 0.2 ? NINOS[Math.floor(azar(s, 4) * 2)] : ADULTOS[Math.floor(azar(s, 4) * 7)], giro: 0, anda: true, calle: true, s });
    }
  }

  crear(p) {
    const g = this.modelos[p.mod], persona = /Adult|Child/.test(p.mod), raiz = new THREE.Group(), cuerpo = clone(g.scene);
    raiz.add(cuerpo); this.escena.add(raiz);
    if (p.uniforme) { this.uniformar(cuerpo, p.mod); raiz.scale.setScalar(1.1); }
    const a = { p, raiz, x: p.x, z: p.z, giro: p.giro, fase: azar(p.s, 9) * 9, persona };
    if (persona) {
      a.mez = new THREE.AnimationMixer(cuerpo);
      const clip = g.animations.find(c => c.name === (p.calle ? 'walk' : 'idle')) || g.animations[0];
      const ac = a.mez.clipAction(clip); ac.play(); ac.time = azar(p.s, 10) * clip.duration;
      a.vel = p.calle ? (/Child/.test(p.mod) ? 0.95 : 1.15) : 0;
      if (p.calle) a.u = azar(p.s, 11) * p.L * 2;
    } else {
      const [vel, amp, cuatro] = ANIMALES[p.mod]; a.vel = vel; a.amp = amp; a.cuatro = cuatro; a.huesos = {};
      cuerpo.traverse(o => { if (!o.isBone) return; const n = o.name.replace(/^[a-z]+_/, ''); if (!a.huesos[n]) a.huesos[n] = { o, reposo: o.quaternion.clone() }; });
      a.espera = azar(p.s, 12) * 4; a.meta = null;
    }
    this.vivos.set(p, a);
  }
  quitar(a) { this.escena.remove(a.raiz); a.mez?.stopAllAction(); this.vivos.delete(a.p); }

  // gira un hueso alrededor de un eje del mundo, partiendo del reposo
  torcer(a, nombre, ejeMundo, ang) {
    const h = a.huesos[nombre]; if (!h) return;
    h.o.quaternion.copy(h.reposo); h.o.updateWorldMatrix(true, false);
    h.o.parent.getWorldQuaternion(q1); h.o.getWorldQuaternion(q2); q3.setFromAxisAngle(ejeMundo, ang);
    h.o.quaternion.copy(q1.invert().multiply(q3.multiply(q2)));
  }

  animal(a, dt, jx, jz) {
    const p = a.p; a.espera -= dt;
    const susto = Math.hypot(a.x - jx, a.z - jz) < (a.cuatro ? 1.1 : 1.8);
    if (susto && !a.meta) { const d = Math.atan2(a.x - jx, a.z - jz); const x = a.x + Math.sin(d) * 2, z = a.z + Math.cos(d) * 2; if (this.libre(x, z)) a.meta = [x, z]; }
    if (!a.meta && a.espera <= 0) { const r = Math.random() * 6.283, x = p.x + Math.cos(r) * p.radio * Math.random(), z = p.z + Math.sin(r) * p.radio * Math.random(); if (this.libre(x, z)) a.meta = [x, z]; else a.espera = 0.5; }
    let anda = 0;
    if (a.meta) {
      const dx = a.meta[0] - a.x, dz = a.meta[1] - a.z, d = Math.hypot(dx, dz);
      if (d < 0.12) { a.meta = null; a.espera = 1 + Math.random() * 5; }
      else {
        const rumbo = Math.atan2(dx, dz); let g = rumbo - a.giro; g = Math.atan2(Math.sin(g), Math.cos(g)); a.giro += g * Math.min(1, dt * 4);
        const v = a.vel * (susto ? 2.2 : 1) * Math.max(0, Math.cos(g)), x = a.x + Math.sin(a.giro) * v * dt, z = a.z + Math.cos(a.giro) * v * dt;
        if (this.libre(x, z)) { a.x = x; a.z = z; anda = 1; } else { a.meta = null; a.espera = 0.4; }
      }
    }
    a.raiz.position.set(a.x, Math.max(alturaEn(a.x, a.z), 0.02), a.z); a.raiz.rotation.y = a.giro;
    a.fase += dt * (anda ? a.vel * (a.cuatro ? 9 : 22) : 2.2);
    a.raiz.updateMatrixWorld(true);
    eje.set(1, 0, 0).applyQuaternion(a.raiz.quaternion);
    const s = Math.sin(a.fase) * a.amp * anda;
    this.torcer(a, 'L_Thigh', eje, s); this.torcer(a, 'R_Thigh', eje, -s);
    if (a.cuatro) { this.torcer(a, 'L_UpperArm', eje, -s); this.torcer(a, 'R_UpperArm', eje, s); }
    // quietos: husmean o picotean el suelo
    const come = !anda && Math.sin(a.fase * 0.45 + p.s) > 0.2 ? 1 : 0; a.come = (a.come || 0) + (come - (a.come || 0)) * Math.min(1, dt * 4);
    this.torcer(a, a.cuatro ? 'Neck' : 'Neck1', eje, a.come * (a.cuatro ? 0.55 : 1.0) + (a.cuatro ? 0 : a.come * 0.12 * Math.sin(a.fase * 6)) + (anda && !a.cuatro ? 0.12 * Math.sin(a.fase * 2) : 0));
    if (/Dog|Pig/.test(p.mod)) this.torcer(a, 'Tail', Y, Math.sin(a.fase * 3.1) * 0.35);
  }

  actualizar(cam, dt, aPie) {
    if (Object.keys(this.modelos).length < ADULTOS.length + NINOS.length + Object.keys(ANIMALES).length) return;
    const x = cam.position.x, z = cam.position.z, ver = cam.position.y - Math.max(alturaEn(x, z), 0) < 60;
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.5;
      const cerca = [];
      if (ver) for (const p of this.sitios) { const d = Math.hypot(p.x - x, p.z - z); if (d < (p.fijo ? 90 : 55)) cerca.push([d, p]); }
      cerca.sort((a, b) => a[0] - b[0]);
      let gente = 0, bichos = 0; const quedan = new Set();
      for (const [, p] of cerca) { const h = /Adult|Child/.test(p.mod); if (p.fijo || (h ? gente++ < (MOVIL ? 8 : 16) : bichos++ < (MOVIL ? 10 : 26))) quedan.add(p); }
      for (const a of [...this.vivos.values()]) if (!quedan.has(a.p)) this.quitar(a);
      let nuevos = 0; for (const p of quedan) if (!this.vivos.has(p)) { this.crear(p); if (++nuevos > 8) break; }
    }
    for (const a of this.vivos.values()) {
      if (!a.persona) { this.animal(a, dt, aPie ? x : 1e9, z); continue; }
      const p = a.p;
      if (p.calle) {
        const parado = aPie && Math.hypot(a.x - x, a.z - z) < 0.9;
        if (!parado) a.u = (a.u + a.vel * dt) % (p.L * 2);
        const vuelta = a.u > p.L, f = (vuelta ? p.L * 2 - a.u : a.u) / p.L;
        a.x = p.a[0] + (p.b[0] - p.a[0]) * f; a.z = p.a[1] + (p.b[1] - p.a[1]) * f; a.giro = Math.atan2(p.b[0] - p.a[0], p.b[1] - p.a[1]) + (vuelta ? Math.PI : 0);
        if (!parado) a.mez.update(dt);
      } else a.mez.update(dt);
      a.raiz.position.set(a.x, Math.max(alturaEn(a.x, a.z), 0.02), a.z); a.raiz.rotation.y = a.giro;
    }
  }
}
