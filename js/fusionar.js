// Junta las piezas fijas que comparten material en una sola malla: miles de objetos sueltos traban el celular.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function fusionar(grupo) {
  grupo.updateMatrixWorld(true);
  const lotes = new Map(), viejas = [];
  grupo.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material)) return;
    const k = o.material.uuid + (o.castShadow ? 's' : '');
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
    g.morphAttributes = {};
    (lotes.get(k) || lotes.set(k, { m: o.material, sombra: o.castShadow, L: [] }).get(k)).L.push(g);
    viejas.push(o);
  });
  for (const o of viejas) o.removeFromParent();
  for (const { m, sombra, L } of lotes.values()) {
    const me = new THREE.Mesh(mergeGeometries(L), m); me.castShadow = sombra; me.receiveShadow = true; me.matrixAutoUpdate = false; grupo.add(me);
  }
}
