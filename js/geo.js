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
// Barrancos de la punta del corregimiento: repisa baja en la orilla, pared abrupta y la meseta arriba.
// El modelo de relieve de 30 m los convierte en una rampa suave; se ven así en las fotos tomadas desde el agua.
export function barrancos() {
  const { w, h: H, mpp, cell } = G.meta, paso = cell * mpp;
  // la loma del corregimiento: el relieve de 30 m la aplana; se levanta lo que está por encima de la orilla
  for (let j = 0; j < G.gh; j++) for (let i = 0; i < G.gw; i++) {
    const x = ((i + 0.5) * cell - w / 2) * mpp, z = ((j + 0.5) * cell - H / 2) * mpp, k = j * G.gw + i;
    const borde = Math.min(1, Math.max(0, Math.min(x + 1500, -450 - x, z + 4950, -3750 - z) / 150));
    if (borde > 0 && G.h[k] > 2.5) G.h[k] += (G.h[k] - 2.5) * 0.45 * borde;
  }
  const orig = G.h.slice();
  const tramos = [[-1420, -4520, -1150, -3920, 1], [-700, -4270, -500, -3930, 1]];   // x0, z0, x1, z1, fuerza
  for (const [x0, z0, x1, z1, f] of tramos) {
    for (let j = 0; j < G.gh; j++) for (let i = 0; i < G.gw; i++) {
      const x = ((i + 0.5) * cell - w / 2) * mpp, z = ((j + 0.5) * cell - H / 2) * mpp;
      if (x < x0 || x > x1 || z < z0 || z > z1 || orig[j * G.gw + i] <= 0.05) continue;
      let d = 60;                                                  // distancia al mar (m)
      for (let b = -6; b <= 6; b++) for (let a = -6; a <= 6; a++) if (orig[(j + b) * G.gw + i + a] <= 0.05) d = Math.min(d, Math.hypot(a, b) * paso);
      const t = Math.min(1, Math.max(0, (d - 17) / 14)), arriba = Math.max(orig[j * G.gw + i] * 1.15, 15 * f), rug = 1.4 * Math.sin(x * 0.11 + z * 0.07) + 0.8 * Math.sin(z * 0.23 - x * 0.05);
      const nuevo = 1.6 + (arriba + rug - 1.6) * t * t * (3 - 2 * t);
      const borde = Math.min(1, Math.min(x - x0, x1 - x, z - z0, z1 - z) / 40);
      G.h[j * G.gw + i] = orig[j * G.gw + i] + (nuevo - orig[j * G.gw + i]) * Math.max(0, borde);
    }
  }
}
// altura de la superficie tal como se dibuja (vértices cada N celdas y triángulos planos): en las lomas
// difiere del relieve fino, y lo que se apoya en él quedaría volando
export function alturaMalla(x, z) {
  const m = G.meta, d = (m.pieza / (G.mallaN || 256)) * m.mpp, x0 = (-m.w / 2) * m.mpp, z0 = (-m.h / 2) * m.mpp;
  const i = Math.floor((x - x0) / d), j = Math.floor((z - z0) / d), a = x0 + i * d, b = z0 + j * d;
  return Math.min(alturaEn(x, z), alturaEn(a, b), alturaEn(a + d, b), alturaEn(a, b + d), alturaEn(a + d, b + d));
}
// terrazas bajo las casas: entre celdas vecinas con casa el desnivel no pasa de `max` metros,
// para que ninguna quede sobre un bloque gigante. El barranco sigue donde no hay nada construido.
export function emparejar(huellas, excluidas = [], max = 1.0) {
  const { w, h: H, mpp, cell } = G.meta, marca = new Uint8Array(G.gw * G.gh);
  for (const p of huellas) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let k = 0; k < p.length; k += 2) { x0 = Math.min(x0, p[k] / 10); x1 = Math.max(x1, p[k] / 10); z0 = Math.min(z0, p[k + 1] / 10); z1 = Math.max(z1, p[k + 1] / 10); }
    const i0 = Math.floor((x0 / mpp + w / 2) / cell - 0.5) - 1, i1 = Math.ceil((x1 / mpp + w / 2) / cell - 0.5) + 1, j0 = Math.floor((z0 / mpp + H / 2) / cell - 0.5) - 1, j1 = Math.ceil((z1 / mpp + H / 2) / cell - 0.5) + 1;
    for (let j = Math.max(j0, 0); j <= Math.min(j1, G.gh - 1); j++) for (let i = Math.max(i0, 0); i <= Math.min(i1, G.gw - 1); i++) if (G.h[j * G.gw + i] > 0.05) marca[j * G.gw + i] = 1;
  }
  for (const c of excluidas) for (let j = 0; j < G.gh; j++) for (let i = 0; i < G.gw; i++) { const x = ((i + 0.5) * cell - w / 2) * mpp, z = ((j + 0.5) * cell - H / 2) * mpp; if (x > c[0] && x < c[2] && z > c[1] && z < c[3]) marca[j * G.gw + i] = 0; }
  const celdas = []; for (let k = 0; k < marca.length; k++) if (marca[k]) celdas.push(k);
  for (let vuelta = 0; vuelta < 400; vuelta++) {
    let movio = false;
    for (const k of celdas) for (const [v, lim] of [[k + 1, max], [k + G.gw, max], [k + G.gw + 1, max * 1.3], [k + G.gw - 1, max * 1.3]]) {
      if (!marca[v]) continue;
      const d = G.h[k] - G.h[v]; if (Math.abs(d) <= lim + 0.01) continue;
      if (d > 0) G.h[k] = G.h[v] + lim; else G.h[v] = G.h[k] + lim;      // solo se rebaja: así no se le gana tierra al mar
      movio = true;
    }
    if (!movio) break;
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
