#!/usr/bin/env python3
"""Calles de Cartagena para caminar: calzada, andenes con bordillo, cebras, semáforos y paraderos, a partir de las calles
y la infraestructura reales de Overture Maps (datos/ciudad2.json + S3). Escribe datos/cartagena/calles.json (metros de la escena).
Uso: python3 scripts/calles_cartagena.py      (pip install pyarrow shapely mapbox_earcut numpy)"""
import json, math, os
import numpy as np, mapbox_earcut as earcut
import pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.compute as pc
import shapely, shapely.wkb as wkb
from shapely.geometry import LineString, Polygon, MultiPolygon, box, Point
from shapely.ops import unary_union, nearest_points
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = json.load(open(os.path.join(RAIZ, 'datos/ciudad2.json'))); O = json.load(open(os.path.join(RAIZ, 'datos/cartagena/orto.json')))
x0, z0 = min(p['x'] for p in O), min(p['z'] for p in O); x1, z1 = max(p['x'] + p['m'] for p in O), max(p['z'] + p['m'] for p in O)
REGION = box(x0, z0, x1, z1)
CON_ACERA = {'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified'}
vias = [(c, w, LineString(list(zip(p[0::2], p[1::2])))) for c, w, p in D['v'] if len(p) >= 4]
vias = [v for v in vias if v[2].intersects(REGION)]
calzada = unary_union([l.buffer(w / 2, cap_style='flat') for c, w, l in vias if c != 'pedestrian']).intersection(REGION)
calzada = calzada.buffer(1.2).buffer(-1.2)       # redondea las esquinas de las bocacalles
edif = unary_union([Polygon(list(zip(b[5][0::2], b[5][1::2]))).buffer(0.2) for b in D['b'] if b[0] >= 0]).intersection(REGION)
acera = unary_union([l.buffer(w / 2 + 2.7, cap_style='flat') for c, w, l in vias if c in CON_ACERA]).intersection(REGION).difference(calzada).difference(edif)
acera = acera.buffer(-0.15).buffer(0.15)
print('calzada', round(calzada.area), 'm2  acera', round(acera.area), 'm2')

def malla(g):
    P, I = [], []
    for p in (g.geoms if isinstance(g, MultiPolygon) else [g]):
        if p.geom_type != 'Polygon' or p.area < 1.5: continue
        rings = [np.array(p.exterior.coords[:-1])] + [np.array(r.coords[:-1]) for r in p.interiors]
        v = np.vstack(rings); ends = np.cumsum([len(r) for r in rings]).astype(np.uint32)
        idx = earcut.triangulate_float64(v, ends).reshape(-1, 3)
        b = len(P) // 2; P.extend(np.round(v, 1).flatten().tolist()); I.extend((idx + b).flatten().tolist())
    return {'p': P, 'i': I}
