// Los fuertes de San Fernando y San José, con su planta real (OpenStreetMap) y el aspecto de las fotos de San Fernando:
// muro de piedra manchado con cordón y troneras, terraplén por donde se camina, patio, rampa, garitas, cañones y bandera.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { alturaEn, aEscena } from './geo.js';
import { PBR_GLSL, unifPBR } from './pbr.js';
import { crearPalma, materialesPalma } from './palma.js';

const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const dentro = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
// polígono corrido hacia adentro (esquinas a inglete, con tope para las muy agudas)
function hacia(p, d) {
  const n = p.length, nor = (i) => { const a = p[i], b = p[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; };
  return p.map((q, i) => { const a = nor((i + n - 1) % n), b = nor(i), k = Math.max(0.45, 1 + a[0] * b[0] + a[1] * b[1]); return [q[0] + (a[0] + b[0]) * d / k, q[1] + (a[1] + b[1]) * d / k]; });
}

function piedra(tono, capa, escala) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.93, side: THREE.DoubleSide });
  m.customProgramCacheKey = () => 'fuerte6-' + capa + tono[0];
  m.onBeforeCompile = (sh) => {
    unifPBR(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uvm; varying vec2 vU; varying vec3 vWf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU = uvm; vWf = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vU; varying vec3 vWf;\n${PBR_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 tc = pC(${capa}, vU * ${escala.toFixed(2)}), tn = pN(${capa}, vU * ${escala.toFixed(2)});
      diffuseColor.rgb = vec3(${tono.join(',')}) * clamp(pow(lumOf(tc) / uLumA[${capa}], 0.8), 0.55, 1.45);
      vec3 mundo = vWf; float liso = ${capa === 21 ? '1.0' : '0.0'};
      float g1 = lumOf(pC(14, vU * 0.075 + 0.21)) / uLumA[14], g2 = lumOf(pC(13, vec2(vU.y * 0.05 + 0.4, vU.x * 0.07))) / uLumA[13], g3 = lumOf(pC(12, vU * 0.06 + 0.7)) / uLumA[12];
      vec3 ocre = vec3(0.60, 0.36, 0.09) * clamp(lumOf(tc) / uLumA[${capa}], 0.6, 1.35);                        // restos de pintura ocre
      diffuseColor.rgb = mix(diffuseColor.rgb, ocre, smoothstep(1.12, 1.30, g2) * 0.55 * (1.0 - liso));
      vec3 lad = pC(24, vU * 0.55);                                                                              // ladrillo a la vista
      diffuseColor.rgb = mix(diffuseColor.rgb, lad * vec3(1.15, 0.85, 0.7), smoothstep(1.36, 1.46, g1) * 0.8 * (1.0 - liso));
      vec3 cor = pC(11, vU * 0.3);                                                                               // piedra coralina
      diffuseColor.rgb = mix(diffuseColor.rgb, cor * vec3(0.62, 0.58, 0.50), smoothstep(1.22, 1.40, g3) * 0.7);
      float negro = 1.0 - smoothstep(0.30, 1.0, lumOf(pC(12, vec2(vU.x * 0.10, vU.y * 0.16 + mundo.x * 0.003))) / uLumA[12]);
      float chorreo = 1.0 - smoothstep(0.55, 1.05, lumOf(pC(13, vec2(vU.x * 0.33, vU.y * 0.03))) / uLumA[13]);
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.14, 0.14, 0.125), clamp(negro * 0.75 + chorreo * 0.45 * (1.0 - liso), 0.0, 0.9));
      float verdin = (1.0 - smoothstep(0.3, 2.0, mundo.y + negro)) * (1.0 - liso);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.075, 0.035), verdin * 0.7);
      if (liso > 0.5) {
        vec2 g = vU / 2.6 + 0.04 * vec2(sin(vU.y * 0.9), sin(vU.x * 0.7)); vec2 j = abs(fract(g) - 0.5);
        diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(0.482, 0.497, max(j.x, j.y));
        float parche = lumOf(pC(14, vU * 0.06)) / uLumA[14];
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.45, 0.45, 0.43), smoothstep(1.05, 1.2, parche));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.59, 0.50), smoothstep(1.05, 1.2, lumOf(pC(12, vU * 0.05 + 0.5)) / uLumA[12]) * 0.7);
      }
      vec2 nm = tn.xy * 2.0 - 1.0;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec2 tx = dFdx(vU), ty = dFdy(vU);
        vec3 T = normalize(px * ty.y - py * tx.y + 1e-6), B = normalize(py * tx.x - px * ty.x + 1e-6); normal = normalize(normal + (T * nm.x + B * nm.y) * 0.8); }`);
  };
  return m;
}

class Malla {
  constructor() { this.P = []; this.U = []; }
  quad(p, u) { for (const i of [0, 1, 2, 0, 2, 3]) { this.P.push(...p[i]); this.U.push(...u[i]); } }
  tri(p, u) { for (let i = 0; i < 3; i++) { this.P.push(...p[i]); this.U.push(...u[i]); } }
  // parte los triángulos y los mueve un poco: ningún canto queda de regla
  erosionar(paso = 0.7, amp = 0.09) {
    const P = [], U = [], ruido = (x, y, z) => Math.sin(x * 2.3 + z * 1.1) * Math.sin(y * 3.1 - x * 0.7) * 0.6 + Math.sin(z * 5.3 + y * 4.1) * Math.sin(x * 6.7) * 0.4;
    for (let i = 0; i < this.P.length; i += 9) {
      const v = [0, 1, 2].map(k => this.P.slice(i + k * 3, i + k * 3 + 3)), u = [0, 1, 2].map(k => this.U.slice(i / 3 * 2 + k * 2, i / 3 * 2 + k * 2 + 2));
      const largo = Math.max(...[0, 1, 2].map(k => Math.hypot(...v[k].map((q, j) => q - v[(k + 1) % 3][j])))), n = Math.min(14, Math.max(1, Math.ceil(largo / paso)));
      const en = (a, b) => { const c = 1 - a - b, p = [0, 1, 2].map(j => v[0][j] * c + v[1][j] * a + v[2][j] * b), t = [0, 1].map(j => u[0][j] * c + u[1][j] * a + u[2][j] * b), d = ruido(...p) * amp, e = ruido(p[2] + 7, p[0] + 3, p[1]) * amp; P.push(p[0] + d, p[1] + e * 0.5, p[2] + e); U.push(...t); };
      for (let a = 0; a < n; a++) for (let b = 0; b < n - a; b++) { en(a / n, b / n); en((a + 1) / n, b / n); en(a / n, (b + 1) / n); if (a + b < n - 1) { en((a + 1) / n, b / n); en((a + 1) / n, (b + 1) / n); en(a / n, (b + 1) / n); } }
    }
    this.P = P; this.U = U; return this;
  }
  malla(mat) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('uvm', new THREE.Float32BufferAttribute(this.U, 2)); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; return m; }
}

export async function cargarFuertes(escena) {
  const F = await (await fetch('datos/fuertes.json')).json();
  return new Fuertes(escena, F);
}

class Fuertes {
  constructor(escena, datos) {
    this.lista = datos.map(d => {
      let p = d.p.map(([lon, lat]) => aEscena(lon, lat)); p = p.filter((q, i) => { const r = p[(i + 1) % p.length]; return Math.hypot(q[0] - r[0], q[1] - r[1]) > 2; });
      if (area(p) < 0) p.reverse();
      const x = p.reduce((s, q) => s + q[0], 0) / p.length, z = p.reduce((s, q) => s + q[1], 0) / p.length;
      const alt = p.map(q => Math.max(alturaEn(q[0], q[1]), 0)).sort((a, b) => a - b), base = d.base ?? Math.max(0.8, alt[alt.length - 1] + 0.25);
      return { ...d, puertaEn: d.puerta, rampaEn: d.rampa, puerta: null, rampa: null, muelle: null, p, x, z, base, radio: Math.max(...p.map(q => Math.hypot(q[0] - x, q[1] - z))), grupo: new THREE.Group() };
    });
    this.muros = [];
    for (const f of this.lista) { this.armar(f); escena.add(f.grupo); }
    new GLTFLoader().loadAsync('g/int/cannon_01/m.gltf').then(g => { for (const f of this.lista) this.canones(f, g.scene); }).catch(e => console.error('cañón', e));
  }

  contiene(x, z) { return this.lista.some(f => (Math.hypot(x - f.x, z - f.z) < f.radio + 3 && (dentro(f.p, x, z) || dentro(hacia(f.p, -4), x, z))) || (f.caja && x > f.caja[0] + 12 && x < f.caja[2] && z > f.caja[1] + 12 && z < f.caja[3] && !dentro(hacia(f.tierra, 6), x, z))); }

  // altura del piso si el punto está dentro de un fuerte
  suelo(x, z) {
    for (const f of this.lista) {
      if (Math.hypot(x - f.x, z - f.z) > f.radio + 1 || !dentro(f.p, x, z)) {
        if (f.tierra && x > f.caja[0] && x < f.caja[2] && z > f.caja[1] && z < f.caja[3] && dentro(f.tierra, x, z)) return 1.45;
        if (f.muelle && Math.hypot(x - f.muelle[0], z - f.muelle[1]) < 4) return f.base - 0.15;
        continue;
      }
      const r = f.rampa;
      if (r) { const u = (x - r.x) * r.tx + (z - r.z) * r.tz, w = (x - r.x) * r.nx + (z - r.z) * r.nz; if (u >= 0 && u <= r.L && w >= -0.3 && w <= r.W) return f.base + f.alto * u / r.L; }
      if (f.patio && f.interior && dentro(f.interior, x, z)) return f.base;
      if (f.puerta && Math.hypot(x - f.puerta.x, z - f.puerta.z) < 1.9) return f.base;
      if (f.patio && f.puerta) { const g = f.puerta, u = -((x - g.x) * g.nx + (z - g.z) * g.nz), w = Math.abs((x - g.x) * -g.nz + (z - g.z) * g.nx); if (w < 1.7 && u > -2 && u < f.ancho + 0.8) return f.base; }
      return f.base + f.alto;
    }
    return null;
  }

  armar(f) {
    const p = f.p, n = p.length, H = f.base + f.alto, muro = new Malla(), piso = new Malla(), oscuro = new Malla();
    f.ancho = f.patio ? 7 : 0;
    const parapeto = hacia(p, 1.7), pie = hacia(p, f.patio ? -1.35 : -0.9);
    if (f.patio) { f.interior = f.patio.map ? f.patio.slice() : hacia(p, f.ancho || 7); if (area(f.interior) < 0) f.interior.reverse(); }
    // puerta al mar, donde está el muelle de piedra
    if (f.patio) {
      let md = 1e9;
      for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], ex = b[0] - a[0], ez = b[1] - a[1], L2 = ex * ex + ez * ez, t = Math.max(0.15, Math.min(0.85, ((f.puertaEn[0] - a[0]) * ex + (f.puertaEn[1] - a[1]) * ez) / L2)), d = Math.hypot(f.puertaEn[0] - a[0] - ex * t, f.puertaEn[1] - a[1] - ez * t); if (d < md) { md = d; const L = Math.sqrt(L2); f.puerta = { x: a[0] + ex * t, z: a[1] + ez * t, nx: ez / L, nz: -ex / L, i, t }; } }
      const g = f.puerta; f.ancho = 1; while (f.ancho < 30 && !dentro(f.interior, g.x - g.nx * f.ancho, g.z - g.nz * f.ancho)) f.ancho += 0.25;
      f.muelle = [g.x + g.nx * 5.5, g.z + g.nz * 5.5];
    }
    let s = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = p[i], b = p[j], L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, nx = tz, nz = -tx;
      const pt = (poli, k, y) => { const q0 = poli[i], q1 = poli[j]; return [q0[0] + (q1[0] - q0[0]) * k, y, q0[1] + (q1[1] - q0[1]) * k]; };
      const tramo = (k0, k1, y0, y1, de = pie, a_ = p) => muro.quad([pt(de, k0, y0), pt(de, k1, y0), pt(a_, k1, y1), pt(a_, k0, y1)], [[s + L * k0, y0], [s + L * k1, y0], [s + L * k1, y1], [s + L * k0, y1]]);
      const g = f.puerta && f.puerta.i === i ? [f.puerta.t - 1.6 / L, f.puerta.t + 1.6 / L] : null;
      // cara exterior en talud y cordón
      for (const [k0, k1] of g ? [[0, g[0]], [g[1], 1]] : [[0, 1]]) { tramo(k0, k1, -1.2, H - 0.5); this.muros.push([...pt(p, k0, 0).filter((_, q) => q !== 1), ...pt(p, k1, 0).filter((_, q) => q !== 1)]); }
      if (g) tramo(g[0], g[1], f.base + 3.0, H - 0.45, p, p);
      { let ant = p, y0 = H - 0.52; for (let c = 1; c <= 6; c++) { const a = Math.PI * c / 6, sig = c < 6 ? hacia(p, -0.3 * Math.sin(a)) : p, y1 = H - 0.32 - 0.2 * Math.cos(a); muro.quad([pt(ant, 0, y0), pt(ant, 1, y0), pt(sig, 1, y1), pt(sig, 0, y1)], [[s, y0], [s + L, y0], [s + L, y1], [s, y1]]); ant = sig; y0 = y1; } }
      tramo(0, 1, H - 0.12, H, p, p);
      // parapeto de merlones largos, con albardilla inclinada hacia afuera y troneras angostas abiertas en abanico
      const m = Math.max(1, Math.round(L / 7.5)), paso = 1 / m;
      for (let k = 0; k < m; k++) {
        const fuera0 = k * paso + 0.32 / L, fuera1 = (k + 1) * paso - 0.32 / L, in0 = k * paso + 0.75 / L, in1 = (k + 1) * paso - 0.75 / L; if (in1 <= in0) continue;
        const A = pt(p, fuera0, H), B = pt(p, fuera1, H), C = pt(parapeto, in1, H), D = pt(parapeto, in0, H), alza = (q, h) => [q[0], H + h, q[2]];
        const cara = (a, b, ha, hb) => muro.quad([a, b, alza(b, hb), alza(a, ha)], [[s + L * fuera0, H], [s + L * fuera1, H], [s + L * fuera1, H + hb], [s + L * fuera0, H + ha]]);
        cara(A, B, 0.95, 0.95); cara(B, C, 0.95, 1.35); cara(C, D, 1.35, 1.35); cara(D, A, 1.35, 0.95);
        muro.quad([alza(A, 0.95), alza(B, 0.95), alza(C, 1.35), alza(D, 1.35)], [[s + L * fuera0, 0], [s + L * fuera1, 0], [s + L * fuera1, 1.8], [s + L * fuera0, 1.8]]);
      }
      this.muros.push([parapeto[i][0], parapeto[i][1], parapeto[j][0], parapeto[j][1]]);
      // bóvedas: vanos oscuros con arco en la cortina
      if (f.alto > 4.5 && !g) for (let k = 0.18; k < 0.9; k += 7 / L) {
        const q = pt(pie, k, 0), r = pt(p, k, 0), w = 0.55, y0 = f.base + 0.1, sube = (y) => { const u = (y + 1.2) / (H - 0.45 + 1.2); return [q[0] + (r[0] - q[0]) * u + nx * 0.03, y, q[2] + (r[2] - q[2]) * u + nz * 0.03]; };
        const lado = (c, v) => [c[0] + tx * v, c[1], c[2] + tz * v];
        oscuro.quad([lado(sube(y0), -w), lado(sube(y0), w), lado(sube(y0 + 1.35), w), lado(sube(y0 + 1.35), -w)], [[0, 0], [1, 0], [1, 1], [0, 1]]);
        for (let c = 0; c < 8; c++) { const a0 = Math.PI * c / 8, a1 = Math.PI * (c + 1) / 8; oscuro.tri([sube(y0 + 1.35), lado(sube(y0 + 1.35 + w * Math.sin(a0)), w * Math.cos(a0)), lado(sube(y0 + 1.35 + w * Math.sin(a1)), w * Math.cos(a1))], [[0, 0], [1, 0], [0, 1]]); }
      }
      s += L;
    }
    // terraplén (piso alto) y patio
    const v2 = (poli) => poli.map(([x, z]) => new THREE.Vector2(x, z));
    const tapa = (contorno, hueco, y, escala) => { const c = v2(contorno), h = hueco ? [v2(hueco)] : [], tri = THREE.ShapeUtils.triangulateShape(c, h), todos = c.concat(...h); for (const t of tri) piso.tri(t.map(k => [todos[k].x, y, todos[k].y]), t.map(k => [todos[k].x * escala, todos[k].y * escala])); };
    if (f.patio) {
      const q = f.interior;
      tapa(p, q, H, 1); tapa(q, null, f.base + 0.03, 1);
      // muro del patio con su rampa, el paso de la puerta y las bóvedas en arco
      let im = 0, md = 1e9; const lado = (i) => [q[i], q[(i + 1) % q.length]];
      for (let i = 0; i < q.length; i++) { const [a, b] = lado(i), d = Math.hypot((a[0] + b[0]) / 2 - f.rampaEn[0], (a[1] + b[1]) / 2 - f.rampaEn[1]); if (d < md) { md = d; im = i; } }
      const [a, b] = lado(im), lm = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / lm, tz = (b[1] - a[1]) / lm, nx = -tz, nz = tx, L = Math.min(14, lm - 0.8), W = 3.0;
      const r = f.rampa = { x: a[0] + tx * 0.4, z: a[1] + tz * 0.4, tx, tz, nx, nz, L, W };
      const rp = (u, w, y) => [r.x + tx * u + nx * w, y, r.z + tz * u + nz * w];
      piso.quad([rp(0, 0, f.base + 0.04), rp(0, W, f.base + 0.04), rp(L, W, H + 0.02), rp(L, 0, H + 0.02)], [[0, 0], [W, 0], [W, L], [0, L]]);
      muro.quad([rp(0, W, f.base), rp(L, W, f.base), rp(L, W, H + 0.5), rp(0, W, f.base + 0.5)], [[0, f.base], [L, f.base], [L, H], [0, f.base]]);
      muro.quad([rp(L, 0, f.base), rp(L, W, f.base), rp(L, W, H), rp(L, 0, H)], [[0, f.base], [W, f.base], [W, H], [0, H]]);
      for (const [u0, v0, u1, v1] of [[0, W, L, W], [L, 0, L, W]]) { const A = rp(u0, v0, 0), B = rp(u1, v1, 0); this.muros.push([A[0], A[2], B[0], B[2]]); }
      const g = f.puerta, rojo = new THREE.MeshStandardMaterial({ color: '#8c2418', roughness: 0.7, side: THREE.DoubleSide }), negro = new THREE.MeshStandardMaterial({ color: '#0c0907', roughness: 1, side: THREE.DoubleSide }), ladrillo = piedra([0.50, 0.19, 0.09], 24, 0.9);
      const plano = (geo, mat, x, y, z, giro) => { const uv = geo.attributes.uv; if (uv) { const U = new Float32Array(uv.count * 2); for (let k = 0; k < uv.count; k++) { U[k * 2] = uv.getX(k); U[k * 2 + 1] = uv.getY(k); } geo.setAttribute('uvm', new THREE.BufferAttribute(U, 2)); } const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = giro; m.castShadow = m.receiveShadow = true; f.grupo.add(m); };
      let s2 = 0, num = 0;
      for (let i = 0; i < q.length; i++) {
        const [c, d] = lado(i), l = Math.hypot(d[0] - c[0], d[1] - c[1]), at = (k) => [c[0] + (d[0] - c[0]) * k, c[1] + (d[1] - c[1]) * k];
        // ¿el paso de la puerta llega a este lado?
        const den = g.nx * (d[1] - c[1]) - g.nz * (d[0] - c[0]); let corta = null;
        if (Math.abs(den) > 1e-6) { const k = ((c[0] - g.x) * -g.nz - (c[1] - g.z) * -g.nx) / den; const xx = c[0] + (d[0] - c[0]) * k, zz = c[1] + (d[1] - c[1]) * k, u = -((xx - g.x) * g.nx + (zz - g.z) * g.nz); if (k >= 0 && k <= 1 && Math.abs(u - f.ancho) < 1.5) corta = [Math.max(0, k - 1.7 / l), Math.min(1, k + 1.7 / l)]; }
        const trozo = (k0, k1, y0, y1) => { if (k1 - k0 < 0.01) return; const A = at(k0), B = at(k1); muro.quad([[A[0], y0, A[1]], [B[0], y0, B[1]], [B[0], y1, B[1]], [A[0], y1, A[1]]], [[s2 + l * k0, y0], [s2 + l * k1, y0], [s2 + l * k1, y1], [s2 + l * k0, y1]]); };
        for (const [k0, k1] of corta ? [[0, corta[0]], [corta[1], 1]] : [[0, 1]]) {
          trozo(k0, k1, f.base, H + 0.55);
          if (i === im) { const g0 = (0.4 + L - 3.0) / l, g1 = (0.4 + L) / l; for (const [m0, m1] of [[k0, Math.min(k1, g0)], [Math.max(k0, g1), k1]]) if (m1 > m0) this.muros.push([...at(m0), ...at(m1)]); }
          else this.muros.push([...at(k0), ...at(k1)]);
        }
        if (corta) { trozo(corta[0], corta[1], f.base + 3.0, H + 0.55); }
        // filete de ladrillo al pie y en el remate
        const ang = Math.atan2(-(d[1] - c[1]), d[0] - c[0]), dentroX = -(d[1] - c[1]) / l, dentroZ = (d[0] - c[0]) / l, mira = Math.atan2(dentroX, dentroZ);
        for (const [y, alto, ancho] of [[f.base + 0.05, 0.06, 0.6], [H + 0.6, 0.12, 0.55]]) { const m = at(0.5); plano(new THREE.BoxGeometry(l, alto, ancho), ladrillo, m[0], y, m[1], ang); }
        if (i !== im) for (let k = 2.4; k < l - 1.8; k += 4.4) {
          if (corta && Math.abs(k / l - (corta[0] + corta[1]) / 2) * l < 3) continue;
          const [x, z] = at(k / l), X = x + dentroX * 0.14, Z = z + dentroZ * 0.14, w = 0.85, tipo = num++ % 3;
          const forma = new THREE.Shape(); forma.moveTo(-w, 0); forma.lineTo(-w, 1.55); forma.absarc(0, 1.55, w, Math.PI, 0, true); forma.lineTo(w, 0);
          plano(new THREE.ShapeGeometry(forma, 16), tipo === 1 ? rojo : negro, X, f.base, Z, mira);
          if (tipo === 2) for (let v = -3; v <= 3; v++) { plano(new THREE.BoxGeometry(0.07, 1.9, 0.07), rojo, X + Math.cos(mira) * v * 0.22, f.base + 0.98, Z - Math.sin(mira) * v * 0.22, mira); }
          for (let c2 = 0; c2 <= 14; c2++) { const a2 = Math.PI * c2 / 14, box = new THREE.BoxGeometry(0.42, 0.19, 0.2); box.rotateZ(a2); const off = Math.cos(a2) * (w + 0.2); plano(box, ladrillo, X + Math.cos(mira) * off, f.base + 1.55 + Math.sin(a2) * (w + 0.2), Z - Math.sin(mira) * off, mira); }
        }
        s2 += l;
      }
      // el paso de la puerta: paredes, techo y piso
      {
        const P = (u, w, y) => [g.x - g.nx * u - g.nz * w, y, g.z - g.nz * u + g.nx * w], A = f.ancho;
        for (const w of [-1.65, 1.65]) { muro.quad([P(0, w, f.base), P(A, w, f.base), P(A, w, f.base + 3), P(0, w, f.base + 3)], [[0, 0], [A, 0], [A, 3], [0, 3]]); const a2 = P(0, w, 0), b2 = P(A, w, 0); this.muros.push([a2[0], a2[2], b2[0], b2[2]]); }
        muro.quad([P(0, -1.65, f.base + 3), P(0, 1.65, f.base + 3), P(A, 1.65, f.base + 3), P(A, -1.65, f.base + 3)], [[0, 0], [3.3, 0], [3.3, A], [0, A]]);
        piso.quad([P(-1, -1.65, f.base + 0.04), P(-1, 1.65, f.base + 0.04), P(A, 1.65, f.base + 0.04), P(A, -1.65, f.base + 0.04)], [[0, 0], [3.3, 0], [3.3, A], [0, A]]);
      }
    } else tapa(p, null, H, 1);
    f.grupo.add(muro.erosionar(0.75, 0.085).malla(piedra([0.74, 0.70, 0.59], 13, 0.22)), piso.erosionar(1.6, 0.012).malla(piedra([0.62, 0.59, 0.50], 21, 0.14)), oscuro.malla(new THREE.MeshStandardMaterial({ color: '#14110d', roughness: 1, side: THREE.DoubleSide })));
    // garitas en las puntas y pilastras con bola
    const negra = piedra([0.16, 0.15, 0.13], 11, 0.7), cal = piedra([0.62, 0.58, 0.47], 11, 0.6), teja = new THREE.MeshStandardMaterial({ color: '#8d4a2c', roughness: 0.85 }), amarillo = new THREE.MeshStandardMaterial({ color: '#d8a838', roughness: 0.9, map: null });
    const pieza = (geo, mat, x, y, z, giro = 0) => { const uv = geo.attributes.uv, P = geo.attributes.position, U = new Float32Array(P.count * 2); for (let k = 0; k < P.count; k++) { U[k * 2] = uv.getX(k) * 4; U[k * 2 + 1] = uv.getY(k) * 2; } geo.setAttribute('uvm', new THREE.BufferAttribute(U, 2)); const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = giro; m.castShadow = m.receiveShadow = true; f.grupo.add(m); };
    const torno = (pts) => new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(...q)), 24);
    const agudas = p.map((q, i) => { const a = p[(i + n - 1) % n], b = p[(i + 1) % n], u = [q[0] - a[0], q[1] - a[1]], v = [b[0] - q[0], b[1] - q[1]]; return { i, g: Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]) }; }).filter(o => o.g > 0.75).sort((a, b) => b.g - a.g).slice(0, f.patio ? 5 : 3);
    for (const { i } of agudas) { const q = p[i]; pieza(torno([[0.05, -1.6], [0.5, -1.0], [1.05, 0], [1.05, 0.15], [0.9, 0.2], [0.9, 2.1]]), cal, q[0], H, q[1]); pieza(torno([[0.9, 2.1], [1.14, 2.14], [1.14, 2.28], [0.95, 2.36], [0.86, 2.62], [0.6, 2.95], [0.14, 3.12], [0.11, 3.26], [0.2, 3.4], [0.1, 3.56], [0, 3.58]]), negra, q[0], H, q[1]); pieza(new THREE.PlaneGeometry(0.28, 0.55), new THREE.MeshStandardMaterial({ color: '#0d0b08', side: THREE.DoubleSide }), q[0] + (q[0] - f.x) / f.radio * 0.93, H + 1.35, q[1] + (q[1] - f.z) / f.radio * 0.93, Math.atan2(q[0] - f.x, q[1] - f.z)); }
    for (let i = 0; i < n; i += 4) { const q = parapeto[i]; if (agudas.some(a => a.i === i)) continue; pieza(new THREE.BoxGeometry(0.7, 2.0, 0.7), cal, q[0], H + 1.0, q[1]); pieza(torno([[0.45, 0], [0.45, 0.12], [0.2, 0.2], [0.14, 0.32], [0.3, 0.55], [0.14, 0.78], [0, 0.8]]), cal, q[0], H + 2.0, q[1]); }
    if (f.patio) {
      // portada: arco de piedra, portones rojos abiertos, puente de madera, pilares con remate en pirámide y foso con agua
      const g = f.puerta, tx = -g.nz, tz = g.nx, rojo = new THREE.MeshStandardMaterial({ color: '#6e150f', roughness: 0.65 }), madera = new THREE.MeshStandardMaterial({ color: '#7a6449', roughness: 0.85 });
      const en = (lado, fuera, y) => [g.x + tx * lado + g.nx * fuera, y, g.z + tz * lado + g.nz * fuera], frente = Math.atan2(g.nx, g.nz);
      const caja = (mat, w, h, d, lado, fuera, y, giro = 0) => { const [x, yy, z] = en(lado, fuera, y); pieza(new THREE.BoxGeometry(w, h, d), mat, x, yy, z, frente + giro); };
      const forma = new THREE.Shape(); forma.moveTo(-2.4, 0); forma.lineTo(2.4, 0); forma.lineTo(2.4, 4.3); forma.lineTo(0, 5.3); forma.lineTo(-2.4, 4.3);
      const hueco = new THREE.Path(); hueco.moveTo(-1.45, 0); hueco.lineTo(-1.45, 2.3); hueco.absarc(0, 2.3, 1.45, Math.PI, 0, true); hueco.lineTo(1.45, 0); forma.holes.push(hueco);
      { const gp = new THREE.ExtrudeGeometry(forma, { depth: 1.1, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, curveSegments: 24 }); const U = gp.attributes.uv, P = gp.attributes.position; for (let i = 0; i < U.count; i++) U.setXY(i, (P.getX(i) + P.getZ(i)) / 4, P.getY(i) / 2); const [x, y, z] = en(0, -0.2, f.base); pieza(gp, cal, x, y, z, frente); }
      for (const l of [-1, 1]) { caja(cal, 0.55, 4.6, 0.3, l * 2.05, 1.05, f.base + 2.3); caja(cal, 0.8, 0.3, 0.45, l * 2.05, 1.05, f.base + 4.65); caja(cal, 0.8, 0.4, 0.45, l * 2.05, 1.05, f.base + 0.2); }
      caja(cal, 5.4, 0.42, 1.55, 0, 0.45, f.base + 4.95); caja(negra, 5.6, 0.12, 1.7, 0, 0.45, f.base + 5.22);
      { const fr = new THREE.Shape(); fr.moveTo(-2.8, 0); fr.lineTo(2.8, 0); fr.lineTo(0, 1.45); const gf = new THREE.ExtrudeGeometry(fr, { depth: 0.9, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.08 }); const U = gf.attributes.uv, P = gf.attributes.position; for (let i = 0; i < U.count; i++) U.setXY(i, (P.getX(i) + P.getZ(i)) / 4, P.getY(i) / 2); const [x, y, z] = en(0, 0.0, f.base + 5.27); pieza(gf, cal, x, y, z, frente); }
      for (const [lado, y] of [[-2.7, 5.75], [0, 7.05], [2.7, 5.75]]) { const [x, yy, z] = en(lado, 0.5, f.base + y); pieza(new THREE.SphereGeometry(0.24, 16, 12), negra, x, yy, z); }
      for (let k = 0; k <= 16; k++) { const a = Math.PI * k / 16, [x, y, z] = en(Math.cos(a) * 1.62 * -1, 0.97, f.base + 2.3 + Math.sin(a) * 1.62); const m = new THREE.BoxGeometry(0.3, 0.34, 0.14); m.rotateZ(Math.PI / 2 - a); pieza(m, negra, x, y, z, frente); }
      for (const l of [-1, 1]) {
        for (let k = 0; k < 6; k++) caja(rojo, 0.2, 2.9 - (k % 2) * 0.12, 0.07, l * 1.38, 1.05 + k * 0.24, f.base + 1.45, Math.PI / 2);
        for (const y of [0.5, 2.1]) caja(rojo, 1.45, 0.14, 0.12, l * 1.38, 1.65, f.base + y, Math.PI / 2);
      }
      for (let k = 0; k < 10; k++) caja(madera, 2.7, 0.09, 0.3, 0, 0.9 + k * 0.33, f.base - 0.02 + Math.sin(k * 7.3) * 0.012);
      { const [x, y, z] = en(0, 5.5, f.base - 1.45); pieza(new THREE.CylinderGeometry(3.6, 4.2, 2.6, 18).scale(1.35, 1, 1), cal, x, y, z, frente); }
      this.obras(f, pieza, cal, amarillo, negra);
      let k = 0; for (let i = 1; i < n; i++) if (alturaEn(p[i][0], p[i][1]) + p[i][0] * -0.001 < alturaEn(p[k][0], p[k][1]) + p[k][0] * -0.001) k = i;
      const q = hacia(p, 2.2)[k]; pieza(new THREE.CylinderGeometry(0.06, 0.08, 7, 10), new THREE.MeshStandardMaterial({ color: '#c9c9c2' }), q[0], H + 3.5, q[1]);
      const c = document.createElement('canvas'); c.width = 300; c.height = 200; const cx = c.getContext('2d'); cx.fillStyle = '#c4202a'; cx.fillRect(0, 0, 300, 200); cx.fillStyle = '#f2c519'; cx.fillRect(30, 26, 240, 148); cx.fillStyle = '#1f7a47'; cx.fillRect(80, 62, 140, 76); cx.fillStyle = '#fff'; cx.font = '56px serif'; cx.textAlign = 'center'; cx.fillText('✶', 150, 120);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const gb = new THREE.PlaneGeometry(2.4, 1.6, 16, 8), pb = gb.attributes.position; for (let i = 0; i < pb.count; i++) pb.setZ(i, 0.14 * Math.sin((pb.getX(i) + 1.2) * 3.4) * (pb.getX(i) + 1.2) / 2); gb.computeVertexNormals(); gb.translate(1.2, 0, 0);
      const mb = new THREE.Mesh(gb, new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.8 })); mb.position.set(q[0], H + 6.1, q[1]); f.grupo.add(mb);
    }
    if (!f.patio) {
      let k = 0; for (let i = 1; i < n; i++) if (Math.hypot(p[i][0] - f.x, p[i][1] - f.z) > Math.hypot(p[k][0] - f.x, p[k][1] - f.z)) k = i;
      const x = p[k][0] + (f.x - p[k][0]) * 0.22, z = p[k][1] + (f.z - p[k][1]) * 0.22, blanco = new THREE.MeshStandardMaterial({ color: '#e6e4dc', roughness: 0.8 }), vidrio = new THREE.MeshStandardMaterial({ color: '#1c262c', roughness: 0.15, metalness: 0.6 });
      pieza(new THREE.CylinderGeometry(1.5, 2.0, 9, 24), blanco, x, H + 4.5, z); pieza(new THREE.CylinderGeometry(2.1, 2.1, 0.25, 32), blanco, x, H + 9.1, z); pieza(new THREE.CylinderGeometry(1.35, 1.35, 1.5, 24), vidrio, x, H + 10, z); pieza(new THREE.ConeGeometry(1.65, 0.9, 24), blanco, x, H + 11.2, z);
      this.muros.push([x - 1.6, z, x + 1.6, z], [x, z - 1.6, x, z + 1.6]);
    }
    f.parapeto = parapeto;
    this.orilla(f, pie);
  }

  // techo de teja de barro a cuatro aguas, teja por teja
  teja(f, x, y, z, giro, w, d, alto) {
    const vuela = 0.55, HW = w / 2 + vuela, HD = d / 2 + vuela, cresta = Math.max(0.2, HW - HD), teja = new THREE.CylinderGeometry(0.11, 0.135, 0.46, 9, 1, true, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2);
    const lados = [[[-HW, HD], [HW, HD], [cresta, 0], [-cresta, 0]], [[HW, -HD], [-HW, -HD], [-cresta, 0], [cresta, 0]], [[HW, HD], [HW, -HD], [cresta, 0], [cresta, 0]], [[-HW, -HD], [-HW, HD], [-cresta, 0], [-cresta, 0]]];
    const M = [], col = [], c = Math.cos(giro), s = Math.sin(giro), W = (u, v, h) => new THREE.Vector3(x + c * u + s * v, y + h, z - s * u + c * v), base = new THREE.Matrix4(), bajo = new THREE.BufferGeometry(), P = [];
    for (const [a, b, cc, dd] of lados) {
      const alA = W(a[0], a[1], 0), alB = W(b[0], b[1], 0), arD = W(dd[0], dd[1], alto), arC = W(cc[0], cc[1], alto), largo = alA.distanceTo(alB), filas = Math.ceil(Math.hypot(Math.min(HW, HD), alto) / 0.36), cols = Math.ceil(largo / 0.24);
      for (const v of [alA, alB, arC, alA, arC, arD]) P.push(v.x, v.y - 0.06, v.z);
      for (let i = 0; i < cols; i++) for (let j = 0; j < filas; j++) {
        const u = (i + 0.5) / cols, t = (j + 0.5) / filas, abajo = alA.clone().lerp(alB, u), arriba = arD.clone().lerp(arC, u), pos = abajo.clone().lerp(arriba, t);
        const eje = arriba.clone().sub(abajo).normalize(), lad = alB.clone().sub(alA).normalize(), up = eje.clone().cross(lad).normalize(); if (up.y < 0) up.negate();
        const sube = new THREE.Vector3().crossVectors(up, eje).normalize();
        base.makeBasis(sube, up, eje.clone().addScaledVector(up, 0.09).normalize()).setPosition(pos.addScaledVector(up, 0.02));
        M.push(base.clone()); const r = Math.abs(Math.sin(i * 91.7 + j * 37.3 + u * 13)); col.push(new THREE.Color().setHSL(0.035 + 0.035 * r, 0.55 - 0.15 * r, 0.30 + 0.2 * Math.abs(Math.sin(j * 17.1 + i * 3.7))));
      }
    }
    const im = new THREE.InstancedMesh(teja, new THREE.MeshStandardMaterial({ roughness: 0.82, side: THREE.DoubleSide }), M.length); M.forEach((m, i) => { im.setMatrixAt(i, m); im.setColorAt(i, col[i]); }); im.computeBoundingSphere(); im.castShadow = im.receiveShadow = true; f.grupo.add(im);
    bajo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); bajo.computeVertexNormals(); const mb = new THREE.Mesh(bajo, new THREE.MeshStandardMaterial({ color: '#5a3320', roughness: 0.9, side: THREE.DoubleSide })); mb.castShadow = true; f.grupo.add(mb);
  }

  // pabellón, casita, muro del foso, baterías amarillas, prado y sendas, como en las fotos aéreas
  obras(f, pieza, cal, amarillo, negra) {
    const H = f.base + f.alto, madera = new THREE.MeshStandardMaterial({ color: '#6a1d12', roughness: 0.75 });
    const pos = (o, giro, u, v) => [o[0] + Math.cos(giro) * u + Math.sin(giro) * v, o[1] - Math.sin(giro) * u + Math.cos(giro) * v];
    const caja = (mat, w, h, d, o, giro, u, v, y) => { const [x, z] = pos(o, giro, u, v); pieza(new THREE.BoxGeometry(w, h, d), mat, x, y, z, giro); };
    { const [x, z, w, d, giro] = [f.pabellon[0][0], f.pabellon[0][1], f.pabellon[1], f.pabellon[2], f.pabellon[3]], o = [x, z];
      for (const u of [-w / 2 + 0.45, 0, w / 2 - 0.45]) for (const v of [-d / 2 + 0.45, d / 2 - 0.45]) { caja(amarillo, 0.85, 3.0, 0.85, o, giro, u, v, H + 1.5); caja(amarillo, 1.0, 0.25, 1.0, o, giro, u, v, H + 0.12); const [a, b] = pos(o, giro, u, v); this.muros.push([a - 0.3, b, a + 0.3, b]); }
      for (const u of [-w / 4, w / 4]) for (const v of [-d / 2 + 0.4, d / 2 - 0.4]) caja(madera, 0.2, 3.0, 0.2, o, giro, u, v, H + 1.5);
      for (const v of [-d / 2 + 0.4, d / 2 - 0.4]) caja(madera, w, 0.18, 0.2, o, giro, 0, v, H + 3.05);
      this.teja(f, x, H + 3.0, z, giro, w, d, 2.0); }
    { const o = f.casita[0], [, w, d, giro] = f.casita; caja(cal, w, 2.5, d, o, giro, 0, 0, H + 1.25); caja(negra, 1.0, 1.9, 0.08, o, giro, 0.8, d / 2 + 0.04, H + 0.95); this.teja(f, o[0], H + 2.5, o[1], giro, w, d, 1.2);
      for (const v of [-d / 2, d / 2]) { const a = pos(o, giro, -w / 2, v), b = pos(o, giro, w / 2, v); this.muros.push([...a, ...b]); } }
    // muro exterior del foso
    const muro = new Malla(), piso = new Malla();
    let s = 0; const tope = 2.3;
    for (let i = 0; i + 1 < f.foso.length; i++) {
      const a = f.foso[i], b = f.foso[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ang = Math.atan2(-tz, tx);
      pieza(new THREE.BoxGeometry(L + 1.2, 3.6, 1.6, Math.ceil(L), 6, 2), cal, c[0], tope - 1.8, c[1], ang); pieza(new THREE.BoxGeometry(L + 1.4, 0.22, 1.85), piedra([0.50, 0.19, 0.09], 24, 0.9), c[0], tope + 0.1, c[1], ang);
      this.muros.push([...a, ...b]); s += L;
    }
    // baterías amarillas con sus merlones escalonados sobre el agua
    for (const [a, b, ancho] of f.baterias) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), giro = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], haciaMar = Math.sign((c[0] - f.x) * Math.sin(giro) + (c[1] - f.z) * Math.cos(giro)) || 1;
      pieza(new THREE.BoxGeometry(L, 2.8, ancho), cal, c[0], 0.2, c[1], giro);
      for (let u = -L / 2 + 2.6, k = 0; u < L / 2 - 2; u += 5.2, k++) { caja(amarillo, 4.1, 1.15, 2.6, c, giro, u, -haciaMar * (ancho / 2 - 1.5), 2.15); caja(amarillo, 2.0, 0.55, 1.2, c, giro, u, -haciaMar * (ancho / 2 - 3.3), 1.88); }
      caja(amarillo, L, 0.7, 0.6, c, giro, 0, haciaMar * (ancho / 2 - 0.35), 1.9);
    }
    // prado, sendas y borde de la tierra
    const v2 = f.tierra.map(([x, z]) => new THREE.Vector2(x, z)); for (const t of THREE.ShapeUtils.triangulateShape(v2, [])) piso.tri(t.map(k => [v2[k].x, 1.43, v2[k].y]), t.map(k => [v2[k].x, v2[k].y]));
    for (let i = 0; i < f.tierra.length; i++) { const a = f.tierra[i], b = f.tierra[(i + 1) % f.tierra.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); muro.quad([[a[0], -1.2, a[1]], [b[0], -1.2, b[1]], [b[0], 1.43, b[1]], [a[0], 1.43, a[1]]], [[0, -1.2], [L, -1.2], [L, 1.4], [0, 1.4]]); }
    const prado = new THREE.MeshStandardMaterial({ roughness: 0.96, side: THREE.DoubleSide });
    prado.customProgramCacheKey = () => 'prado';
    prado.onBeforeCompile = (sh) => { unifPBR(sh); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uvm; varying vec2 vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU = uvm;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vU;\n${PBR_GLSL}`).replace('#include <color_fragment>', `#include <color_fragment>
        float h = lumOf(pC(20, vU * 0.45)) / uLumA[20], m = lumOf(pC(14, vU * 0.028)) / uLumA[14];
        diffuseColor.rgb = vec3(0.085, 0.145, 0.028) * clamp(h, 0.45, 1.7) * (0.8 + 0.4 * lumOf(pC(10, vU * 0.09)) / uLumA[10]);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.23, 0.13) * clamp(lumOf(pC(25, vU * 0.4)) / uLumA[25], 0.5, 1.6), smoothstep(1.02, 1.3, m));`); };
    f.grupo.add(piso.malla(prado), muro.erosionar(1.2, 0.1).malla(piedra([0.60, 0.55, 0.44], 13, 0.22)));
    for (const senda of f.sendas) for (let i = 0; i + 1 < senda.length; i++) { const a = senda[i], b = senda[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); pieza(new THREE.BoxGeometry(L + 0.8, 0.04, 1.8), piedra([0.46, 0.37, 0.24], 25, 0.5), (a[0] + b[0]) / 2, 1.45 + (i % 2) * 0.004, (a[1] + b[1]) / 2, Math.atan2(-(b[1] - a[1]), b[0] - a[0])); }
  }

  // rocas al pie del muro y del lado del mar, matas en las juntas y palmas detrás
  orilla(f, pie) {
    const az = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); }, rocas = [], n = pie.length;
    for (let i = 0; i < n; i++) {
      if (f.puerta && f.puerta.i === i) continue;
      const a = pie[i], b = pie[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L;
      if (alturaEn((a[0] + b[0]) / 2 + nx * 9, (a[1] + b[1]) / 2 + nz * 9) > 1.2) continue;          // tierra adentro no hay rocas
      for (let u = 0; u < L; u += 1.25) { const s = i * 100 + u, d = 0.3 + az(s, 1) ** 2 * 5, x = a[0] + (b[0] - a[0]) * u / L + nx * d, z = a[1] + (b[1] - a[1]) * u / L + nz * d; rocas.push([x, Math.max(alturaEn(x, z), 0) - 0.25 + az(s, 2) * 0.35 * (1 - d / 6), z, az(s, 3) * 6.28, 7 + az(s, 4) * 11]); }
    }
    new GLTFLoader().loadAsync('g/int/rock_09/m.gltf').then(g => {
      g.scene.updateMatrixWorld(true); let base; g.scene.traverse(o => { if (o.isMesh && !base) base = o; });
      const geo = base.geometry.clone().applyMatrix4(base.matrixWorld), mat = base.material.clone(); mat.color.setRGB(2.4, 2.25, 2.0); mat.roughness = 1;
      const im = new THREE.InstancedMesh(geo, mat, Math.min(rocas.length, 420)), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      for (let i = 0; i < im.count; i++) { const r = rocas[Math.floor(i * rocas.length / im.count)]; q.setFromEuler(e.set((az(i, 8) - 0.5) * 0.7, r[3], (az(i, 9) - 0.5) * 0.7)); M.compose(new THREE.Vector3(r[0], r[1], r[2]), q, new THREE.Vector3(r[4], r[4] * (0.7 + az(i, 7)), r[4])); im.setMatrixAt(i, M); }
      im.computeBoundingSphere(); im.castShadow = im.receiveShadow = true; f.grupo.add(im);
    }).catch(e => console.error('rocas', e));
    const mats = materialesPalma(this.uT ||= { value: 0 });
    for (let v = 0; v < 3; v++) {
      const p = crearPalma(v + 1), sitios = [];
      for (let k = 0; k < 60 && sitios.length < 6; k++) { const a = az(k + v * 90, 5) * 6.28, r = f.radio * (0.85 + az(k + v * 90, 6) * 0.5), x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r; if (alturaEn(x, z) > 0.7 && !dentro(hacia(f.p, -14), x, z) && (!f.tierra || dentro(f.tierra, x, z))) sitios.push([x, z, a]); }
      for (const [g, m] of [[p.tronco, mats.tr], [p.frondas, mats.fr], [p.nuts, mats.nu]]) { const im = new THREE.InstancedMesh(g, m, sitios.length), M = new THREE.Matrix4(); sitios.forEach(([x, z, a], i) => { const k = 8 / p.alto; M.makeRotationY(a * 3).scale(new THREE.Vector3(k, k, k)).setPosition(x, alturaEn(x, z) - 0.2, z); im.setMatrixAt(i, M); }); im.computeBoundingSphere(); im.castShadow = true; f.grupo.add(im); }
    }
  }

  // cañones asomados a las troneras
  canones(f, modelo) {
    const p = f.p, n = p.length, caja = new THREE.Box3().setFromObject(modelo), t = caja.getSize(new THREE.Vector3()), largoX = t.x > t.z, H = f.base + f.alto;
    let puestos = 0;
    for (let i = 0; i < n && puestos < 12; i++) {
      const a = p[i], b = p[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 7 || (f.puerta && f.puerta.i === i)) continue;
      const m = Math.max(1, Math.round(L / 4.2)), nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L;
      for (let k = 1; k < m && puestos < 12; k += 3) {
        const x = a[0] + (b[0] - a[0]) * k / m - nx * 1.9, z = a[1] + (b[1] - a[1]) * k / m - nz * 1.9, c = modelo.clone();
        c.position.set(x, H - caja.min.y, z); c.rotation.y = Math.atan2(nx, nz) + (largoX ? -Math.PI / 2 : 0); c.traverse(o => { if (o.isMesh) o.castShadow = true; }); f.grupo.add(c); puestos++;
        this.muros.push([x - nz * 0.4, z + nx * 0.4, x + nz * 0.4, z - nx * 0.4]);
      }
    }
  }

  actualizar(cam) { for (const f of this.lista) f.grupo.visible = Math.hypot(f.x - cam.position.x, f.z - cam.position.z) < 2500; }
}
