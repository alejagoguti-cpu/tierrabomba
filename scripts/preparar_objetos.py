"""Casas (huellas de la tesis + color de techo desde la imagen), vias, muelles y arboles -> datos/.
Coordenadas de escena en metros (x este, z sur) igual que js/geo.js.
"""
import gzip, json, math, os, struct, zlib
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
Image.MAX_IMAGE_PIXELS = None

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CRUDO = os.path.join(RAIZ, 'crudo'); DATOS = os.path.join(RAIZ, 'datos')
TESIS = os.path.expanduser('~/.gemini/antigravity/scratch/estrategias/datos')
meta = json.load(open(os.path.join(DATOS, 'meta.json')))
H = np.load(os.path.join(CRUDO, 'h.npy')); LAND = np.load(os.path.join(CRUDO, 'land.npy'))
Z, OX, OY, W, HH, MPP, CELL = meta['z'], meta['ox'], meta['oy'], meta['w'], meta['h'], meta['mpp'], meta['cell']
N17 = 2 ** 17 * 256


def mpx(lon, lat):                      # px z17 absolutos
    return (lon + 180) / 360 * N17, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * N17


def mos(lon, lat):                      # px dentro del mosaico
    x, y = mpx(lon, lat); return x - OX, y - OY


def esc(lon, lat):                      # metros de escena
    x, y = mos(lon, lat); return (x - W / 2) * MPP, (y - HH / 2) * MPP


def alt(x, z):                          # relieve en metros (bilineal)
    gx = (x / MPP + W / 2) / CELL - .5; gy = (z / MPP + HH / 2) / CELL - .5
    gx = min(max(gx, 0), H.shape[1] - 1.001); gy = min(max(gy, 0), H.shape[0] - 1.001)
    x0, y0 = int(gx), int(gy); fx, fy = gx - x0, gy - y0
    return (H[y0, x0] * (1 - fx) + H[y0, x0 + 1] * fx) * (1 - fy) + (H[y0 + 1, x0] * (1 - fx) + H[y0 + 1, x0 + 1] * fx) * fy


