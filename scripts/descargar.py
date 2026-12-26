"""Descarga de datos abiertos para Tierra Bomba. Todo con caché en crudo/.
Uso: python3.12 -I descargar.py [sat|elev|osm|todo]
"""
import json, math, os, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CRUDO = os.path.join(RAIZ, 'crudo')
# caja de la isla (geomorfologia.json de la tesis) con margen
LON0, LON1 = -75.600, -75.533
LAT0, LAT1 = 10.282, 10.395
UA = {'User-Agent': 'tierrabomba-3d/1.0 (proyecto academico)'}


def tile(lon, lat, z):
    n = 2 ** z
    x = (lon + 180) / 360 * n
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    return x, y


def get(url, data=None, tries=5, t=60):
    err = None
    for a in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers=UA)
            return urllib.request.urlopen(req, timeout=t).read()
        except Exception as e:
            err = e
            time.sleep(1.5 * 2 ** a)
    raise err


def tiles(z, url, carpeta, ext):
    os.makedirs(os.path.join(CRUDO, carpeta), exist_ok=True)
    x0, y1 = tile(LON0, LAT0, z)
    x1, y0 = tile(LON1, LAT1, z)
    xs = range(int(x0), int(x1) + 1)
    ys = range(int(y0), int(y1) + 1)
    todo = [(x, y) for x in xs for y in ys]
    print(carpeta, 'z', z, 'x', xs[0], xs[-1], 'y', ys[0], ys[-1], len(todo), 'teselas', flush=True)

    def uno(p):
        x, y = p
        f = os.path.join(CRUDO, carpeta, f'{z}_{x}_{y}.{ext}')
        if os.path.exists(f) and os.path.getsize(f) > 200:
            return 0
        d = get(url.format(z=z, x=x, y=y))
        open(f, 'wb').write(d)
        return 1
    n = 0
    with ThreadPoolExecutor(6) as ex:
        for i, r in enumerate(ex.map(uno, todo)):
            n += r
            if i % 100 == 0:
                print(' ', i, '/', len(todo), flush=True)
    print(carpeta, 'listo, nuevas:', n, flush=True)


OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']


def osm():
    bb = f'{LAT0},{LON0},{LAT1},{LON1}'
    consultas = {
        'vias': f'way["highway"]({bb});',
        'agua': f'way["natural"~"water|wetland|coastline|beach|bay"]({bb});way["waterway"]({bb});relation["natural"~"water|wetland"]({bb});',
        'veg': f'way["natural"~"wood|scrub|heath|grassland|tree_row"]({bb});way["landuse"]({bb});relation["natural"~"wood|scrub"]({bb});node["natural"="tree"]({bb});',
        'muelles': f'way["man_made"~"pier|breakwater|groyne"]({bb});node["man_made"="pier"]({bb});way["leisure"="slipway"]({bb});',
        'edif': f'way["building"]({bb});relation["building"]({bb});',
        'sitios': f'nwr["amenity"]({bb});nwr["tourism"]({bb});nwr["historic"]({bb});nwr["shop"]({bb});nwr["place"]({bb});',
    }
    for k, q in consultas.items():
        f = os.path.join(CRUDO, f'osm_{k}.json')
        if os.path.exists(f) and os.path.getsize(f) > 100:
            print('osm', k, 'ya está')
            continue
        txt = f'[out:json][timeout:120];({q});out geom tags;'
        ok = False
        for u in OVERPASS:
            try:
                d = get(u, data=urllib.parse.urlencode({'data': txt}).encode(), t=150)
                j = json.loads(d)
                open(f, 'wb').write(d)
                print('osm', k, len(j.get('elements', [])), 'elementos', flush=True)
                ok = True
                break
            except Exception as e:
                print('osm', k, u, 'falló', str(e)[:100], flush=True)
        if not ok:
            print('osm', k, 'NO SE PUDO')
        time.sleep(2)


if __name__ == '__main__':
    what = sys.argv[1] if len(sys.argv) > 1 else 'todo'
    os.makedirs(CRUDO, exist_ok=True)
    if what in ('elev', 'todo'):
        tiles(13, 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', 'elev', 'png')
    if what in ('osm', 'todo'):
        osm()
    if what in ('sat', 'todo'):
        tiles(17, 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', 'sat', 'jpg')
