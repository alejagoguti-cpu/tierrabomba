import * as THREE from 'three';
import { G } from './geo.js';

// Mar: plano unico. La profundidad sale de la malla de relieve (textura R8); en la orilla se ve el fondo y espuma.
export class Agua {
  constructor(escena) {
    const m = G.meta, gw = G.gw, gh = G.gh;
    const d = new Uint8Array(gw * gh);
    for (let i = 0; i < d.length; i++) d[i] = Math.max(0, Math.min(255, Math.round((-G.h[i] / 24) * 255)));
    const tex = new THREE.DataTexture(d, gw, gh, THREE.RedFormat, THREE.UnsignedByteType);
    tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.needsUpdate = true;
    const nrm = new THREE.TextureLoader().load('g/tex/water_normals_fine.jpg');
    nrm.wrapS = nrm.wrapT = THREE.RepeatWrapping; nrm.anisotropy = 8;
    this.u = {
      uDepth: { value: tex }, uNorm: { value: nrm }, uTime: { value: 0 },
      uK: { value: 1 / (gw * m.cell * m.mpp) }, uC: { value: (m.w / 2) / (gw * m.cell) },
      uKz: { value: 1 / (gh * m.cell * m.mpp) }, uCz: { value: (m.h / 2) / (gh * m.cell) },
    };
    const mat = new THREE.MeshStandardMaterial({ color: 0x3d4a40, roughness: 0.22, metalness: 0.0, transparent: true, envMapIntensity: 0.55 });
    mat.customProgramCacheKey = () => 'agua-tb';
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
          varying vec3 vW; uniform float uTime;
          // oleaje: tres trenes de ondas que avanzan (dirección, número de onda, altura, velocidad)
          float oleaje(vec2 p){ p += vec2(sin(p.y * 0.083 + p.x * 0.031) * 7.0, sin(p.x * 0.067 - p.y * 0.047) * 8.0); return sin(dot(p, vec2(0.34, 0.21)) + uTime * 1.55) * 0.11 + sin(dot(p, vec2(-0.17, 0.52)) + uTime * 2.10) * 0.06 + sin(dot(p, vec2(0.71, -0.33)) + uTime * 2.70) * 0.035; }`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz;\nfloat ola = oleaje(vW.xz) * (1.0 - smoothstep(60.0, 260.0, distance(vW.xz, cameraPosition.xz))); transformed.y += ola; vW.y += ola;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vW; uniform sampler2D uDepth; uniform sampler2D uNorm; uniform float uTime;
          uniform float uK, uC, uKz, uCz;`)
        .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
          vec2 uvD = vec2(vW.x * uK + uC, vW.z * uKz + uCz);
          float dep = texture2D(uDepth, uvD).r * 24.0;
          float dist = length(vW - cameraPosition);
          // bahía de Cartagena: agua gris verdosa, turbia en la orilla
          vec3 somero = vec3(0.110, 0.095, 0.050), medio = vec3(0.045, 0.052, 0.036), hondo = vec3(0.028, 0.034, 0.028);
          float racha = texture2D(uNorm, vW.xz * 0.0045 + vec2(uTime * 0.006, uTime * 0.002)).r;
          vec3 col = mix(somero, medio, smoothstep(0.3, 6.0, dep));
          col = mix(col, hondo, smoothstep(5.0, 22.0, dep));
          diffuseColor.rgb = col * (0.82 + 0.36 * racha);
          diffuseColor.a = max(clamp(1.0 - exp(-dep * 1.1), 0.05, 0.97), smoothstep(7.0, 14.0, dep));
          float onda = sin(uTime * 1.5 + vW.x * 0.09 + vW.z * 0.05) * 0.22 + sin(uTime * 0.9 - vW.x * 0.04 + vW.z * 0.11) * 0.10;
          float rn = texture2D(uNorm, vW.xz * 0.06 + vec2(uTime * 0.022, -uTime * 0.015)).r, rn2 = texture2D(uNorm, vW.xz * 0.19 - vec2(uTime * 0.035, 0.0)).g;
          float espuma = (1.0 - smoothstep(0.0, 0.5, dep + onda + (rn - 0.5) * 0.45)) * smoothstep(0.25, 0.75, rn2 * 0.6 + rn * 0.5);
          // líneas de ola que entran hacia la orilla
          espuma = max(espuma, smoothstep(0.80, 1.0, sin(dep * 5.5 + uTime * 2.0 + (rn - 0.5) * 3.0)) * (1.0 - smoothstep(0.5, 2.2, dep)) * smoothstep(0.35, 0.7, rn2) * 0.8);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.53, 0.44), clamp(espuma, 0., 1.) * 0.6);
          diffuseColor.a = max(diffuseColor.a, clamp(espuma, 0., 1.) * 0.6);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          {
            vec2 p = vW.xz;
            vec3 n1 = texture2D(uNorm, p * 0.045 + vec2(uTime * 0.034, uTime * 0.017)).xyz * 2.0 - 1.0;
            vec3 n2 = texture2D(uNorm, p * 0.11 - vec2(uTime * 0.045, -uTime * 0.028)).xyz * 2.0 - 1.0;
            vec3 n3 = texture2D(uNorm, p * 0.4 + vec2(uTime * 0.075, uTime * 0.05)).xyz * 2.0 - 1.0;
            vec3 n4 = texture2D(uNorm, p * 0.21 + vec2(-uTime * 0.052, uTime * 0.066)).xyz * 2.0 - 1.0;
            n3.xy = n3.xy * 1.7 + n4.xy * 1.8; n1.xy *= 1.3;
            float f = 1.0 - smoothstep(150.0, 2200.0, length(vW - cameraPosition));
            float vy = abs(normalize(cameraPosition - vW).y); float amp = mix(0.12, 1.0, smoothstep(0.03, 0.40, vy));
            vec3 nw = normalize(vec3((n1.x + n2.x * 0.7 + n3.x * 0.4 * f * amp) * (0.35 + 0.65 * f) * amp, 1.0, (n1.y + n2.y * 0.7 + n3.y * 0.4 * f * amp) * (0.35 + 0.65 * f) * amp));
            float ff = (1.0 - smoothstep(80.0, 500.0, length(vW - cameraPosition))) * 0.55;
            vec2 pt = p + vec2(sin(p.y * 0.083 + p.x * 0.031) * 7.0, sin(p.x * 0.067 - p.y * 0.047) * 8.0);
            nw.x -= (cos(dot(pt, vec2(0.34, 0.21)) + uTime * 1.55) * 0.075 + cos(dot(pt, vec2(-0.17, 0.52)) + uTime * 2.10) * -0.02) * ff * amp;
            nw.z -= (cos(dot(pt, vec2(0.34, 0.21)) + uTime * 1.55) * 0.046 + cos(dot(pt, vec2(-0.17, 0.52)) + uTime * 2.10) * 0.062) * ff * amp;
            normal = normalize((viewMatrix * vec4(normalize(nw), 0.0)).xyz);
          }`);
    };
    // anillos: triangulos pequenos cerca de la camara y enormes lejos
    const SEG = 128, RINGS = 110, r0 = 3, r1 = 12000, pos = [], idx = [];
    for (let r = 0; r <= RINGS; r++) {
      const rad = r === 0 ? 0 : r0 * Math.pow(r1 / r0, (r - 1) / (RINGS - 1));
      for (let s = 0; s < SEG; s++) { const a = (s / SEG) * Math.PI * 2; pos.push(Math.cos(a) * rad, 0, Math.sin(a) * rad); }
    }
    for (let r = 0; r < RINGS; r++) for (let s = 0; s < SEG; s++) {
      const a = r * SEG + s, b = r * SEG + ((s + 1) % SEG), c = (r + 1) * SEG + s, d = (r + 1) * SEG + ((s + 1) % SEG);
      idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.malla = new THREE.Mesh(g, mat); this.malla.renderOrder = 2; this.malla.frustumCulled = false;
    escena.add(this.malla);
  }
  // A ras de suelo el horizonte esta a ~5 km: 12 km sobran y no hay artefacto de profundidad. Al subir, el anillo crece.
  actualizar(t, cam) { this.u.uTime.value = t; if (!cam) return; const s = Math.max(1, Math.min(60, cam.position.y / 120)); this.malla.scale.set(s, 1, s); this.malla.position.set(cam.position.x, 0, cam.position.z); }
}
