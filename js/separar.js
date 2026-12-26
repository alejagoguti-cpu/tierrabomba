// Ninguna casa encima de otra: cada huella se compara con las ya puestas (y con las obras fijas);
// la que se monta se recorta por ese lado y, si no le queda sitio, no se construye.
const HOLGURA = 0.5;   // espacio entre paredes, para que tampoco se crucen los aleros

function caja(p) {   // rectángulo orientado de área mínima
  const P = []; for (let k = 0; k < p.length; k += 2) P.push([p[k] / 10, p[k + 1] / 10]);
  let mejor = null;
  for (let i = 0; i < P.length; i++) {
    const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length], L = Math.hypot(bx - ax, bz - az); if (L < 0.3) continue;
    const ux = (bx - ax) / L, uz = (bz - az) / L; let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
    for (const [x, z] of P) { const u = x * ux + z * uz, v = -x * uz + z * ux; a = Math.min(a, u); b = Math.max(b, u); c = Math.min(c, v); d = Math.max(d, v); }
    const area = (b - a) * (d - c);
    if (!mejor || area < mejor.area) { const um = (a + b) / 2, vm = (c + d) / 2; mejor = { area, x: um * ux - vm * uz, z: um * uz + vm * ux, ux, uz, hu: (b - a) / 2, hv: (d - c) / 2 }; }
  }
  return mejor;
}
// penetración entre dos rectángulos (ejes separadores): null si no se tocan, o {p, nx, nz} para sacar a A
export function choque(A, B, holgura = HOLGURA) {
  let p = 1e9, nx = 0, nz = 0;
  for (const [ex, ez] of [[A.ux, A.uz], [-A.uz, A.ux], [B.ux, B.uz], [-B.uz, B.ux]]) {
    const radio = (R) => R.hu * Math.abs(R.ux * ex + R.uz * ez) + R.hv * Math.abs(-R.uz * ex + R.ux * ez);
    const d = (A.x - B.x) * ex + (A.z - B.z) * ez, o = radio(A) + radio(B) + holgura - Math.abs(d);
    if (o <= 0) return null;
    if (o < p) { p = o; const s = d >= 0 ? 1 : -1; nx = ex * s; nz = ez * s; }
  }
  return { p, nx, nz };
}
const huella = (R) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => [Math.round((R.x + R.ux * a * R.hu - R.uz * b * R.hv) * 10), Math.round((R.z + R.uz * a * R.hu + R.ux * b * R.hv) * 10)]);

export function separar(casas, obras = []) {
  const G = 24, rejilla = new Map(), poner = (R) => { const k = Math.floor(R.x / G) + ',' + Math.floor(R.z / G); (rejilla.get(k) || rejilla.set(k, []).get(k)).push(R); };
  const vecinas = (R) => { const i = Math.floor(R.x / G), j = Math.floor(R.z / G), L = []; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) L.push(...(rejilla.get((i + a) + ',' + (j + b)) || [])); return L; };
  obras.forEach(poner);
  const fijas = casas.filter(d => d.tipo), otras = casas.filter(d => !d.tipo).sort((a, b) => b.a - a.a), quedan = [];
  for (const d of fijas) { const R = caja(d.p); if (R) poner(R); quedan.push(d); }
  let recortadas = 0, fuera = 0;
  for (const d of otras) {
    const R = caja(d.p); if (!R) continue;
    let tocada = false, cabe = true;
    for (let vuelta = 0; vuelta < 12; vuelta++) {
      let peor = null; for (const B of vecinas(R)) { const c = choque(R, B); if (c && (!peor || c.p > peor.p)) peor = c; }
      if (!peor) break;
      tocada = true;
      const a = Math.abs(peor.nx * R.ux + peor.nz * R.uz), b = Math.abs(-peor.nx * R.uz + peor.nz * R.ux), m = (peor.p + 0.04) / 2 / Math.max(a, b);
      if (a >= b) R.hu -= m; else R.hv -= m;
      const s = a >= b ? Math.sign(peor.nx * R.ux + peor.nz * R.uz) : Math.sign(-peor.nx * R.uz + peor.nz * R.ux);
      if (a >= b) { R.x += R.ux * s * m; R.z += R.uz * s * m; } else { R.x += -R.uz * s * m; R.z += R.ux * s * m; }
      if (R.hu < 1.15 || R.hv < 1.0) { cabe = false; break; }
    }
    if (cabe && tocada && vecinas(R).some(B => choque(R, B, HOLGURA - 0.1))) cabe = false;
    if (!cabe) { fuera++; continue; }
    poner(R);
    if (tocada) { recortadas++; quedan.push({ ...d, p: huella(R), a: 4 * R.hu * R.hv }); } else quedan.push(d);
  }
  console.log('casas separadas: recortadas', recortadas, 'quitadas', fuera);
  return quedan;
}
