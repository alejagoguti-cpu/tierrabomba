"""Descarga texturas PBR de Poly Haven (CC0) y las empaqueta: <id>_c.webp (color) y <id>_n.webp (R,G = normal, B = rugosidad).
Escribe g/pbr/meta.json con la luminancia media lineal del color de cada una (para normalizar el detalle)."""
import io, json, os, urllib.request
import numpy as np
from PIL import Image

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(R, 'g', 'pbr'); os.makedirs(OUT, exist_ok=True)
UA = {'User-Agent': 'tierrabomba-3d/1.0'}
# orden = capa en el arreglo de texturas del visor
SETS = [
    'beige_wall_002', 'concrete_wall_007', 'concrete_wall_008', 'corrugated_iron', 'clay_roof_tiles_02', 'concrete_floor_01',   # 0-5 casas
    'concrete_pavement', 'gravel_road',                                                                                           # 6-7 vias
    'coast_sand_01', 'dry_ground_01', 'forest_ground_05',                                                                         # 8-10 suelo
    'coral_fort_wall_01',                                                                                                         # 11 fuerte
]
N = 1024


def get(u):
    return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=90).read()


def img(u, mode='RGB'):
    return Image.open(io.BytesIO(get(u))).convert(mode).resize((N, N), Image.LANCZOS)


meta = {'sets': SETS, 'lum': []}
for k in SETS:
    f = json.loads(get(f'https://api.polyhaven.com/files/{k}'))
    def url(key):
        return f[key]['1k']['jpg']['url']
    diff = img(url('Diffuse'))
    nor = np.asarray(img(url('nor_gl'))).copy()
    if 'Rough' in f:
        rough = np.asarray(img(url('Rough'), 'L'))
    else:                                          # mapa ARM: la rugosidad va en G
        rough = np.asarray(img(url('arm'))).copy()[..., 1]
    pack = np.dstack([nor[..., 0], nor[..., 1], rough]).astype(np.uint8)
    diff.save(os.path.join(OUT, f'{k}_c.webp'), quality=90, method=4)
    Image.fromarray(pack).save(os.path.join(OUT, f'{k}_n.webp'), quality=92, method=4)
    a = (np.asarray(diff).astype(np.float32) / 255) ** 2.2
    L = float((a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722).mean())
    meta['lum'].append(round(L, 4))
    print(k, 'ok  lum', round(L, 3), flush=True)
json.dump(meta, open(os.path.join(OUT, 'meta.json'), 'w'))
print('listo', len(SETS))
