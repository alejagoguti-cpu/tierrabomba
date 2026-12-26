"""Para cada via de OSM busca el desplazamiento lateral (-8..8 m) donde la imagen satelital se parece mas a una calle
(clara y lisa frente a lo que hay a los lados) y lo reporta. Con --aplicar reescribe datos/vias.json corrigiendo cada tramo."""
import json, os, sys, math
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
meta = json.load(open(os.path.join(R, 'datos', 'meta.json')))
W, HH, MPP, Z, OX, OY = meta['w'], meta['h'], meta['mpp'], meta['z'], meta['ox'], meta['oy']
tx0, ty0 = OX // 256, OY // 256
vias = json.load(open(os.path.join(R, 'datos', 'vias.json'), encoding='utf-8', errors='replace'))
print('armando mosaico...', flush=True)
mos = np.zeros((HH, W), np.float32)
for j in range(HH // 256):
    for i in range(W // 256):
        f = os.path.join(R, 'crudo', 'sat', f'{Z}_{tx0 + i}_{ty0 + j}.jpg')
        if os.path.exists(f): mos[j * 256:(j + 1) * 256, i * 256:(i + 1) * 256] = np.asarray(Image.open(f).convert('L'), np.float32)
# suavizado pequeno para no seguir ruido
from numpy.lib.stride_tricks import sliding_window_view
def blur(a):
    p = np.pad(a, 1, mode='edge'); return sliding_window_view(p, (3, 3)).mean(axis=(2, 3))
mos = blur(mos)
# "lisura": desviacion local (las calles son lisas; los techos y arboles, no)
gy, gx = np.gradient(mos); rug = blur(np.hypot(gx, gy))

def samp(a, x, z):                                  # x,z en metros de escena
    px = x / MPP + W / 2; py = z / MPP + HH / 2
    ix = np.clip(px.astype(int), 0, W - 2); iy = np.clip(py.astype(int), 0, HH - 2)
    return a[iy, ix]

def puntaje(P, off):                                # P: Nx2 puntos de la via; off: desplazamiento lateral (m)
    t = np.gradient(P, axis=0); l = np.hypot(t[:, 0], t[:, 1]); l[l == 0] = 1; t /= l[:, None]
    n = np.stack([-t[:, 1], t[:, 0]], 1)
    Q = P + n * off
    centro = samp(mos, Q[:, 0], Q[:, 1]); lado = (samp(mos, Q[:, 0] + n[:, 0] * 7, Q[:, 1] + n[:, 1] * 7) + samp(mos, Q[:, 0] - n[:, 0] * 7, Q[:, 1] - n[:, 1] * 7)) / 2
    lis = samp(rug, Q[:, 0], Q[:, 1])
    return float(np.mean(centro - lado) - 1.5 * np.mean(lis))

offs = np.arange(-8, 8.1, 1.0)
res = []
for k, v in enumerate(vias):
    if v['t'] in ('footway', 'path', 'steps'): continue
    p = np.array(v['p'], float).reshape(-1, 2) / 10
    # remuestrear cada 3 m
    S = [p[0]]
    for i in range(1, len(p)):
        a, b = p[i - 1], p[i]; L = np.hypot(*(b - a)); n = max(1, int(L / 3))
        for q in range(1, n + 1): S.append(a + (b - a) * q / n)
    S = np.array(S)
    if len(S) < 6: continue
    sc = [puntaje(S, o) for o in offs]; b = int(np.argmax(sc))
    res.append((len(S) * 3, offs[b], sc[b] - sc[len(offs) // 2]))
L = np.array([r[0] for r in res], float); O = np.array([r[1] for r in res]); G = np.array([r[2] for r in res])
print('vias analizadas', len(res), ' longitud total km', round(L.sum() / 1000, 1))
print('desplazamiento lateral optimo: media %.2f m, desv %.2f m' % (np.average(O, weights=L), np.sqrt(np.average((O - np.average(O, weights=L)) ** 2, weights=L))))
h, e = np.histogram(O, bins=np.arange(-8.5, 9.5, 1.0), weights=L)
print('histograma (m: km):', {int((e[i] + e[i + 1]) / 2): round(h[i] / 1000, 2) for i in range(len(h)) if h[i] > 0})
print('mejora media del puntaje al corregir: %.2f' % np.average(G, weights=L))

# ---- aplicar: desplazar cada via su mejor corrimiento lateral si la mejora es clara ----
if '--aplicar' in sys.argv:
    mov = 0
    for k, v in enumerate(vias):
        if v['t'] in ('footway', 'path', 'steps'): continue
        p = np.array(v['p'], float).reshape(-1, 2) / 10
        S = [p[0]]
        for i in range(1, len(p)):
            a, b = p[i - 1], p[i]; Ls = np.hypot(*(b - a)); n = max(1, int(Ls / 3))
            for q in range(1, n + 1): S.append(a + (b - a) * q / n)
        S = np.array(S)
        if len(S) < 6: continue
        sc = np.array([puntaje(S, o) for o in offs]); b = int(np.argmax(sc)); ganancia = sc[b] - sc[len(offs) // 2]
        if ganancia < 6 or abs(offs[b]) > 6 or offs[b] == 0: continue
        t = np.gradient(p, axis=0); l = np.hypot(t[:, 0], t[:, 1]); l[l == 0] = 1; t /= l[:, None]
        n = np.stack([-t[:, 1], t[:, 0]], 1); q = p + n * offs[b]
        v['p'] = [int(round(c * 10)) for c in q.reshape(-1)]; v['dz'] = float(offs[b]); mov += 1
    json.dump(vias, open(os.path.join(R, 'datos', 'vias.json'), 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    print('vias corregidas:', mov, 'de', len(vias))
