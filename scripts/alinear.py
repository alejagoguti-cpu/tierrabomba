"""Mide el desfase entre las huellas del catastro y la imagen satelital: correlacion entre el contorno de las
huellas y el gradiente de la imagen, por zonas. Imprime el desplazamiento (m) que hay que sumar a las huellas."""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
Image.MAX_IMAGE_PIXELS = None
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
meta = json.load(open(os.path.join(R, 'datos', 'meta.json')))
W, HH, MPP, Z, OX, OY = meta['w'], meta['h'], meta['mpp'], meta['z'], meta['ox'], meta['oy']
casas = json.load(open(os.path.join(R, 'datos', 'casas.json')))
tx0, ty0 = OX // 256, OY // 256

def tile_img(x0, y0, w, h):                       # recorte del mosaico (px) a partir de las teselas
    out = np.zeros((h, w), np.float32)
    for ty in range(y0 // 256, (y0 + h - 1) // 256 + 1):
        for tx in range(x0 // 256, (x0 + w - 1) // 256 + 1):
            f = os.path.join(R, 'crudo', 'sat', f'{Z}_{tx0 + tx}_{ty0 + ty}.jpg')
            if not os.path.exists(f): continue
            a = np.asarray(Image.open(f).convert('L'), np.float32)
            ys, xs = ty * 256, tx * 256
            ya, yb, xa, xb = max(ys, y0), min(ys + 256, y0 + h), max(xs, x0), min(xs + 256, x0 + w)
            out[ya - y0:yb - y0, xa - x0:xb - x0] = a[ya - ys:yb - ys, xa - xs:xb - xs]
    return out

polys = []
for c in casas:
    p = c['p']; polys.append([((p[i] / 10) / MPP + W / 2, (p[i + 1] / 10) / MPP + HH / 2) for i in range(0, len(p), 2)])
S = 1024
cent = np.array([[np.mean([q[0] for q in P]), np.mean([q[1] for q in P])] for P in polys])
# celdas de 1024 px con mas casas
cel = {}
for i, (cx, cy) in enumerate(cent): cel.setdefault((int(cx // S), int(cy // S)), []).append(i)
top = sorted(cel.items(), key=lambda kv: -len(kv[1]))[:6]
res = []
for (ci, cj), idx in top:
    x0, y0 = ci * S, cj * S
    img = tile_img(x0, y0, S, S)
    gy, gx = np.gradient(img); G = np.hypot(gx, gy)
    mk = Image.new('L', (S, S), 0); d = ImageDraw.Draw(mk)
    for i in idx:
        P = [(x - x0, y - y0) for x, y in polys[i]]; d.line(P + [P[0]], fill=255, width=1)
    O = (np.asarray(mk, np.float32) > 0).astype(np.float32)
    # correlacion cruzada circular (FFT); desplazamiento maximo +-14 px
    F = np.fft.rfft2(G - G.mean()); Fo = np.fft.rfft2(O - O.mean())
    cc = np.fft.irfft2(F * np.conj(Fo), s=(S, S))
    best = None
    for dy in range(-14, 15):
        for dx in range(-14, 15):
            v = cc[dy % S, dx % S]
            if best is None or v > best[0]: best = (v, dx, dy)
    cero = cc[0, 0]; media = np.mean([cc[dy % S, dx % S] for dy in range(-14, 15, 4) for dx in range(-14, 15, 4)])
    # los contornos se mueven (dx, dy) px para coincidir con la imagen -> metros de escena (x este, z sur)
    res.append((len(idx), best[1] * MPP, best[2] * MPP, best[0] / max(cero, 1e-6), best[0] / max(media, 1e-6)))
    print(f'zona {ci},{cj}  casas {len(idx):4d}  desfase  x={best[1] * MPP:+.1f} m  z={best[2] * MPP:+.1f} m   pico/cero={best[0] / max(cero, 1e-6):.2f}  pico/media={best[0] / max(media, 1e-6):.2f}', flush=True)
w = np.array([r[0] for r in res], float)
print('promedio ponderado: dx=%.2f m  dz=%.2f m' % (np.average([r[1] for r in res], weights=w), np.average([r[2] for r in res], weights=w)))
