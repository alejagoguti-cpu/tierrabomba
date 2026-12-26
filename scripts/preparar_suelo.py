"""Mosaico satelital en piezas + relieve + costa -> datos/ para el visor.
Sistema: pixeles de Web Mercator z17 (origen = esquina NO del mosaico). Escena en metros:
x = este, z = sur, y = arriba; 1 px z17 = MPP metros (a la latitud central).
"""
import json, math, os
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CRUDO = os.path.join(RAIZ, 'crudo'); DATOS = os.path.join(RAIZ, 'datos')
TESIS = os.path.expanduser('~/.gemini/antigravity/scratch/estrategias/datos')
os.makedirs(DATOS, exist_ok=True)
Z = 17
LON0, LON1, LAT0, LAT1 = -75.600, -75.533, 10.282, 10.395


def px(lon, lat, z=Z):
    n = 2 ** z
    return ((lon + 180) / 360 * n * 256,
            (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n * 256)


xa, ya = px(LON0, LAT1); xb, yb = px(LON1, LAT0)
tx0, ty0, tx1, ty1 = int(xa // 256), int(ya // 256), int(xb // 256), int(yb // 256)
NX, NY = tx1 - tx0 + 1, ty1 - ty0 + 1
# se redondea a multiplos de 8 teselas (2048 px) para piezas exactas
PX_T = 8
PNX, PNY = -(-NX // PX_T), -(-NY // PX_T)
W, H = NX * 256, NY * 256
latc = (LAT0 + LAT1) / 2
MPP = 156543.03392 * math.cos(math.radians(latc)) / 2 ** Z
print('teselas', NX, NY, 'px', W, H, 'MPP', MPP, 'piezas', PNX, PNY)
OX, OY = tx0 * 256, ty0 * 256     # px z17 absolutos del origen del mosaico

meta = dict(z=Z, ox=OX, oy=OY, w=W, h=H, mpp=MPP, lonc=(LON0 + LON1) / 2, latc=latc,
            pieza=PX_T * 256, pnx=PNX, pny=PNY)

# ---------- 1. piezas de la imagen satelital ----------
os.makedirs(os.path.join(DATOS, 'sat'), exist_ok=True)
full_small = Image.new('RGB', (W // 2, H // 2))  # copia a 2.35 m/px para clasificar vegetacion
for pj in range(PNY):
    for pi in range(PNX):
        im = Image.new('RGB', (PX_T * 256, PX_T * 256), (20, 40, 60))
        for j in range(PX_T):
            for i in range(PX_T):
                x, y = tx0 + pi * PX_T + i, ty0 + pj * PX_T + j
                f = os.path.join(CRUDO, 'sat', f'{Z}_{x}_{y}.jpg')
                if x <= tx1 and y <= ty1 and os.path.exists(f):
                    im.paste(Image.open(f).convert('RGB'), (i * 256, j * 256))
        im.save(os.path.join(DATOS, 'sat', f'a{pi}{pj}.webp'), quality=84, method=4)
        full_small.paste(im.resize((im.width // 2, im.height // 2), Image.BILINEAR),
                         (pi * PX_T * 128, pj * PX_T * 128))
    print('fila de piezas', pj, flush=True)
full_small.crop((0, 0, W // 2, H // 2)).save(os.path.join(CRUDO, 'sat_med.png'))

# ---------- 2. relieve (Terrarium z13) ----------
E0x, E0y = 2375, 3858
terr = np.zeros((3 * 256, 3 * 256), np.float32)
for j in range(3):
    for i in range(3):
        a = np.asarray(Image.open(os.path.join(CRUDO, 'elev', f'13_{E0x + i}_{E0y + j}.png')).convert('RGB'), np.float32)
        terr[j * 256:(j + 1) * 256, i * 256:(i + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
print('terrarium', terr.min(), terr.max())
CELL = 8                      # px z17 por celda de la malla de relieve (~9.4 m)
GW, GH = W // CELL, H // CELL
meta.update(cell=CELL, gw=GW, gh=GH)
# coordenadas de cada celda en pixeles z13 del mosaico de elevacion
gx = (OX + (np.arange(GW) + .5) * CELL) / 16 - E0x * 256
gy = (OY + (np.arange(GH) + .5) * CELL) / 16 - E0y * 256
def bil(a, xs, ys):
    xs = np.clip(xs, 0, a.shape[1] - 1.001); ys = np.clip(ys, 0, a.shape[0] - 1.001)
    x0 = xs.astype(int); y0 = ys.astype(int); fx = (xs - x0)[None, :]; fy = (ys - y0)[:, None]
    a00 = a[np.ix_(y0, x0)]; a10 = a[np.ix_(y0, x0 + 1)]; a01 = a[np.ix_(y0 + 1, x0)]; a11 = a[np.ix_(y0 + 1, x0 + 1)]
    return a00 * (1 - fx) * (1 - fy) + a10 * fx * (1 - fy) + a01 * (1 - fx) * fy + a11 * fx * fy
# suavizar un poco el relieve fuente (30 m) antes de remuestrear
from numpy.lib.stride_tricks import sliding_window_view
def blur3(a):
    p = np.pad(a, 1, mode='edge'); return sliding_window_view(p, (3, 3)).mean(axis=(2, 3))
hT = bil(blur3(blur3(terr)), gx, gy)

# ---------- 3. mascara de la isla (tesis, mosaico z15) ----------
m = Image.open(os.path.join(TESIS, 'isla_mascara_osm.png')).convert('L')
MX0, MY0 = 9502 * 256 + 231, 15426 * 256 + 1734
ma = np.asarray(m, np.float32) / 255
mx = ((OX + (np.arange(GW) + .5) * CELL) / 4 - MX0)
my = ((OY + (np.arange(GH) + .5) * CELL) / 4 - MY0)
inside = (mx[None, :] >= 0) & (mx[None, :] < ma.shape[1] - 1) & (my[:, None] >= 0) & (my[:, None] < ma.shape[0] - 1)
land = (bil(ma, mx, my) > 0.5) & inside
print('tierra (ha):', land.sum() * (CELL * MPP) ** 2 / 1e4)

# ---------- 4. distancia a la costa (chamfer) ----------
def chamfer(src):                # distancia (celdas) desde cada celda False hasta la celda True mas cercana
    INF = 1e9; d = np.where(src, 0.0, INF).astype(np.float64); h, w = d.shape
    r2 = math.sqrt(2)
    for y in range(h):
        row = d[y]
        if y > 0:
            up = d[y - 1]
            row = np.minimum(row, up + 1)
            row[1:] = np.minimum(row[1:], up[:-1] + r2); row[:-1] = np.minimum(row[:-1], up[1:] + r2)
        for x in range(1, w): row[x] = min(row[x], row[x - 1] + 1)
        for x in range(w - 2, -1, -1): row[x] = min(row[x], row[x + 1] + 1)
        d[y] = row
    for y in range(h - 2, -1, -1):
        row = d[y]; dn = d[y + 1]
        row = np.minimum(row, dn + 1)
        row[1:] = np.minimum(row[1:], dn[:-1] + r2); row[:-1] = np.minimum(row[:-1], dn[1:] + r2)
        for x in range(1, w): row[x] = min(row[x], row[x - 1] + 1)
        for x in range(w - 2, -1, -1): row[x] = min(row[x], row[x + 1] + 1)
        d[y] = row
    return d
cm = CELL * MPP
d_to_land = chamfer(land) * cm       # en el mar: distancia a la tierra
d_to_sea = chamfer(~land) * cm       # en tierra: distancia al mar

# ---------- 5. alturas finales ----------
hl = np.clip(hT, 0.4, None)
beach = 0.35 + 0.06 * d_to_sea               # ladera de playa hasta empatar con el relieve
h_land = np.minimum(hl, beach)
# la playa solo limita cerca del mar; lejos se deja el relieve fuente
h_land = np.where(d_to_sea > 120, hl, h_land)
depth = np.minimum(0.5 + 0.045 * d_to_land, 30.0)
h = np.where(land, h_land, -depth).astype(np.float32)
# suavizado final (quita escalones del chamfer)
h = blur3(h)
print('h min/max', h.min(), h.max())
enc = np.clip(np.round((h + 60) * 500), 0, 65535).astype('<u2')
enc.tofile(os.path.join(DATOS, 'relieve.bin'))
np.packbits(land.astype(np.uint8), axis=1).tofile(os.path.join(DATOS, 'tierra.bin'))
meta.update(hoff=60, hesc=500)
json.dump(meta, open(os.path.join(DATOS, 'meta.json'), 'w'))
np.save(os.path.join(CRUDO, 'h.npy'), h); np.save(os.path.join(CRUDO, 'land.npy'), land)
print('listo', meta)
