#!/usr/bin/env python3
"""Ortofoto de Cartagena (Bocagrande, El Laguito, Castillogrande): teselas z19 de Esri World Imagery (uso académico, con atribución),
pegadas en piezas de 2048 px -> datos/cartagena/oNN.webp, con su posición en metros de la escena en datos/cartagena/orto.json."""
import json, math, os, io, subprocess
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
META = json.load(open(os.path.join(RAIZ, 'datos/meta.json')))
Z = 19; N = 2 ** Z; PIEZA = 8      # teselas por lado de cada pieza
LON0, LAT0, LON1, LAT1 = -75.5605, 10.3915, -75.5455, 10.4085
def tile(lon, lat): return int((lon + 180) / 360 * N), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * N)
tx0, ty0 = tile(LON0, LAT1); tx1, ty1 = tile(LON1, LAT0)
def bajar(t):
    x, y = t
    for _ in range(4):
        r = subprocess.run(['curl', '-s', '-m', '40', f'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{Z}/{y}/{x}'], capture_output=True).stdout
        if r[:2] == b'\xff\xd8': return t, Image.open(io.BytesIO(r)).convert('RGB')
    return t, Image.new('RGB', (256, 256), (90, 90, 90))
ts = [(x, y) for y in range(ty0, ty1 + 1) for x in range(tx0, tx1 + 1)]
print('teselas', len(ts))
with ThreadPoolExecutor(8) as ex: T = dict(ex.map(bajar, ts))
os.makedirs(os.path.join(RAIZ, 'datos/cartagena'), exist_ok=True)
piezas = []
TIERRA = json.load(open(os.path.join(RAIZ, 'datos/ciudad2.json')))['l']   # edificios y calles con margen (la ortofoto debajo se conserva)
for py in range(ty0, ty1 + 1, PIEZA):
    for px in range(tx0, tx1 + 1, PIEZA):
        im = Image.new('RGB', (PIEZA * 256, PIEZA * 256), (90, 90, 90))
        for j in range(PIEZA):
            for i in range(PIEZA):
                if (px + i, py + j) in T: im.paste(T[(px + i, py + j)], (i * 256, j * 256))
        x0 = (px * 64 - META['ox'] - META['w'] / 2) * META['mpp']; z0 = (py * 64 - META['oy'] - META['h'] / 2) * META['mpp']; lado = PIEZA * 64 * META['mpp']
        a = np.asarray(im).astype(int); agua = (a[..., 2] + a[..., 1] > a[..., 0] * 1.5 + 25) & (a.sum(-1) < 330)    # mar: oscuro y azul-verdoso
        dentro = Image.new('L', im.size, 0); dr = ImageDraw.Draw(dentro)
        for r in TIERRA: dr.polygon([((r[k] - x0) / lado * im.size[0], (r[k + 1] - z0) / lado * im.size[1]) for k in range(0, len(r), 2)], fill=255)
        opaco = ~agua | (np.asarray(dentro) > 0)
        al = Image.fromarray((opaco * 255).astype('uint8')).filter(ImageFilter.MedianFilter(5)); im = im.convert('RGBA'); im.putalpha(al)
        nom = f'o{len(piezas):02d}.webp'; im.save(os.path.join(RAIZ, 'datos/cartagena', nom), quality=78, method=6, alpha_quality=60)
        # esquina noroeste y tamaño en metros de la escena (una tesela z19 = 256/4 px de z17)
        f = lambda t: (t * 256 / 4 - META['ox'] - (META['w'] if True else 0) / 2) * META['mpp']
        x0 = (px * 64 - META['ox'] - META['w'] / 2) * META['mpp']; z0 = (py * 64 - META['oy'] - META['h'] / 2) * META['mpp']
        piezas.append({'f': nom, 'x': round(x0, 2), 'z': round(z0, 2), 'm': round(PIEZA * 64 * META['mpp'], 2)})
json.dump(piezas, open(os.path.join(RAIZ, 'datos/cartagena/orto.json'), 'w'))
print('piezas', len(piezas), 'KB', sum(os.path.getsize(os.path.join(RAIZ, 'datos/cartagena', p['f'])) for p in piezas) // 1024)
