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
    'worn_mossy_plasterwall', 'worn_plaster_wall', 'damaged_plaster',                                                             # 12-14 muros deteriorados
    'rusty_corrugated_iron', 'worn_corrugated_iron', 'rusty_metal_sheet',                                                         # 15-17 zinc y lata
    'brown_mud_rocks_01', 'brown_mud_03', 'brown_mud_leaves_01',                                                                  # 18-20 barro
    'damaged_concrete_floor', 'weathered_peeling_timber',                                                                         # 21-22
    'sandy_gravel_02', 'brick_wall_006', 'gravelly_sand',                                                                        # 23-25 arena y ladrillo
    'red_laterite_soil_stones',                                                                                                 # 26 tierra roja con piedras
    'gravel_ground_01',                                                                                                         # 27 tierra gris del corregimiento
]
N = 1024


def get(u):
    return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=90).read()


def img(u, mode='RGB'):
    return Image.open(io.BytesIO(get(u))).convert(mode).resize((N, N), Image.LANCZOS)


meta = {'sets': SETS, 'lum': []}
for k in SETS:
    hecho = os.path.join(OUT, f'{k}_c.webp')
    if os.path.exists(hecho):
        a = (np.asarray(Image.open(hecho).convert('RGB')).astype(np.float32) / 255) ** 2.2
        meta['lum'].append(round(float((a @ np.array([0.2126, 0.7152, 0.0722], np.float32)).mean()), 4))
        continue
    f = json.loads(get(f'https://api.polyhaven.com/files/{k}'))
    def url(key):
        return f[key]['1k']['jpg']['url']
    diff = img(url('Diffuse'))
    if 'AO' in f:                                  # la sombra de las juntas y huecos va en el color
        ao = (np.asarray(img(url('AO'), 'L')).astype(np.float32) / 255) ** 0.7
        diff = Image.fromarray((np.asarray(diff) * ao[..., None]).astype(np.uint8))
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