bordes = []
for p in (calzada.geoms if isinstance(calzada, MultiPolygon) else [calzada]):
    for r in [p.exterior] + list(p.interiors):
        c = list(r.coords)
        for a, b in zip(c[:-1], c[1:]):
            m = Point((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            if m.distance(acera) < 0.6 and math.hypot(b[0] - a[0], b[1] - a[1]) > 0.3: bordes.append([round(a[0], 1), round(a[1], 1), round(b[0], 1), round(b[1], 1)])

# infraestructura real
px = os.environ.get('HTTPS_PROXY') or None
S3 = fs.S3FileSystem(anonymous=True, region='us-west-2', proxy_options=px) if px else fs.S3FileSystem(anonymous=True, region='us-west-2')
d = ds.dataset('overturemaps-us-west-2/release/2026-12-16.0/theme=base/type=infrastructure/', filesystem=S3)
import pickle
sys_x = (-75.575, 10.375, -75.525, 10.435)
f = (pc.field('bbox', 'xmax') > sys_x[0]) & (pc.field('bbox', 'xmin') < sys_x[2]) & (pc.field('bbox', 'ymax') > sys_x[1]) & (pc.field('bbox', 'ymin') < sys_x[3])
META = json.load(open(os.path.join(RAIZ, 'datos/meta.json'))); N17 = 2 ** 17 * 256
def esc(lon, lat):
    px_ = (lon + 180) / 360 * N17; py = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * N17
    return ((px_ - META['ox'] - META['w'] / 2) * META['mpp'], (py - META['oy'] - META['h'] / 2) * META['mpp'])
pts = {}
for a in d.to_table(filter=f).to_pylist():
    g = wkb.loads(a['geometry'])
    if g.geom_type != 'Point': continue
    x, z = esc(g.x, g.y)
    if REGION.contains(Point(x, z)): pts.setdefault(a['class'], []).append((x, z))
print({k: len(v) for k, v in pts.items() if k in ('crossing', 'traffic_signals', 'bus_stop', 'waste_basket', 'street_lamp', 'stop')})
def tangente(x, z):
    best = min(vias, key=lambda v: v[2].distance(Point(x, z))); l = best[2]; s = l.project(Point(x, z)); a, b = l.interpolate(max(0, s - 1)), l.interpolate(s + 1)
    return math.atan2(b.y - a.y, b.x - a.x), best[1]
cebras = []
for x, z in pts.get('crossing', []):
    ang, w = tangente(x, z)
    if Point(x, z).distance(calzada) < 4: cebras.append([round(x, 1), round(z, 1), round(ang, 3), round(min(w, 12), 1)])
def al_andén(x, z):      # el poste va en la esquina del andén, no en medio de la calle
    c = calzada.boundary; q = nearest_points(c, Point(x, z))[0]; dx, dz = q.x - x, q.y - z; l = math.hypot(dx, dz) or 1
    return round(q.x + dx / l * 0.8, 1), round(q.y + dz / l * 0.8, 1), round(math.atan2(-dz, -dx), 3)
sem = [list(al_andén(x, z)) for x, z in pts.get('traffic_signals', [])]
par = [[round(x, 1), round(z, 1), round(tangente(x, z)[0], 3)] for x, z in pts.get('bus_stop', [])]
bas = [[round(x, 1), round(z, 1)] for x, z in pts.get('waste_basket', [])]
# postes de luz: cada ~32 m junto al bordillo de las vías principales (ambientación; Overture trae solo 6)
lam = []
for c, w, l in vias:
    if c not in ('trunk', 'primary', 'secondary', 'tertiary'): continue
    for s in np.arange(10, l.length - 5, 32):
        a, b = l.interpolate(s), l.interpolate(s + 1); ang = math.atan2(b.y - a.y, b.x - a.x); n = w / 2 + 1.2
        for lado in (1, -1):
            x, z = a.x - math.sin(ang) * n * lado, a.y + math.cos(ang) * n * lado
            if acera.buffer(0.2).contains(Point(x, z)): lam.append([round(x, 1), round(z, 1), round(ang + (math.pi if lado > 0 else 0), 3)])
# cruces principales (secundaria o mayor): cebras y semáforos en las esquinas (ambientación; Overture solo trae unos pocos semáforos en esta zona)
from shapely.strtree import STRtree
princ = [v for v in vias if v[0] in ('trunk', 'primary', 'secondary')]; arb = STRtree([v[2] for v in princ]); vistos = []
def dirv(l, p):
    s = l.project(p); a, b = l.interpolate(max(0, s - 1.5)), l.interpolate(min(l.length, s + 1.5)); return math.atan2(b.y - a.y, b.x - a.x)
for i, (cA, wA, lA) in enumerate(princ):
    for j in arb.query(lA):
        if j <= i: continue
        cB, wB, lB = princ[j]; q = lA.intersection(lB)
        pp = [q] if q.geom_type == 'Point' else [g for g in getattr(q, 'geoms', []) if g.geom_type == 'Point']
        for p in pp:
            if any(math.hypot(p.x - a, p.y - b) < 25 for a, b in vistos): continue
            vistos.append((p.x, p.y)); aA, aB = dirv(lA, p), dirv(lB, p)
            for ang, w, wo in ((aA, wA, wB), (aB, wB, wA)):
                for sg in (1, -1): cebras.append([round(p.x + math.cos(ang) * sg * (wo / 2 + 3.2), 1), round(p.y + math.sin(ang) * sg * (wo / 2 + 3.2), 1), round(ang, 3), round(min(w, 12), 1)])
            for sa in (1, -1):
                for sb in (1, -1):
                    x, z = p.x + math.cos(aA) * sa * (wB / 2 + 1.6) + math.cos(aB) * sb * (wA / 2 + 1.6), p.y + math.sin(aA) * sa * (wB / 2 + 1.6) + math.sin(aB) * sb * (wA / 2 + 1.6)
                    if acera.buffer(0.5).contains(Point(x, z)): sem.append([round(x, 1), round(z, 1), round(math.atan2(p.y - z, p.x - x), 3)])
print('cebras', len(cebras), 'semáforos', len(sem), 'paraderos', len(par), 'postes', len(lam), 'bordillos', len(bordes))
json.dump({'asf': malla(calzada), 'ace': malla(acera), 'bor': bordes, 'ceb': cebras, 'sem': sem, 'par': par, 'bas': bas, 'lam': lam},
          open(os.path.join(RAIZ, 'datos/cartagena/calles.json'), 'w'), separators=(',', ':'))
print('listo', os.path.getsize(os.path.join(RAIZ, 'datos/cartagena/calles.json')) // 1024, 'KB')