# ---------- mosaico completo (1,17 m/px) ----------
print('armando mosaico…', flush=True)
tx0, ty0 = OX // 256, OY // 256
mosaico = np.zeros((HH, W, 3), np.uint8)
for j in range(HH // 256):
    for i in range(W // 256):
        f = os.path.join(CRUDO, 'sat', f'{Z}_{tx0 + i}_{ty0 + j}.jpg')
        if os.path.exists(f):
            mosaico[j * 256:(j + 1) * 256, i * 256:(i + 1) * 256] = np.asarray(Image.open(f).convert('RGB'))

# ---------- 1. casas ----------
d = json.load(gzip.open(os.path.join(TESIS, 'construcciones_tierra_bomba.json.gz')))
casas = []
anillos = [(idx, hh, ring) for idx, hh, ring in d['buildings']]
# edificios de OpenStreetMap que el catastro de la tesis no trae (centro fuera de toda huella)
_m = Image.new('L', (W, HH), 0); _d = ImageDraw.Draw(_m)
for _i, _h, _r in anillos: _d.polygon([mos(lo, la) for lo, la in _r], fill=255)
_M = np.asarray(_m) > 0
_extra = 0
for _e in json.load(open(os.path.join(CRUDO, 'osm_edif.json'), encoding='utf-8'))['elements']:
    _g = _e.get('geometry')
    if not _g or len(_g) < 4: continue
    _cx, _cy = mos(sum(q['lon'] for q in _g) / len(_g), sum(q['lat'] for q in _g) / len(_g)); _cx, _cy = int(_cx), int(_cy)
    if not (2 <= _cx < W - 2 and 2 <= _cy < HH - 2) or _M[_cy - 2:_cy + 3, _cx - 2:_cx + 3].any(): continue
    anillos.append((100000 + _extra, 4.0, [[q['lon'], q['lat']] for q in _g])); _extra += 1
print('edificios de OSM sumados:', _extra)
for idx, hh, ring in anillos:
    pts = [esc(lo, la) for lo, la in ring]
    if pts[0] == pts[-1]: pts = pts[:-1]
    if len(pts) < 3: continue
    # color del techo: mediana de los pixeles dentro de la huella (reducida) en la imagen
    mp = [mos(lo, la) for lo, la in ring]
    xs = [p[0] for p in mp]; ys = [p[1] for p in mp]
    x0, x1, y0, y1 = int(min(xs)) - 1, int(max(xs)) + 2, int(min(ys)) - 1, int(max(ys)) + 2
    x0 = max(x0, 0); y0 = max(y0, 0); x1 = min(x1, W); y1 = min(y1, HH)
    col = (128, 128, 128); sd = 0.0
    if x1 - x0 > 1 and y1 - y0 > 1:
        mk = Image.new('L', (x1 - x0, y1 - y0), 0)
        ImageDraw.Draw(mk).polygon([(x - x0, y - y0) for x, y in mp], fill=255)
        mk = mk.filter(ImageFilter.MinFilter(3)) if min(mk.size) > 6 else mk   # sin el borde
        m = np.asarray(mk) > 0
        if m.sum() >= 4:
            px_ = mosaico[y0:y1, x0:x1][m].astype(np.float32)
            col = tuple(int(v) for v in np.median(px_, axis=0)); sd = float(px_.std(axis=0).mean())
    a = 0
    for i in range(len(pts)):
        x_, z_ = pts[i]; xn, zn = pts[(i + 1) % len(pts)]; a += x_ * zn - xn * z_
    casas.append(dict(p=[round(c * 10) for q in pts for c in q], c=col, s=round(sd, 1), a=round(abs(a) / 2, 1)))
print('casas', len(casas))
json.dump(casas, open(os.path.join(DATOS, 'casas.json'), 'w'), separators=(',', ':'))

# ---------- 2. vias ----------
vias = []
for e in json.load(open(os.path.join(CRUDO, 'osm_vias.json'), encoding='utf-8'))['elements']:
    g = e.get('geometry'); t = e['tags']
    if not g or len(g) < 2: continue
    cs_ = []
    for q in g:
        mx_, my_ = mos(q['lon'], q['lat'])
        if 1 <= mx_ < W - 1 and 1 <= my_ < HH - 1: cs_.append(mosaico[int(my_) - 1:int(my_) + 2, int(mx_) - 1:int(mx_) + 2].reshape(-1, 3))
    col_ = [int(v) for v in np.median(np.concatenate(cs_), axis=0)] if cs_ else [140, 135, 125]
    vias.append(dict(t=t.get('highway'), s=t.get('surface'), n=t.get('name'), c=col_,
                     p=[round(c * 10) for q in g for c in esc(q['lon'], q['lat'])]))
json.dump(vias, open(os.path.join(DATOS, 'vias.json'), 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
print('vias', len(vias))

# ---------- 3. muelles y rompeolas ----------
mu = []
for e in json.load(open(os.path.join(CRUDO, 'osm_muelles.json'), encoding='utf-8'))['elements']:
    g = e.get('geometry')
    if not g or len(g) < 2: continue
    mu.append(dict(t=e['tags'].get('man_made') or 'slipway', p=[round(c * 10) for q in g for c in esc(q['lon'], q['lat'])]))
json.dump(mu, open(os.path.join(DATOS, 'muelles.json'), 'w'), separators=(',', ':'))
print('muelles', len(mu))

# ---------- 4. arboles desde la copa visible ----------
print('copas…', flush=True)
f = 2                                             # trabajar a 2,35 m/px
sm = Image.fromarray(mosaico).resize((W // f, HH // f), Image.BILINEAR)
a = np.asarray(sm).astype(np.float32)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
lum = (r + g + b) / 3
exg = (2 * g - r - b) / np.maximum(r + g + b, 1)
copa = ((exg > 0.035) & (lum < 118) & (g > r)).astype(np.float32)
# fuera: agua, casas, vias
m_ = Image.new('L', (W // f, HH // f), 0); dr = ImageDraw.Draw(m_)
for c in casas:
    p = c['p']; dr.polygon([((p[i] / 10 / MPP + W / 2) / f, (p[i + 1] / 10 / MPP + HH / 2) / f) for i in range(0, len(p), 2)], fill=255)
for v in vias:
    p = v['p']; w_ = 3.5 if v['t'] in ('tertiary', 'secondary', 'residential') else 2.2
    dr.line([((p[i] / 10 / MPP + W / 2) / f, (p[i + 1] / 10 / MPP + HH / 2) / f) for i in range(0, len(p), 2)], fill=255, width=max(2, int(w_ / MPP / f)))
excl = np.asarray(m_.filter(ImageFilter.MaxFilter(3))) > 0
# altura/tierra a esa resolucion
gy_, gx_ = np.mgrid[0:HH // f, 0:W // f]
hh_ = H[np.clip((gy_ * f / CELL).astype(int), 0, H.shape[0] - 1), np.clip((gx_ * f / CELL).astype(int), 0, H.shape[1] - 1)]
copa[excl] = 0; copa[hh_ < 0.6] = 0
# densidad local de copa en celdas de ~ 9,4 m
cs = 4
ch, cw = (HH // f) // cs, (W // f) // cs
dens = copa[:ch * cs, :cw * cs].reshape(ch, cs, cw, cs).mean(axis=(1, 3))
Image.fromarray((dens * 255).astype(np.uint8)).save(os.path.join(CRUDO, 'copa_debug.png'))
rng = np.random.default_rng(7)
celda_m = cs * f * MPP
# humedal/manglar y matorral por geomorfologia no se usa aun: tipo por altura y cercania al mar
pieza = meta['pieza']; S = pieza * MPP
arb = {}
ntot = 0
for j in range(ch):
    for i in range(cw):
        dd = dens[j, i]
        if dd < 0.18: continue
        n = int(round(dd * (celda_m * celda_m) / 38.0))
        n = max(1, min(n, 5)) if dd > 0.3 else (1 if rng.random() < dd * 1.2 else 0)
        for _ in range(n):
            x = (i + rng.random()) * cs * f; y = (j + rng.random()) * cs * f      # px mosaico
            sx = (x - W / 2) * MPP; sz = (y - HH / 2) * MPP
            hz = alt(sx, sz)
            if hz < 0.6: continue
            # tipo: palma cerca de la playa / pueblo bajo, isla (verde denso) en general, seco en lomas
            if hz < 4 and rng.random() < 0.45: tipo = 1
            elif hz > 12 and rng.random() < 0.6: tipo = 2
            else: tipo = 0 if rng.random() < 0.7 else 2
            sc = 0.75 + rng.random() * 0.75 + dd * 0.35
            pi_, pj_ = int(x // pieza), int(y // pieza)
            arb.setdefault((pi_, pj_), []).append((sx, sz, tipo, int(rng.integers(0, 4)), sc))
            ntot += 1
# arboles de patio: uno o dos junto a cada casa (palmas, almendros, matarratones), fuera de huellas y vias
jard = 0
for c in casas:
    pp = c['p']; cx = sum(pp[0::2]) / len(pp[0::2]) / 10; cz = sum(pp[1::2]) / len(pp[1::2]) / 10
    rr = rng.random(); nt = 0 if rr < 0.42 else (1 if rr < 0.82 else 2)
    for _ in range(nt):
        for _i in range(8):
            ang = rng.random() * 6.2832; rad = math.sqrt(c['a'] / math.pi) + 2.5 + rng.random() * 7
            sx, sz = cx + math.cos(ang) * rad, cz + math.sin(ang) * rad
            ix = int((sx / MPP + W / 2) / f); iy = int((sz / MPP + HH / 2) / f)
            if not (0 <= ix < excl.shape[1] and 0 <= iy < excl.shape[0]) or excl[iy, ix] or alt(sx, sz) < 0.9: continue
            tipo = 1 if rng.random() < 0.42 else (0 if rng.random() < 0.75 else 2)
            x = sx / MPP + W / 2; y = sz / MPP + HH / 2
            arb.setdefault((int(x // pieza), int(y // pieza)), []).append((sx, sz, tipo, int(rng.integers(0, 4)), 0.75 + rng.random() * 0.45))
            jard += 1; ntot += 1; break
print('arboles de patio', jard)
os.makedirs(os.path.join(DATOS, 'arb'), exist_ok=True)
for (pi_, pj_), L in arb.items():
    x0 = (pi_ * pieza - W / 2) * MPP; z0 = (pj_ * pieza - HH / 2) * MPP
    buf = bytearray()
    for sx, sz, tipo, var, sc in L:
        buf += struct.pack('<HHBB', int(min(65535, max(0, (sx - x0) / S * 65535))), int(min(65535, max(0, (sz - z0) / S * 65535))),
                           tipo * 4 + var, int(min(255, sc * 100)))
    open(os.path.join(DATOS, 'arb', f'{pi_}{pj_}.bin'), 'wb').write(bytes(buf))
json.dump(sorted(f'{a}{b}' for a, b in arb.keys()), open(os.path.join(DATOS, 'arb', 'lista.json'), 'w'))
print('arboles', ntot, 'piezas', len(arb))
