// Coordenadas: escena en metros, +x este, +z sur, y arriba. Origen = centro del mosaico satelital (z17).
export const G = { meta: null, h: null, gw: 0, gh: 0 };

export async function cargarGeo() {
  const meta = await (await fetch('datos/meta.json')).json();
  const buf = new Uint16Array(await (await fetch('datos/relieve.bin')).arrayBuffer());
  const h = new Float32Array(buf.length);
  for (let i = 0; i < buf.length; i++) h[i] = buf[i] / meta.hesc - meta.hoff;
  Object.assign(G, { meta, h, gw: meta.gw, gh: meta.gh });
  return G;
}

const N17 = 2 ** 17 * 256;
export function aEscena(lon, lat) {
  const { ox, oy, w, h, mpp } = G.meta;
  const px = ((lon + 180) / 360) * N17;
  const py = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * N17;
  return [(px - ox - w / 2) * mpp, (py - oy - h / 2) * mpp];
}
export function aLonLat(x, z) {
  const { ox, oy, w, h, mpp } = G.meta;
  const px = x / mpp + w / 2 + ox, py = z / mpp + h / 2 + oy;
  const lon = (px / N17) * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * py) / N17))) * 180) / Math.PI;
  return [lon, lat];
}

// altura del relieve (bilineal sobre la malla; el centro de cada celda es (i+.5)*cell px)
export function alturaEn(x, z) {
  const { w, h: H, mpp, cell } = G.meta;
  let gx = (x / mpp + w / 2) / cell - 0.5, gy = (z / mpp + H / 2) / cell - 0.5;
  const gw = G.gw, gh = G.gh;
  gx = Math.min(Math.max(gx, 0), gw - 1.001); gy = Math.min(Math.max(gy, 0), gh - 1.001);
  const x0 = gx | 0, y0 = gy | 0, fx = gx - x0, fy = gy - y0, a = G.h;
  const i = y0 * gw + x0;
  return (a[i] * (1 - fx) + a[i + 1] * fx) * (1 - fy) + (a[i + gw] * (1 - fx) + a[i + gw + 1] * fx) * fy;
}
// corrige el relieve alrededor de un fuerte: mar dentro del recuadro y tierra plana donde la hay (el modelo de 30 m ahí se equivoca)
export function nivelar(caja, tierra, alto = 1.35) {
  const { w, h: H, mpp, cell } = G.meta, dentro = (x, z) => { let c = false; for (let i = 0, j = tierra.length - 1; i < tierra.length; j = i++) if ((tierra[i][1] > z) !== (tierra[j][1] > z) && x < (tierra[j][0] - tierra[i][0]) * (z - tierra[i][1]) / (tierra[j][1] - tierra[i][1]) + tierra[i][0]) c = !c; return c; };
  const hondo = (x, z) => dentro(x, z) && [0, 1, 2, 3, 4, 5, 6, 7].every(k => dentro(x + 9 * Math.cos(k * 0.785), z + 9 * Math.sin(k * 0.785)));
  for (let j = 0; j < G.gh; j++) for (let i = 0; i < G.gw; i++) {
    const x = ((i + 0.5) * cell - w / 2) * mpp, z = ((j + 0.5) * cell - H / 2) * mpp;
    if (x > caja[0] && x < caja[2] && z > caja[1] && z < caja[3]) G.h[j * G.gw + i] = hondo(x, z) ? alto : -0.9;
  }
}
// deja plano el relieve alrededor de una plaza (con transición) para que no quede sobre un muro
export function aplanar(cx, cz, r, borde = 22) {
  const { w, h: H, mpp, cell } = G.meta, h = Math.max(0.35, [0, 1, 2, 3, 4, 5].reduce((a, k) => a + alturaEn(cx + r * 0.6 * Math.cos(k), cz + r * 0.6 * Math.sin(k)), alturaEn(cx, cz)) / 7);
  for (let j = 0; j < G.gh; j++) for (let i = 0; i < G.gw; i++) {
    const d = Math.hypot(((i + 0.5) * cell - w / 2) * mpp - cx, ((j + 0.5) * cell - H / 2) * mpp - cz); if (d > r + borde) continue;
    const k = j * G.gw + i, t = Math.min(1, Math.max(0, (d - r) / borde)); G.h[k] = h + (G.h[k] - h) * t;
  }
}
export const enTierra = (x, z) => alturaEn(x, z) > 0.05;

// posicion del sol (NOAA simplificado). fecha UTC, devuelve {az (desde el norte, horario), el} en radianes
export function sol(fecha, lat, lon) {
  const rad = Math.PI / 180;
  const dia = (fecha - Date.UTC(fecha.getUTCFullYear(), 0, 0)) / 864e5;
  const g = (2 * Math.PI / 365) * (dia - 1 + (fecha.getUTCHours() - 12) / 24);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const min = fecha.getUTCHours() * 60 + fecha.getUTCMinutes() + fecha.getUTCSeconds() / 60;
  const ha = ((min + eqt + 4 * lon) / 4 - 180) * rad; // angulo horario
  const la = lat * rad;
  const sen = Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha);
  const el = Math.asin(sen);
  const cosAz = (Math.sin(dec) - Math.sin(el) * Math.sin(la)) / (Math.cos(el) * Math.cos(la));
  let az = Math.acos(Math.min(1, Math.max(-1, cosAz)));
  if (ha > 0) az = 2 * Math.PI - az;
  return { az, el };
}
