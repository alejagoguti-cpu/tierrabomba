// Nombres de los lugares principales sobre la vista aérea; al tocarlos se vuela allá.
import * as THREE from 'three';
import { alturaEn } from './geo.js';

// nombre, x, z (metros de la escena), distancia, giro e inclinación al volar allá
export const PUNTOS = [
  ['Tierra Bomba', -950, -4480, 1100, 1.5, 0.5],
  ['Punta Arena', 1980, -2920, 900, 0.35, 0.55],
  ['Caño del Oro', 2350, -540, 900, 2.2, 0.45],
  ['Bocachica', -1300, 1350, 1100, Math.PI / 2 + 0.2, 0.42],
  ['Fuerte de San Fernando', -1470, 2110, 320, 1.0, 0.45],
];

export function crearRotulos(ctl, cam) {
  const v = new THREE.Vector3();
  const marcas = PUNTOS.map(([nombre, x, z, dist, yaw, pitch]) => {
    const b = document.createElement('button'); b.className = 'rotulo'; b.innerHTML = `<span>${nombre}</span><i></i>`; document.body.appendChild(b);
    b.addEventListener('click', () => { if (ctl.modo === 'caminar') ctl.volar(); ctl.irA(x, z, dist, yaw, pitch, 2.4); });
    return { b, x, z, y: null };
  });
  return () => {
    const ver = ctl.modo !== 'caminar' && cam.position.y > 600;
    for (const m of marcas) {
      if (m.y === null) m.y = Math.max(alturaEn(m.x, m.z), 0) + 20;
      v.set(m.x, m.y, m.z).project(cam);
      const dentro = ver && v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
      m.b.style.display = dentro ? 'flex' : 'none';
      if (dentro) m.b.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth}px, ${(0.5 - v.y * 0.5) * innerHeight}px) translate(-50%, -100%)`;
    }
  };
}
