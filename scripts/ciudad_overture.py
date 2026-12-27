#!/usr/bin/env python3
"""Cartagena (Bocagrande, El Laguito, Castillogrande) con datos reales de Overture Maps (S3 abierto).
Baja edificios (huellas, pisos, altura, nombre), calles, árboles y parques, y escribe datos/ciudad2.json en metros de la escena.
Uso: python3 scripts/ciudad_overture.py [release]      (pip install pyarrow shapely)
Fuentes dentro de Overture: OpenStreetMap, Google Open Buildings y Microsoft ML Buildings (ODbL / CDLA / ODbL)."""
import json, math, os, sys
import pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.compute as pc
import shapely.wkb as wkb
from shapely.geometry import Polygon, MultiPolygon
from shapely.ops import unary_union

REL = sys.argv[1] if len(sys.argv) > 1 else '2026-12-16.0'
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
META = json.load(open(os.path.join(RAIZ, 'datos/meta.json')))
BBOX = (-75.575, 10.375, -75.525, 10.435)      # lon0, lat0, lon1, lat1
N17 = 2 ** 17 * 256

def a_escena(lon, lat):
    px = (lon + 180) / 360 * N17
    py = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * N17
    return ((px - META['ox'] - META['w'] / 2) * META['mpp'], (py - META['oy'] - META['h'] / 2) * META['mpp'])

def geom_escena(g):
    from shapely.ops import transform
    return transform(lambda x, y, z=None: tuple(zip(*[a_escena(a, b) for a, b in zip(x, y)])), g)

px = os.environ.get('HTTPS_PROXY') or None
S3 = fs.S3FileSystem(anonymous=True, region='us-west-2', proxy_options=px) if px else fs.S3FileSystem(anonymous=True, region='us-west-2')
def bajar(tema, tipo, caja=BBOX, estricto=False):
    d = ds.dataset(f'overturemaps-us-west-2/release/{REL}/theme={tema}/type={tipo}/', filesystem=S3)
    x0, y0, x1, y1 = caja
    if estricto: f = (pc.field('bbox', 'xmin') > x0) & (pc.field('bbox', 'xmax') < x1) & (pc.field('bbox', 'ymin') > y0) & (pc.field('bbox', 'ymax') < y1)
    else: f = (pc.field('bbox', 'xmax') > x0) & (pc.field('bbox', 'xmin') < x1) & (pc.field('bbox', 'ymax') > y0) & (pc.field('bbox', 'ymin') < y1)
    return d.to_table(filter=f).to_pylist()

def hash01(s, k=0):
    x = math.sin(s * 127.1 + k * 311.7) * 43758.5453
    return x - math.floor(x)

edif = bajar('buildings', 'building', (-75.570, 10.380, -75.530, 10.430), True)
B, nombres, vistos = [], [], {}
for n, a in enumerate(edif):
    g = geom_escena(wkb.loads(a['geometry']))
    for p in (g.geoms if isinstance(g, MultiPolygon) else [g]):
        if p.geom_type != 'Polygon' or p.area < 12: continue
        p = p.simplify(0.45)
        if p.geom_type != 'Polygon' or p.is_empty: continue
        pts = list(p.exterior.coords)[:-1]
        if len(pts) < 3 or len(pts) > 60: continue
        nf = a['num_floors'] or 0; h = a['height'] or 0; real = 1 if (h or nf) else 0
        if not h and nf: h = nf * 3.2
        if not h:   # sin dato: bajo, por tamaño (se marca como estimado)
            r = hash01(n, 1); h = 3.4 if p.area < 120 else (3.4 + 3.2 * (r > 0.5) if p.area < 600 else 6.5 + 6.4 * r)
        if not nf: nf = max(1, round(h / 3.2))
        nm = (a['names'] or {}).get('primary') if a['names'] else None
        if nm and nm not in vistos: vistos[nm] = len(nombres); nombres.append(nm)
        B.append([round(h, 1), nf, real, vistos.get(nm, -1), a['class'] or '', [round(c, 1) for xy in pts for c in xy]])
print('edificios', len(B), 'con dato real', sum(b[2] for b in B))

# calles
ancho = {'trunk': 13, 'primary': 12, 'secondary': 10, 'tertiary': 8, 'residential': 6.5, 'unclassified': 6, 'service': 4, 'pedestrian': 4, 'track': 3}
V = []
for a in bajar('transportation', 'segment'):
    if a['subtype'] != 'road' or a['class'] not in ancho: continue
    g = geom_escena(wkb.loads(a['geometry'])).simplify(1.0)
    for l in (g.geoms if g.geom_type == 'MultiLineString' else [g]):
        V.append([a['class'], ancho[a['class']], [round(c, 1) for xy in l.coords for c in xy[:2]]])
print('calles', len(V))

# árboles (puntos de OSM) y zonas verdes / arena / agua
T, Z = [], []
for a in bajar('base', 'land'):
    g = geom_escena(wkb.loads(a['geometry']))
    if a['class'] == 'tree' and g.geom_type == 'Point': T.append([round(g.x, 1), round(g.y, 1)])
    elif a['class'] == 'beach' and g.geom_type in ('Polygon', 'MultiPolygon'):
        for p in (g.geoms if g.geom_type == 'MultiPolygon' else [g]):
            if p.area > 30: Z.append(['arena', [round(c, 1) for xy in p.simplify(1).exterior.coords for c in xy]])
for a in bajar('base', 'land_use'):
    k = {'grass': 'pasto', 'park': 'pasto', 'garden': 'pasto', 'pitch': 'cancha', 'plaza': 'plaza', 'pedestrian': 'plaza'}.get(a['class'])
    if not k: continue
    g = geom_escena(wkb.loads(a['geometry']))
    for p in (g.geoms if g.geom_type == 'MultiPolygon' else [g]):
        if p.geom_type == 'Polygon' and p.area > 40: Z.append([k, [round(c, 1) for xy in p.simplify(1).exterior.coords for c in xy]])
print('árboles', len(T), 'zonas', len(Z))

# tierra firme = edificios y calles con un margen, suavizada (la costa exacta no la da Overture en esta zona)
cerca = [Polygon(list(zip(b[5][0::2], b[5][1::2]))).buffer(14) for b in B]
via = [__import__('shapely.geometry', fromlist=['LineString']).LineString(list(zip(v[2][0::2], v[2][1::2]))).buffer(v[1] / 2 + 8) for v in V if v[0] != 'service']
tierra = unary_union(cerca + via).buffer(12).buffer(-12).simplify(2.0)
L = [[round(c, 1) for xy in p.exterior.coords for c in xy] for p in (tierra.geoms if tierra.geom_type == 'MultiPolygon' else [tierra]) if p.area > 2000]
A = tierra.buffer(9).simplify(2.0)
Ar = [[round(c, 1) for xy in p.exterior.coords for c in xy] for p in (A.geoms if A.geom_type == 'MultiPolygon' else [A]) if p.area > 2000]
print('tierra', len(L))
json.dump({'n': nombres, 'b': B, 'v': V, 't': T, 'z': Z, 'l': L, 'a': Ar, 'fuente': f'Overture Maps {REL} (OpenStreetMap, Google Open Buildings, Microsoft ML Buildings)'}, open(os.path.join(RAIZ, 'datos/ciudad2.json'), 'w'), separators=(',', ':'))
print('listo', os.path.getsize(os.path.join(RAIZ, 'datos/ciudad2.json')) // 1024, 'KB')
