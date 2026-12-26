import { MOVIL } from './movil.js';
import * as THREE from 'three';

// Texturas PBR fotograficas (Poly Haven, CC0) en dos arreglos de texturas:
//  tC = color (sRGB), tN = normal XY en R,G y rugosidad en B (lineal).
// Capas: 0 revoque A, 1 revoque B, 2 bloque, 3 zinc, 4 teja, 5 losa, 6 concreto de via, 7 grava de via, 8 arena, 9 suelo seco, 10 suelo de monte, 11 muro de coral
export const PBR = { tC: null, tN: null, lum: null, listo: null };

export const PBR_GLSL = `
uniform highp sampler2DArray tC; uniform highp sampler2DArray tN; uniform float uLumA[32];
vec3 pC(int l, vec2 p){ return texture(tC, vec3(p, float(l))).rgb; }
vec3 pN(int l, vec2 p){ return texture(tN, vec3(p, float(l))).rgb; }
float lumOf(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;
export function unifPBR(sh) { sh.uniforms.tC = { value: PBR.tC }; sh.uniforms.tN = { value: PBR.tN }; sh.uniforms.uLumA = { value: PBR.lum }; }

export function cargarPBR() {
  if (PBR.listo) return PBR.listo;
  PBR.listo = (async () => {
    const meta = await (await fetch('g/pbr/meta.json')).json();
    const N = MOVIL ? 512 : 1024, n = meta.sets.length, capa = N * N * 4;
    const dc = new Uint8Array(capa * n), dn = new Uint8Array(capa * n);
    const cargar = (u) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('textura ' + u)); i.src = u; });
    const volcar = (img, dst, k) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = N; const cx = cv.getContext('2d', { willReadFrequently: true });
      cx.drawImage(img, 0, 0, N, N); const d = cx.getImageData(0, 0, N, N).data;
      // se invierte en vertical: v crece hacia arriba (igual que la altura de un muro)
      for (let y = 0; y < N; y++) dst.set(d.subarray(y * N * 4, (y + 1) * N * 4), k * capa + (N - 1 - y) * N * 4);
    };
    await Promise.all(meta.sets.map(async (nm, k) => {
      const [c, nn] = await Promise.all([cargar(`g/pbr/${nm}_c.webp`), cargar(`g/pbr/${nm}_n.webp`)]);
      volcar(c, dc, k); volcar(nn, dn, k);
    }));
    const mk = (data, srgb) => {
      const t = new THREE.DataArrayTexture(data, N, N, n);
      t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = MOVIL ? 4 : 8; t.onUpdate = () => { t.image.data = null; }; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t;
    };
    PBR.tC = mk(dc, true); PBR.tN = mk(dn, false);
    PBR.lum = new Float32Array(32).fill(0.2); meta.lum.forEach((v, i) => { PBR.lum[i] = v; });
    return PBR;
  })();
  return PBR.listo;
}
