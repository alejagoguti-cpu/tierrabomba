// Versión liviana para celulares y tabletas: el navegador cierra la pestaña si pasa de ~1 GB.
import * as THREE from 'three';
const q = new URLSearchParams(location.search);
export const MOVIL = q.has('movil') ? q.get('movil') !== '0'
  : /iPhone|iPad|iPod|Android/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));

// libera de la memoria normal los datos de una geometría apenas pasan a la tarjeta de video
export function soltar(g) {
  for (const a of Object.values(g.attributes)) a.onUpload(function () { this.array = null; });
  return g;
}

// reduce las imágenes ya cargadas (muebles, personas, hojas…) a un tamaño que el celular aguanta
const hechas = new WeakMap();
export function achicar(escena, max = 256) {
  escena.traverse((o) => {
    for (const m of [o.material].flat()) {
      if (!m) continue;
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap']) {
        const t = m[k], img = t && t.image;
        if (!img || t.isDataTexture || t.isRenderTargetTexture || !(img.width > max || img.height > max)) continue;
        let c = hechas.get(img);
        if (!c) {
          const e = max / Math.max(img.width, img.height);
          c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * e)); c.height = Math.max(1, Math.round(img.height * e));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); hechas.set(img, c);
        }
        t.dispose(); t.image = c; t.needsUpdate = true;
      }
    }
  });
}
