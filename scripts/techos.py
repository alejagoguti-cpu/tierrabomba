"""Foto real del techo de cada casa: imagen Esri nivel 19 (~0,29 m/px) recortada por casa y empaquetada en un atlas.
Escribe g/techos.webp y agrega a datos/casas.json el campo 'at' = [ax, ay, aw, ah, bx0, bz0, bw, bh]
(rectangulo en el atlas en px; caja en metros de escena que ese recorte cubre)."""
import json, math, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
meta = json.load(open(os.path.join(R, 'datos', 'meta.json')))
W, HH, MPP, OX, OY = meta['w'], meta['h'], meta['mpp'], meta['ox'], meta['oy']
Z = 19; K = 4                                   # z19 = 4 x px de z17
M19 = MPP / K
TD = os.path.join(R, 'crudo', 'sat19'); os.makedirs(TD, exist_ok=True)
UA = {'User-Agent': 'tierrabomba-3d/1.0 (proyecto academico)'}
casas = json.load(open(os.path.join(R, 'datos', 'casas.json')))
MARGEN = 1.8                                    # m alrededor de la huella (alero y desplazamiento de la foto)
ATLAS = 4096


def px19(x, z):                                 # metros de escena -> px absolutos z19
    return (x / MPP + W / 2 + OX) * K, (z / MPP + HH / 2 + OY) * K

cajas = []
for c in casas:
    p = c['p']; xs = [p[i] / 10 for i in range(0, len(p), 2)]; zs = [p[i] / 10 for i in range(1, len(p), 2)]
    cajas.append((min(xs) - MARGEN, min(zs) - MARGEN, max(xs) + MARGEN, max(zs) + MARGEN))

# ---- teselas necesarias ----
need = set()
for x0, z0, x1, z1 in cajas:
    a, b = px19(x0, z0); c, d = px19(x1, z1)
    for ty in range(int(b // 256), int(d // 256) + 1):
        for tx in range(int(a // 256), int(c // 256) + 1): need.add((tx, ty))
print('teselas z19:', len(need), flush=True)


def bajar(t):
    tx, ty = t; f = os.path.join(TD, f'{tx}_{ty}.jpg')
    if os.path.exists(f) and os.path.getsize(f) > 300: return 0
    u = f'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{Z}/{ty}/{tx}'
    err = None
    import time
    for k in range(5):
        try:
            open(f, 'wb').write(urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read()); return 1
        except Exception as e:
            err = e; time.sleep(1.5 * 2 ** k)
    print('fallo', t, err); return 0

if '--sin-bajar' not in sys.argv:
    n = 0
    with ThreadPoolExecutor(6) as ex:
        for i, r in enumerate(ex.map(bajar, sorted(need))):
            n += r
            if i % 200 == 0: print(' ', i, '/', len(need), flush=True)
    print('descargadas', n, flush=True)

cache = {}
def tesela(tx, ty):
    k = (tx, ty)
    if k not in cache:
        f = os.path.join(TD, f'{tx}_{ty}.jpg')
        cache[k] = np.asarray(Image.open(f).convert('RGB')) if os.path.exists(f) else np.full((256, 256, 3), 90, np.uint8)
    return cache[k]

def recorte(X0, Y0, X1, Y1):                     # px z19 absolutos (enteros) -> arreglo
    w, h = X1 - X0, Y1 - Y0; out = np.zeros((h, w, 3), np.uint8)
    for ty in range(Y0 // 256, (Y1 - 1) // 256 + 1):
        for tx in range(X0 // 256, (X1 - 1) // 256 + 1):
            t = tesela(tx, ty); xs, ys = tx * 256, ty * 256
            xa, xb, ya, yb = max(xs, X0), min(xs + 256, X1), max(ys, Y0), min(ys + 256, Y1)
            out[ya - Y0:yb - Y0, xa - X0:xb - X0] = t[ya - ys:yb - ys, xa - xs:xb - xs]
    return out

# ---- recortes ----
patches = []
for i, (x0, z0, x1, z1) in enumerate(cajas):
    a, b = px19(x0, z0); c, d = px19(x1, z1)
    X0, Y0, X1, Y1 = int(math.floor(a)), int(math.floor(b)), int(math.ceil(c)), int(math.ceil(d))
    im = Image.fromarray(recorte(X0, Y0, X1, Y1))
    # caja real cubierta por el recorte (metros de escena)
    bx0 = ((X0 / K) - OX - W / 2) * MPP; bz0 = ((Y0 / K) - OY - HH / 2) * MPP
    bw = (X1 - X0) * M19; bh = (Y1 - Y0) * M19
    s = min(1.0, 150 / max(im.width, im.height))
    if s < 1: im = im.resize((max(4, int(im.width * s)), max(4, int(im.height * s))), Image.LANCZOS)
    patches.append((i, im, bx0, bz0, bw, bh))
    if i % 500 == 0: print('recorte', i, '/', len(cajas), flush=True)

# ---- empaquetado en estantes ----
def empaquetar(escala):
    items = []
    for i, im, *_ in patches:
        w, h = max(4, int(im.width * escala)), max(4, int(im.height * escala)); items.append((i, w, h))
    items.sort(key=lambda t: -t[2])
    x = y = fila = 0; pos = {}
    for i, w, h in items:
        if x + w + 2 > ATLAS: x = 0; y += fila + 2; fila = 0
        if y + h + 2 > ATLAS: return None
        pos[i] = (x, y, w, h); x += w + 2; fila = max(fila, h)
    return pos

esc = 1.0
pos = empaquetar(esc)
while pos is None:
    esc *= 0.9; pos = empaquetar(esc)
print('escala del atlas', round(esc, 2), flush=True)
atlas = Image.new('RGB', (ATLAS, ATLAS), (110, 105, 98))
for i, im, bx0, bz0, bw, bh in patches:
    x, y, w, h = pos[i]
    atlas.paste(im.resize((w, h), Image.LANCZOS), (x, y))
    casas[i]['at'] = [x, y, w, h, round(bx0, 2), round(bz0, 2), round(bw, 2), round(bh, 2)]
atlas.save(os.path.join(R, 'g', 'techos.webp'), quality=88, method=4)
json.dump(casas, open(os.path.join(R, 'datos', 'casas.json'), 'w'), separators=(',', ':'))
print('listo: atlas', os.path.getsize(os.path.join(R, 'g', 'techos.webp')) // 1024, 'KB')
