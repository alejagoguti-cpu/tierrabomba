#!/usr/bin/env python3
# Techos de Caño del Oro calcados a mano, casa por casa, sobre la foto aérea.
# datos/calcado.txt: por celda "#fila_columna" y por techo "x1 y1 x2 y2 ancho tipo" en píxeles de la celda
# (celdas de 90x70 m desde x=2020, z=-960; 14 px/m; 5 m de margen). x1..y2 es el eje largo del techo.
# Tipos: g teja oscura, z lámina clara, w blanca, r roja, a azul, v verde, m morada, x sin techo; "2" = dos pisos.
import json, math, os
R = os.path.join(os.path.dirname(__file__), '..', 'datos')
celdas, casas, c = [], [], None
for l in open(os.path.join(R, 'calcado.txt')):
    a = l.split()
    if not a: continue
    if a[0].startswith('#'):
        c = tuple(map(int, a[0][1:].split('_'))); celdas.append(c); continue
    x1, y1, x2, y2, w = (float(v) / 14 for v in a[:5])
    ox, oz = 2020 + c[1] * 90 - 5, -960 + c[0] * 70 - 5
    L = math.hypot(x2 - x1, y2 - y1)
    if L < 1: continue
    ux, uz = (x2 - x1) / L, (y2 - y1) / L
    if w > L: ux, uz, L, w = -uz, ux, w, L
    cx, cz = ox + (x1 + x2) / 2, oz + (y1 + y2) / 2
    if any(math.hypot(cx - k['cx'], cz - k['cz']) < 3 for k in casas): continue
    casas.append({'cx': cx, 'cz': cz, 'u': (ux, uz), 'L': L, 'w': w, 't': a[5][0], 'n': 2 if a[5].endswith('2') else 1})
out = []
for k in casas:
    ux, uz = k['u']
    # el alero sale ~0,3 m de la pared
    hu, hv = max(1.3, k['L'] / 2 - 0.3), max(1.2, k['w'] / 2 - 0.3)
    p = []
    for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        p += [round((k['cx'] + ux * a * hu - uz * b * hv) * 10), round((k['cz'] + uz * a * hu + ux * b * hv) * 10)]
    out.append({'p': p, 't': k['t'], 'n': k['n'], 'a': round(4 * hu * hv, 1)})
json.dump({'celdas': celdas, 'casas': out}, open(os.path.join(R, 'calcado.json'), 'w'), separators=(',', ':'))
print(len(celdas), 'celdas', len(out), 'techos')
