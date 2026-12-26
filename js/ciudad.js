// Los edificios de Cartagena (Bocagrande) al otro lado de la bahía: es lo que se ve desde el muelle.
// Huellas calcadas de la foto aérea donde la hay; alturas estimadas.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { alturaEn } from './geo.js';

export async function cargarCiudad(escena) {
  const D = await (await fetch('datos/ciudad.json')).json();
  const tonos = ['#e9e7e1', '#d8d3c8', '#cfd8dc', '#c9b6a4'];
  const mats = tonos.map((tono) => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = tono; x.fillRect(0, 0, 64, 64); x.fillStyle = '#41505c'; x.fillRect(4, 14, 56, 34); x.fillStyle = tono; for (let i = 20; i < 60; i += 20) x.fillRect(i, 14, 4, 34);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
  });
  const G = tonos.map(() => []);
  for (const [x, z, L, W, giro, h, tono] of D) {
    const g = new THREE.BoxGeometry(L, h, W), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) { const cara = Math.floor(i / 4), ancho = cara < 2 ? W : L; if (cara === 2 || cara === 3) uv.setXY(i, 0.02, 0.02); else uv.setXY(i, uv.getX(i) * ancho / 4, uv.getY(i) * h / 3.2); }
    g.rotateY(giro); g.translate(x, Math.max(alturaEn(x, z), 0.5) + h / 2 - 0.5, z); G[tono].push(g);
    const r = new THREE.BoxGeometry(L * 0.3, 4, W * 0.4); r.rotateY(giro); r.translate(x, Math.max(alturaEn(x, z), 0.5) + h + 1.4, z); G[tono].push(r);
  }
  const grupo = new THREE.Group(); escena.add(grupo);
  G.forEach((g, i) => { if (!g.length) return; const me = new THREE.Mesh(mergeGeometries(g), mats[i]); me.matrixAutoUpdate = false; grupo.add(me); });
  // Cartagena solo se ve desde abajo y de cerca: en el mapa no hay tierra donde apoyarla
  return (cam) => { grupo.visible = cam.position.y < 900; };
}
