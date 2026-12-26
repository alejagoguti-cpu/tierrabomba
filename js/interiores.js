// Interiores de las casas a las que se puede entrar. Se arman al acercarse y se quitan al alejarse.
// Muros, piso y cielo raso con materiales fotografiados; muebles escaneados de Poly Haven (CC0).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PBR_GLSL, unifPBR } from './pbr.js';

const azar = (s, k) => { const x = Math.sin(s * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const MUEBLES = ['plastic_monobloc_chair_01', 'painted_wooden_chair_01', 'painted_wooden_table', 'painted_wooden_sofa', 'Television_01', 'painted_wooden_cabinet', 'painted_wooden_shelves',
  'vintage_day_bed', 'painted_wooden_nightstand', 'small_lpg_tank', 'ceiling_fan', 'plastic_crate_02', 'pot_enamel_01', 'hanging_picture_frame_01', 'wooden_bucket_02', 'plastic_broom', 'painted_wooden_stool', 'plastic_jerrycan', 'barrel_03', 'trashbag', 'bleach_bottle', 'plastic_bottle_gallon', 'cement_bag', 'SchoolDesk_01', 'SchoolChair_01', 'painted_wooden_bench', 'standing_chalkboard_01'];
const NVANOS = 12;

// luz de adentro: el cielo solo entra por puertas y ventanas
function conLuz(mat, uni, clave) {
  const antes = mat.onBeforeCompile, dentroDe = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    antes.call(mat, sh, r);
    sh.uniforms.uVanos = uni.uVanos; sh.uniforms.uTecho = uni.uTecho;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLuzP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvLuzP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLuzP; uniform vec4 uVanos[${NVANOS}]; uniform vec2 uTecho;`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      { float k = 0.16;
        for (int i = 0; i < ${NVANOS}; i++) { vec3 d = vLuzP - uVanos[i].xyz; k += uVanos[i].w * 0.42 / (0.7 + dot(d, d)); }
        k = min(k, 1.0);
        float h = vLuzP.y - uTecho.x;                       // rincones: junto al piso y al cielo raso llega menos luz
        k *= mix(0.62, 1.0, smoothstep(0.0, 0.5, h)) * mix(0.66, 1.0, smoothstep(0.0, 0.55, uTecho.y - h));
        irradiance *= k; iblIrradiance *= k; radiance *= k * 0.6; }`);
  };
  mat.customProgramCacheKey = () => dentroDe + clave;
  return mat;
}

// superficie con material fotografiado, proyectado en metros
function superficie(tipo, uni) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  m.customProgramCacheKey = () => 'int-' + tipo;
  m.onBeforeCompile = (sh) => {
    unifPBR(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uvm; varying vec2 vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU = uvm;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vU;\n${PBR_GLSL}
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
      float fb(vec2 p){ p += vec2(vn(p * 2.3), vn(p * 2.3 + 17.0)) * 0.7; mat2 m = mat2(1.6, 1.2, -1.2, 1.6); float a = 0.5, t = 0.0; for (int i = 0; i < 5; i++) { t += a * vn(p); p = m * p; a *= 0.5; } return t / 0.97; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float rug = 0.9; vec2 pert = vec2(0.0);
      ${tipo === 'muro' ? `
        vec3 tc = pC(13, vU * 0.42), tn = pN(13, vU * 0.42);
        diffuseColor.rgb *= clamp(pow(lumOf(tc) / uLumA[13], 1.0), 0.35, 1.6);
        float manchas = 1.0 - smoothstep(0.35, 1.05, lumOf(pC(12, vU * 0.3 + 0.37)) / uLumA[12]);
        float humedad = max(smoothstep(1.2, 0.0, vU.y), smoothstep(1.9, 2.7, vU.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.28, 0.34, 0.18), clamp(manchas * (0.15 + 1.1 * humedad), 0.0, 0.85));
        pert = tn.xy * 2.0 - 1.0; rug = clamp(tn.z * 1.1, 0.6, 1.0);` : ''}
      ${tipo === 'bloque' ? `
        vec3 tc = pC(2, vU * 0.6), tn = pN(2, vU * 0.6);
        diffuseColor.rgb = vec3(0.30, 0.29, 0.27) * clamp(lumOf(tc) / uLumA[2], 0.4, 1.7);
        float manchas = 1.0 - smoothstep(0.35, 1.05, lumOf(pC(12, vU * 0.3)) / uLumA[12]);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.35, 0.38, 0.25), manchas * smoothstep(1.6, 0.0, vU.y));
        pert = tn.xy * 2.0 - 1.0; rug = 0.95;` : ''}
      ${tipo === 'tierra' ? `
        vec3 tc = pC(25, vU * 0.55), tn = pN(25, vU * 0.55);
        diffuseColor.rgb = vec3(0.30, 0.24, 0.17) * clamp(lumOf(tc) / uLumA[25], 0.4, 1.8);
        pert = tn.xy * 2.0 - 1.0; rug = 0.98;` : ''}
      ${tipo === 'piso' ? `
        vec3 tc = pC(21, vU * 0.45), tn = pN(21, vU * 0.45);
        diffuseColor.rgb = vec3(0.24, 0.22, 0.19) * clamp(lumOf(tc) / uLumA[21], 0.4, 1.9);
        pert = tn.xy * 2.0 - 1.0; rug = clamp(tn.z, 0.45, 0.9);` : ''}
      ${tipo === 'zinc' ? `
        vec3 tc = pC(16, vU * 0.55), tn = pN(16, vU * 0.55);
        diffuseColor.rgb = tc * 0.9;
        pert = tn.xy * 2.0 - 1.0; rug = 0.55;` : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = rug;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec2 tx = dFdx(vU), ty = dFdy(vU);
        vec3 T = normalize(px * ty.y - py * tx.y + 1e-6), B = normalize(py * tx.x - px * ty.x + 1e-6);
        normal = normalize(normal + (T * pert.x + B * pert.y) * 0.6); }`);
  };
  return conLuz(m, uni, 'luz');
}

class Malla {
  constructor() { this.P = []; this.N = []; this.U = []; this.C = []; }
  quad(p, n, u, c) { for (const i of [0, 1, 2, 0, 2, 3]) { this.P.push(...p[i]); this.N.push(...n); this.U.push(...u[i]); this.C.push(...c); } }
  tri(p, n, u, c) { for (let i = 0; i < 3; i++) { this.P.push(...p[i]); this.N.push(...n); this.U.push(...u[i]); this.C.push(...c); } }
  malla(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('uvm', new THREE.Float32BufferAttribute(this.U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
  }
}

const dentro = (pts, x, z) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, zi] = pts[i], [xj, zj] = pts[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
const aSegmento = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };

export class Interiores {
  constructor(escena, casas) {
    this.escena = escena; this.casas = casas; this.vivas = new Map(); this.muebles = new Map(); this.t = 0;
    const L = new GLTFLoader();
    this.listo = Promise.all(MUEBLES.map(async (n) => {
      const g = (await L.loadAsync(`g/int/${n}/m.gltf`)).scene; g.updateMatrixWorld(true);
      const caja = new THREE.Box3().setFromObject(g), partes = [];
      g.traverse(o => { if (o.isMesh) partes.push(o); });
      this.muebles.set(n, { caja, partes });
    })).catch(e => console.error('muebles', e));
  }

  // altura del piso si el punto queda dentro de una casa o en sus gradas
  suelo(x, z) { const c = this.casas.casaEn(x, z); return c ? c.int.piso : null; }

  actualizar(x, z, dt) {
    this.t -= dt; if (this.t > 0) return; this.t = 0.25;
    const cerca = [];
    for (const c of this.casas.lista) {
      if (!c.int) continue;
      const d = Math.hypot((c.bb[0] + c.bb[1]) / 2 - x, (c.bb[2] + c.bb[3]) / 2 - z);
      if (d < 26) cerca.push([d, c]); else if (d > 40 && this.vivas.has(c)) this.quitar(c);
    }
    cerca.sort((a, b) => a[0] - b[0]);
    let nuevas = 0;
    for (const [, c] of cerca.slice(0, 14)) if (!this.vivas.has(c) && this.muebles.size === MUEBLES.length) { this.armar(c); if (++nuevas > 2) break; }
  }
  quitar(c) {
    const g = this.vivas.get(c); this.escena.remove(g);
    g.userData.geos.forEach(o => o.dispose()); g.userData.mats.forEach(o => o.dispose());
    this.vivas.delete(c); c.int.estorbos.length = 0; c.int.muros.length = c.int.base;
  }

  armar(c) {
    const I = c.int, s = I.seed, y0 = I.piso, alto = I.alto, paint = I.paint;
    I.base ??= I.muros.length;
    const uni = { uVanos: { value: [...Array(NVANOS)].map(() => new THREE.Vector4(0, -999, 0, 0)) }, uTecho: { value: new THREE.Vector2(y0, alto) } };
    const g = new THREE.Group(); g.userData = { geos: [], mats: [] };
    const muro = new Malla(), piso = new Malla(), cielo = new Malla(), madera = [];
    // colores de adentro: cal o la misma pintura, mas clara
    const bloque = !I.tipo && azar(s, 1) < 0.6;                       // bloque sin pañetar
    const claro = bloque ? [0.33, 0.32, 0.29] : paint.map(v => v * 0.5 + 0.12);
    const zocalo = bloque ? claro : paint.map(v => v * 0.45);
    let nv = 0;
    const centro = I.pts.reduce((a, p) => [a[0] + p[0] / I.pts.length, a[1] + p[1] / I.pts.length], [0, 0]);
    // muros por dentro, con los mismos vanos de la fachada
    for (const l of I.lados) {
      const { ax, az, dx, dz, nx, nz, L } = l, d = 0.13, n = [-nx, 0, -nz];
      const P = (u, v) => [ax + dx * u - nx * d, y0 + v, az + dz * u - nz * d];
      const rect = (u0, u1, v0, v1) => {
        if (u1 - u0 < 0.01 || v1 - v0 < 0.01) return;
        const tramo = (a, b, col) => { if (b - a > 0.01) muro.quad([P(u0, a), P(u1, a), P(u1, b), P(u0, b)], n, [[u0, a], [u1, a], [u1, b], [u0, b]], col); };
        tramo(v0, Math.min(v1, 0.95), zocalo); tramo(Math.max(v0, 0.95), v1, claro);
      };
      let u = 0;
      for (const h of l.vanos) {
        rect(u, h.u0, 0, alto); rect(h.u0, h.u1, 0, h.v0 > 0.1 ? h.v0 : 0); rect(h.u0, h.u1, h.v1, alto); u = h.u1;
        if (nv < NVANOS) { const um = (h.u0 + h.u1) / 2, p = P(um, (h.v0 + h.v1) / 2); uni.uVanos.value[nv++].set(p[0], p[1], p[2], (h.u1 - h.u0) * (h.v1 - h.v0) * (h.tipo === 'puerta' ? 1.25 : 0.85)); }
      }
      rect(u, L, 0, alto);
    }
    // piso y cielo raso
    const contorno = I.pts.map(([x, z]) => new THREE.Vector2(x, z));
    const tri = THREE.ShapeUtils.triangulateShape(contorno, []);
    const tierra = !I.tipo && azar(s, 2) < 0.45, colPiso = tierra ? [0.21, 0.14, 0.085] : [0.24, 0.23, 0.21];
    for (const t of tri) {
      const p = t.map(i => I.pts[i]);
      piso.tri(p.map(([x, z]) => [x, y0, z]), [0, 1, 0], p, colPiso);
      if (I.losa) cielo.tri(p.map(([x, z]) => [x, y0 + alto - 0.04, z]), [0, -1, 0], p, [1, 1, 1]);
    }
    const R = I.rect, ex = R.ex, ez = R.ez;
    const P2 = (u, v) => [R.cx + ex[0] * u + ez[0] * v, R.cz + ex[1] * u + ez[1] * v];
    // techo de lamina a dos aguas visto desde abajo y sus correas de madera
    if (!I.losa) {
      const pend = 0.22, cum = y0 + alto + R.hv * pend - 0.05;
      for (const l of [-1, 1]) {
        const a = P2(-R.hu, 0), b = P2(R.hu, 0), cc = P2(R.hu, l * R.hv), dd = P2(-R.hu, l * R.hv), e = y0 + alto - 0.02;
        cielo.quad([[a[0], cum, a[1]], [b[0], cum, b[1]], [cc[0], e, cc[1]], [dd[0], e, dd[1]]], [0, -1, 0], [[0, 0], [2 * R.hu, 0], [2 * R.hu, R.hv], [0, R.hv]], [1, 1, 1]);
        for (const f of [0.02, 0.5, 0.96]) madera.push({ p: P2(0, l * R.hv * f), y: cum - (cum - e) * f - 0.06, largo: 2 * R.hu - 0.1, dir: ex });
      }
      for (let u = -R.hu + 0.7; u < R.hu - 0.4; u += 1.5) madera.push({ p: P2(u, 0), y: y0 + alto - 0.07, largo: 2 * R.hv - 0.2, dir: ez });
    }
    // pared que separa la alcoba, con su vano y cortina
    let tabique = null;
    const puerta = I.puerta || { x: centro[0], z: centro[1] };
    if (R.hu > 2.7 && !I.tipo) {
      const lado = ((puerta.x - R.cx) * ex[0] + (puerta.z - R.cz) * ex[1]) > 0 ? -1 : 1;
      const u = lado * R.hu * 0.28;
      let v0 = null, v1 = null;
      for (let v = -R.hv; v <= R.hv; v += 0.08) { const [x, z] = P2(u, v); if (dentro(I.pts, x, z)) { v0 ??= v; v1 = v; } }
      if (v0 !== null && v1 - v0 > 2.2 && (!I.puerta || Math.hypot(P2(u, 0)[0] - puerta.x, P2(u, 0)[1] - puerta.z) > 1.2)) {
        const vp = v0 + 0.35 + azar(s, 3) * Math.max(0, v1 - v0 - 1.7), va = vp + 0.95;
        tabique = { u, lado, v0, v1, vp, va };
        for (const cara of [-0.05, 0.05]) {
          const n = [ex[0] * Math.sign(cara), 0, ex[1] * Math.sign(cara)];
          for (const [a, b, h0, h1] of [[v0, vp, 0, alto], [va, v1, 0, alto], [vp, va, 2.05, alto]]) {
            if (b - a < 0.02) continue;
            const q = P2(u + cara, a), r = P2(u + cara, b);
            for (const [y, z, col] of [[h0, Math.min(h1, 0.95), zocalo], [Math.max(h0, 0.95), h1, claro]]) if (z - y > 0.01)
              muro.quad([[q[0], y0 + y, q[1]], [r[0], y0 + y, r[1]], [r[0], y0 + z, r[1]], [q[0], y0 + z, q[1]]], n, [[a, y], [b, y], [b, z], [a, z]], col);
          }
        }
        for (const [a, b] of [[v0, vp], [va, v1]]) if (b - a > 0.05) { const q = P2(u, a), r = P2(u, b); I.muros.push([q[0], q[1], r[0], r[1]]); }
      }
    }
    // cortina de tela en el vano de la alcoba, recogida a un lado
    if (tabique) {
      const { u, vp, va } = tabique, geo = new THREE.PlaneGeometry(va - vp - 0.45, 1.98, 18, 8), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, 0.045 * Math.sin(p.getX(i) * 26) * (0.6 + 0.4 * (1 - p.getY(i))));
      geo.computeVertexNormals();
      const mat = conLuz(new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(azar(s, 4), 0.35, 0.28), roughness: 0.95, side: THREE.DoubleSide }), uni, 'tela');
      const m = new THREE.Mesh(geo, mat), q = P2(u, vp + (va - vp - 0.45) / 2);
      m.position.set(q[0], y0 + 1.04, q[1]); m.rotation.y = Math.atan2(-ez[1], ez[0]); m.castShadow = true;
      g.add(m); g.userData.geos.push(geo); g.userData.mats.push(mat);
    }
    for (const [mm, tipo] of [[muro, bloque ? 'bloque' : 'muro'], [piso, tierra ? 'tierra' : 'piso'], [cielo, I.dos ? 'muro' : 'zinc']]) {
      const mat = superficie(tipo, uni), m = mm.malla(mat); g.add(m); g.userData.geos.push(m.geometry); g.userData.mats.push(mat);
    }
    const matMadera = conLuz(new THREE.MeshStandardMaterial({ color: '#4a3220', roughness: 0.85 }), uni, 'madera'); g.userData.mats.push(matMadera);
    for (const v of madera) {
      const geo = new THREE.BoxGeometry(v.largo, 0.09, 0.06), m = new THREE.Mesh(geo, matMadera);
      m.position.set(v.p[0], v.y, v.p[1]); m.rotation.y = Math.atan2(-v.dir[1], v.dir[0]); m.receiveShadow = true; g.add(m); g.userData.geos.push(geo);
    }
    if (I.tipo) this.publico(c, g, uni); else this.amoblar(c, g, uni, tabique);
    this.escena.add(g); g.updateMatrixWorld(true); this.vivas.set(c, g);
  }

  // aulas con pupitres y tablero; iglesia con bancas, altar y cruz
  publico(c, grupo, uni) {
    const I = c.int, R = I.rect, y0 = I.piso, mats = new Map(), iglesia = I.tipo === 'iglesia';
    const material = (orig) => { let m = mats.get(orig); if (!m) { m = conLuz(orig.clone(), uni, 'mueble'); mats.set(orig, m); grupo.userData.mats.push(m); } return m; };
    const poner = (nombre, x, z, giro) => { const d = this.muebles.get(nombre), o = new THREE.Group(); for (const p of d.partes) { const m = new THREE.Mesh(p.geometry, material(p.material)); p.matrixWorld.decompose(m.position, m.quaternion, m.scale); m.castShadow = m.receiveShadow = true; o.add(m); } o.position.set(x, y0 - d.caja.min.y, z); o.rotation.y = giro; grupo.add(o); };
    const P = (u, v) => [R.cx + R.ex[0] * u + R.ez[0] * v, R.cz + R.ex[1] * u + R.ez[1] * v];
    const puerta = I.puerta, fin = ((puerta.x - R.cx) * R.ex[0] + (puerta.z - R.cz) * R.ex[1]) > 0 ? -1 : 1;   // el frente del salón, lejos de la entrada
    const mira = (n) => { const b = this.muebles.get(n).caja, largoX = b.max.x - b.min.x > b.max.z - b.min.z; return Math.atan2(R.ex[0] * fin, R.ex[1] * fin) + (largoX ? 0 : Math.PI / 2); };
    if (iglesia) {
      for (let u = -R.hu + 3.2; u < R.hu - 3.4; u += 1.25) for (const v of [-R.hv * 0.5, R.hv * 0.5]) for (const dv of [-0.55, 0.55]) { const [x, z] = P(fin * u, v + dv * 1.05); poner('painted_wooden_bench', x, z, mira('painted_wooden_bench')); I.estorbos.push([x, z, 0.45]); }
      const [ax, az] = P(fin * (R.hu - 2), 0); poner('painted_wooden_table', ax, az, mira('painted_wooden_table')); I.estorbos.push([ax, az, 1.0]);
      const madera = new THREE.MeshStandardMaterial({ color: '#3b2414', roughness: 0.7 }); grupo.userData.mats.push(madera);
      for (const [alto, ancho, y] of [[1.9, 0.14, 2.6], [0.14, 1.1, 3.0]]) { const g = new THREE.BoxGeometry(0.1, alto, ancho), m = new THREE.Mesh(g, madera), [x, z] = P(fin * (R.hu - 0.25), 0); m.position.set(x, y0 + y, z); m.rotation.y = Math.atan2(-R.ex[1], R.ex[0]); grupo.add(m); grupo.userData.geos.push(g); }
    } else {
      const [tx, tz] = P(fin * (R.hu - 0.6), -R.hv * 0.35); poner('standing_chalkboard_01', tx, tz, Math.atan2(-R.ex[0] * fin, -R.ex[1] * fin)); I.estorbos.push([tx, tz, 0.5]);
      for (let u = -R.hu + 1.6; u < R.hu - 2.2; u += 1.5) for (let v = -R.hv + 1.0; v <= R.hv - 0.9; v += 1.25) {
        const [x, z] = P(fin * u, v); if (Math.hypot(x - puerta.x + puerta.nx, z - puerta.z + puerta.nz) < 1.6) continue;
        poner('SchoolDesk_01', x, z, mira('SchoolDesk_01')); const [sx, sz] = P(fin * (u - 0.55), v); poner('SchoolChair_01', sx, sz, Math.atan2(R.ex[0] * fin, R.ex[1] * fin)); I.estorbos.push([x, z, 0.38]);
      }
    }
  }

  // colchón delgado en el piso, hundido y manchado, con su trapo encima
  colchon(c, grupo, uni, libre, puestos, k, sem) {
    const I = c.int, s = I.seed;
    for (let i = 0; i < 90; i++) {
      const l = I.lados[Math.floor(azar(s, sem * 10 + i) * I.lados.length)], u = 1.0 + azar(s, sem * 20 + i) * Math.max(0, l.L - 2), prof = 0.62;
      if (l.L < 2.1) continue;
      const x = l.ax + l.dx * u - l.nx * prof, z = l.az + l.dz * u - l.nz * prof;
      const r = [-0.6, 0, 0.6].map(t => [x + l.dx * t, z + l.dz * t, 0.45]);
      if (!r.every(q => libre(q[0], q[1], 0.33))) continue;
      puestos.push(...r); I.estorbos.push(...r);
      const pieza = (w, h, d, color, y, ondas, desp) => {
        const geo = new THREE.BoxGeometry(w, h, d, 36, 4, 20), p = geo.attributes.position;
        for (let j = 0; j < p.count; j++) {
          const px = p.getX(j), py = p.getY(j), pz = p.getZ(j), bx = Math.min(1, (w / 2 - Math.abs(px)) / 0.09), bz = Math.min(1, (d / 2 - Math.abs(pz)) / 0.09), borde = 0.35 + 0.65 * Math.sqrt(Math.max(0, Math.min(bx, bz)));
          p.setY(j, py * borde + (py > 0 ? ondas * Math.sin(px * 9 + s) * Math.cos(pz * 11) - 0.02 * Math.exp(-px * px * 6) : 0));
        }
        geo.computeVertexNormals();
        const lienzo = document.createElement('canvas'); lienzo.width = lienzo.height = 128; const g = lienzo.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 128, 128);
        for (let j = 0; j < 8; j++) { g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(j * 16, 0, 5, 128); }
        for (let j = 0; j < 26; j++) { g.fillStyle = `rgba(70,48,24,${0.05 + azar(s, j) * 0.14})`; g.beginPath(); g.ellipse(azar(s, j + 40) * 128, azar(s, j + 80) * 128, 3 + azar(s, j + 3) * 18, 2 + azar(s, j + 5) * 11, j, 0, 7); g.fill(); }
        const t = new THREE.CanvasTexture(lienzo); t.colorSpace = THREE.SRGBColorSpace;
        const mat = conLuz(new THREE.MeshStandardMaterial({ map: t, roughness: 0.97 }), uni, 'colchon'), m = new THREE.Mesh(geo, mat);
        m.position.set(x + l.dx * desp, I.piso + y, z + l.dz * desp); m.rotation.y = Math.atan2(-l.dz, l.dx); m.castShadow = m.receiveShadow = true;
        grupo.add(m); grupo.userData.geos.push(geo); grupo.userData.mats.push(mat); grupo.userData.geos.push(t);
      };
      pieza(1.8, 0.14, 0.85, ['#8d8a7c', '#77808a', '#8f7f6d'][Math.floor(azar(s, sem) * 3)], 0.07, 0.006, 0);
      pieza(1.0, 0.03, 0.88, ['#6e3a33', '#3d5263', '#6b6a45', '#54465c'][Math.floor(azar(s, sem + 1) * 4)], 0.16, 0.016, 0.3);
      return;
    }
  }

  amoblar(c, grupo, uni, tab) {
    const I = c.int, s = I.seed, y0 = I.piso, mats = new Map(), puestos = [];
    const material = (orig) => {
      let m = mats.get(orig);
      if (!m) { m = conLuz(orig.clone(), uni, 'mueble'); mats.set(orig, m); grupo.userData.mats.push(m); }
      return m;
    };
    const poner = (nombre, x, z, giro, y = y0, esc = 1) => {
      const d = this.muebles.get(nombre), o = new THREE.Group();
      for (const p of d.partes) { const m = new THREE.Mesh(p.geometry, material(p.material)); m.matrix.copy(p.matrixWorld); m.matrix.decompose(m.position, m.quaternion, m.scale); m.castShadow = m.receiveShadow = true; o.add(m); }
      o.position.set(x, y - d.caja.min.y * esc, z); o.rotation.y = giro; o.scale.setScalar(esc); grupo.add(o);
    };
    const talla = (n) => { const b = this.muebles.get(n).caja; return [b.max.x - b.min.x, b.max.z - b.min.z, b.max.y - b.min.y]; };
    // cabe sin salirse, sin montarse en otro y sin tapar puertas
    const libre = (x, z, r) => {
      if (!dentro(I.pts, x, z)) return false;
      for (const l of I.lados) {
        if (aSegmento(x, z, l.ax, l.az, l.ax + l.dx * l.L, l.az + l.dz * l.L) < r + 0.14) return false;
        for (const h of l.vanos) if (h.tipo === 'puerta') { const um = (h.u0 + h.u1) / 2; if (Math.hypot(x - l.ax - l.dx * um + l.nx * 0.6, z - l.az - l.dz * um + l.nz * 0.6) < r + 0.75) return false; }
      }
      if (tab) { const R = I.rect, p = (v) => [R.cx + R.ex[0] * tab.u + R.ez[0] * v, R.cz + R.ex[1] * tab.u + R.ez[1] * v];
        if (aSegmento(x, z, ...p(tab.v0), ...p(tab.v1)) < r + 0.07) return false;
        const m = p((tab.vp + tab.va) / 2); if (Math.hypot(x - m[0], z - m[1]) < r + 0.7) return false; }
      return puestos.every(q => Math.hypot(x - q[0], z - q[1]) > r + q[2]);
    };
    // busca un puesto contra un muro; devuelve posicion y giro mirando hacia adentro
    const R = I.rect;
    const contraMuro = (nombre, zona, k, ventana = true) => {
      const [w, f] = talla(nombre), ancho = Math.max(w, f), hondo = Math.min(w, f), girado = f > w;
      const opciones = [];
      for (const l of I.lados) for (let u = ancho / 2 + 0.2; u < l.L - ancho / 2 - 0.1; u += 0.22) {
        const prof = 0.15 + hondo / 2, x = l.ax + l.dx * u - l.nx * prof, z = l.az + l.dz * u - l.nz * prof;
        if (!ventana && l.vanos.some(h => u + ancho / 2 > h.u0 && u - ancho / 2 < h.u1)) continue;
        if (l.vanos.some(h => h.tipo === 'puerta' && u + ancho / 2 > h.u0 - 0.15 && u - ancho / 2 < h.u1 + 0.15)) continue;
        if (tab && zona !== 0 && Math.sign((x - R.cx) * R.ex[0] + (z - R.cz) * R.ex[1] - tab.u) !== Math.sign(zona * tab.lado)) continue;
        const r = [-0.5, 0, 0.5].map(t => [x + l.dx * t * (ancho - hondo), z + l.dz * t * (ancho - hondo), hondo / 2]);
        if (r.every(q => libre(q[0], q[1], q[2] * 0.82))) opciones.push({ x, z, l, r, giro: Math.atan2(-l.nx, -l.nz) + (girado ? Math.PI / 2 : 0) });
      }
      if (!opciones.length) return null;
      const o = opciones[Math.floor(azar(s, k) * opciones.length)];
      puestos.push(...o.r); I.estorbos.push(...o.r);
      return o;
    };
    const mueble = (nombre, zona, k, ventana) => { const o = contraMuro(nombre, zona, k, ventana); if (o) poner(nombre, o.x, o.z, o.giro); return o; };

    // casas muy pobres: un colchón en el piso, sillas plásticas, agua en recipientes, fogón, ropa colgada y bolsas
    this.colchon(c, grupo, uni, libre, puestos, 0, 11);
    if (azar(s, 9) < 0.45) this.colchon(c, grupo, uni, libre, puestos, 1, 12);
    if (azar(s, 2.5) < 0.22) { const tv = contraMuro('painted_wooden_stool', -1, 14, false); if (tv) { poner('painted_wooden_stool', tv.x, tv.z, tv.giro); poner('Television_01', tv.x, tv.z, tv.giro, y0 + talla('painted_wooden_stool')[2]); } }
    const est = azar(s, 3.5) < 0.4 ? mueble('painted_wooden_shelves', -1, 16, false) : null;
    if (est) { const [w, , h] = talla('painted_wooden_shelves'); poner('pot_enamel_01', est.x + est.l.dx * w * 0.2, est.z + est.l.dz * w * 0.2, azar(s, 17) * 6, y0 + h * 0.66); }
    else mueble('pot_enamel_01', -1, 17);
    mueble('small_lpg_tank', -1, 18);
    mueble('wooden_bucket_02', 0, 19); mueble('plastic_jerrycan', 0, 22); mueble('plastic_jerrycan', 0, 23);
    mueble('plastic_crate_02', 0, 20); if (azar(s, 4.5) < 0.6) mueble('barrel_03', 0, 24, false);
    mueble('plastic_broom', 0, 21); mueble('trashbag', 0, 25); if (azar(s, 5.5) < 0.5) mueble('trashbag', 0, 26); mueble('plastic_monobloc_chair_01', 0, 27);
    for (let i = 0; i < 24; i++) { const x = c.bb[0] + azar(s, 130 + i) * (c.bb[1] - c.bb[0]), z = c.bb[2] + azar(s, 170 + i) * (c.bb[3] - c.bb[2]); if (libre(x, z, 0.12)) poner(i % 5 ? (i % 2 ? 'bleach_bottle' : 'plastic_bottle_gallon') : 'cement_bag', x, z, i * 2.3, y0, i % 5 ? 0.7 : 0.8); }
    // mesa con sillas plasticas
    for (let i = 0; i < 40; i++) {
      const x = c.bb[0] + azar(s, 30 + i) * (c.bb[1] - c.bb[0]), z = c.bb[2] + azar(s, 80 + i) * (c.bb[3] - c.bb[2]);
      const zona = tab ? Math.sign((x - R.cx) * R.ex[0] + (z - R.cz) * R.ex[1] - tab.u) * tab.lado : -1;
      if (zona > 0 || azar(s, 6.5) > 0.45 || !libre(x, z, 0.62)) continue;
      const giro = azar(s, 31) * Math.PI;
      poner('painted_wooden_table', x, z, giro); puestos.push([x, z, 0.62]); I.estorbos.push([x, z, 0.42]);
      const n = 1 + Math.floor(azar(s, 32) * 2);
      for (let j = 0; j < n; j++) {
        const a = giro + j * (Math.PI * 2 / n) + 0.3 * (azar(s, 33 + j) - 0.5), sx = x + Math.sin(a) * 0.68, sz = z + Math.cos(a) * 0.68;
        if (dentro(I.pts, sx, sz) && I.lados.every(l => aSegmento(sx, sz, l.ax, l.az, l.ax + l.dx * l.L, l.az + l.dz * l.L) > 0.34)) poner(j % 3 === 2 ? 'painted_wooden_chair_01' : 'plastic_monobloc_chair_01', sx, sz, a + Math.PI);
      }
      break;
    }
  }
}
